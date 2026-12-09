import { connection } from "next/server";
import { deleteCategory, getCategory, updateCategory } from "@/server/categories";
import { handle, parseBody } from "@/server/http";
import { categoryInputSchema } from "@/shared/categories";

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

/** DELETE /api/categories/:id: 409 while any catalog item uses the category. */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/categories/[id]">) {
  const { id } = await ctx.params;
  return handle(async () => {
    await deleteCategory(id);
    return new Response(null, { status: 204 });
  });
}
