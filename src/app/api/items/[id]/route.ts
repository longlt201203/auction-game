import { connection } from "next/server";
import { handle, parseBody } from "@/server/http";
import { deleteItem, getItem, setItemEnabled, updateItem } from "@/server/items";
import { enabledInputSchema } from "@/shared/categories";
import { itemInputSchema } from "@/shared/items";

/** GET /api/items/:id */
export async function GET(_request: Request, ctx: RouteContext<"/api/items/[id]">) {
  await connection();
  const { id } = await ctx.params;
  return handle(() => Response.json(getItem(id)));
}

/** PUT /api/items/:id: replace all editable fields. Body: ItemInput. */
export async function PUT(request: Request, ctx: RouteContext<"/api/items/[id]">) {
  const { id } = await ctx.params;
  return handle(async () => {
    const input = await parseBody(request, itemInputSchema);
    if (input instanceof Response) return input;
    return Response.json(await updateItem(id, input));
  });
}

/** PATCH /api/items/:id: turn the item on or off. Body: EnabledInput. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/items/[id]">) {
  const { id } = await ctx.params;
  return handle(async () => {
    const input = await parseBody(request, enabledInputSchema);
    if (input instanceof Response) return input;
    return Response.json(setItemEnabled(id, input.enabled));
  });
}

/** DELETE /api/items/:id: 409 if the item is placed in any mystery box. */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/items/[id]">) {
  const { id } = await ctx.params;
  return handle(async () => {
    await deleteItem(id);
    return new Response(null, { status: 204 });
  });
}
