// One game room: the authoritative, in-memory state machine for a game, with its timers.
//
// Flow: lobby → for rounds 1–4: personal purchase → shared reveal → clue auction → final box auction → finished.
// After a game the room can play again (startNext): connected players with money click ready, the host starts,
// and everyone keeps their money (docs/auction-game-core-concept.md, section 7.7). Each game is its own DB record.
// From round 2 a player may call the final auction ("tranh đấu giá", callFinal): the box auction then follows
// the phase in progress, and the caller pays a share of the box's value at the reveal.
// The final auction sells the box in two halves, one auction each, with the cut picked at random (section 7.9);
// after a final call it sells the whole box. Box parts are paid out only at the reveal, all at once.
// Auctions (clue and box) run in steps: sealed opening bids → reveal of all bids → live ascending auction
// (each raise resets the countdown) → result. See docs/auction-game-core-concept.md, section 7.
//
// Every state change calls `onChange`, and the socket layer then sends each player their own view (viewFor).
// The DB (persistence.ts) records the game; it is written as things happen but never read back during play.
import { createBoxForGame } from "@/server/boxes/service";
import { createRng } from "@/server/boxes/generate";
import { HttpError } from "@/server/errors";
import { getClueDefinitions } from "@/server/clues/definitions";
import { GameClueDrawer } from "@/server/clues/draw";
import { applyBuffs, drawBuffOffers } from "@/server/buffs/apply";
import { buffContent, getBuffDefinitions } from "@/server/buffs/definitions";
import type { GeneratedBox } from "@/shared/boxes";
import type { BuffContent, RevealedBuff } from "@/shared/buffs";
import type { ClueContent } from "@/shared/clues";
import { itemInPart, itemShare, partValue, SPLIT_HALVES } from "@/shared/box-split";
import {
  BOX_LOSS_SHARE_BP,
  BUFF_OFFER_COUNT,
  CLUE_ROUNDS,
  canCallFinal,
  FINAL_CALL_FIRST_ROUND,
  FINAL_CALL_PENALTY_BP,
  finalCallPenalty,
  GAME_TIMINGS,
  LIVE_BID_LIMIT,
  MAX_BOTS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  MIN_RAISE,
  PERSONAL_PURCHASE_LIMIT,
  STARTING_BALANCE,
  BOX_FEE_BP,
  GAME_STAKE_CAP,
  boxFee,
  maxBidWithFee,
  type BoxPart,
  type CluePhase,
  type GamePhase,
} from "@/shared/game-constants";
import type {
  Standing,
  AuctionStep,
  BidEvent,
  BoxSale,
  BoxValueModel,
  ClueSource,
  FinalCall,
  GameView,
  KnownClue,
  StageView,
} from "@/shared/game";
import { BOTS, botProfile, chooseBossAction, isBot } from "./boss";
import * as db from "./persistence";
import { gameErrorMessage, type GameErrorCode, type GameErrorParams } from "@/i18n/errors";

/** Expected rule violations (not your turn, not enough money, ...): reported back to the player. */
export class GameError<K extends GameErrorCode = GameErrorCode> extends Error {
  readonly params: GameErrorParams[K];
  constructor(
    readonly code: K,
    ...[params]: GameErrorParams[K] extends Record<string, never> ? [] : [GameErrorParams[K]]
  ) {
    const p = (params ?? {}) as GameErrorParams[K];
    super(gameErrorMessage(code, p, "en"));
    this.params = p;
  }
}

/** How long a disconnected player stays in the lobby, and how long a game runs with nobody connected. */
const LOBBY_GRACE_MS = 20_000;
const EMPTY_GAME_ABANDON_MS = 120_000;
/** Finished rooms stay in memory this long so players can look at the results. */
const FINISHED_ROOM_TTL_MS = 30 * 60_000;

interface RoomPlayer {
  id: string;
  name: string;
  /** Seat in the current (or last) game; null for players who joined after it. */
  gamePlayerId: string | null;
  /** Seated in the current game (or, after it ends, played it). Others sit it out and can't act. */
  playing: boolean;
  /** Money at the start of the current game: gain / loss is measured from it. */
  startBalance: number;
  /** Connected socket ids (a player may have several tabs open). */
  sockets: Set<string>;
  /** All the player's money, the reserve included. */
  balance: number;
  /** Set aside for the current game (above GAME_STAKE_CAP when it started): in `balance`, but not spendable. */
  reserve: number;
  spentOnClues: number;
  spentOnBuffs: number;
  known: KnownClue[];
  /** Buffs bought in the current game, in purchase order. Secret until the reveal. */
  buffs: OwnedBuffState[];
  lobbyRemovalTimer?: ReturnType<typeof setTimeout>;
}

interface Offer {
  clueId: string;
  content: ClueContent;
  bought: boolean;
}

interface BuffOfferState {
  /** Only identifies the offer; a bought buff gets its DB id (OwnedBuffState.buffId). */
  offerId: string;
  content: BuffContent;
  bought: boolean;
}

interface OwnedBuffState {
  /** buff_purchases.id */
  buffId: string;
  round: number;
  content: BuffContent;
}

interface BoxSaleState {
  part: BoxPart;
  auctionId: string;
  winnerId: string | null;
  amount: number;
  /** The bank's fee the winner paid with the price (BOX_FEE_BP). */
  fee: number;
}

interface AuctionState {
  type: "auction";
  kind: "clue" | "box";
  auctionId: string;
  /** The clue being sold (clue auctions). */
  clue: { id: string; content: ClueContent } | null;
  /** The box part being sold (box auctions). */
  part: BoxPart | null;
  step: AuctionStep;
  /** Sealed bids by player id; `at` breaks ties (earliest wins). */
  sealed: Map<string, { amount: number; at: number }>;
  price: number;
  leaderId: string | null;
  passed: Set<string>;
  /** Live bids placed per player id (limited to LIVE_BID_LIMIT). */
  liveBids: Map<string, number>;
  /** Public log of the live auction (BidEvent), and when it started (Date.now()). */
  history: BidEvent[];
  liveStartedAt: number;
  result: { winnerId: string | null; amount: number } | null;
}

