// One game room: the authoritative, in-memory state machine for a game, with its timers.
//
// Flow: lobby → for rounds 1–4: personal purchase → shared reveal → clue auction → final box auction → finished.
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
import type { GeneratedBox } from "@/shared/boxes";
import type { ClueContent } from "@/shared/clues";
import {
  BOX_LOSS_SHARE_BP,
  CLUE_ROUNDS,
  GAME_TIMINGS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  MIN_RAISE,
  PERSONAL_CLUE_PURCHASE_LIMIT,
  STARTING_BALANCE,
  type GamePhase,
} from "@/shared/game-constants";
import type { AuctionStep, BoxResult, BoxValueModel, ClueSource, GameView, KnownClue, StageView } from "@/shared/game";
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
  gamePlayerId: string;
  /** Connected socket ids (a player may have several tabs open). */
  sockets: Set<string>;
  balance: number;
  spentOnClues: number;
  known: KnownClue[];
  lobbyRemovalTimer?: ReturnType<typeof setTimeout>;
}

interface Offer {
  clueId: string;
  content: ClueContent;
  bought: boolean;
}

interface AuctionState {
  type: "auction";
  kind: "clue" | "box";
  auctionId: string;
  /** The clue being sold (clue auctions). */
  clue: { id: string; content: ClueContent } | null;
  step: AuctionStep;
  /** Sealed bids by player id; `at` breaks ties (earliest wins). */
  sealed: Map<string, { amount: number; at: number }>;
  price: number;
  leaderId: string | null;
  passed: Set<string>;
  result: { winnerId: string | null; amount: number } | null;
}

type Stage =
  | { type: "lobby" }
  | { type: "personal_purchase"; offers: Map<string, Offer[]>; done: Set<string> }
  | { type: "shared_reveal"; clue: ClueContent; done: Set<string> }
  | AuctionState
  | { type: "finished"; boxResult: BoxResult }
  | { type: "abandoned" };

export class GameRoom {
  readonly players = new Map<string, RoomPlayer>();
  hostId: string | null = null;
  private round = 0;
  private stage: Stage = { type: "lobby" };
  private timer: ReturnType<typeof setTimeout> | null = null;
  private endsAt: number | null = null;
  private abandonTimer: ReturnType<typeof setTimeout> | null = null;
  private box: GeneratedBox | null = null;
  private drawer: GameClueDrawer | null = null;
  private boxResult: BoxResult | null = null;
  /** Public generation settings for the players' value estimate (never this game's box itself). */
  private valueModel: BoxValueModel | null = null;

  constructor(
    readonly code: string,
    private readonly gameId: string,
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

  /** Adds a socket for a player: a new seat in the lobby, or a reconnect to an existing seat. */
  join(playerId: string, name: string, socketId: string) {
    let player = this.players.get(playerId);
    if (!player) {
      if (this.status !== "lobby") throw new GameError("game_started");
      if (this.players.size >= MAX_PLAYERS) throw new GameError("room_full", { max: MAX_PLAYERS });
      db.upsertPlayer(playerId, name);
      player = {
        id: playerId,
        name,
        gamePlayerId: db.addGamePlayer(this.gameId, playerId),
        sockets: new Set(),
        balance: 0,
        spentOnClues: 0,
        known: [],
      };
      this.players.set(playerId, player);
      this.hostId ??= playerId;
    } else if (this.status === "lobby" && player.name !== name) {
      player.name = name;
      db.upsertPlayer(playerId, name);
    }
    clearTimeout(player.lobbyRemovalTimer);
    player.sockets.add(socketId);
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
    }
    this.updateAbandonTimer();
    this.checkEarlyFinish();
    this.changed();
  }

  private removeFromLobby(playerId: string) {
    const player = this.players.get(playerId);
    if (!player || this.status !== "lobby" || player.sockets.size > 0) return;
    this.players.delete(playerId);
    db.removeGamePlayer(player.gamePlayerId);
    if (this.hostId === playerId) this.hostId = this.players.keys().next().value ?? null;
    if (this.players.size === 0) {
      this.abandon();
      return;
    }
    this.changed();
  }

