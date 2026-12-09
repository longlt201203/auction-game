// Value estimate: a range for a box's total value (items + cash), from the clues a player knows plus the public
// generation rules (grid size, item sizes, value range per rarity, cash ratio bounds).
//
// Two ranges are computed:
// - guaranteed: every bound follows from a clue answer or a rule, so the true value is always inside it. It is
//   very wide until a player knows a lot (in theory a box could hold 144 top-rarity items).
// - likely: the same bounds, narrowed by what boxes generated with this game's settings usually look like
//   (EstimatePrior: typical item count, rarity mix and item value, simulated by the server at game start).
//   Clue facts always win: a typical-box bound that contradicts them is dropped. The true value is inside the
//   likely range most of the time but not always; `bun run clues:check` measures how often.
// Pure, so it runs in the browser on every view.
import {
  BOX_HEIGHT,
  BOX_WIDTH,
  ITEM_RARITIES,
  ITEM_SIZE_MAX,
  MAX_CASH_RATIO_BP,
  MIN_CASH_RATIO_BP,
  type ItemRarity,
} from "./game-constants";
import type { KnownClue } from "./game";
import type { RarityValueRanges } from "./rarity-value-ranges";

export interface Range {
  min: number;
  max: number;
}

/** What boxes generated with a game's settings usually look like: a central range per quantity. */
export interface EstimatePrior {
  itemCount: Range;
  rarityCounts: Record<ItemRarity, Range>;
  itemValue: Range;
}

export interface ValueRanges {
  /** Items + cash. */
  total: Range;
  items: Range;
  cash: Range;
}

export interface BoxEstimate {
  /** Always contains the true value. */
  guaranteed: ValueRanges;
  /** Narrower, usually contains the true value; null without a prior. */
  likely: ValueRanges | null;
  /** How many known clues say something about the value (others, like category comparisons, don't). */
  cluesUsed: number;
}

type ClueAnswer = Pick<KnownClue, "kind" | "variant" | "values">;

const CELLS = BOX_WIDTH * BOX_HEIGHT;
const MAX_ITEM_AREA = ITEM_SIZE_MAX * ITEM_SIZE_MAX;

