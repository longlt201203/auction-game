// Value estimate: a range for a box's total value (items + cash), from the clues a player knows plus the public
// generation rules (grid size, item sizes, value range per rarity, category multipliers, cash ratio bounds).
//
// Two ranges are computed:
// - guaranteed: every bound follows from a clue answer or a rule, so the true value is always inside it. It is
//   very wide until a player knows a lot (in theory a box could hold one top-rarity item per cell).
// - likely: the same bounds, narrowed by what boxes generated with this game's settings usually look like
//   (EstimatePrior: typical item count, rarity mix and item value, simulated by the server at game start).
//   Clue facts always win: a typical-box bound that contradicts them is dropped. The true value is inside the
//   likely range most of the time but not always; `bun run clues:check` measures how often.
//
// Category multipliers: an item is worth round(base value × its category's multiplier). The clues say how many
// items some categories hold (exactly, or at most / at least), and sometimes their total value. The estimate
// pairs items with multipliers in the most and least favourable way those counts allow (see Slots), and adds
// the categories whose total is known exactly.
// Pure, so it runs in the browser on every view.
import {
  ITEM_RARITIES,
  ITEM_SIZE_MAX,
  MAX_CASH_RATIO_BP,
  MIN_CASH_RATIO_BP,
  applyCategoryMultiplier,
  type ItemRarity,
} from "./game-constants";
import type { BoxValueModel, KnownClue } from "./game";
import type { RarityValueRanges } from "./rarity-value-ranges";

export interface Range {
  min: number;
  max: number;
}

/** What boxes generated with a game's settings usually look like: a central range per quantity. */
export interface EstimatePrior {
  itemCount: Range;
  /** Items per category, by name. Optional: games started before category multipliers have none. */
  categoryCounts?: Record<string, Range>;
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

/** A category box generation can draw from (it has catalog items), with its value multiplier. */
export interface CategoryFactor {
  name: string;
  /** 10000 = ×1. */
  multiplierBp: number;
}

/** A catalog item, as far as the value ranges go: the rarities it may get and its fixed price. */
export interface ItemValueFactor {
  rarities: readonly ItemRarity[];
  fixedPrice: number | null;
  /** Its category's multiplier; 10000 = ×1. */
  multiplierBp: number;
}

/**
 * The value ranges the estimate works with: the rarity ranges, widened so that every fixed-price item (which is
 * worth its price whatever its rarity, without the multiplier) still fits "base value × its category's
 * multiplier" for each rarity it may get. With base = price ÷ multiplier, floor and ceil keep round(base ×
 * multiplier) on the right side of the price, so every bound the estimate draws from these stays guaranteed.
 */
export function widenValueRanges(valueRanges: RarityValueRanges, items: readonly ItemValueFactor[]): RarityValueRanges {
  const ranges = Object.fromEntries(ITEM_RARITIES.map((r) => [r, { ...valueRanges[r] }])) as RarityValueRanges;
  for (const item of items) {
    if (item.fixedPrice === null) continue;
    const base = (item.fixedPrice * 10_000) / item.multiplierBp;
    for (const r of item.rarities) {
      ranges[r].min = Math.min(ranges[r].min, Math.floor(base));
      ranges[r].max = Math.max(ranges[r].max, Math.ceil(base));
    }
  }
  return ranges;
}

/** widenValueRanges for a game's value model (its catalog snapshot). */
export function modelValueRanges(model: Pick<BoxValueModel, "valueRanges" | "catalog">): RarityValueRanges {
  return widenValueRanges(
    model.valueRanges,
    model.catalog.flatMap((c) =>
      c.items.map((item) => ({
        // Games started before these existed have neither: every rarity, no fixed price.
        rarities: item.rarities ?? ITEM_RARITIES,
        fixedPrice: item.fixedPrice ?? null,
        multiplierBp: c.valueMultiplierBp,
      })),
    ),
  );
}

/** What the clues say about one category's items. */
interface CategoryFacts {
  count: Bound;
  /** Exact total value, when known. */
  value: number | null;
}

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
  /** By category name. */
  categories: Map<string, CategoryFacts>;
  /** Every category in the catalog has at least one item. */
  allCategoriesPresent: boolean;
  used: number;
  /** Cells in the box: the most items it can hold. */
  cells: number;
}

