// Fixed rules from docs/auction-game-core-concept.md. Safe to import from client and server.

/**
 * Box grid size: an admin setting (/admin/box-size, table box_settings). This is the size used until one is
 * saved; each side can be set between MIN_BOX_SIDE and MAX_BOX_SIDE. A game's box keeps the size it was made with.
 */
export const DEFAULT_BOX_SIZE = { width: 16, height: 16 } as const;
export const MIN_BOX_SIDE = 8;
export const MAX_BOX_SIDE = 24;

export const ITEM_SIZE_MIN = 1;
export const ITEM_SIZE_MAX = 4;

/** Lowest to highest. */
export const ITEM_RARITIES = ["C", "B", "A", "S", "Z"] as const;
export type ItemRarity = (typeof ITEM_RARITIES)[number];

/** Cash ratio bounds in basis points (1% = 100 bp). A ratio of 0 means the box holds no cash. */
export const MIN_CASH_RATIO_BP = 100;
export const MAX_CASH_RATIO_BP = 4000;

export const CLUE_ROUNDS = 4;

/** The three phases of every clue round, in order. */
export const CLUE_PHASES = ["personal_purchase", "shared_reveal", "clue_auction"] as const;
export type CluePhase = (typeof CLUE_PHASES)[number];

export const GAME_PHASES = [...CLUE_PHASES, "final_auction", "reveal"] as const;
export type GamePhase = (typeof GAME_PHASES)[number];

export const GAME_STATUSES = ["lobby", "in_progress", "finished", "abandoned"] as const;
export type GameStatus = (typeof GAME_STATUSES)[number];

export const AUCTION_TYPES = ["clue", "box"] as const;
export type AuctionType = (typeof AUCTION_TYPES)[number];

/**
 * What a box auction sells: the whole box (after a final call) or one half of it (section 7.9 of the concept doc).
 * Halves come in pairs: top + bottom (horizontal cut) or left + right (vertical cut). Rules: src/shared/box-split.ts.
 */
export const BOX_PARTS = ["whole", "top", "bottom", "left", "right"] as const;
export type BoxPart = (typeof BOX_PARTS)[number];

export const AUCTION_STATUSES = ["pending", "open", "closed", "cancelled"] as const;
export type AuctionStatus = (typeof AUCTION_STATUSES)[number];

/**
 * Collection bonus (section 7.12): each different item of a collection in a sold box or half adds the collection's
 * own rate per item (set by admins, basis points: 100 = 1%, so 2 different items = 2%). Paid to the part's winner
 * at the reveal. The default for new collections, and the bounds.
 */
export const DEFAULT_COLLECTION_BONUS_PER_ITEM_BP = 100;
export const MIN_COLLECTION_BONUS_PER_ITEM_BP = 1;
export const MAX_COLLECTION_BONUS_PER_ITEM_BP = 5_000;
/**
 * A collection pays only when a sold part holds at least its `minItems` different items of it (set by admins).
 * The default for new collections, and the most it can be.
 */
export const DEFAULT_COLLECTION_MIN_ITEMS = 1;
export const MAX_COLLECTION_MIN_ITEMS = 50;

export const TRANSACTION_REASONS = [
  "initial_balance",
  "clue_purchase",
  "clue_auction",
  "box_auction",
  "box_payout",
  "box_loss_share",
  "box_fee",
  "final_call_penalty",
  "buff_purchase",
  "buff_bonus",
  "investment_fund",
  "collection_bonus",
  "adjustment",
] as const;
export type TransactionReason = (typeof TRANSACTION_REASONS)[number];

/** CashValue = round(TotalItemValue × CashRatio). */
/**
 * Category value multiplier, in basis points (10_000 = ×1). A placed item is worth its rarity's value × its
 * category's multiplier (applyCategoryMultiplier). Bounds: ×0.1 to ×5.
 */
