// Pure mystery box generator: no DB or I/O, deterministic for a given seed + catalog + rates + value ranges.
//
// Catalog items are identity only (name, category, picture). Each placement generates its own attributes:
//   1. Pick a target fill in [minFill, maxFill] of the grid and whether the box holds cash.
//   2. Repeatedly draw a placement:
//      - rarity: weighted by the rarity rates, among rarities at least one catalog item allows (an item's
//        `rarities`); a rarity no item allows is never drawn, and the others share its weight;
//      - category: uniform among categories that have an item allowing that rarity; item: uniform among those
//        items in that category;
//      - size: width and height each uniform in [ITEM_SIZE_MIN, ITEM_SIZE_MAX];
//      - value: the item's fixed price when it has one (no multiplier); otherwise a uniform integer in the
//        rarity's value range, times the category's value multiplier.
//   3. Put it at a uniformly random free position. A size that fits nowhere counts as a failure;
//      stop at the target fill or after too many consecutive failures.
//   4. Cash, if any: ratio uniform in [1%, 40%] of the total item value.
import {
  BOX_GENERATION,
  DEFAULT_BOX_SIZE,
  ITEM_RARITIES,
  ITEM_SIZE_MAX,
  ITEM_SIZE_MIN,
  MAX_CASH_RATIO_BP,
  MIN_CASH_RATIO_BP,
  applyCategoryMultiplier,
  computeCashValue,
  type ItemRarity,
} from "@/shared/game-constants";
import type { GeneratedBox, PlacedItem } from "@/shared/boxes";
import type { ItemDefinition } from "@/shared/items";
import type { BoxSize } from "@/shared/box-size";
import type { RarityRates } from "@/shared/rarity-rates";
import type { RarityValueRanges } from "@/shared/rarity-value-ranges";

export class BoxGenerationError extends Error {}

/** Seedable PRNG (mulberry32): returns floats in [0, 1). */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 4_294_967_296);
}

type Rng = () => number;

const randInt = (rng: Rng, minInclusive: number, maxInclusive: number) =>
  minInclusive + Math.floor(rng() * (maxInclusive - minInclusive + 1));

const pick = <T>(rng: Rng, list: readonly T[]): T => list[Math.floor(rng() * list.length)];

export interface GenerateBoxOptions {
  catalog: ItemDefinition[];
  rates: RarityRates;
  valueRanges: RarityValueRanges;
  /** Grid size (the admin setting); defaults to DEFAULT_BOX_SIZE. */
  size?: BoxSize;
  seed?: number;
}

export function generateBox({
  catalog,
  rates,
  valueRanges,
  size = DEFAULT_BOX_SIZE,
  seed = randomSeed(),
}: GenerateBoxOptions): GeneratedBox {
  const rng = createRng(seed);
  const { width: BOX_WIDTH, height: BOX_HEIGHT } = size;

  if (catalog.length === 0) throw new BoxGenerationError("No enabled items: the catalog is empty, or every item or category is disabled");
  // Per rarity, the items allowed to have it, by category. Sorted ids (and catalog order within a category) keep
  // draws deterministic for a seed.
  const pools = new Map<ItemRarity, { categories: string[]; byCategory: Map<string, ItemDefinition[]> }>();
  for (const rarity of ITEM_RARITIES) {
    const byCategory = new Map<string, ItemDefinition[]>();
    for (const item of catalog) {
      if (!item.rarities.includes(rarity)) continue;
      byCategory.set(item.categoryId, [...(byCategory.get(item.categoryId) ?? []), item]);
    }
    if (byCategory.size > 0) pools.set(rarity, { categories: [...byCategory.keys()].sort(), byCategory });
  }

  if (ITEM_RARITIES.every((r) => rates[r] <= 0)) throw new BoxGenerationError("Every rarity rate is 0%");
  const rarities = ITEM_RARITIES.filter((r) => rates[r] > 0 && pools.has(r));
  if (rarities.length === 0) {
    throw new BoxGenerationError("No enabled item allows any rarity whose rate is above 0%");
  }
  const totalWeight = rarities.reduce((sum, r) => sum + rates[r], 0);

  const drawRarity = (): ItemRarity => {
    let roll = rng() * totalWeight;
    for (const r of rarities) {
      roll -= rates[r];
      if (roll < 0) return r;
    }
    return rarities[rarities.length - 1];
  };

  const occupied = new Uint8Array(BOX_WIDTH * BOX_HEIGHT);
  const fits = (x: number, y: number, w: number, h: number) => {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) if (occupied[(y + dy) * BOX_WIDTH + x + dx]) return false;
    }
    return true;
  };
  const fill = (x: number, y: number, w: number, h: number) => {
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) occupied[(y + dy) * BOX_WIDTH + x + dx] = 1;
  };

  const totalCells = BOX_WIDTH * BOX_HEIGHT;
  const targetFill = BOX_GENERATION.minFill + rng() * (BOX_GENERATION.maxFill - BOX_GENERATION.minFill);
  const targetCells = Math.round(totalCells * targetFill);
  const hasCash = rng() < BOX_GENERATION.cashChance;

  const items: PlacedItem[] = [];
  let usedCells = 0;
  let failures = 0;

  while (usedCells < targetCells && failures < BOX_GENERATION.maxConsecutiveFailures) {
    // Draw every attribute before placing so the RNG sequence doesn't depend on grid state.
    const rarity = drawRarity();
    const pool = pools.get(rarity)!;
    const def = pick(rng, pool.byCategory.get(pick(rng, pool.categories))!);
    const width = randInt(rng, ITEM_SIZE_MIN, ITEM_SIZE_MAX);
    const height = randInt(rng, ITEM_SIZE_MIN, ITEM_SIZE_MAX);
    const range = valueRanges[rarity];
    // Drawn even for a fixed price, so the RNG sequence doesn't depend on which item was picked.
    const drawn = applyCategoryMultiplier(randInt(rng, range.min, range.max), def.category.valueMultiplierBp);
    const value = def.fixedPrice ?? drawn;

    const positions: [number, number][] = [];
    for (let y = 0; y + height <= BOX_HEIGHT; y++) {
      for (let x = 0; x + width <= BOX_WIDTH; x++) if (fits(x, y, width, height)) positions.push([x, y]);
    }
    if (positions.length === 0) {
      failures++;
      continue;
    }

    const [x, y] = pick(rng, positions);
    fill(x, y, width, height);
    items.push({
      itemDefinitionId: def.id,
      name: def.name,
      category: def.category,
      imageUrl: def.imageUrl,
      rarity,
      x,
      y,
      width,
      height,
      value,
    });
    usedCells += width * height;
    failures = 0;
  }

  const totalItemValue = items.reduce((sum, i) => sum + i.value, 0);
  const cashRatioBp = hasCash ? randInt(rng, MIN_CASH_RATIO_BP, MAX_CASH_RATIO_BP) : 0;
  const cashValue = computeCashValue(totalItemValue, cashRatioBp);

  // Reading order (top-to-bottom, left-to-right) for stable display and storage.
  items.sort((a, b) => a.y - b.y || a.x - b.x);

  return {
    seed,
    width: BOX_WIDTH,
    height: BOX_HEIGHT,
    items,
    totalItemValue,
    cashRatioBp,
    cashValue,
    totalValue: totalItemValue + cashValue,
  };
}