type Stage =
  | { type: "lobby" }
  | {
      type: "personal_purchase";
      offers: Map<string, Offer[]>;
      buffOffers: Map<string, BuffOfferState[]>;
      done: Set<string>;
      /** Everyone is done: the phase ends after a short pause to read the clues just bought. */
      closing?: boolean;
    }
  | { type: "shared_reveal"; clue: ClueContent; done: Set<string> }
  | AuctionState
  | {
      type: "finished";
      boxSales: BoxSale[];
      finalCall: (FinalCall & { amount: number }) | null;
      /** Frozen when the game ends, so players leaving afterwards don't change the results. */
      standings: Standing[];
      buffs: RevealedBuff[];
    }
  | { type: "abandoned" };

export class GameRoom {
  readonly players = new Map<string, RoomPlayer>();
  hostId: string | null = null;
  /** Pending moves of the AI opponents, by bot id. */
  private botTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private round = 0;
  private stage: Stage = { type: "lobby" };
  private timer: ReturnType<typeof setTimeout> | null = null;
  private endsAt: number | null = null;
  private abandonTimer: ReturnType<typeof setTimeout> | null = null;
  private box: GeneratedBox | null = null;
  private drawer: GameClueDrawer | null = null;
  /** Buff offers and buff effects, seeded from the box like the clue draws. */
  private buffRng: (() => number) | null = null;
  /** The final auction's parts, in the order sold: ["whole"] after a final call, otherwise the two halves. */
  private boxParts: BoxPart[] = [];
  /** Box parts sold so far: winners have paid, but get the parts' value only at the reveal. */
  private boxSales: BoxSaleState[] = [];
  /** Public generation settings for the players' value estimate (never this game's box itself). */
  private valueModel: BoxValueModel | null = null;
  /** Set once someone called the final auction: the next transition goes to the box auction. */
  private finalCall: FinalCall | null = null;
  /** After a game: players ready for the next one. */
  private ready = new Set<string>();
  private disposeTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    readonly code: string,
    /** The current (or last) game's DB record; a new one for every game played in the room. */
    private gameId: string,
    private readonly onChange: (room: GameRoom) => void,
    /** Called once the room should be dropped from the registry. */
    private readonly onDispose: (room: GameRoom) => void,
  ) {}

  get status(): "lobby" | "in_progress" | "finished" | "abandoned" {
    const t = this.stage.type;
    return t === "lobby" ? "lobby" : t === "finished" ? "finished" : t === "abandoned" ? "abandoned" : "in_progress";
  }

  // -------------------------------------------------------------------------------------------------------
  // Membership
  // -------------------------------------------------------------------------------------------------------

  /** Seats `count` AI opponents (BOTS, in order; capped at MAX_BOTS and the free seats). */
  addBots(count: number) {
    for (const bot of BOTS.slice(0, Math.max(0, Math.min(count, MAX_BOTS)))) {
      if (this.players.size >= MAX_PLAYERS) break;
      this.join(bot.id, bot.name, null);
    }
  }

  /**
   * Adds a socket for a player: a new seat in the lobby, a newcomer between games (starting money, plays from the
   * next game), or a reconnect to an existing seat.
   */
  join(playerId: string, name: string, socketId: string | null) {
    let player = this.players.get(playerId);
    const betweenGames = this.status === "lobby" || this.status === "finished";
    if (!player) {
      if (!betweenGames) throw new GameError("game_started");
      if (this.players.size >= MAX_PLAYERS) throw new GameError("room_full", { max: MAX_PLAYERS });
      db.upsertPlayer(playerId, name);
      const lobby = this.status === "lobby";
      player = {
        id: playerId,
        name,
        gamePlayerId: lobby ? db.addGamePlayer(this.gameId, playerId) : null,
        playing: lobby,
        startBalance: STARTING_BALANCE,
        sockets: new Set(),
        balance: lobby ? 0 : STARTING_BALANCE,
        reserve: 0,
        spentOnClues: 0,
        spentOnBuffs: 0,
        known: [],
        buffs: [],
      };
      this.players.set(playerId, player);
      this.hostId ??= playerId;
    } else if (betweenGames && player.name !== name) {
      player.name = name;
      db.upsertPlayer(playerId, name);
    }
    clearTimeout(player.lobbyRemovalTimer);
    if (socketId !== null) player.sockets.add(socketId);
    this.updateAbandonTimer();
    this.changed();
  }

  /** A socket went away. `explicit` = the player clicked leave (frees a lobby seat right away). */
  leave(playerId: string, socketId: string, explicit: boolean) {
    const player = this.players.get(playerId);
    if (!player) return;
    player.sockets.delete(socketId);
    if (this.status === "lobby" && player.sockets.size === 0) {
      if (explicit) this.removeFromLobby(playerId);
      else player.lobbyRemovalTimer = setTimeout(() => this.removeFromLobby(playerId), LOBBY_GRACE_MS);
    } else if (this.status === "finished" && player.sockets.size === 0) {
      this.ready.delete(playerId);
      if (explicit) {
        // Leaving between games gives up the seat (and the money); the last game's results keep them.
        this.players.delete(playerId);
        if ([...this.players.keys()].every((id) => isBot(id))) return this.dispose();
      }
      // Someone online must be able to start the next game.
      if (this.hostId === playerId) this.hostId = this.firstOnline()?.id ?? [...this.players.keys()].find((id) => !isBot(id)) ?? null;
    }
    this.updateAbandonTimer();
    this.checkEarlyFinish();
    this.changed();
  }

  private removeFromLobby(playerId: string) {
    const player = this.players.get(playerId);
    if (!player || this.status !== "lobby" || player.sockets.size > 0) return;
    this.players.delete(playerId);
    if (player.gamePlayerId) db.removeGamePlayer(player.gamePlayerId);
    if (this.hostId === playerId) this.hostId = [...this.players.keys()].find((id) => !isBot(id)) ?? null;
    if ([...this.players.keys()].every((id) => isBot(id))) {
      this.abandon();
      return;
    }
    this.changed();
  }

  /** Players in the current game. */
  private seated(): RoomPlayer[] {
    return [...this.players.values()].filter((p) => p.playing);
  }

  /** Seated players who are connected: the ones the game waits for. */
  private connected(): RoomPlayer[] {
    return this.seated().filter((p) => p.sockets.size > 0);
  }

  private firstOnline(): RoomPlayer | undefined {
    return [...this.players.values()].find((p) => p.sockets.size > 0);
  }

  /** Can play the next game: connected, with money left. */
  private canPlayNext(p: RoomPlayer): boolean {
    return (p.sockets.size > 0 || isBot(p.id)) && p.balance > 0;
  }

  /** Abandons an in-progress game after a while with nobody connected. */
  private updateAbandonTimer() {
    if (this.abandonTimer) clearTimeout(this.abandonTimer);
    this.abandonTimer = null;
    if (this.status === "in_progress" && this.connected().length === 0) {
      this.abandonTimer = setTimeout(() => this.abandon(), EMPTY_GAME_ABANDON_MS);
    }
  }

  private abandon() {
    this.clearTimer();
    if (this.status === "lobby" || this.status === "in_progress") db.abandonGame(this.gameId);
    this.stage = { type: "abandoned" };
    this.changed();
    this.dispose();
  }

  dispose() {
    this.clearTimer();
    if (this.disposeTimer) clearTimeout(this.disposeTimer);
    if (this.abandonTimer) clearTimeout(this.abandonTimer);
    for (const p of this.players.values()) clearTimeout(p.lobbyRemovalTimer);
    this.onDispose(this);
  }

  // -------------------------------------------------------------------------------------------------------
  // Timers and transitions
  // -------------------------------------------------------------------------------------------------------

  private changed() {
    this.onChange(this);
    this.scheduleBots();
  }

  /** Lets each seated AI opponent that still has to act make its move, after a short, human-like pause. */
  private scheduleBots() {
    if (this.connected().length === 0) return;
    const stage = this.stage;
    if (stage.type !== "personal_purchase" && stage.type !== "shared_reveal" && stage.type !== "auction") return;
    for (const bot of this.seated()) {
      if (!isBot(bot.id) || this.botTimers.has(bot.id) || this.acted(bot)) continue;
      const delay = stage.type === "auction" ? 700 + Math.random() * 1600 : 500 + Math.random() * 600;
      this.botTimers.set(
        bot.id,
        setTimeout(() => {
          this.botTimers.delete(bot.id);
          if (this.stage !== stage || this.connected().length === 0 || !bot.playing) return;
          const offers = stage.type === "personal_purchase" ? stage.offers.get(bot.id) ?? [] : [];
          const kinds = new Map(offers.map((offer) => [offer.clueId, offer.content.kind]));
          try {
            const action = chooseBossAction(this.viewFor(bot.id)!, kinds, botProfile(bot.id)?.boldness);
            switch (action?.type) {
              case "buy": this.buyClue(bot.id, action.clueId); break;
              case "done": this.done(bot.id); break;
              case "sealed": this.sealedBid(bot.id, action.amount); break;
              case "raise": this.raise(bot.id, action.amount); break;
              case "pass": this.pass(bot.id); break;
            }
          } catch (err) {
            console.error(`[game ${this.code} ${bot.id}]`, err);
          }
          // A bot that couldn't act (or chose nothing) tries again on the next change.
        }, delay),
      );
    }
  }

  private clearTimer() {
    for (const t of this.botTimers.values()) clearTimeout(t);
    this.botTimers.clear();
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.endsAt = null;
  }

  private schedule(ms: number, next: () => void) {
    this.clearTimer();
    this.endsAt = Date.now() + ms;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.endsAt = null;
      try {
        next();
      } catch (err) {
        // A bug or DB failure in a transition must not crash the server: end this game instead.
        console.error(`[game ${this.code}]`, err);
        this.abandon();
        return;
      }
      this.changed();
    }, ms);
  }

  private setPhase(phase: GamePhase) {
    db.setPhase(this.gameId, this.round, phase);
  }

  /** Host only: the first game from the lobby, or the next game after one ends (startNext). */
  start(byPlayerId: string) {
    if (this.status === "finished") return this.startNext(byPlayerId);
    if (this.status !== "lobby") throw new GameError("game_started");
    if (byPlayerId !== this.hostId) throw new GameError("host_only_start");
    if (this.players.size < MIN_PLAYERS) throw new GameError("not_enough_players", { min: MIN_PLAYERS });
    const created = this.createBox(this.gameId);
    const seats = [...this.players.values()];
    for (const p of seats) {
      clearTimeout(p.lobbyRemovalTimer);
      p.balance = STARTING_BALANCE;
    }
    this.begin(seats, created);
  }

  /**
   * Another game in the same room. Connected players with money play it, keeping their money; everyone but the
   * host must be ready. Offline and broke players sit it out.
   */
  private startNext(byPlayerId: string) {
    if (byPlayerId !== this.hostId) throw new GameError("host_only_start");
    const host = this.player(byPlayerId);
    if (host.balance <= 0) throw new GameError("out_of_money");
    const next = [...this.players.values()].filter((p) => this.canPlayNext(p));
    const waiting = next.filter((p) => p.id !== this.hostId && !isBot(p.id) && !this.ready.has(p.id)).length;
    if (waiting > 0) throw new GameError("not_all_ready", { count: waiting });
    if (next.length < MIN_PLAYERS) throw new GameError("not_enough_players", { min: MIN_PLAYERS });

    const gameId = db.createGame(this.code);
    let created: ReturnType<typeof createBoxForGame>;
    try {
      created = this.createBox(gameId);
    } catch (err) {
      db.abandonGame(gameId);
      throw err;
    }
    this.gameId = gameId;
    for (const p of this.players.values()) {
      p.playing = false;
      p.gamePlayerId = null;
    }
    for (const p of next) p.gamePlayerId = db.addGamePlayer(gameId, p.id);
    this.begin(next, created);
  }

  private createBox(gameId: string) {
    try {
      return createBoxForGame(gameId);
    } catch (err) {
      // e.g. an empty item catalog (409 from box generation)
      if (err instanceof HttpError) throw new GameError("box_generation_failed", { reason: err.message });
      throw err;
    }
  }

  /** Seats the players (each starts with their current balance) and opens round 1. */
  private begin(seats: RoomPlayer[], { box, clueContext, valueModel }: ReturnType<typeof createBoxForGame>) {
    if (this.disposeTimer) clearTimeout(this.disposeTimer);
    this.disposeTimer = null;
    this.box = box;
    this.valueModel = valueModel;
    // Clue draws are seeded from the box so a game is reproducible from its box seed.
    this.drawer = new GameClueDrawer(getClueDefinitions(), clueContext, createRng((box.seed ^ 0x9e3779b9) >>> 0));
    this.buffRng = createRng((box.seed ^ 0x5bd1e995) >>> 0);
    this.boxParts = [];
    this.boxSales = [];
    this.finalCall = null;
    this.ready.clear();
    for (const p of seats) {
      p.playing = true;
      p.startBalance = p.balance;
      // Section 7.1: only GAME_STAKE_CAP is in play; the rest waits for the end of the game.
      p.reserve = Math.max(0, p.balance - GAME_STAKE_CAP);
      p.spentOnClues = 0;
      p.spentOnBuffs = 0;
      p.known = [];
      p.buffs = [];
    }
    db.startGame(
      this.gameId,
      seats.map((p) => ({ gamePlayerId: p.gamePlayerId!, balance: p.balance })),
    );
    this.startRound(1);
    this.updateAbandonTimer();
    this.changed();
  }

  private startRound(round: number) {
    this.round = round;
    this.enterPersonalPurchase();
  }

  private enterPersonalPurchase() {
    this.setPhase("personal_purchase");
    const offers = new Map<string, Offer[]>();
    for (const p of this.seated()) {
      offers.set(
        p.id,
        this.drawer!.personalOffers(p.id).map((content) => ({
          clueId: db.insertClue(this.gameId, this.round, "personal_purchase", content),
          content,
          bought: false,
        })),
      );
    }
    const buffDefinitions = getBuffDefinitions();
    const buffOffers = new Map<string, BuffOfferState[]>();
    for (const p of this.seated()) {
      buffOffers.set(
        p.id,
        drawBuffOffers(buffDefinitions, BUFF_OFFER_COUNT, this.buffRng!).map((def) => ({
          offerId: crypto.randomUUID(),
          content: buffContent(def),
          bought: false,
        })),
      );
    }
    this.stage = { type: "personal_purchase", offers, buffOffers, done: new Set() };
    this.schedule(GAME_TIMINGS.personalPurchaseMs, () => this.enterSharedReveal());
    this.checkEarlyFinish();
  }

  private enterSharedReveal() {
    if (this.finalCall) return this.enterFinalAuction();
    const [content] = this.drawer!.publicClues("shared_reveal");
    if (!content) return this.enterClueAuction(); // no clue left to reveal
    this.setPhase("shared_reveal");
    const clueId = db.insertClue(this.gameId, this.round, "shared_reveal", content);
    const seats = this.seated();
    db.grantClueToAll(
      clueId,
      seats.map((p) => p.gamePlayerId!),
    );
    for (const p of seats) this.learn(p, clueId, content, "shared", 0);
    this.stage = { type: "shared_reveal", clue: content, done: new Set() };
    this.schedule(GAME_TIMINGS.sharedRevealMs, () => this.enterClueAuction());
    this.checkEarlyFinish();
  }

  private enterClueAuction() {
    if (this.finalCall) return this.enterFinalAuction();
    const [content] = this.drawer!.publicClues("clue_auction");
    if (!content) return this.afterClueAuction(); // no clue left to auction
    this.setPhase("clue_auction");
    const clueId = db.insertClue(this.gameId, this.round, "clue_auction", content);
    const auctionId = db.createAuction(this.gameId, "clue", this.round, clueId);
    this.startAuction("clue", auctionId, { id: clueId, content });
  }

  private afterClueAuction() {
    if (this.round < CLUE_ROUNDS && !this.finalCall) this.startRound(this.round + 1);
    else this.enterFinalAuction();
  }

  /**
   * The final auction: the whole box after a final call, otherwise its two halves one after another, cut
   * horizontally or vertically at random (seeded from the box, like the other draws). Section 7.9.
   */
  private enterFinalAuction() {
    this.setPhase("final_auction");
    const axis = createRng((this.box!.seed ^ 0x27d4eb2f) >>> 0)() < 0.5 ? "horizontal" : "vertical";
    this.boxParts = this.finalCall ? ["whole"] : [...SPLIT_HALVES[axis]];
    this.boxSales = [];
    this.startBoxAuction(this.boxParts[0]);
  }

  private startBoxAuction(part: BoxPart) {
    this.startAuction("box", db.createAuction(this.gameId, "box", null, null, part), null, part);
  }

  private startAuction(kind: "clue" | "box", auctionId: string, clue: AuctionState["clue"], part: BoxPart | null = null) {
    this.stage = {
      type: "auction",
      kind,
      auctionId,
      clue,
      part,
      step: "sealed",
      sealed: new Map(),
      price: 0,
      leaderId: null,
      passed: new Set(),
      liveBids: new Map(),
      history: [],
      liveStartedAt: 0,
      result: null,
    };
    this.schedule(kind === "clue" ? GAME_TIMINGS.clueSealedBidMs : GAME_TIMINGS.boxSealedBidMs, () => this.revealBids());
    this.checkEarlyFinish();
  }

  private revealBids() {
    const a = this.auction();
    db.insertBids(
      a.auctionId,
      [...a.sealed].map(([playerId, b]) => ({ gamePlayerId: this.players.get(playerId)!.gamePlayerId!, amount: b.amount })),
    );
    a.step = "reveal";
    this.schedule(GAME_TIMINGS.bidRevealMs, () => this.startLive());
  }

  private startLive() {
    const a = this.auction();
    // The live auction opens at the highest sealed bid; ties go to whoever bid first.
    let best: { playerId: string; amount: number; at: number } | null = null;
    for (const [playerId, b] of a.sealed) {
      if (b.amount > 0 && (!best || b.amount > best.amount || (b.amount === best.amount && b.at < best.at))) {
        best = { playerId, ...b };
      }
    }
    a.step = "live";
    // In a clue auction, passing the sealed step (bidding 0) is final: those players sit out the live step.
    if (a.kind === "clue") {
      for (const [playerId, b] of a.sealed) if (b.amount === 0) a.passed.add(playerId);
    }
    a.price = best?.amount ?? 0;
    a.leaderId = best?.playerId ?? null;
    a.liveStartedAt = Date.now();
    if (best) a.history.push({ type: "open", playerId: best.playerId, amount: best.amount, at: 0 });
    this.scheduleLiveCountdown();
    this.checkEarlyFinish();
  }

  private scheduleLiveCountdown() {
    const a = this.auction();
    this.schedule(a.kind === "clue" ? GAME_TIMINGS.clueLiveCountdownMs : GAME_TIMINGS.boxLiveCountdownMs, () =>
      this.finishAuction(),
    );
  }

  private finishAuction() {
    const a = this.auction();
    const winner = a.leaderId ? this.players.get(a.leaderId)! : null;
    // A box part's winner pays now, price and fee, but gets its value (and any loss is shared) only at the reveal.
    const fee = winner ? boxFee(a.price, this.feeBp(a)) : 0;
    db.settleAuction({
      auctionId: a.auctionId,
      type: a.kind,
      clueId: a.clue?.id ?? null,
      winner: winner ? { gamePlayerId: winner.gamePlayerId!, amount: a.price, fee } : null,
    });
    if (winner) {
      winner.balance -= a.price + fee;
      if (a.kind === "clue" && a.clue) {
        winner.spentOnClues += a.price;
        this.learn(winner, a.clue.id, a.clue.content, "auction", a.price);
      }
    }
    a.step = "result";
    a.result = { winnerId: winner?.id ?? null, amount: winner ? a.price : 0 };
    if (a.kind === "box") this.boxSales.push({ part: a.part!, auctionId: a.auctionId, ...a.result, fee });
    // A won clue stays on screen a little longer so its winner can read the answer.
    const resultMs = GAME_TIMINGS.auctionResultMs + (a.kind === "clue" && winner ? GAME_TIMINGS.clueReadMs : 0);
    const nextPart = a.kind === "box" ? this.boxParts[this.boxSales.length] : undefined;
    this.schedule(resultMs, () =>
      a.kind === "clue" ? this.afterClueAuction() : nextPart ? this.startBoxAuction(nextPart) : this.finishGame(),
    );
  }

  private finishGame() {
    this.clearTimer();
    // The final call's penalty is only charged now, so the caller's balance never hints at the box's value.
    let finalCall: (FinalCall & { amount: number }) | null = null;
    if (this.finalCall) {
      const caller = this.players.get(this.finalCall.playerId)!;
      const amount = finalCallPenalty(this.box!.totalValue, this.finalCall.penaltyBp);
      if (amount > 0) db.applyMoney(caller.gamePlayerId!, -amount, "final_call_penalty");
      caller.balance -= amount;
      finalCall = { ...this.finalCall, amount };
    }
    const boxSales = this.settleBoxSales();
    const buffs = this.settleBuffs(boxSales);
    db.finishGame(this.gameId);
    // The money set aside for this game is free again.
    for (const p of this.seated()) p.reserve = 0;
    const standings = this.seated()
      .map((p) => ({
        playerId: p.id,
        name: p.name,
        balance: p.balance,
        startBalance: p.startBalance,
        spentOnClues: p.spentOnClues,
        spentOnBuffs: p.spentOnBuffs,
        clueCount: p.known.length,
      }))
      .sort((a, b) => b.balance - a.balance);
    this.stage = {
      type: "finished",
      boxSales,
      finalCall,
      standings,
      buffs,
    };
    this.ready.clear();
    this.updateAbandonTimer();
    // Dropped if nobody starts another game for a while.
    this.disposeTimer = setTimeout(() => this.dispose(), FINISHED_ROOM_TTL_MS);
  }

  /**
   * The reveal pays every sold box part: its value (without buffs) to its winner, and when the winner paid more
   * than that, BOX_LOSS_SHARE_BP of the loss split among the other players (section 7.4), part by part.
   */
  private settleBoxSales(): BoxSale[] {
    const box = this.box!;
    return this.boxSales.map((sale) => {
      const value = partValue(box.items, box.cashValue, sale.part, box).total;
      const winner = sale.winnerId ? this.players.get(sale.winnerId) : undefined;
      if (!winner) return { part: sale.part, winnerId: null, amount: 0, value, lossShare: null, buffBonus: 0, fee: 0 };
      const others = this.seated().filter((p) => p !== winner);
      const loss = sale.amount - value;
      const shareEach =
        loss > 0 && others.length > 0 ? Math.floor((loss * BOX_LOSS_SHARE_BP) / 10_000 / others.length) : 0;
      db.settleBoxSale({
        auctionId: sale.auctionId,
        winnerGamePlayerId: winner.gamePlayerId!,
        value,
        lossShares: shareEach > 0 ? others.map((p) => ({ gamePlayerId: p.gamePlayerId!, amount: shareEach })) : [],
      });
      winner.balance += value;
      if (shareEach > 0) for (const p of others) p.balance += shareEach;
      return {
        part: sale.part,
        winnerId: winner.id,
        amount: sale.amount,
        value,
        lossShare: shareEach > 0 ? { each: shareEach, total: shareEach * others.length } : null,
        buffBonus: 0,
        fee: sale.fee,
      };
    });
  }

  /**
   * The reveal: each part winner's buffs change the opened box, in the order bought (section 7.8), picking only
   * items in the parts that player won. Winners go in sale order, so on an item cut between two winners both
   * winners' buffs apply, the second half's winner's last (section 7.9). Then every sold part is valued again:
   * each change pays its part's winner what it added to that part's value (cut items by the cut formula), which
   * goes into `sales[].buffBonus`. The parts' own values (loss share, final call penalty) don't change. Every
   * buff bought in the game is revealed; buffs of players who won nothing did nothing.
   */
  private settleBuffs(sales: BoxSale[]): RevealedBuff[] {
    const box = this.box!;
    const sold = sales.filter((s): s is BoxSale & { winnerId: string } => s.winnerId !== null);
    const winners = [...new Set(sold.map((s) => s.winnerId))].map((id) => this.players.get(id)!);
    const results = new Map<string, RevealedBuff["result"]>();
    const settled: { buffPurchaseId: string; result: NonNullable<RevealedBuff["result"]> }[] = [];
    const payouts: { gamePlayerId: string; buffPurchaseId: string; amount: number }[] = [];
    let items = box.items;
    for (const winner of winners) {
      if (winner.buffs.length === 0) continue;
      const parts = sold.filter((s) => s.winnerId === winner.id).map((s) => s.part);
      const applied = applyBuffs(box, winner.buffs.map((b) => b.content), this.valueModel!.valueRanges, this.buffRng!, {
        items,
        eligible: (item) => parts.some((part) => itemInPart(item, part, box)),
      });
      items = applied.items;
      winner.buffs.forEach((b, i) => {
        const effects = applied.results[i].effects;
        let bonus = 0;
        for (const sale of sold) {
          const gain = effects.reduce((sum, e) => {
            const item = box.items[e.itemIndex];
            return sum + itemShare(item, e.after.value, sale.part, box) - itemShare(item, e.before.value, sale.part, box);
          }, 0);
          if (gain <= 0) continue;
          const owner = this.players.get(sale.winnerId)!;
          owner.balance += gain;
          sale.buffBonus += gain;
          bonus += gain;
          payouts.push({ gamePlayerId: owner.gamePlayerId!, buffPurchaseId: b.buffId, amount: gain });
        }
        const result = { effects, bonus };
        results.set(b.buffId, result);
        settled.push({ buffPurchaseId: b.buffId, result });
      });
    }
    if (settled.length > 0) db.settleBuffs(settled, payouts);
    // Applied buffs first, in the order they were applied (the reveal replays them in list order), then the rest.
    const order = new Map(settled.map((x, i) => [x.buffPurchaseId, i]));
    const rank = (buffId: string) => order.get(buffId) ?? settled.length;
    return this.seated()
      .flatMap((p) =>
        p.buffs.map((b) => ({
          buffId: b.buffId,
          playerId: p.id,
          round: b.round,
          title: b.content.title,
          pricePaid: b.content.price,
          result: results.get(b.buffId) ?? null,
        })),
      )
      .sort((a, b) => rank(a.buffId) - rank(b.buffId));
  }

  /**
   * Ends the current step early once nobody needs to act: everyone connected has finished the phase or
   * submitted a sealed bid, or in a live auction nobody but the leader can still raise. Needs at least one
   * connected player, so an empty room just runs on its timers until it is abandoned.
   */
  private checkEarlyFinish() {
    const online = this.connected();
    if (online.length === 0) return;
    online.push(...this.seated().filter((p) => isBot(p.id)));
    const s = this.stage;
    if (s.type === "personal_purchase" && !s.closing && online.every((p) => s.done.has(p.id))) {
      // Pause so players can read what they just bought, unless the phase ends sooner anyway.
      s.closing = true;
      if (this.endsAt === null || this.endsAt - Date.now() > GAME_TIMINGS.clueReadMs) {
        this.schedule(GAME_TIMINGS.clueReadMs, () => this.enterSharedReveal());
      }
    } else if (s.type === "shared_reveal" && online.every((p) => s.done.has(p.id))) {
      this.clearTimer();
      this.enterClueAuction();
    } else if (s.type === "auction" && s.step === "sealed" && online.every((p) => s.sealed.has(p.id))) {
      this.clearTimer();
      this.revealBids();
    } else if (s.type === "auction" && s.step === "live" && online.every((p) => !this.canRaise(s, p))) {
      this.clearTimer();
      this.finishAuction();
    }
  }

  // -------------------------------------------------------------------------------------------------------
  // Player actions
  // -------------------------------------------------------------------------------------------------------

  private player(playerId: string): RoomPlayer {
    const p = this.players.get(playerId);
    if (!p) throw new GameError("not_in_game");
    return p;
  }

  /** A player of the current game: those sitting it out can't act in it. */
  private seatedPlayer(playerId: string): RoomPlayer {
    const p = this.player(playerId);
    if (!p.playing) throw new GameError("not_playing");
    return p;
  }

  /** Between games: ready (or not) for the next one. */
  setReady(playerId: string, ready: boolean) {
    const p = this.player(playerId);
    if (this.status !== "finished") throw new GameError("not_finished");
    if (ready && p.balance <= 0) throw new GameError("out_of_money");
    if (ready) this.ready.add(playerId);
    else this.ready.delete(playerId);
    this.changed();
  }

  private auction(): AuctionState {
    if (this.stage.type !== "auction") throw new GameError("no_auction");
    return this.stage;
  }

  private learn(p: RoomPlayer, clueId: string, content: ClueContent, source: ClueSource, pricePaid: number) {
    p.known.push({
      clueId,
      round: this.round,
      source,
      title: content.title,
      text: content.text,
      pricePaid,
      kind: content.kind,
      variant: content.variant ?? "default",
      values: content.values,
      marks: content.marks ?? [],
    });
  }

  buyClue(playerId: string, clueId: string) {
    const p = this.seatedPlayer(playerId);
    const s = this.stage;
    if (s.type !== "personal_purchase") throw new GameError("not_purchase_phase");
    const offer = s.offers.get(playerId)?.find((o) => o.clueId === clueId);
    if (!offer) throw new GameError("clue_not_offered");
    if (offer.bought) throw new GameError("clue_already_bought");
    const bought = this.purchasesThisRound(s, playerId);
    if (bought >= PERSONAL_PURCHASE_LIMIT) {
      throw new GameError("purchase_limit", { limit: PERSONAL_PURCHASE_LIMIT });
    }
    if (this.spendable(p) < offer.content.price) throw new GameError("cannot_afford_clue");
    db.purchaseClue(clueId, p.gamePlayerId!, offer.content.price);
    offer.bought = true;
    p.balance -= offer.content.price;
    p.spentOnClues += offer.content.price;
    this.learn(p, clueId, offer.content, "purchase", offer.content.price);
    // Nothing more to buy this round: the player is done with the phase.
    if (bought + 1 >= PERSONAL_PURCHASE_LIMIT) {
      s.done.add(playerId);
      this.checkEarlyFinish();
    }
    this.changed();
  }

  /** Clues and buffs bought this phase: they share PERSONAL_PURCHASE_LIMIT. */
  private purchasesThisRound(s: Extract<Stage, { type: "personal_purchase" }>, playerId: string): number {
    const clues = s.offers.get(playerId)?.filter((o) => o.bought).length ?? 0;
    const buffs = s.buffOffers.get(playerId)?.filter((o) => o.bought).length ?? 0;
    return clues + buffs;
  }

  /** Personal purchase: buy a buff instead of a clue (section 7.8). It only matters if this player wins the box. */
  buyBuff(playerId: string, offerId: string) {
    const p = this.seatedPlayer(playerId);
    const s = this.stage;
    if (s.type !== "personal_purchase") throw new GameError("not_purchase_phase");
    const offer = s.buffOffers.get(playerId)?.find((o) => o.offerId === offerId);
    if (!offer) throw new GameError("buff_not_offered");
    if (offer.bought) throw new GameError("buff_already_bought");
    const bought = this.purchasesThisRound(s, playerId);
    if (bought >= PERSONAL_PURCHASE_LIMIT) {
      throw new GameError("purchase_limit", { limit: PERSONAL_PURCHASE_LIMIT });
    }
    if (this.spendable(p) < offer.content.price) throw new GameError("cannot_afford_buff");
    const buffId = db.purchaseBuff(p.gamePlayerId!, this.round, offer.content);
    offer.bought = true;
    p.balance -= offer.content.price;
    p.spentOnBuffs += offer.content.price;
    p.buffs.push({ buffId, round: this.round, content: offer.content });
    if (bought + 1 >= PERSONAL_PURCHASE_LIMIT) {
      s.done.add(playerId);
      this.checkEarlyFinish();
    }
    this.changed();
  }

  done(playerId: string) {
    this.seatedPlayer(playerId);
    const s = this.stage;
    if (s.type !== "personal_purchase" && s.type !== "shared_reveal") throw new GameError("nothing_to_finish");
    s.done.add(playerId);
    this.checkEarlyFinish();
    this.changed();
  }

  /** The clue phase in progress, or null outside the clue rounds. */
  private cluePhase(): CluePhase | null {
    const s = this.stage;
    if (s.type === "personal_purchase" || s.type === "shared_reveal") return s.type;
    if (s.type === "auction" && s.kind === "clue") return "clue_auction";
    return null;
  }

  /** "Tranh đấu giá": the final box auction follows the phase in progress. The penalty is charged at the reveal. */
  callFinal(playerId: string) {
    this.seatedPlayer(playerId);
    if (this.finalCall) throw new GameError("final_already_called");
    const penaltyBp = FINAL_CALL_PENALTY_BP[this.round];
    if (penaltyBp === undefined || !canCallFinal(this.round, this.cluePhase())) {
      throw new GameError("final_call_unavailable", { firstRound: FINAL_CALL_FIRST_ROUND });
    }
    this.finalCall = { playerId, round: this.round, penaltyBp };
    this.changed();
  }

  sealedBid(playerId: string, amount: number) {
    const p = this.seatedPlayer(playerId);
    const a = this.auction();
    if (a.step !== "sealed") throw new GameError("sealed_over");
    if (!Number.isInteger(amount) || amount < 0) throw new GameError("invalid_sealed_bid");
    if (amount > this.maxBid(a, p)) throw new GameError("bid_over_balance");
    a.sealed.set(playerId, { amount, at: Date.now() });
    this.checkEarlyFinish();
    this.changed();
  }

  /** Money the player can still spend this game: their balance less the reserve set aside (section 7.1). */
  private spendable(p: RoomPlayer): number {
    return Math.max(0, p.balance - p.reserve);
  }

  /** The bank's fee on this auction's winning bid: box auctions only (section 7.4). */
  private feeBp(a: AuctionState): number {
    return a.kind === "box" ? BOX_FEE_BP[a.part!] : 0;
  }

  /** The highest bid the player can make here: price plus fee must fit in their spendable money. */
  private maxBid(a: AuctionState, p: RoomPlayer): number {
    return maxBidWithFee(this.spendable(p), this.feeBp(a));
  }

  private minNextBid(a: AuctionState): number {
    return a.leaderId ? a.price + MIN_RAISE[a.kind] : MIN_RAISE[a.kind];
  }

  /** Live bids the player has left in this auction. */
  private bidsLeft(a: AuctionState, playerId: string): number {
    return Math.max(0, LIVE_BID_LIMIT[a.kind] - (a.liveBids.get(playerId) ?? 0));
  }

  private canRaise(a: AuctionState, p: RoomPlayer): boolean {
    return (
      a.leaderId !== p.id &&
      !a.passed.has(p.id) &&
      this.maxBid(a, p) >= this.minNextBid(a) &&
      this.bidsLeft(a, p.id) !== 0
    );
  }

  raise(playerId: string, amount: number) {
    const p = this.seatedPlayer(playerId);
    const a = this.auction();
    if (a.step !== "live") throw new GameError("live_not_running");
    if (a.leaderId === playerId) throw new GameError("already_leader");
    if (a.passed.has(playerId)) throw new GameError("dropped_out");
    if (this.bidsLeft(a, playerId) === 0) throw new GameError("no_bids_left", { limit: LIVE_BID_LIMIT[a.kind] });
    const min = this.minNextBid(a);
    if (!Number.isInteger(amount) || amount < min) throw new GameError("bid_too_low", { min });
    if (amount > this.maxBid(a, p)) throw new GameError("bid_over_balance");
    a.price = amount;
    a.leaderId = playerId;
    a.liveBids.set(playerId, (a.liveBids.get(playerId) ?? 0) + 1);
    a.history.push({ type: "raise", playerId, amount, at: Date.now() - a.liveStartedAt });
    db.insertBids(a.auctionId, [{ gamePlayerId: p.gamePlayerId!, amount }]);
    this.scheduleLiveCountdown();
    this.checkEarlyFinish();
    this.changed();
  }

  pass(playerId: string) {
    this.seatedPlayer(playerId);
    const a = this.auction();
    if (a.step !== "live") throw new GameError("live_not_running");
    if (a.leaderId === playerId) throw new GameError("leader_cannot_drop");
    if (a.passed.has(playerId)) return;
    a.passed.add(playerId);
    a.history.push({ type: "pass", playerId, amount: a.price, at: Date.now() - a.liveStartedAt });
    this.checkEarlyFinish();
    this.changed();
  }

  // -------------------------------------------------------------------------------------------------------
  // Views
  // -------------------------------------------------------------------------------------------------------

  private acted(p: RoomPlayer): boolean {
    const s = this.stage;
    switch (s.type) {
      case "personal_purchase":
      case "shared_reveal":
        return s.done.has(p.id);
      case "auction":
        if (s.step === "sealed") return s.sealed.has(p.id);
        if (s.step === "live") return !this.canRaise(s, p);
        return true;
      default:
        return false;
    }
  }

  private stageView(viewer: RoomPlayer): StageView {
    const s = this.stage;
    switch (s.type) {
      case "lobby":
      case "abandoned":
        return { type: s.type };
      case "personal_purchase":
        return {
          type: "personal_purchase",
          round: this.round,
          offers: (s.offers.get(viewer.id) ?? []).map((o) => ({
            clueId: o.clueId,
            title: o.content.title,
            price: o.content.price,
            bought: o.bought,
          })),
          buffOffers: (s.buffOffers.get(viewer.id) ?? []).map((o) => ({
            buffId: o.offerId,
            title: o.content.title,
            price: o.content.price,
            bought: o.bought,
          })),
        };
      case "shared_reveal":
        return { type: "shared_reveal", round: this.round, clue: { title: s.clue.title, text: s.clue.text } };
      case "auction":
        return {
          type: "auction",
          lot:
            s.kind === "clue"
              ? { kind: "clue", round: this.round, title: s.clue!.content.title }
              : {
                  kind: "box",
                  part: s.part!,
                  parts: this.boxParts,
                  earlier: this.boxSales
                    .filter((sale) => sale.auctionId !== s.auctionId)
                    .map(({ part, winnerId, amount }) => ({ part, winnerId, amount })),
                  feeBp: this.feeBp(s),
                },
          step: s.step,
          mySealedBid: s.sealed.get(viewer.id)?.amount ?? null,
          sealedBids:
            s.step === "sealed"
              ? null
              : this.seated().map((p) => ({ playerId: p.id, amount: s.sealed.get(p.id)?.amount ?? 0 })),
          price: s.price,
          leaderId: s.leaderId,
          minNextBid: this.minNextBid(s),
          maxBid: this.maxBid(s, viewer),
          passedIds: [...s.passed],
          bidLimit: LIVE_BID_LIMIT[s.kind],
          bidsLeft: Object.fromEntries(this.seated().map((p) => [p.id, this.bidsLeft(s, p.id)])),
          history: s.history,
          result: s.result,
        };
      case "finished": {
        const { standings } = s;
        const top = standings[0]?.balance;
        return {
          type: "finished",
          box: this.box!,
          boxSales: s.boxSales,
          standings,
          winnerIds: standings.filter((x) => x.balance === top).map((x) => x.playerId),
          finalCall: s.finalCall,
          buffs: s.buffs,
        };
      }
    }
  }

  /** The game as one player sees it. */
  viewFor(playerId: string): GameView | null {
    const viewer = this.players.get(playerId);
    if (!viewer) return null;
    return {
      code: this.code,
      you: {
        id: viewer.id,
        balance: viewer.balance,
        startBalance: viewer.startBalance,
        reserve: viewer.reserve,
        playing: viewer.playing,
      },
      hostId: this.hostId,
      players: [...this.players.values()].map((p) => ({
        id: p.id,
        name: p.name,
        isHost: p.id === this.hostId,
        connected: p.sockets.size > 0 || isBot(p.id),
        clueCount: p.known.length,
        acted: this.acted(p),
        playing: p.playing,
        ready: this.ready.has(p.id) || isBot(p.id),
        // Only after a game: whether someone is out of money is public once the results are shown.
        canPlayNext: this.status === "finished" && this.canPlayNext(p),
      })),
      round: this.round,
      stage: this.stageView(viewer),
      remainingMs: this.endsAt === null ? null : Math.max(0, this.endsAt - Date.now()),
      knownClues: viewer.known,
      myBuffs: viewer.buffs.map((b) => ({
        buffId: b.buffId,
        round: b.round,
        title: b.content.title,
        pricePaid: b.content.price,
      })),
      finalCall: this.finalCall,
      valueModel: this.valueModel,
    };
  }
}
