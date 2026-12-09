// Image upload rules shared by the upload API and the item form.

/** Uploaded files are served from here: `${UPLOAD_URL_PREFIX}<uuid>.<ext>`. */
export const UPLOAD_URL_PREFIX = "/api/uploads/";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Accepted raster formats (no SVG: it can carry scripts). Detected from file bytes, not the client's MIME type. */
export const IMAGE_TYPES = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
} as const;
export type ImageMimeType = keyof typeof IMAGE_TYPES;

export const IMAGE_ACCEPT = Object.keys(IMAGE_TYPES).join(",");

const UPLOAD_FILE_RE = /^[0-9a-f-]{36}\.(png|jpg|webp|gif|avif)$/;

/** File name of an uploaded image URL, or null if the URL is not one of ours. */
export function uploadFileName(url: string): string | null {
  if (!url.startsWith(UPLOAD_URL_PREFIX)) return null;
  const name = url.slice(UPLOAD_URL_PREFIX.length);
  return UPLOAD_FILE_RE.test(name) ? name : null;
}

export function isValidImageUrl(url: string): boolean {
  if (uploadFileName(url)) return true;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}
