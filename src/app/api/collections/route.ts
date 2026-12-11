import { connection } from "next/server";
import { createCollection, listCollections } from "@/server/collections";
import { handle, parseBody } from "@/server/http";
import { collectionInputSchema } from "@/shared/collections";

/** GET /api/collections: all collections sorted by name, each with its item ids. */
export async function GET() {
  await connection();
  return handle(() => Response.json(listCollections()));
}

/** POST /api/collections: create an empty collection. Body: CollectionInput. 409 if the name is taken (ignoring case). */
export async function POST(request: Request) {
  return handle(async () => {
    const input = await parseBody(request, collectionInputSchema);
    if (input instanceof Response) return input;
    return Response.json(createCollection(input), { status: 201 });
  });
}
