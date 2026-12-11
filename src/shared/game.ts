// Gameplay state as each player sees it: sent by the server over Socket.IO ("game:state") after every change.
// Views are personalized: a player only ever receives the clue answers they know, and sealed bids stay hidden
// until the reveal. Rules: docs/auction-game-core-concept.md (section 7 records the gameplay decisions).
import type { GeneratedBox } from "./boxes";
import type { BuffOffer, OwnedBuff, RevealedBuff } from "./buffs";
import type { CatalogCollection } from "./collections";
import type { ClueKind, ClueMark, ClueValues } from "./clues";
import type { Localized } from "./i18n";
import type { EstimatePrior } from "./estimate";
import type { BoxSize } from "./box-size";
import type { BoxPart, ItemRarity } from "./game-constants";
import type { RarityValueRanges } from "./rarity-value-ranges";

export interface PlayerSummary {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  /** Number of clues this player knows. */
  clueCount: number;
  /** Finished the current phase: clicked done, submitted a sealed bid, or dropped out of a live auction. */
  acted: boolean;
  /** Seated in the current game (after it ends: played it). Others sit it out. */
  playing: boolean;
  /** After a game: ready for the next one. */
  ready: boolean;
  /** After a game: connected and has money, so they'll play the next one. False during a game. */
  canPlayNext: boolean;
}

export type ClueSource = "purchase" | "shared" | "auction";

/** A clue the viewing player knows, answer included. */
export interface KnownClue {
  clueId: string;
  round: number;
  source: ClueSource;
  /** Clue titles and answers come in every language; each client shows its player's. */
  title: Localized;
  text: Localized;
  pricePaid: number;
  /** Structured answer, for the box view and the facts panel. */
  kind: ClueKind;
  variant: string;
  values: ClueValues;
  marks: ClueMark[];
}

export interface ClueOffer {
  clueId: string;
  title: Localized;
  price: number;
  bought: boolean;
  /** What the viewer paid, once bought (0 for a free purchase); null before. */
  pricePaid: number | null;
}

export type AuctionLot =
  | { kind: "clue"; round: number; title: Localized }
  | {
      kind: "box";
      /** The whole box (after a final call) or the half being sold (section 7.9). */
      part: BoxPart;
      /** Every part sold in this final auction, in order: ["whole"] or the two halves. */
      parts: BoxPart[];
      /** Parts already sold, in order (their values stay hidden until the reveal). */
      earlier: { part: BoxPart; winnerId: string | null; amount: number }[];
      /** The bank's fee on the winning bid, in basis points (BOX_FEE_BP). */
      feeBp: number;
    };

export type AuctionStep = "sealed" | "reveal" | "live" | "result";

/**
 * One event of a live auction, all public: the opening (the highest sealed bid starts the live price), a raise,
 * or a player dropping out. `at` is milliseconds since the live auction started.
 */
export interface BidEvent {
  type: "open" | "raise" | "pass";
  playerId: string;
  /** The price after the event (for a drop-out, the price when they dropped). */
  amount: number;
  at: number;
}

export interface AuctionView {
  type: "auction";
  lot: AuctionLot;
  step: AuctionStep;
  /** The viewing player's sealed bid (0 = pass), or null if not submitted yet. */
  mySealedBid: number | null;
  /** Everyone's sealed bids, from the reveal on (0 = passed or didn't bid). Null while bidding is sealed. */
  sealedBids: { playerId: string; amount: number }[] | null;
  /** Current price in the live auction (the highest bid so far; 0 when nobody has bid). */
  price: number;
  leaderId: string | null;
  /** Smallest raise the viewing player may make right now. */
  minNextBid: number;
  /** Highest bid the viewing player can make: their money in play, less the box fee on the bid. */
  maxBid: number;
  /** Players who dropped out of the live auction. */
  passedIds: string[];
  /** Live bids each player may place in this auction (LIVE_BID_LIMIT for its kind). */
  bidLimit: number;
  /** Live bids each player has left, by player id. */
  bidsLeft: Record<string, number>;
  /** The live auction's events, oldest first; empty before it starts. */
  history: BidEvent[];
  result: { winnerId: string | null; amount: number } | null;
}

