// Rarity drop rates used by box generation. Used by the HTTP API in src/app/api/rarity-rates/.
import { getDb } from "@/server/db";
import { rarityRates } from "@/server/db/schema";
import { DEFAULT_RARITY_RATES_BP, ITEM_RARITIES } from "@/shared/game-constants";
import type { RarityRates } from "@/shared/rarity-rates";

/** Current rates; rarities without a saved row use the defaults. */
export function getRarityRates(): RarityRates {
  const rates: RarityRates = { ...DEFAULT_RARITY_RATES_BP };
  for (const row of getDb().select().from(rarityRates).all()) rates[row.rarity] = row.rateBp;
  return rates;
}

/** Saves all rates at once. Callers must validate with rarityRatesSchema (sum = 100%) first. */
export function saveRarityRates(rates: RarityRates): RarityRates {
  const db = getDb();
  const now = new Date();
  db.transaction((tx) => {
    for (const rarity of ITEM_RARITIES) {
      tx.insert(rarityRates)
        .values({ rarity, rateBp: rates[rarity], updatedAt: now })
        .onConflictDoUpdate({ target: rarityRates.rarity, set: { rateBp: rates[rarity], updatedAt: now } })
        .run();
    }
  });
  return getRarityRates();
}
