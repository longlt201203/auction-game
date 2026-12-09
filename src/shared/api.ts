// HTTP API contract shared by route handlers (src/app/api/**) and the browser client (src/lib/api.ts).
//
// Success: 2xx with the resource as the JSON body (204 with no body for DELETE).
// Failure: 4xx/5xx with ApiError as the JSON body.

export interface ApiError {
  error: string;
  /** Per-field validation messages, keyed by field path (400 only). */
  fields?: Record<string, string>;
}