class Bound {
  constructor(
    public lo = 0,
    public hi = Infinity,
  ) {}
  atLeast(v: number) {
    if (v > this.lo) this.lo = v;
  }
  atMost(v: number) {
    if (v < this.hi) this.hi = v;
  }
  within(lo: number, hi: number) {
    this.atLeast(lo);
    this.atMost(hi);
  }
  exactly(v: number) {
    this.within(v, v);
  }
  /** Narrows to `r` only if that leaves a non-empty range: a typical-box bound never overrides a fact. */
  softWithin(r: Range) {
    const lo = Math.max(this.lo, r.min);
    const hi = Math.min(this.hi, r.max);
    if (lo <= hi) {
      this.lo = lo;
      this.hi = hi;
    }
  }
  clone() {
    return new Bound(this.lo, this.hi);
  }
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
/** "12.5%" → 0.125 */
const percent = (v: unknown): number | null => {
  const m = typeof v === "string" ? /^(\d+(?:\.\d+)?)%$/.exec(v) : null;
  return m ? Number(m[1]) / 100 : null;
};

/** Everything the clues say that bears on the value. */
interface Facts {
  count: Bound;
  items: Bound;
  cash: Bound;
  total: Bound;
  ratio: Bound;
  /** Per-item value bounds from "the most / least valuable item is worth X". */
  itemMax: number;
  itemMin: number;
  rarityCount: Partial<Record<ItemRarity, number>>;
  rarityValue: Partial<Record<ItemRarity, number>>;
  /** Exact number of items of at least this rarity. */
  atLeastCount: Partial<Record<ItemRarity, number>>;
  average: { value: number; roundTo: number } | null;
  topShare: { count: number; share: number } | null;
  mostValuable: number | null;
  used: number;
}

function readClues(clues: ClueAnswer[]): Facts {
  const f: Facts = {
    count: new Bound(0, CELLS),
    items: new Bound(),
    cash: new Bound(),
    total: new Bound(),
    ratio: new Bound(0, MAX_CASH_RATIO_BP / 10_000),
    itemMax: Infinity,
    itemMin: 0,
    rarityCount: {},
    rarityValue: {},
    atLeastCount: {},
    average: null,
    topShare: null,
    mostValuable: null,
    used: 0,
  };
  const categoryCounts = new Map<string, number>();
  const categoryValues = new Map<string, number>();

  for (const c of clues) {
    const v = c.values;
    let useful = true;
    switch (c.kind) {
      case "item_count":
        f.count.exactly(Number(v.count));
        break;
      case "filled_cells": {
        const cells = Number(v.cells);
        f.count.within(Math.ceil(cells / MAX_ITEM_AREA), cells);
        break;
      }
      case "region":
      case "distinct_categories":
      case "large_item_count":
        f.count.atLeast(Number(v.count));
        break;
      case "value_above_count": {
        const n = Number(v.count);
        f.count.atLeast(n);
        f.items.atLeast(n * (Number(v.threshold) + 1));
        break;
      }
      case "category_count":
        categoryCounts.set(String(v.category), Number(v.count));
        break;
      case "category_value":
        categoryValues.set(String(v.category), c.variant === "none" ? 0 : Number(v.value));
        categoryCounts.set(String(v.category), Number(v.count));
        break;
      case "rarity_count":
        f.rarityCount[v.rarity as ItemRarity] = Number(v.count);
        break;
      case "rarity_value":
        f.rarityCount[v.rarity as ItemRarity] = Number(v.count);
        f.rarityValue[v.rarity as ItemRarity] = c.variant === "none" ? 0 : Number(v.value);
        break;
      case "rarity_at_least_count":
        f.atLeastCount[v.rarity as ItemRarity] = Number(v.count);
        break;
      case "has_cash":
        if (c.variant === "yes") f.ratio.atLeast(MIN_CASH_RATIO_BP / 10_000);
        else f.ratio.exactly(0);
        break;
      case "cash_ratio_range": {
        const lo = percent(v.min);
        const hi = percent(v.max);
        if (c.variant === "none") f.ratio.exactly(0);
        else if (lo !== null && hi !== null) f.ratio.within(lo, hi);
        else useful = false;
        break;
      }
      case "value_range": {
        if (c.variant === "none") {
          f.ratio.exactly(0);
          break;
        }
        const lo = Number(v.min);
        const hi = Number(v.max);
        if (v.target === "items") f.items.within(lo, hi);
        else if (v.target === "box") f.total.within(lo, hi);
        else if (v.target === "cash") f.cash.within(lo, hi);
        else useful = false;
        break;
      }
      case "average_item_value": {
        const value = num(v.value);
        if (value === null) useful = false;
        else f.average = { value, roundTo: num(v.roundTo) ?? 10 };
        break;
      }
      case "top_items_share": {
        const share = percent(v.share);
        if (share === null) useful = false;
        else f.topShare = { count: Number(v.count), share };
        break;
      }
      case "reveal_item": {
        const value = num(v.value);
        if (c.variant === "none" || value === null) {
          useful = false; // reveals no value
          break;
        }
        f.count.atLeast(1);
        f.items.atLeast(value);
        if (v.pick === "most_valuable") {
          f.itemMax = Math.min(f.itemMax, value);
          f.mostValuable = value;
        }
        if (v.pick === "least_valuable") f.itemMin = Math.max(f.itemMin, value);
        break;
      }
      case "reveal_items":
      case "scan_area": {
        // Distinct items: at least this many, worth at least their total.
        f.count.atLeast(Number(v.count));
        const value = num(v.value);
        if (value === null) useful = Number(v.count) > 0;
        else f.items.atLeast(value);
        break;
      }
      case "line_scan":
        if (Number(v.filled) > 0) f.count.atLeast(1);
        else useful = false;
        break;
      default:
        useful = false; // top_category, compare_categories, quadrant_value: no bound on value
    }
    if (useful) f.used++;
  }

  // Different categories hold different items, so their counts and values add up.
  f.count.atLeast([...categoryCounts.values()].reduce((a, b) => a + b, 0));
  f.items.atLeast([...categoryValues.values()].reduce((a, b) => a + b, 0));
  return f;
}

function cloneFacts(f: Facts): Facts {
  return {
    ...f,
    count: f.count.clone(),
    items: f.items.clone(),
    cash: f.cash.clone(),
    total: f.total.clone(),
    ratio: f.ratio.clone(),
  };
}

/** Works the facts into value ranges. With a prior, typical-box bounds narrow whatever the facts leave open. */
function solve(f: Facts, valueRanges: RarityValueRanges, prior: EstimatePrior | null): ValueRanges {
  const { items, cash, total, ratio } = f;
  const hardCount = f.count.clone();
  if (prior) f.count.softWithin(prior.itemCount);

  // Item value from rarities: every split of the items into rarities that fits the known counts.
  // Typical-box limits are dropped one by one if they leave no split that fits the facts.
  let split = prior ? rarityBounds(f, valueRanges, prior.rarityCounts) : null;
  split ??= rarityBounds(f, valueRanges, null);
  if (!split && prior) {
    f.count = hardCount;
    split = rarityBounds(f, valueRanges, null);
  }
  const { count } = f;
  if (split) {
    count.within(split.count.min, split.count.max);
    items.within(split.items.min, split.items.max);
  }
  if (Number.isFinite(f.itemMax)) items.atMost(count.hi * f.itemMax);
  items.atLeast(count.lo * f.itemMin);

  if (f.average) {
    // The true average is within half a rounding step of the shown one.
    const lo = Math.max(0, f.average.value - f.average.roundTo / 2);
    const hi = f.average.value + f.average.roundTo / 2;
    items.within(Math.ceil(lo * count.lo), Math.floor(hi * count.hi));
  }
  if (f.topShare && f.topShare.count === 1 && f.mostValuable !== null) {
    // The share is rounded to a whole percent.
    const lo = f.topShare.share - 0.005;
    const hi = f.topShare.share + 0.005;
    if (hi > 0) items.atLeast(Math.ceil(f.mostValuable / hi));
    if (lo > 0) items.atMost(Math.floor(f.mostValuable / lo));
  }
  if (prior) items.softWithin(prior.itemValue);

  // Cash = round(items × ratio), total = items + cash. Propagate until the bounds settle.
  for (let i = 0; i < 4; i++) {
    cash.within(Math.floor(items.lo * ratio.lo), Math.ceil(items.hi * ratio.hi));
    if (ratio.hi > 0) items.atLeast(Math.ceil((cash.lo - 0.5) / ratio.hi));
    if (ratio.lo > 0) items.atMost(Math.floor((cash.hi + 0.5) / ratio.lo));
    total.within(items.lo + cash.lo, items.hi + cash.hi);
    items.within(total.lo - cash.hi, total.hi - cash.lo);
    cash.within(total.lo - items.hi, total.hi - items.lo);
  }

  const range = (b: Bound): Range => {
    const min = Math.max(0, Math.floor(b.lo));
    return { min, max: Math.max(min, Math.ceil(b.hi)) };
  };
  return { total: range(total), items: range(items), cash: range(cash) };
}

export function estimateBoxValue(
  clues: ClueAnswer[],
  valueRanges: RarityValueRanges,
  prior: EstimatePrior | null = null,
): BoxEstimate {
  const facts = readClues(clues);
  return {
    guaranteed: solve(cloneFacts(facts), valueRanges, null),
    likely: prior ? solve(cloneFacts(facts), valueRanges, prior) : null,
    cluesUsed: facts.used,
  };
}

/**
 * Bounds on the item count and total item value over every split of the items into rarities that fits the
 * known per-rarity counts, the "at least rarity X" counts and the item count bounds. `typical` limits the
 * count of rarities the clues don't pin down. Dynamic programming over rarities from the top (Z) down, keyed
 * by how many items are placed so far. Null if no split fits.
 */
function rarityBounds(
  f: Facts,
  valueRanges: RarityValueRanges,
  typical: Record<ItemRarity, Range> | null,
): { count: Range; items: Range } | null {
  const maxN = Math.min(f.count.hi, CELLS);
  // dp[s] = value range of the rarities handled so far, with s items among them.
  let dp = new Map<number, Range>([[0, { min: 0, max: 0 }]]);
  for (const rarity of [...ITEM_RARITIES].reverse()) {
    const known = f.rarityCount[rarity];
    const knownValue = f.rarityValue[rarity];
    const range = valueRanges[rarity];
    // Per-item bounds, tightened by the most / least valuable item when known.
    const lo = Math.max(range.min, f.itemMin);
    const hi = Math.min(range.max, f.itemMax);
    const possible = lo <= hi || knownValue !== undefined;
    const need = f.atLeastCount[rarity];
    const next = new Map<number, Range>();
    for (const [s, r] of dp) {
      const from = known ?? typical?.[rarity].min ?? 0;
      const to = known ?? (possible ? Math.min(maxN - s, typical?.[rarity].max ?? Infinity) : 0);
      for (let n = from; n <= to; n++) {
        if (n > 0 && !possible) break;
        const total = s + n;
        if (total > maxN) break;
        if (need !== undefined && total !== need) continue;
        const add: Range =
          knownValue !== undefined ? { min: knownValue, max: knownValue } : { min: n * lo, max: n * hi };
        const prev = next.get(total);
        next.set(total, {
          min: Math.min(prev?.min ?? Infinity, r.min + add.min),
          max: Math.max(prev?.max ?? -Infinity, r.max + add.max),
        });
      }
    }
    dp = next;
  }
  let result: { count: Range; items: Range } | null = null;
  for (const [s, r] of dp) {
    if (s < f.count.lo || s > f.count.hi) continue;
    result = result
      ? {
          count: { min: Math.min(result.count.min, s), max: Math.max(result.count.max, s) },
          items: { min: Math.min(result.items.min, r.min), max: Math.max(result.items.max, r.max) },
        }
      : { count: { min: s, max: s }, items: { ...r } };
  }
  return result;
}
