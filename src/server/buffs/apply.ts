// Item buff kinds: what each one does to the opened box. Pure and deterministic for a given RNG. Rule buffs
// (the other kinds) are applied by GameRoom (room.ts). The params of every kind are documented on
// BUFF_KIND_PARAMS (src/shared/buffs.ts).
import type { GeneratedBox, PlacedItem } from "@/shared/boxes";
import type { BuffEffect, BuffParams, BuffResult, ItemBuffContent, ItemBuffKind } from "@/shared/buffs";
import { applyCategoryMultiplier, ITEM_RARITIES, type ItemRarity } from "@/shared/game-constants";
import type { RarityValueRanges } from "@/shared/rarity-value-ranges";

type Rng = () => number;

const rank = (r: ItemRarity) => ITEM_RARITIES.indexOf(r);
const area = (i: PlacedItem) => i.width * i.height;

function shuffled<T>(list: readonly T[], rng: Rng): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * The value an item gets one rarity up: the same relative place in the next rarity's range, by its base value
 * (before the category multiplier). Never less than it had.
 */
function upgradedValue(item: PlacedItem, next: ItemRarity, ranges: RarityValueRanges): number {
  const multiplierBp = item.category.valueMultiplierBp;
  const base = (item.value * 10_000) / multiplierBp;
  const from = ranges[item.rarity];
  const to = ranges[next];
  const t = from.max > from.min ? Math.min(1, Math.max(0, (base - from.min) / (from.max - from.min))) : 0.5;
  return Math.max(item.value, applyCategoryMultiplier(Math.round(to.min + t * (to.max - to.min)), multiplierBp));
}

/** Indices of the items a buff changes; `items` reflects buffs applied before it. */
type Apply<K extends ItemBuffKind> = (
  params: BuffParams<K>,
  items: PlacedItem[],
  ranges: RarityValueRanges,
  rng: Rng,
) => { index: number; rarity: ItemRarity; value: number }[];

const KINDS: { [K in ItemBuffKind]: Apply<K> } = {
  upgrade_rarity: ({ count, maxRarity }, items, ranges, rng) => {
    const top = rank(ITEM_RARITIES[ITEM_RARITIES.length - 1]);
    const limit = maxRarity ? Math.min(rank(maxRarity), top - 1) : top - 1;
    const candidates = items.map((_, i) => i).filter((i) => rank(items[i].rarity) <= limit);
    return shuffled(candidates, rng)
      .slice(0, count)
      .map((index) => {
        const next = ITEM_RARITIES[rank(items[index].rarity) + 1];
        return { index, rarity: next, value: upgradedValue(items[index], next, ranges) };
      });
  },

  boost_value: ({ pick, count, percent, minValue, maxValue, rarity, randomCategory }, items, _ranges, rng) => {
    let candidates = items
      .map((_, i) => i)
      .filter((i) => {
        const item = items[i];
        return (
          (minValue === undefined || item.value >= minValue) &&
          (maxValue === undefined || item.value <= maxValue) &&
          (rarity === undefined || item.rarity === rarity)
        );
      });
    if (randomCategory) {
      // Among the categories in the box (sorted, for determinism), so the buff always has something to raise.
      const ids = [...new Set(items.map((i) => i.category.id))].sort();
      if (ids.length === 0) return [];
      const id = ids[Math.floor(rng() * ids.length)];
      candidates = candidates.filter((i) => items[i].category.id === id);
    }
    const by = (score: (i: PlacedItem) => number) =>
      [...candidates].sort((a, b) => score(items[b]) - score(items[a]) || items[b].value - items[a].value);
    const chosen =
      pick === "all"
        ? candidates
        : (pick === "random"
            ? shuffled(candidates, rng)
            : pick === "most_valuable"
              ? by((i) => i.value)
              : pick === "least_valuable"
                ? by((i) => -i.value)
                : pick === "largest"
                  ? by(area)
                  : by((i) => -area(i))
          ).slice(0, count);
    return chosen.map((index) => ({
      index,
      rarity: items[index].rarity,
      value: Math.round((items[index].value * (100 + percent)) / 100),
    }));
  },
};

export interface AppliedBuffs {
  /** The box's items after every buff. */
  items: PlacedItem[];
  /** Per buff, in the order given. */
  results: BuffResult[];
  /** Value added by all of them. */
  bonus: number;
}

export interface ApplyBuffsOptions {
  /** Items to start from (e.g. already changed by another player's buffs); default: the box's own. */
  items?: readonly PlacedItem[];
  /** Only these items can be picked (e.g. the halves the buyer won); default: every item. */
  eligible?: (item: PlacedItem, index: number) => boolean;
}

/**
 * Applies buffs to a box in order (later buffs see earlier ones' changes, e.g. an upgraded item can then be the
 * most valuable). Only items change; the box's cash stays as it was. Effects and `items` use the box's item
 * indices. A result's `bonus` is the items' value gain; what gets paid for it depends on the sale (room.ts).
 */
export function applyBuffs(
  box: GeneratedBox,
  buffs: ItemBuffContent[],
  ranges: RarityValueRanges,
  rng: Rng,
  { items: start = box.items, eligible }: ApplyBuffsOptions = {},
): AppliedBuffs {
  const items = start.map((i) => ({ ...i }));
  // The pool is fixed up front: a buff never moves an item, so the same items stay eligible.
  const pool = items.map((_, i) => i).filter((i) => !eligible || eligible(items[i], i));
  const results = buffs.map((buff): BuffResult => {
    const apply = KINDS[buff.kind] as Apply<ItemBuffKind>;
    const sub = pool.map((i) => items[i]);
    const effects: BuffEffect[] = apply(buff.params as BuffParams<ItemBuffKind>, sub, ranges, rng).map(
      ({ index: subIndex, rarity, value }) => {
        const index = pool[subIndex];
        const before = { rarity: items[index].rarity, value: items[index].value };
        items[index] = { ...items[index], rarity, value };
        return { itemIndex: index, before, after: { rarity, value } };
      },
    );
    return { effects, bonus: effects.reduce((sum, e) => sum + e.after.value - e.before.value, 0) };
  });
  return { items, results, bonus: results.reduce((sum, r) => sum + r.bonus, 0) };
}

/** Offers for one player: up to `count` different buffs, weighted by `weight`. */
export function drawBuffOffers<T extends { id: string; weight: number }>(definitions: T[], count: number, rng: Rng): T[] {
  const pool = [...definitions];
  const out: T[] = [];
  while (out.length < count && pool.length > 0) {
    const total = pool.reduce((sum, d) => sum + d.weight, 0);
    let r = rng() * total;
    let i = 0;
    while (i < pool.length - 1 && r >= pool[i].weight) r -= pool[i++].weight;
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}
