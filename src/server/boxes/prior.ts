// Estimate prior: what boxes generated with given settings usually look like, for the players' "likely" value
// estimate (src/shared/estimate.ts). Found by generating sample boxes; only public settings go in (catalog,
// rarity rates and value ranges), never the game's own box.
import type { EstimatePrior, Range } from "@/shared/estimate";
import { ITEM_RARITIES, type ItemRarity } from "@/shared/game-constants";
import type { ItemDefinition } from "@/shared/items";
import type { RarityRates } from "@/shared/rarity-rates";
import type { RarityValueRanges } from "@/shared/rarity-value-ranges";
import type { BoxSize } from "@/shared/box-size";
import { generateBox } from "./generate";

/** Boxes sampled, and the share of them each typical range leaves out on each side. */
export const PRIOR_SAMPLES = 600;
export const PRIOR_TAIL = 0.05;

/** The central range of `values`, leaving out PRIOR_TAIL of them on each side. */
function central(values: number[]): Range {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))];
  return { min: at(PRIOR_TAIL), max: at(1 - PRIOR_TAIL) };
}

export function simulateEstimatePrior({
  catalog,
  rates,
  valueRanges,
  size,
  samples = PRIOR_SAMPLES,
  firstSeed = 1,
}: {
  catalog: ItemDefinition[];
  rates: RarityRates;
  valueRanges: RarityValueRanges;
  size: BoxSize;
  samples?: number;
  firstSeed?: number;
}): EstimatePrior {
  const itemCounts: number[] = [];
  const itemValues: number[] = [];
  const categoryNames = [...new Set(catalog.map((i) => i.category.name))];
  const categoryCounts = Object.fromEntries(categoryNames.map((name) => [name, [] as number[]]));
  const rarityCounts = Object.fromEntries(ITEM_RARITIES.map((r) => [r, [] as number[]])) as Record<ItemRarity, number[]>;
  for (let i = 0; i < samples; i++) {
    const box = generateBox({ catalog, rates, valueRanges, size, seed: firstSeed + i });
    itemCounts.push(box.items.length);
    itemValues.push(box.totalItemValue);
    for (const r of ITEM_RARITIES) rarityCounts[r].push(box.items.filter((item) => item.rarity === r).length);
    for (const name of categoryNames) {
      categoryCounts[name].push(box.items.filter((item) => item.category.name === name).length);
    }
  }
  return {
    itemCount: central(itemCounts),
    itemValue: central(itemValues),
    categoryCounts: Object.fromEntries(categoryNames.map((name) => [name, central(categoryCounts[name])])),
    rarityCounts: Object.fromEntries(ITEM_RARITIES.map((r) => [r, central(rarityCounts[r])])) as Record<
      ItemRarity,
      Range
    >,
  };
}