/**
 * Where a player's money went in one game, as signed amounts (money in positive, money out negative). The parts
 * add up to the game's gain / loss: `balance - startBalance`.
 */
export interface MoneyFlow {
  /** Paid for clues: personal purchases and clue auctions. */
  clues: number;
  /** Paid for buffs. */
  buffs: number;
  /** Winning bids on the box or its halves. */
  boxBids: number;
  /** The bank's fee on those bids (BOX_FEE_BP). */
  boxFees: number;
  /** What the won box parts were worth (without buffs). */
  boxValue: number;
  /** Shares of other players' box losses (BOX_LOSS_SHARE_BP). */
  lossShares: number;
  /** Buff payouts: item buffs' added value and rule buffs' bonuses. */
  buffBonus: number;
  /** Collection bonuses on the won box parts (section 7.12). */
  collectionBonus: number;
  /** The final call penalty (section 7.6). */
  finalCallPenalty: number;
  /** The investment fund's payout (section 7.10). */
  investmentFund: number;
}

export const MONEY_FLOW_KEYS = [
  "clues",
  "buffs",
  "boxBids",
  "boxFees",
  "boxValue",
  "lossShares",
  "buffBonus",
  "collectionBonus",
  "finalCallPenalty",
  "investmentFund",
] as const satisfies readonly (keyof MoneyFlow)[];

/** A player's record over every game they played in this room (money carries over between them). */
export interface RoomRecord {
  games: number;
  /** Games they won or tied for the win. */
  wins: number;
  /** Their gains / losses added up. */
  profit: number;
  /** Their best and worst game's gain / loss. */
  best: number;
  worst: number;
}

export interface Standing {
  playerId: string;
  name: string;
  /** 1 for the richest; players with the same money share a rank. */
  rank: number;
  balance: number;
  /** Money at the start of this game (money carries over between games in a room). */
  startBalance: number;
  clueCount: number;
  buffCount: number;
  flow: MoneyFlow;
  /** Return on what they spent this game: gain / loss ÷ money out, in basis points; null when they spent nothing. */
  roiBp: number | null;
  /** Their room record, this game included. */
  record: RoomRecord;
}

/** One line of the room ranking: every player who has played a game in the room, richest first. */
export interface RoomRanking {
  playerId: string;
  name: string;
  /** 1 for the richest; players with the same money share a rank. */
  rank: number;
  balance: number;
  record: RoomRecord;
  /** Played the game that just ended (others sat it out). */
  playedLast: boolean;
}

/** One box auction's outcome: the whole box, or one half (section 7.9). Settled at the reveal. */
export interface BoxSale {
  part: BoxPart;
  winnerId: string | null;
  amount: number;
  /** What the part is worth without buffs: its items (cut items by the cut formula) plus its share of the cash. */
  value: number;
  /** When the winner lost money on the part: what each other player received from that loss (BOX_LOSS_SHARE_BP). */
  lossShare: { each: number; total: number } | null;
  /** Extra value buffs added to this part, paid to its winner at the reveal (0 without buffs or a winner). */
  buffBonus: number;
  /**
   * The collection bonus (section 7.12) on the part, paid to its winner at the reveal; 0 without a winner. Worked
   * out with collectionBonus() from the box and valueModel.collections, which give its breakdown.
   */
  collectionBonus: number;
  /** The bank's fee the winner paid on top of the price (BOX_FEE_BP); 0 without a winner. */
  fee: number;
}

/**
 * The investment fund at the reveal (section 7.10): what players paid for clues and buffs this game, and the share
 * paid to the poorest player who won no box part. Hidden during play: it would give away private purchases.
 */
export interface InvestmentFund {
  /** Everything paid for clues and buffs this game (personal purchases and clue auctions). */
  total: number;
  /** What was paid out: `each` × the recipients (0 when nobody could get it). */
  payout: number;
  each: number;
  /** The poorest players who won no box part (several on a tie); empty when there was nothing to pay. */
  recipientIds: string[];
}

