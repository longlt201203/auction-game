import { connection } from "next/server";
import { handle, parseBody } from "@/server/http";
import { getRarityRates, saveRarityRates } from "@/server/rarity-rates";
import { rarityRatesSchema } from "@/shared/rarity-rates";

/** GET /api/rarity-rates: current rate per rarity in basis points (defaults for unsaved rarities). */
export async function GET() {
  await connection();
  return handle(() => Response.json(getRarityRates()));
}

/** PUT /api/rarity-rates: replace all rates. Body: RarityRates (basis points, sum = 10000). */
export async function PUT(request: Request) {
  return handle(async () => {
    const rates = await parseBody(request, rarityRatesSchema);
    if (rates instanceof Response) return rates;
    return Response.json(saveRarityRates(rates));
  });
}