  private connected(): RoomPlayer[] {
    return [...this.players.values()].filter((p) => p.sockets.size > 0);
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
    if (this.abandonTimer) clearTimeout(this.abandonTimer);
    for (const p of this.players.values()) clearTimeout(p.lobbyRemovalTimer);
    this.onDispose(this);
  }

  // -------------------------------------------------------------------------------------------------------
  // Timers and transitions
  // -------------------------------------------------------------------------------------------------------

  private changed() {
    this.onChange(this);
  }

  private clearTimer() {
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

  start(byPlayerId: string) {
    if (this.status !== "lobby") throw new GameError("game_started");
    if (byPlayerId !== this.hostId) throw new GameError("host_only_start");
    if (this.players.size < MIN_PLAYERS) throw new GameError("not_enough_players", { min: MIN_PLAYERS });

    let created: ReturnType<typeof createBoxForGame>;
    try {
      created = createBoxForGame(this.gameId);
    } catch (err) {
      // e.g. an empty item catalog (409 from box generation)
      if (err instanceof HttpError) throw new GameError("box_generation_failed", { reason: err.message });
      throw err;
    }
    const { box, clueContext, valueModel } = created;
    this.box = box;
    this.valueModel = valueModel;
    // Clue draws are seeded from the box so a game is reproducible from its box seed.
    this.drawer = new GameClueDrawer(getClueDefinitions(), clueContext, createRng((box.seed ^ 0x9e3779b9) >>> 0));
    const seats = [...this.players.values()];
    db.startGame(
      this.gameId,
      seats.map((p) => p.gamePlayerId),
      STARTING_BALANCE,
    );
    for (const p of seats) {
      clearTimeout(p.lobbyRemovalTimer);
      p.balance = STARTING_BALANCE;
    }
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
    for (const p of this.players.values()) {
      offers.set(
        p.id,
        this.drawer!.personalOffers(p.id).map((content) => ({
          clueId: db.insertClue(this.gameId, this.round, "personal_purchase", content),
          content,
          bought: false,
        })),
      );
    }
    this.stage = { type: "personal_purchase", offers, done: new Set() };
    this.schedule(GAME_TIMINGS.personalPurchaseMs, () => this.enterSharedReveal());
    this.checkEarlyFinish();
  }

  private enterSharedReveal() {
    const [content] = this.drawer!.publicClues("shared_reveal");
    if (!content) return this.enterClueAuction(); // no clue left to reveal
    this.setPhase("shared_reveal");
    const clueId = db.insertClue(this.gameId, this.round, "shared_reveal", content);
    const seats = [...this.players.values()];
    db.grantClueToAll(
      clueId,
      seats.map((p) => p.gamePlayerId),
    );
    for (const p of seats) this.learn(p, clueId, content, "shared", 0);
    this.stage = { type: "shared_reveal", clue: content, done: new Set() };
    this.schedule(GAME_TIMINGS.sharedRevealMs, () => this.enterClueAuction());
    this.checkEarlyFinish();
  }

  private enterClueAuction() {
    const [content] = this.drawer!.publicClues("clue_auction");
    if (!content) return this.afterClueAuction(); // no clue left to auction
    this.setPhase("clue_auction");
    const clueId = db.insertClue(this.gameId, this.round, "clue_auction", content);
    const auctionId = db.createAuction(this.gameId, "clue", this.round, clueId);
    this.startAuction("clue", auctionId, { id: clueId, content });
  }

  private afterClueAuction() {
    if (this.round < CLUE_ROUNDS) this.startRound(this.round + 1);
    else this.enterFinalAuction();
  }

  private enterFinalAuction() {
    this.setPhase("final_auction");
    this.startAuction("box", db.createAuction(this.gameId, "box", null, null), null);
  }

  private startAuction(kind: "clue" | "box", auctionId: string, clue: AuctionState["clue"]) {
    this.stage = {
      type: "auction",
      kind,
      auctionId,
      clue,
      step: "sealed",
      sealed: new Map(),
      price: 0,
      leaderId: null,
      passed: new Set(),
      result: null,
    };
    this.schedule(kind === "clue" ? GAME_TIMINGS.clueSealedBidMs : GAME_TIMINGS.boxSealedBidMs, () => this.revealBids());
    this.checkEarlyFinish();
  }

  private revealBids() {
    const a = this.auction();
    db.insertBids(
      a.auctionId,
      [...a.sealed].map(([playerId, b]) => ({ gamePlayerId: this.players.get(playerId)!.gamePlayerId, amount: b.amount })),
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
    a.price = best?.amount ?? 0;
    a.leaderId = best?.playerId ?? null;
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
    // Box sold at a loss: part of the loss goes to the other players (section 7.4 of the concept doc).
    const others = winner ? [...this.players.values()].filter((p) => p !== winner) : [];
    const loss = winner && a.kind === "box" ? a.price - this.box!.totalValue : 0;
    const shareEach = loss > 0 && others.length > 0 ? Math.floor((loss * BOX_LOSS_SHARE_BP) / 10_000 / others.length) : 0;
    db.settleAuction({
      auctionId: a.auctionId,
      type: a.kind,
      clueId: a.clue?.id ?? null,
      winner: winner ? { gamePlayerId: winner.gamePlayerId, amount: a.price } : null,
      boxValue: this.box?.totalValue,
      lossShares: shareEach > 0 ? others.map((p) => ({ gamePlayerId: p.gamePlayerId, amount: shareEach })) : [],
    });
    if (shareEach > 0) for (const p of others) p.balance += shareEach;
    if (winner) {
      winner.balance -= a.price;
      if (a.kind === "clue" && a.clue) {
        winner.spentOnClues += a.price;
        this.learn(winner, a.clue.id, a.clue.content, "auction", a.price);
      } else {
        winner.balance += this.box!.totalValue;
      }
    }
    a.step = "result";
    a.result = { winnerId: winner?.id ?? null, amount: winner ? a.price : 0 };
    if (a.kind === "box") {
      this.boxResult = {
        ...a.result,
        lossShare: shareEach > 0 ? { each: shareEach, total: shareEach * others.length } : null,
      };
    }
    this.schedule(GAME_TIMINGS.auctionResultMs, () =>
      a.kind === "clue" ? this.afterClueAuction() : this.finishGame(),
    );
  }

  private finishGame() {
    this.clearTimer();
    db.finishGame(this.gameId);
    this.stage = { type: "finished", boxResult: this.boxResult ?? { winnerId: null, amount: 0, lossShare: null } };
    this.updateAbandonTimer();
    setTimeout(() => this.dispose(), FINISHED_ROOM_TTL_MS);
  }

  /**
   * Ends the current step early once nobody needs to act: everyone connected has finished the phase or
   * submitted a sealed bid, or in a live auction nobody but the leader can still raise. Needs at least one
   * connected player, so an empty room just runs on its timers until it is abandoned.
   */
  private checkEarlyFinish() {
    const online = this.connected();
    if (online.length === 0) return;
    const s = this.stage;
    if (s.type === "personal_purchase" && online.every((p) => s.done.has(p.id))) {
      this.clearTimer();
      this.enterSharedReveal();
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
    const p = this.player(playerId);
    const s = this.stage;
    if (s.type !== "personal_purchase") throw new GameError("not_purchase_phase");
    const offer = s.offers.get(playerId)?.find((o) => o.clueId === clueId);
    if (!offer) throw new GameError("clue_not_offered");
    if (offer.bought) throw new GameError("clue_already_bought");
    const bought = s.offers.get(playerId)!.filter((o) => o.bought).length;
    if (bought >= PERSONAL_CLUE_PURCHASE_LIMIT) {
      throw new GameError("purchase_limit", { limit: PERSONAL_CLUE_PURCHASE_LIMIT });
    }
    if (p.balance < offer.content.price) throw new GameError("cannot_afford_clue");
    db.purchaseClue(clueId, p.gamePlayerId, offer.content.price);
    offer.bought = true;
    p.balance -= offer.content.price;
    p.spentOnClues += offer.content.price;
    this.learn(p, clueId, offer.content, "purchase", offer.content.price);
    // Nothing more to buy this round: the player is done with the phase.
    if (bought + 1 >= PERSONAL_CLUE_PURCHASE_LIMIT) {
      s.done.add(playerId);
      this.checkEarlyFinish();
    }
    this.changed();
  }

  done(playerId: string) {
    this.player(playerId);
    const s = this.stage;
    if (s.type !== "personal_purchase" && s.type !== "shared_reveal") throw new GameError("nothing_to_finish");
    s.done.add(playerId);
    this.checkEarlyFinish();
    this.changed();
  }

  sealedBid(playerId: string, amount: number) {
    const p = this.player(playerId);
    const a = this.auction();
    if (a.step !== "sealed") throw new GameError("sealed_over");
    if (!Number.isInteger(amount) || amount < 0) throw new GameError("invalid_sealed_bid");
    if (amount > p.balance) throw new GameError("bid_over_balance");
    a.sealed.set(playerId, { amount, at: Date.now() });
    this.checkEarlyFinish();
    this.changed();
  }

  private minNextBid(a: AuctionState): number {
    return a.leaderId ? a.price + MIN_RAISE[a.kind] : MIN_RAISE[a.kind];
  }

  private canRaise(a: AuctionState, p: RoomPlayer): boolean {
    return a.leaderId !== p.id && !a.passed.has(p.id) && p.balance >= this.minNextBid(a);
  }

  raise(playerId: string, amount: number) {
    const p = this.player(playerId);
    const a = this.auction();
    if (a.step !== "live") throw new GameError("live_not_running");
    if (a.leaderId === playerId) throw new GameError("already_leader");
    if (a.passed.has(playerId)) throw new GameError("dropped_out");
    const min = this.minNextBid(a);
    if (!Number.isInteger(amount) || amount < min) throw new GameError("bid_too_low", { min });
    if (amount > p.balance) throw new GameError("bid_over_balance");
    a.price = amount;
    a.leaderId = playerId;
    db.insertBids(a.auctionId, [{ gamePlayerId: p.gamePlayerId, amount }]);
    this.scheduleLiveCountdown();
    this.checkEarlyFinish();
    this.changed();
  }

  pass(playerId: string) {
    this.player(playerId);
    const a = this.auction();
    if (a.step !== "live") throw new GameError("live_not_running");
    if (a.leaderId === playerId) throw new GameError("leader_cannot_drop");
    a.passed.add(playerId);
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
        };
      case "shared_reveal":
        return { type: "shared_reveal", round: this.round, clue: { title: s.clue.title, text: s.clue.text } };
      case "auction":
        return {
          type: "auction",
          lot: s.kind === "clue" ? { kind: "clue", round: this.round, title: s.clue!.content.title } : { kind: "box" },
          step: s.step,
          mySealedBid: s.sealed.get(viewer.id)?.amount ?? null,
          sealedBids:
            s.step === "sealed"
              ? null
              : [...this.players.keys()].map((playerId) => ({ playerId, amount: s.sealed.get(playerId)?.amount ?? 0 })),
          price: s.price,
          leaderId: s.leaderId,
          minNextBid: this.minNextBid(s),
          passedIds: [...s.passed],
          result: s.result,
        };
      case "finished": {
        const standings = [...this.players.values()]
          .map((p) => ({
            playerId: p.id,
            name: p.name,
            balance: p.balance,
            spentOnClues: p.spentOnClues,
            clueCount: p.known.length,
          }))
          .sort((a, b) => b.balance - a.balance);
        const top = standings[0]?.balance;
        return {
          type: "finished",
          box: this.box!,
          boxResult: s.boxResult,
          standings,
          winnerIds: standings.filter((x) => x.balance === top).map((x) => x.playerId),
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
      you: { id: viewer.id, balance: viewer.balance },
      hostId: this.hostId,
      players: [...this.players.values()].map((p) => ({
        id: p.id,
        name: p.name,
        isHost: p.id === this.hostId,
        connected: p.sockets.size > 0,
        clueCount: p.known.length,
        acted: this.acted(p),
      })),
      round: this.round,
      stage: this.stageView(viewer),
      remainingMs: this.endsAt === null ? null : Math.max(0, this.endsAt - Date.now()),
      knownClues: viewer.known,
      valueModel: this.valueModel,
    };
  }
}
