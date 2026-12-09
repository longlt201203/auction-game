// Value range per rarity used by box generation. Used by the HTTP API in src/app/api/rarity-value-ranges/.
import { getDb } from "@/server/db";
import { rarityValueRanges } from "@/server/db/schema";
import { DEFAULT_RARITY_VALUE_RANGES, ITEM_RARITIES } from "@/shared/game-constants";
import type { RarityValueRanges } from "@/shared/rarity-value-ranges";

/** Current ranges; rarities without a saved row use the defaults. */
export function getRarityValueRanges(): RarityValueRanges {
  const ranges = Object.fromEntries(
    ITEM_RARITIES.map((r) => [r, { ...DEFAULT_RARITY_VALUE_RANGES[r] }]),
  ) as RarityValueRanges;
  for (const row of getDb().select().from(rarityValueRanges).all()) {
    ranges[row.rarity] = { min: row.minValue, max: row.maxValue };
  }
  return ranges;
}

/** Saves all ranges at once. Callers must validate with rarityValueRangesSchema (min <= max) first. */
export function saveRarityValueRanges(ranges: RarityValueRanges): RarityValueRanges {
  const now = new Date();
  getDb().transaction((tx) => {
    for (const rarity of ITEM_RARITIES) {
      const { min, max } = ranges[rarity];
      tx.insert(rarityValueRanges)
        .values({ rarity, minValue: min, maxValue: max, updatedAt: now })
        .onConflictDoUpdate({ target: rarityValueRanges.rarity, set: { minValue: min, maxValue: max, updatedAt: now } })
        .run();
    }
  });
  return getRarityValueRanges();
}
