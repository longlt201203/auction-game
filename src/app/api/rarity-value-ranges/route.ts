import { connection } from "next/server";
import { handle, parseBody } from "@/server/http";
import { getRarityValueRanges, saveRarityValueRanges } from "@/server/rarity-value-ranges";
import { rarityValueRangesSchema } from "@/shared/rarity-value-ranges";

/** GET /api/rarity-value-ranges: { min, max } item value per rarity (defaults for unsaved rarities). */
export async function GET() {
  await connection();
  return handle(() => Response.json(getRarityValueRanges()));
}

/** PUT /api/rarity-value-ranges: replace all ranges. Body: RarityValueRanges (min <= max for each). */
export async function PUT(request: Request) {
  return handle(async () => {
    const ranges = await parseBody(request, rarityValueRangesSchema);
    if (ranges instanceof Response) return ranges;
    return Response.json(saveRarityValueRanges(ranges));
  });
}
