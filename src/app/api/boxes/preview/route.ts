import { z } from "zod";
import { previewBox } from "@/server/boxes/service";
import { handle, parseBody } from "@/server/http";

const previewSchema = z.object({
  seed: z.int("Seed must be a whole number").min(0).max(4_294_967_295).optional(),
});

/**
 * POST /api/boxes/preview: generate a mystery box from the current catalog and rarity rates without saving it,
 * plus the clues it would produce (src/config/clues.json).
 * Body: { seed?: number }. Same seed + catalog + rates → same box. 409 if nothing can be drawn.
 */
export async function POST(request: Request) {
  return handle(async () => {
    const body = await parseBody(request, previewSchema);
    if (body instanceof Response) return body;
    return Response.json(previewBox(body.seed));
  });
}