/** Who called the final auction ("tranh đấu giá"), in which round, and the penalty share they owe (public). */
export interface FinalCall {
  playerId: string;
  round: number;
  /** Share of the box's total value, in basis points (FINAL_CALL_PENALTY_BP). */
  penaltyBp: number;
}

export type StageView =
  | { type: "lobby" }
  | {
      type: "personal_purchase";
      round: number;
      offers: ClueOffer[];
      buffOffers: BuffOffer[];
      /** Purchases the viewer can still make this phase: the limit's rest plus extra purchases from buffs. */
      purchasesLeft: number;
      /** The viewer's free purchases left (free_purchases buffs): their next purchases cost nothing. */
      freePurchases: number;
    }
  | { type: "shared_reveal"; round: number; clue: { title: Localized; text: Localized } }
  | AuctionView
  | {
      type: "finished";
      box: GeneratedBox;
      /** One sale for the whole box, or two for the halves, in the order sold. */
      boxSales: BoxSale[];
      /** Sorted by final balance, richest first. */
      standings: Standing[];
      /** Every player of the room who has played a game here, richest first (money carries over). */
      roomRanking: RoomRanking[];
      winnerIds: string[];
      /** The final call and the penalty its caller paid at the reveal (included in their final money). */
      finalCall: (FinalCall & { amount: number }) | null;
      /** The investment fund and who it paid (section 7.10). */
      investmentFund: InvestmentFund;
      /**
       * Every buff bought in the game (secret until now). Applied ones (box or half winners') come first, in the
       * order they were applied; then the rest, by player and purchase order.
       */
      buffs: RevealedBuff[];
    }
  | { type: "abandoned" };

export interface GameView {
  code: string;
  you: {
    id: string;
    balance: number;
    /** Money at the start of the current game. */
    startBalance: number;
    /**
     * Money set aside for the current game: what was above GAME_STAKE_CAP when it started. It's in `balance`, but
     * can't be spent or bid until the game ends. 0 between games.
     */
    reserve: number;
    /** False when sitting out the current game (joined later, offline or out of money when it started). */
    playing: boolean;
  };
  hostId: string | null;
  players: PlayerSummary[];
  /** 0 in the lobby, then 1–4. */
  round: number;
  stage: StageView;
  /** Time left in the current step when this view was sent, or null when untimed. */
  remainingMs: number | null;
  knownClues: KnownClue[];
  /** The viewing player's buffs in the current game. Nobody else sees them until the reveal. */
  myBuffs: OwnedBuff[];
  /** Set once a player called the final auction: the clue rounds end after the phase in progress. */
  finalCall: FinalCall | null;
  /** Public settings for the value estimate; null before the game starts. */
  valueModel: BoxValueModel | null;
}

/**
 * Public settings the game's box was generated with, snapshotted at game start: the value range per rarity, the
 * catalog (categories with their value multipliers and items), and typical-box ranges simulated from the same
 * settings. The players' value estimate (src/shared/estimate.ts) and reference cards work from these.
 */
export interface BoxValueModel {
  /** The box's grid size (its own, fixed when the game started). */
  boxSize: BoxSize;
  valueRanges: RarityValueRanges;
  /** Categories box generation could draw from (those with items), highest multiplier first. */
  catalog: CatalogCategory[];
  /** The item collections (section 7.12), by name; only items box generation could draw. */
  collections: CatalogCollection[];
  prior: EstimatePrior;
}

export interface CatalogCategory {
  id: string;
  name: string;
  iconUrl: string | null;
  /** 10000 = ×1. */
  valueMultiplierBp: number;
  items: {
    id: string;
    name: string;
    imageUrl: string | null;
    /** The rarities it can have (public, like the multiplier). Optional: missing in games started before. */
    rarities?: ItemRarity[];
    /** Its fixed value, or null when drawn from the rarity's range. Optional like `rarities`. */
    fixedPrice?: number | null;
  }[];
}
