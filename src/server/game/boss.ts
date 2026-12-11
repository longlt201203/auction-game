import type { BuffContent, BuffKind } from "@/shared/buffs";
import type { ClueKind } from "@/shared/clues";
import { estimateBoxValue, modelValueRanges } from "@/shared/estimate";
import type { GameView } from "@/shared/game";
import {
  BOX_LOSS_SHARE_BP,
  canCallFinal,
  CLUE_ROUNDS,
  FINAL_CALL_PENALTY_BP,
  MIN_RAISE,
  PERSONAL_PURCHASE_LIMIT,
  type CluePhase,
} from "@/shared/game-constants";

/**
 * The AI opponents, in the order they join a room. Each has its own style: `boldness` scales how high it will
 * bid and how much it pays for clues, so several of them don't all bid the same.
 */
export const BOTS: readonly BotProfile[] = [
  { id: "bot:the-broker", name: "The Broker [AI]", boldness: 1 },
  { id: "bot:the-collector", name: "The Collector [AI]", boldness: 1.12 },
  { id: "bot:the-miser", name: "The Miser [AI]", boldness: 0.85 },
  { id: "bot:the-gambler", name: "The Gambler [AI]", boldness: 1.22 },
  { id: "bot:the-appraiser", name: "The Appraiser [AI]", boldness: 0.95 },
  { id: "bot:the-dealer", name: "The Dealer [AI]", boldness: 1.05 },
  { id: "bot:the-hoarder", name: "The Hoarder [AI]", boldness: 1.16 },
  { id: "bot:the-skeptic", name: "The Skeptic [AI]", boldness: 0.9 },
];

export type BotProfile = { id: string; name: string; boldness: number };

const BOT_BY_ID = new Map(BOTS.map((bot) => [bot.id, bot]));

export function isBot(playerId: string): boolean {
  return BOT_BY_ID.has(playerId);
}

export function botProfile(playerId: string): BotProfile | undefined {
  return BOT_BY_ID.get(playerId);
}

const clueQuality: Partial<Record<ClueKind, number>> = {
  value_range: 5,
  rarity_value: 4,
  average_item_value: 4,
  category_value: 3,
  item_count: 3,
  cash_ratio_range: 3,
  rarity_count: 2,
  rarity_at_least_count: 2,
};

/**
 * What the boss takes one half of the box to be worth, as a share of its estimate for the whole box. With the
 * default settings a half averages 48% of the box (cut items lose about 3% of its value).
 */
const HALF_SHARE = 0.48;

/**
 * What the room tells a bot about its own offers and buffs, which its view only has titles for. Only the bot's own:
 * never another player's offers or buffs.
 */
export interface BotPrivate {
  /** Kinds of the bot's clue offers, by clue id. */
  clueKinds: ReadonlyMap<string, ClueKind>;
  /** The bot's buff offers, by offer id (BuffOffer.buffId in the view). */
  buffOffers: ReadonlyMap<string, BuffContent>;
  /** Kinds of the buffs the bot owns this game. */
  ownedBuffs: readonly BuffKind[];
}

type BossAction =
  | { type: "buy"; clueId: string }
  | { type: "buy-buff"; buffId: string }
  | { type: "done" | "pass" }
  | { type: "sealed" | "raise"; amount: number };

/** The bot's likely range for the whole box's value (the guaranteed one when there's no likely one). */
function estimateRange(view: GameView): { min: number; max: number } | null {
  const { valueModel, knownClues } = view;
  if (!valueModel) return null;
  const { likely, guaranteed } = estimateBoxValue(
    knownClues,
    modelValueRanges(valueModel),
    valueModel.catalog.map(({ name, valueMultiplierBp }) => ({ name, multiplierBp: valueMultiplierBp })),
    valueModel.boxSize.width * valueModel.boxSize.height,
    valueModel.prior,
  );
  return (likely ?? guaranteed).total;
}

/** The clue phase the view is in, or null outside the clue rounds. */
function cluePhaseOf(view: GameView): CluePhase | null {
  const { stage } = view;
  if (stage.type === "personal_purchase" || stage.type === "shared_reveal") return stage.type;
  if (stage.type === "auction" && stage.lot.kind === "clue") return "clue_auction";
  return null;
}

