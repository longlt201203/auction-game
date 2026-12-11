import { connection } from "next/server";
import { deleteCollection, getCollection, updateCollection } from "@/server/collections";
import { handle, parseBody } from "@/server/http";
import { collectionInputSchema } from "@/shared/collections";

/** GET /api/collections/:id */
export async function GET(_request: Request, ctx: RouteContext<"/api/collections/[id]">) {
  await connection();
  const { id } = await ctx.params;
  return handle(() => Response.json(getCollection(id)));
}

/** PUT /api/collections/:id: replace the name, description and cover. Body: CollectionInput. */
export async function PUT(request: Request, ctx: RouteContext<"/api/collections/[id]">) {
  const { id } = await ctx.params;
  return handle(async () => {
    const input = await parseBody(request, collectionInputSchema);
    if (input instanceof Response) return input;
    return Response.json(await updateCollection(id, input));
  });
}

/** DELETE /api/collections/:id: the items stay in the catalog. */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/collections/[id]">) {
  const { id } = await ctx.params;
  return handle(async () => {
    await deleteCollection(id);
    return new Response(null, { status: 204 });
  });
}