function readClues(clues: ClueAnswer[], categoryNames: ReadonlySet<string>, cells: number): Facts {
  const f: Facts = {
    count: new Bound(0, cells),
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
    categories: new Map(),
    allCategoriesPresent: false,
    used: 0,
    cells,
  };
  const category = (name: string): CategoryFacts => {
    let c = f.categories.get(name);
    if (!c) f.categories.set(name, (c = { count: new Bound(0, f.cells), value: null }));
    return c;
  };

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
      case "large_item_count":
        f.count.atLeast(Number(v.count));
        break;
      case "distinct_categories":
        f.count.atLeast(Number(v.count));
        if (Number(v.count) === Number(v.total)) f.allCategoriesPresent = true;
        break;
      case "value_above_count": {
        const n = Number(v.count);
        f.count.atLeast(n);
        f.items.atLeast(n * (Number(v.threshold) + 1));
        break;
      }
      case "category_count":
        category(String(v.category)).count.exactly(Number(v.count));
        break;
      case "category_value": {
        const facts = category(String(v.category));
        facts.count.exactly(Number(v.count));
        facts.value = c.variant === "none" ? 0 : Number(v.value);
        break;
      }
      case "top_category": {
        // {category} is one name, or the tied names joined with ", " ({count} and {value} are the first one's).
        const whole = String(v.category);
        const names = categoryNames.has(whole) ? [whole] : whole.split(", ");
        if (!names.every((n) => categoryNames.has(n))) {
          useful = false;
          break;
        }
        const count = Number(v.count);
        const value = Number(v.value);
        const first = category(names[0]);
        first.count.exactly(count);
        first.value = value;
        if (v.by === "count") {
          // The tied categories share the top count; every other one has fewer items.
          for (const name of names) category(name).count.exactly(count);
          for (const name of categoryNames) if (!names.includes(name)) category(name).count.atMost(count - 1);
        } else if (v.by === "value") {
          for (const name of names) category(name).value = value;
        }
        break;
      }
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
        useful = false; // compare_categories, quadrant_value: no bound on value
    }
    if (useful) f.used++;
  }

  // Different categories hold different items, so their counts and values add up.
  let knownValue = 0;
  for (const c of f.categories.values()) {
    f.count.atLeast(c.count.lo);
    knownValue += c.value ?? 0;
  }
  f.items.atLeast(knownValue);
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
    categories: new Map([...f.categories].map(([name, c]) => [name, { ...c, count: c.count.clone() }])),
  };
}

/**
 * Multipliers to pair with the items, as factors (1 = ×1), for the DP in rarityBounds, which places items from
 * the highest rarity down. Position i is the i-th item placed.
 * - hi[i] is at least the i-th largest multiplier of any item mix the category counts allow: fill positions
 *   with the highest-multiplier categories first, each up to its maximum count.
 * - lo[i] is at most the i-th smallest, filling with the lowest multipliers first.
 * When higher rarities are worth more (both range ends rise with rarity), pairing the most valuable items with
 * hi (for the maximum) or lo (for the minimum) is the extreme case (rearrangement inequality). Otherwise every
 * position gets the overall highest / lowest multiplier. Stored as prefix sums.
 */
interface Slots {
  hiSum: number[];
  loSum: number[];
  maxFactor: number;
  minFactor: number;
}

interface CategoryBounds {
  factor: number;
  lo: number;
  hi: number;
}

function makeSlots(categories: CategoryBounds[], valueRanges: RarityValueRanges, cells: number): Slots {
  const usable = categories.filter((c) => c.hi > 0);
  if (usable.length === 0) usable.push({ factor: 1, lo: 0, hi: cells });
  const fill = (ordered: CategoryBounds[]) => {
    const seq: number[] = [];
    for (const c of ordered) for (let k = 0; k < c.hi && seq.length < cells; k++) seq.push(c.factor);
    // Past the most items the counts allow: unreachable, but keep it safe.
    while (seq.length < cells) seq.push(ordered[0].factor);
    return seq;
  };
  let hi = fill([...usable].sort((a, b) => b.factor - a.factor));
  let lo = fill([...usable].sort((a, b) => a.factor - b.factor));
  const maxFactor = hi[0];
  const minFactor = lo[0];
  const rising = ITEM_RARITIES.every(
    (r, i) =>
      i === 0 ||
      (valueRanges[r].min >= valueRanges[ITEM_RARITIES[i - 1]].min &&
        valueRanges[r].max >= valueRanges[ITEM_RARITIES[i - 1]].max),
  );
  if (!rising) {
    hi = hi.map(() => maxFactor);
    lo = lo.map(() => minFactor);
  }
  const prefix = (seq: number[]) => seq.reduce((acc, x) => (acc.push(acc[acc.length - 1] + x), acc), [0]);
  return { hiSum: prefix(hi), loSum: prefix(lo), maxFactor, minFactor };
}

