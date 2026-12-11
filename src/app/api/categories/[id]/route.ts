import { connection } from "next/server";
import { deleteCategory, getCategory, setCategoryEnabled, updateCategory } from "@/server/categories";
import { handle, parseBody } from "@/server/http";
import { categoryInputSchema, enabledInputSchema } from "@/shared/categories";

/** GET /api/categories/:id */
export async function GET(_request: Request, ctx: RouteContext<"/api/categories/[id]">) {
  await connection();
  const { id } = await ctx.params;
  return handle(() => Response.json(getCategory(id)));
}

/** PUT /api/categories/:id: replace all editable fields. Body: CategoryInput. */
export async function PUT(request: Request, ctx: RouteContext<"/api/categories/[id]">) {
  const { id } = await ctx.params;
  return handle(async () => {
    const input = await parseBody(request, categoryInputSchema);
    if (input instanceof Response) return input;
    return Response.json(await updateCategory(id, input));
  });
}

/** PATCH /api/categories/:id: turn the category on or off. Body: EnabledInput. */
export async function PATCH(request: Request, ctx: RouteContext<"/api/categories/[id]">) {
  const { id } = await ctx.params;
  return handle(async () => {
    const input = await parseBody(request, enabledInputSchema);
    if (input instanceof Response) return input;
    return Response.json(setCategoryEnabled(id, input.enabled));
  });
}

/** DELETE /api/categories/:id: 409 while any catalog item uses the category. */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/categories/[id]">) {
  const { id } = await ctx.params;
  return handle(async () => {
    await deleteCategory(id);
    return new Response(null, { status: 204 });
  });
}
