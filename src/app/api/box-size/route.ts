import { connection } from "next/server";
import { getBoxSize, saveBoxSize } from "@/server/box-size";
import { handle, parseBody } from "@/server/http";
import { boxSizeSchema } from "@/shared/box-size";

/** GET /api/box-size: the box grid size new games use ({ width, height }; the default when none is saved). */
export async function GET() {
  await connection();
  return handle(() => Response.json(getBoxSize()));
}

/** PUT /api/box-size: set the grid size. Body: { width, height }, each MIN_BOX_SIDE..MAX_BOX_SIDE. */
export async function PUT(request: Request) {
  return handle(async () => {
    const size = await parseBody(request, boxSizeSchema);
    if (size instanceof Response) return size;
    return Response.json(saveBoxSize(size));
  });
}