/** Seated players, the bot included (at least 2, for the odds below). */
function seatedCount(view: GameView): number {
  return Math.max(2, view.players.filter((p) => p.playing).length);
}

/**
 * Rough money a buff is worth to the bot, from its estimate of the box (`value`). Heuristics, not exact: `win` is
 * the bot's chance to win the box (or a half), and the shares below are typical sizes of a loss, a profit, the
 * collection bonus and so on.
 */
function buffWorth(buff: BuffContent, view: GameView, value: number, cluePrice: number, win: number, players: number): number {
  const lose = 1 - win;
  const roundsLeft = Math.max(0, CLUE_ROUNDS - view.round);
  const hasCollections = (view.valueModel?.collections.length ?? 0) > 0;
  const collectionBonus = hasCollections ? value * 0.03 : 0;
  const pct = "percent" in buff.params ? buff.params.percent / 100 : 0;
  const count = "count" in buff.params ? buff.params.count : 0;
  switch (buff.kind) {
    case "upgrade_rarity":
      return win * value * 0.03 * count;
    case "boost_value":
      return win * value * 0.02 * Math.min(count, 3) * pct;
    case "waive_final_penalty":
      // Makes calling the final auction cheap (see bossCallsFinal): worth something while there are rounds left.
      return roundsLeft > 0 ? value * 0.04 : 0;
    case "loss_share_boost":
      return lose * 0.5 * value * 0.1 * (BOX_LOSS_SHARE_BP / 10_000 / (players - 1)) * pct;
    case "box_value_share":
      return value * pct;
    case "free_purchases":
      return Math.min(count, roundsLeft * PERSONAL_PURCHASE_LIMIT + 1) * cluePrice * 0.8;
    case "extra_purchases":
      return Math.min(count, roundsLeft + 1) * cluePrice * 0.4;
    case "waive_box_fee":
      return win * value * 0.04;
    case "loss_insurance":
      return win * 0.4 * value * 0.15 * pct;
    case "clue_cashback":
      return (view.knownClues.filter((c) => c.source !== "shared").length + roundsLeft + 1) * cluePrice * pct;
    case "commission":
      return lose * value * 0.9 * pct;
    case "final_penalty_share":
      return roundsLeft > 0 ? 0.25 * value * 0.15 * pct : 0;
    case "win_rebate":
      return win * value * 0.9 * pct;
    case "consolation":
      return Math.pow(lose, 1.5) * value * pct;
    case "profit_boost":
      return win * 0.5 * value * 0.15 * pct;
    case "collection_boost":
      return win * collectionBonus * pct;
    case "collection_min_reduce":
      return hasCollections ? win * value * 0.01 * count : 0;
    case "collection_share":
      return lose * collectionBonus * pct;
  }
}

/**
 * Whether the bot calls the final auction now (section 7.6). It calls when it knows clearly more about the box
 * than every rival (clue counts are public), enough to be worth the penalty; much sooner with a
 * waive_final_penalty buff, which makes the call free.
 */
export function bossCallsFinal(view: GameView, own: BotPrivate, boldness = 1): boolean {
  if (!view.you.playing || view.finalCall || !canCallFinal(view.round, cluePhaseOf(view))) return false;
  const me = view.players.find((p) => p.id === view.you.id);
  if (!me) return false;
  const rivals = view.players.filter((p) => p.playing && p.id !== me.id);
  if (rivals.length === 0) return false;
  const edge = me.clueCount - Math.max(...rivals.map((p) => p.clueCount));
  const waived = own.ownedBuffs.includes("waive_final_penalty");
  const penaltyBp = FINAL_CALL_PENALTY_BP[view.round] ?? 0;
  const threshold = waived ? 1 : 2 + penaltyBp / 1_000;
  return edge * boldness >= threshold;
}

