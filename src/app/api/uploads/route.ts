import { HttpError } from "@/server/errors";
import { handle } from "@/server/http";
import { saveImage } from "@/server/uploads";

/**
 * POST /api/uploads: multipart/form-data with an image in the "file" field.
 * Returns 201 { url } to store as an item's imageUrl. 400/413/415 on invalid input.
 */
export async function POST(request: Request) {
  return handle(async () => {
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw new HttpError("Expected multipart/form-data", 400);
    }
    const file = form.get("file");
    if (!(file instanceof File)) throw new HttpError('Missing "file" field', 400);
    return Response.json({ url: await saveImage(file) }, { status: 201 });
  });
}
