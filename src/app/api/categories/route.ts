import { connection } from "next/server";
import { createCategory, listCategories } from "@/server/categories";
import { handle, parseBody } from "@/server/http";
import { categoryInputSchema } from "@/shared/categories";

/** GET /api/categories: all categories sorted by name, with item counts. */
export async function GET() {
  await connection();
  return handle(() => Response.json(listCategories()));
}

/** POST /api/categories: create a category. Body: CategoryInput. 409 if the name is taken (ignoring case). */
export async function POST(request: Request) {
  return handle(async () => {
    const input = await parseBody(request, categoryInputSchema);
    if (input instanceof Response) return input;
    return Response.json(createCategory(input), { status: 201 });
  });
}