export function chooseBossAction(view: GameView, own: BotPrivate, boldness = 1): BossAction | null {
  const { stage, you, knownClues } = view;
  const me = view.players.find((player) => player.id === you.id);
  if (!me || me.acted) return null;
  if (stage.type === "shared_reveal") return { type: "done" };
  if (stage.type !== "personal_purchase" &&
      (stage.type !== "auction" || (stage.step !== "sealed" && stage.step !== "live"))) return null;

  const range = estimateRange(view);
  if (!range) return null;
  const { min, max } = range;
  const spread = max - min;
  // Money above the per-game cap is set aside (section 7.1).
  const money = you.balance - you.reserve;

  if (stage.type === "personal_purchase") {
    if (stage.purchasesLeft === 0) return { type: "done" };
    const free = stage.freePurchases > 0;
    const cost = (price: number) => (free ? 0 : price);
    let best: { action: BossAction; score: number } | undefined;
    for (const offer of stage.offers) {
      const kind = own.clueKinds.get(offer.clueId);
      const quality = (kind && clueQuality[kind]) || 1;
      const repeats = knownClues.filter((clue) => clue.kind === kind).length;
      const score =
        Math.min(spread * 0.016, money * 0.004) * boldness * quality / (1 + repeats * 0.3) - cost(offer.price);
      if (!offer.bought && cost(offer.price) <= money && score > (best?.score ?? 0)) {
        best = { action: { type: "buy", clueId: offer.clueId }, score };
      }
    }
    // Buffs: what each is worth against its price. Bold bots trust their guesses more; none spends more than a
    // fifth of its money on one.
    const value = (min + max) / 2;
    const cluePrice = stage.offers.length > 0
      ? stage.offers.reduce((sum, o) => sum + o.price, 0) / stage.offers.length
      : 150;
    const players = seatedCount(view);
    const win = Math.min(0.9, boldness / players);
    for (const offer of stage.buffOffers) {
      const buff = own.buffOffers.get(offer.buffId);
      if (!buff || offer.bought || cost(offer.price) > money * 0.2) continue;
      const owned = own.ownedBuffs.includes(buff.kind);
      // A second buff of a kind that only works once (no fee, no penalty) is worth nothing.
      if (owned && (buff.kind === "waive_box_fee" || buff.kind === "waive_final_penalty")) continue;
      const score = buffWorth(buff, view, value, cluePrice, win, players) * 0.8 * boldness - cost(offer.price);
      if (score > (best?.score ?? 0)) best = { action: { type: "buy-buff", buffId: offer.buffId }, score };
    }
    return best ? best.action : { type: "done" };
  }

  const increment = MIN_RAISE[stage.lot.kind];
  // A half is worth a bit under half the box: cut items lose value (section 7.9).
  const share = stage.lot.kind === "box" && stage.lot.part !== "whole" ? HALF_SHARE : 1;
  // The winner also pays the bank's fee on the bid (section 7.4), so a bid is worth that much less.
  const feeFactor = stage.lot.kind === "box" ? 1 + stage.lot.feeBp / 10_000 : 1;
  const cap = Math.floor(Math.min(stage.maxBid, stage.lot.kind === "box"
    ? ((min + spread * 0.34 * boldness) * share) / feeFactor - increment
    : Math.min(spread * 0.032, money * 0.023) * boldness));
  if (stage.step === "sealed") {
    // Keep the opening small so rivals have little information about our ceiling.
    const fraction = stage.lot.kind === "box" ? 0.38 : 0.55;
    const opening = cap >= increment ? Math.max(increment, Math.floor(cap * fraction / increment) * increment) : 0;
    return { type: "sealed", amount: opening };
  }

  if (stage.minNextBid > cap) return { type: "pass" };
  const rivalOpen = stage.sealedBids?.find((bid) => bid.playerId === stage.leaderId)?.amount ?? 0;
  // Give an aggressive rival a cheap chance to counter. Against a tentative leader,
  // jump while there is room under our ceiling to make the next raise more expensive.
  const aggressive = rivalOpen >= cap * 0.55 || stage.price - rivalOpen >= increment * 3;
  const canPressure = stage.lot.kind === "box" && stage.leaderId && stage.minNextBid + increment * 2 <= cap * 0.75;
  let amount = stage.minNextBid + (canPressure && !aggressive ? increment * 2 : 0);
  // With a limited number of live bids, don't waste them on minimum raises: split the room up to our
  // ceiling over the bids left, so the last one goes to the ceiling.
  const bidsLeft = stage.bidsLeft[you.id];
  if (bidsLeft) {
    const share = Math.floor((cap - stage.minNextBid) / bidsLeft / increment) * increment;
    amount = Math.min(cap, Math.max(amount, stage.minNextBid + share));
  }
  return { type: "raise", amount };
}
