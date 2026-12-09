// Rarity drop rates: validation shared by the admin page and the API.
import { z } from "zod";
import { ITEM_RARITIES, RATE_TOTAL_BP, type ItemRarity } from "./game-constants";

export type RarityRates = Record<ItemRarity, number>;

const rateBp = z.int("Must be a whole number of basis points").min(0, "Cannot be negative").max(RATE_TOTAL_BP);

/** Body of PUT /api/rarity-rates: every rarity's rate in basis points; must sum to 100%. */
export const rarityRatesSchema = z
  .object(Object.fromEntries(ITEM_RARITIES.map((r) => [r, rateBp])) as Record<ItemRarity, typeof rateBp>)
  .refine((rates) => sumRates(rates) === RATE_TOTAL_BP, { message: "Rates must add up to 100%" });

export function sumRates(rates: RarityRates): number {
  return ITEM_RARITIES.reduce((sum, r) => sum + rates[r], 0);
}

/** 1234 bp → "12.34%". */
export function formatRateBp(bp: number): string {
  return `${(bp / 100).toFixed(2).replace(/\.?0+$/, "")}%`;
}