export const DEFAULT_CATEGORY_MULTIPLIER_BP = 10_000;
export const MIN_CATEGORY_MULTIPLIER_BP = 1_000;
export const MAX_CATEGORY_MULTIPLIER_BP = 50_000;

export function applyCategoryMultiplier(baseValue: number, multiplierBp: number): number {
  return Math.round((baseValue * multiplierBp) / 10_000);
}

export function computeCashValue(totalItemValue: number, cashRatioBp: number): number {
  return Math.round((totalItemValue * cashRatioBp) / 10_000);
}

/** Total of all rarity rates, in basis points (100%). */
export const RATE_TOTAL_BP = 10_000;

/** Default rarity rates (basis points, sum = RATE_TOTAL_BP), used until an admin saves custom rates. */
export const DEFAULT_RARITY_RATES_BP: Record<ItemRarity, number> = {
  C: 5_000,
  B: 2_800,
  A: 1_500,
  S: 550,
  Z: 150,
};

/** Default value range per rarity, used until an admin saves custom ranges. A placed item's value is uniform in [min, max]. */
export const DEFAULT_RARITY_VALUE_RANGES: Record<ItemRarity, { min: number; max: number }> = {
  C: { min: 10, max: 200 },
  B: { min: 200, max: 800 },
  A: { min: 800, max: 3_000 },
  S: { min: 3_000, max: 12_000 },
  Z: { min: 12_000, max: 50_000 },
};

/** Upper bound for configured item values. */
export const MAX_ITEM_VALUE = 1_000_000_000;

/**
 * Box generation tuning. Placeholder values: the concept doc does not define fill level or cash odds.
 * - Each placed item gets a uniformly random size: width and height each in [ITEM_SIZE_MIN, ITEM_SIZE_MAX].
 * - Each box picks a random target fill between minFill and maxFill (fraction of the box's cells).
 * - Generation also stops after maxConsecutiveFailures draws whose size fits nowhere.
 * - cashChance is the probability that a box contains cash; the ratio is then uniform in [1%, 40%].
 */
export const BOX_GENERATION = {
  minFill: 0.55,
  maxFill: 0.9,
  maxConsecutiveFailures: 30,
  cashChance: 0.5,
} as const;

/**
 * How many clues are drawn per phase of each round. Placeholder values: the concept doc does not define them.
 * personal_purchase: clues offered to each player (every player gets their own draw); shared_reveal: revealed
 * to everyone; clue_auction: lots auctioned.
 */
export const CLUE_DRAW_COUNTS: Record<CluePhase, number> = {
  personal_purchase: 3,
  shared_reveal: 1,
  clue_auction: 1,
};

export const MIN_PLAYERS = 1;
export const MAX_PLAYERS = 16;
/** The most AI opponents a room can be created with (each takes a seat). */
export const MAX_BOTS = 8;
/** Money each player starts a game with. */
export const STARTING_BALANCE = 1_000_000;

/**
 * Phase time limits in milliseconds. Each phase also ends early once every connected player has finished
 * (or, in a live auction, once nobody but the leader can still bid). Placeholder values.
 */
export const GAME_TIMINGS = {
  personalPurchaseMs: 45_000,
  sharedRevealMs: 12_000,
  /** Sealed opening bids, clue auction / box auction. */
  clueSealedBidMs: 25_000,
  boxSealedBidMs: 45_000,
  /** All sealed bids are shown before the live auction starts. */
  bidRevealMs: 6_000,
  /** Live auction countdown, reset by every raise. */
  clueLiveCountdownMs: 10_000,
  boxLiveCountdownMs: 15_000,
  /** Winner announcement before the game moves on. */
  auctionResultMs: 6_000,
  /**
   * Time to read a clue just learned: the personal purchase waits this long after everyone is done (unless less
   * time is left), and a clue auction with a winner shows its result this much longer (the winner sees the answer).
   */
  clueReadMs: 5_000,
} as const;

/** Smallest raise over the current price in a live auction. */
export const MIN_RAISE = { clue: 100, box: 1_000 } as const;

