// Uploaded image storage on local disk (UPLOAD_DIR, default data/uploads, gitignored).
// Files are written under random UUID names and served by src/app/api/uploads/[name]/route.ts.
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { HttpError } from "@/server/errors";
import { IMAGE_TYPES, MAX_IMAGE_BYTES, UPLOAD_URL_PREFIX, uploadFileName, type ImageMimeType } from "@/shared/uploads";

export const UPLOAD_DIR = process.env.UPLOAD_DIR || "data/uploads";

const ascii = (bytes: Uint8Array, start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));

/** Identifies an image by its magic bytes; null if it's not an accepted format. */
export function detectImageType(bytes: Uint8Array): ImageMimeType | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0x89 && ascii(bytes, 1, 4) === "PNG" && bytes[4] === 0x0d && bytes[5] === 0x0a) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (ascii(bytes, 0, 6) === "GIF87a" || ascii(bytes, 0, 6) === "GIF89a") return "image/gif";
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") return "image/webp";
  if (ascii(bytes, 4, 8) === "ftyp" && ["avif", "avis"].includes(ascii(bytes, 8, 12))) return "image/avif";
  return null;
}

const MIME_BY_EXT = Object.fromEntries(Object.entries(IMAGE_TYPES).map(([mime, ext]) => [ext, mime])) as Record<
  string,
  ImageMimeType
>;

/** Validates and stores an uploaded image; returns its public URL. */
export async function saveImage(file: File): Promise<string> {
  if (file.size === 0) throw new HttpError("The file is empty", 400);
  if (file.size > MAX_IMAGE_BYTES) {
    throw new HttpError(`Image is too large (max ${MAX_IMAGE_BYTES / 1024 / 1024} MB)`, 413);
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = detectImageType(bytes);
  if (!mime) throw new HttpError("Unsupported image format. Use PNG, JPEG, WebP, GIF or AVIF.", 415);

  const name = `${crypto.randomUUID()}.${IMAGE_TYPES[mime]}`;
  await mkdir(UPLOAD_DIR, { recursive: true });
  await writeFile(join(UPLOAD_DIR, name), bytes);
  return `${UPLOAD_URL_PREFIX}${name}`;
}

/** Reads a stored upload by file name; null if the name is invalid or the file is missing. */
export async function readUpload(name: string): Promise<{ bytes: Uint8Array<ArrayBuffer>; mime: ImageMimeType } | null> {
  if (!uploadFileName(`${UPLOAD_URL_PREFIX}${name}`)) return null;
  try {
    const bytes = Uint8Array.from(await readFile(join(UPLOAD_DIR, name)));
    return { bytes, mime: MIME_BY_EXT[name.split(".").pop()!] };
  } catch {
    return null;
  }
}

/** Deletes the file behind an image URL if it is one of our uploads; external URLs are ignored. */
export async function deleteUploadedImage(url: string | null | undefined): Promise<void> {
  const name = url ? uploadFileName(url) : null;
  if (!name) return;
  await unlink(join(UPLOAD_DIR, name)).catch(() => {});
}
