// Helpers for Next.js route handlers (src/app/api/**). Response body shapes are defined in src/shared/api.ts.
import { z } from "zod";
import { HttpError } from "@/server/errors";
import type { ApiError } from "@/shared/api";

export function jsonError(error: string, status: number, fields?: ApiError["fields"]) {
  return Response.json({ error, ...(fields && { fields }) } satisfies ApiError, { status });
}

/** Parses a JSON body with a zod schema; returns the data or a 400 Response. */
export async function parseBody<T>(request: Request, schema: z.ZodType<T>): Promise<T | Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Request body must be valid JSON", 400);
  }
  const parsed = schema.safeParse(body);
  if (parsed.success) return parsed.data;
  const fields: Record<string, string> = {};
  for (const issue of parsed.error.issues) fields[issue.path.join(".") || "_"] ??= issue.message;
  return jsonError("Validation failed", 400, fields);
}

/** Runs a handler body, turning known errors into JSON error responses. */
export async function handle(fn: () => Response | Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof HttpError) return jsonError(err.message, err.status);
    console.error("[api]", err);
    return jsonError("Unexpected server error", 500);
  }
}
