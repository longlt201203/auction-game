import { connection } from "next/server";
import { handle, parseBody } from "@/server/http";
import { createItem, listItems } from "@/server/items";
import { itemInputSchema } from "@/shared/items";

/** GET /api/items: list the whole catalog, sorted by name. */
export async function GET() {
  // Always read at request time: with Cache Components a GET handler would otherwise be prerendered at build.
  await connection();
  return handle(() => Response.json(listItems()));
}

/** POST /api/items: create an item. Body: ItemInput. */
export async function POST(request: Request) {
  return handle(async () => {
    const input = await parseBody(request, itemInputSchema);
    if (input instanceof Response) return input;
    return Response.json(createItem(input), { status: 201 });
  });
}