/** Count bounds per catalog category; with no catalog, one ×1 category. */
function categoryBounds(f: Facts, catalog: CategoryFactor[], skip: ReadonlySet<string> = new Set()): CategoryBounds[] {
  if (catalog.length === 0) return [{ factor: 1, lo: 0, hi: f.cells }];
  return catalog
    .filter((c) => !skip.has(c.name))
    .map((c) => {
      const facts = f.categories.get(c.name);
      return {
        factor: c.multiplierBp / 10_000,
        lo: Math.max(f.allCategoriesPresent ? 1 : 0, facts?.count.lo ?? 0),
        hi: Math.min(f.cells, facts?.count.hi ?? f.cells),
      };
    });
}

/** Works the facts into value ranges. With a prior, typical-box bounds narrow whatever the facts leave open. */
function solve(
  f: Facts,
  valueRanges: RarityValueRanges,
  catalog: CategoryFactor[],
  prior: EstimatePrior | null,
): ValueRanges {
  const { items, cash, total, ratio } = f;
  // Every item belongs to a catalog category.
  const bounds = categoryBounds(f, catalog);
  f.count.within(
    bounds.reduce((sum, c) => sum + c.lo, 0),
    bounds.reduce((sum, c) => sum + c.hi, 0),
  );
  const hardSlots = makeSlots(bounds, valueRanges, f.cells);
  const hardCount = f.count.clone();
  if (prior) f.count.softWithin(prior.itemCount);
  // Typical item count per category narrows the ones the clues leave open (never against a clue).
  const typicalCategories = prior?.categoryCounts;
  const slots = typicalCategories
    ? makeSlots(
        categoryBounds(f, catalog).map((c, i) => {
          const typical = typicalCategories[catalog[i]?.name];
          if (!typical) return c;
          const b = new Bound(c.lo, c.hi);
          b.softWithin(typical);
          return { ...c, lo: b.lo, hi: b.hi };
        }),
        valueRanges,
        f.cells,
      )
    : hardSlots;

  // Item value from rarities: every split of the items into rarities that fits the known counts.
  // Typical-box limits are dropped one by one if they leave no split that fits the facts.
  let split = prior ? rarityBounds(f, valueRanges, slots, prior.rarityCounts) : null;
  split ??= rarityBounds(f, valueRanges, slots, null);
  if (!split && prior) {
    f.count = hardCount;
    split = rarityBounds(f, valueRanges, hardSlots, null);
  }
  const { count } = f;
  if (split) {
    count.within(split.count.min, split.count.max);
    items.within(split.items.min, split.items.max);
  }

  // Categories whose count and total value are both known add exactly that; bound only the other items. Their
  // rarities are unknown, so this pass drops the rarity facts (the pass above keeps them; both bounds hold).
  const settled = catalog.filter((c) => {
    const facts = f.categories.get(c.name);
    return facts && facts.value !== null && facts.count.lo === facts.count.hi;
  });
  if (settled.length > 0) {
    const settledNames = new Set(settled.map((c) => c.name));
    let settledCount = 0;
    let settledValue = 0;
    for (const name of settledNames) {
      const facts = f.categories.get(name)!;
      settledCount += facts.count.lo;
      settledValue += facts.value!;
    }
    const restBounds = categoryBounds(f, catalog, settledNames);
    const rest: Facts = {
      ...f,
      count: new Bound(Math.max(0, count.lo - settledCount), count.hi - settledCount),
      rarityCount: {},
      rarityValue: {},
      atLeastCount: {},
    };
    rest.count.within(
      restBounds.reduce((sum, c) => sum + c.lo, 0),
      restBounds.reduce((sum, c) => sum + c.hi, 0),
    );
    const restSplit = rest.count.lo <= rest.count.hi ? rarityBounds(rest, valueRanges, makeSlots(restBounds, valueRanges, f.cells), null) : null;
    if (restSplit) {
      count.within(restSplit.count.min + settledCount, restSplit.count.max + settledCount);
      items.within(restSplit.items.min + settledValue, restSplit.items.max + settledValue);
    }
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

/**
 * `valueRanges`: the base value range per rarity. `catalog`: the categories box generation draws from, with
 * their multipliers (empty = every item ×1). `cells`: the box's width × height.
 */
export function estimateBoxValue(
  clues: ClueAnswer[],
  valueRanges: RarityValueRanges,
  catalog: CategoryFactor[],
  cells: number,
  prior: EstimatePrior | null = null,
): BoxEstimate {
  const facts = readClues(clues, new Set(catalog.map((c) => c.name)), cells);
  return {
    guaranteed: solve(cloneFacts(facts), valueRanges, catalog, null),
    likely: prior ? solve(cloneFacts(facts), valueRanges, catalog, prior) : null,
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
  slots: Slots,
  typical: Record<ItemRarity, Range> | null,
): { count: Range; items: Range } | null {
  const maxN = Math.min(f.count.hi, f.cells);
  // dp[s] = value range of the rarities handled so far, with s items among them.
  let dp = new Map<number, Range>([[0, { min: 0, max: 0 }]]);
  // Items of rarities whose total value is known take no multiplier position: positions are s minus these.
  let unpositioned = 0;
  for (const rarity of [...ITEM_RARITIES].reverse()) {
    const known = f.rarityCount[rarity];
    const knownValue = f.rarityValue[rarity];
    const range = valueRanges[rarity];
    // Whether an item of this rarity can exist at all, given the most / least valuable item when known.
    // round(base × factor) is within half a unit of base × factor.
    const possible =
      knownValue !== undefined ||
      Math.max(range.min * slots.minFactor - 0.5, f.itemMin) <= Math.min(range.max * slots.maxFactor + 0.5, f.itemMax);
    const need = f.atLeastCount[rarity];
    const next = new Map<number, Range>();
    for (const [s, r] of dp) {
      const from = known ?? typical?.[rarity].min ?? 0;
      const to = known ?? (possible ? Math.min(maxN - s, typical?.[rarity].max ?? Infinity) : 0);
      const at = s - unpositioned;
      for (let n = from; n <= to; n++) {
        if (n > 0 && !possible) break;
        const total = s + n;
        if (total > maxN) break;
        if (need !== undefined && total !== need) continue;
        let add: Range;
        if (knownValue !== undefined) add = { min: knownValue, max: knownValue };
        else if (n === 0) add = { min: 0, max: 0 }; // and n × Infinity would be NaN
        else {
          const hiFactors = slots.hiSum[at + n] - slots.hiSum[at];
          const loFactors = slots.loSum[at + n] - slots.loSum[at];
          add = {
            min: Math.max(0, n * f.itemMin, range.min * loFactors - n / 2),
            max: Math.min(n * f.itemMax, range.max * hiFactors + n / 2),
          };
        }
        const prev = next.get(total);
        next.set(total, {
          min: Math.min(prev?.min ?? Infinity, r.min + add.min),
          max: Math.max(prev?.max ?? -Infinity, r.max + add.max),
        });
      }
    }
    if (knownValue !== undefined) unpositioned += known ?? 0;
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

/**
 * The possible value of one item, from what is known about it: its rarity's value range (every rarity's when
 * unknown) times its category's multiplier (the lowest and highest of the catalog when unknown, or when the
 * category isn't in it). Guaranteed by the rules: the item's real value is always inside.
 */
export function estimateItemValue(
  item: { rarity?: ItemRarity; category?: string },
  valueRanges: RarityValueRanges,
  categories: CategoryFactor[],
): Range {
  const ranges = item.rarity ? [valueRanges[item.rarity]] : ITEM_RARITIES.map((r) => valueRanges[r]);
  const known = item.category === undefined ? undefined : categories.find((c) => c.name === item.category);
  const multipliers = known ? [known.multiplierBp] : categories.map((c) => c.multiplierBp);
  if (multipliers.length === 0) multipliers.push(10_000);
  const base = { min: Math.min(...ranges.map((r) => r.min)), max: Math.max(...ranges.map((r) => r.max)) };
  return {
    min: applyCategoryMultiplier(base.min, Math.min(...multipliers)),
    max: applyCategoryMultiplier(base.max, Math.max(...multipliers)),
  };
}