/** Bids each player may place in an auction's live step, by auction kind; the sealed opening bid doesn't count. */
export const LIVE_BID_LIMIT = { clue: 10, box: 3 } as const;

/**
 * Purchases a player may make in each personal purchase phase: clues and buffs together (one clue or one buff
 * with the default of 1), out of their CLUE_DRAW_COUNTS.personal_purchase clue offers and BUFF_OFFER_COUNT buff offers.
 */
export const PERSONAL_PURCHASE_LIMIT = 1;

/** Buffs offered to each player in each personal purchase phase (section 7.8). Placeholder value. */
export const BUFF_OFFER_COUNT = 2;

/**
 * When the box winner paid more than the box is worth, this share of their loss (basis points) is split
 * equally among the other players, rounded down per player; the rest stays with the bank. The winner's own
 * loss is unchanged: the shared money comes out of what they paid, not on top of it.
 */
export const BOX_LOSS_SHARE_BP = 7_500;

/**
 * The investment fund ("quỹ đầu tư", section 7.10 of the concept doc): everything players pay for clues and buffs
 * in a game (personal purchases and clue auctions) goes into it. At the reveal this share of it goes to the poorest
 * player who won no box part (split on a tie); the rest stays with the bank. Basis points.
 */
export const INVESTMENT_FUND_PAYOUT_BP = 3_000;

/**
 * The most money a player can play with in one game (section 7.1). At the start of every game, anything above it
 * is set aside: it can't pay for clues, buffs or bids, and it comes back untouched at the end (it's part of the
 * balance all along). Keeps a rich player from simply outbidding everyone. Placeholder value.
 */
export const GAME_STAKE_CAP = 1_500_000;

/**
 * The bank's fee on a won box auction (section 7.4), in basis points of the winning bid, charged with the price
 * when the auction ends: 5% for the whole box, 2.5% for each half. Not part of the loss shared with others.
 */
export const BOX_FEE_BP: Readonly<Record<BoxPart, number>> = {
  whole: 500,
  top: 250,
  bottom: 250,
  left: 250,
  right: 250,
};

/** The fee on a winning box bid, rounded down. */
export function boxFee(amount: number, feeBp: number): number {
  return Math.floor((amount * feeBp) / 10_000);
}

/** The highest bid whose price plus fee fits in `money` (no fee: `money` itself). */
export function maxBidWithFee(money: number, feeBp: number): number {
  if (money <= 0) return 0;
  let bid = Math.floor((money * 10_000) / (10_000 + feeBp));
  while (bid + 1 + boxFee(bid + 1, feeBp) <= money) bid++;
  while (bid > 0 && bid + boxFee(bid, feeBp) > money) bid--;
  return bid;
}

/**
 * Calling the final auction ("tranh đấu giá"): once per game, any player may cut the clue rounds short. The phase
 * in progress finishes normally, then the final box auction replaces the rest of the clue rounds. The caller pays
 * a penalty at the reveal: this share of the box's total value (basis points), by the round it was called in.
 * Rounds missing here can't call it.
 */
export const FINAL_CALL_PENALTY_BP: Readonly<Partial<Record<number, number>>> = { 2: 1_000, 3: 1_500, 4: 2_000 };

/** The first round the final auction can be called in. */
export const FINAL_CALL_FIRST_ROUND = Math.min(...Object.keys(FINAL_CALL_PENALTY_BP).map(Number));

/**
 * Whether the final auction can be called in this round and clue phase. Not in the last round's clue auction:
 * the final auction comes next anyway.
 */
export function canCallFinal(round: number, phase: CluePhase | null): boolean {
  if (phase === null || FINAL_CALL_PENALTY_BP[round] === undefined) return false;
  return !(round === CLUE_ROUNDS && phase === "clue_auction");
}

export function finalCallPenalty(boxTotalValue: number, penaltyBp: number): number {
  return Math.round((boxTotalValue * penaltyBp) / 10_000);
}
