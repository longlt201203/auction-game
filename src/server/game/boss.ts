import type { ClueKind } from "@/shared/clues";
import { estimateBoxValue, modelValueRanges } from "@/shared/estimate";
import type { GameView } from "@/shared/game";
import { MIN_RAISE } from "@/shared/game-constants";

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

type BossAction =
  | { type: "buy"; clueId: string }
  | { type: "done" | "pass" }
  | { type: "sealed" | "raise"; amount: number };

export function chooseBossAction(
  view: GameView,
  offerKinds: ReadonlyMap<string, ClueKind>,
  boldness = 1,
): BossAction | null {
  const { stage, you, valueModel, knownClues } = view;
  const me = view.players.find((player) => player.id === you.id);
  if (!me || me.acted || !valueModel) return null;
  if (stage.type === "shared_reveal") return { type: "done" };
  if (stage.type !== "personal_purchase" &&
      (stage.type !== "auction" || (stage.step !== "sealed" && stage.step !== "live"))) return null;

  const { likely, guaranteed } = estimateBoxValue(
    knownClues,
    modelValueRanges(valueModel),
    valueModel.catalog.map(({ name, valueMultiplierBp }) => ({ name, multiplierBp: valueMultiplierBp })),
    valueModel.boxSize.width * valueModel.boxSize.height,
    valueModel.prior,
  );
  const { min, max } = (likely ?? guaranteed).total;
  const spread = max - min;
  // Money above the per-game cap is set aside (section 7.1).
  const money = you.balance - you.reserve;

  if (stage.type === "personal_purchase") {
    let best: { clueId: string; score: number } | undefined;
    for (const offer of stage.offers) {
      const kind = offerKinds.get(offer.clueId);
      const quality = (kind && clueQuality[kind]) || 1;
      const repeats = knownClues.filter((clue) => clue.kind === kind).length;
      const score = Math.min(spread * 0.016, money * 0.004) * boldness * quality / (1 + repeats * 0.3) - offer.price;
      if (!offer.bought && offer.price <= money && score > (best?.score ?? 0)) {
        best = { clueId: offer.clueId, score };
      }
    }
    return best ? { type: "buy", clueId: best.clueId } : { type: "done" };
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
