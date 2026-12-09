import { connection } from "next/server";
import { jsonError } from "@/server/http";
import { readUpload } from "@/server/uploads";

/** GET /api/uploads/:name: serve an uploaded image. Names are random UUIDs, so responses are cached forever. */
export async function GET(_request: Request, ctx: RouteContext<"/api/uploads/[name]">) {
  await connection();
  const { name } = await ctx.params;
  const file = await readUpload(name);
  if (!file) return jsonError("Not found", 404);
  return new Response(file.bytes, {
    headers: {
      "Content-Type": file.mime,
      "Content-Length": String(file.bytes.byteLength),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
