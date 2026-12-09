// Value range per rarity: validation shared by the admin page and the API.
import { z } from "zod";
import { ITEM_RARITIES, MAX_ITEM_VALUE, type ItemRarity } from "./game-constants";

export type ValueRange = { min: number; max: number };
export type RarityValueRanges = Record<ItemRarity, ValueRange>;

const value = z.int("Must be a whole number").min(0, "Cannot be negative").max(MAX_ITEM_VALUE, "Value is too large");

const rangeSchema = z
  .object({ min: value, max: value })
  .refine((r) => r.max >= r.min, { message: "Max must be at least min", path: ["max"] });

/** Body of PUT /api/rarity-value-ranges: a { min, max } range for every rarity. */
export const rarityValueRangesSchema = z.object(
  Object.fromEntries(ITEM_RARITIES.map((r) => [r, rangeSchema])) as Record<ItemRarity, typeof rangeSchema>,
);
