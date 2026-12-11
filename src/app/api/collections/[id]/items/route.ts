import { handle, parseBody } from "@/server/http";
import { setCollectionItems } from "@/server/collections";
import { collectionItemsInputSchema } from "@/shared/collections";

/** PUT /api/collections/:id/items: replace the collection's items. Body: CollectionItemsInput. */
export async function PUT(request: Request, ctx: RouteContext<"/api/collections/[id]/items">) {
  const { id } = await ctx.params;
  return handle(async () => {
    const input = await parseBody(request, collectionItemsInputSchema);
    if (input instanceof Response) return input;
    return Response.json(setCollectionItems(id, input.itemIds));
  });
}
