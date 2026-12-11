// Browser-side fetch helpers for the HTTP API (src/app/api/**).
import type { ApiError } from "@/shared/api";
import type { CategoryInput, EnabledInput, ItemCategory } from "@/shared/categories";
import type { BoxPreview } from "@/shared/boxes";
import type { CollectionInput, CollectionItemsInput, ItemCollection } from "@/shared/collections";
import type { BoxSize } from "@/shared/box-size";
import type { RarityRates } from "@/shared/rarity-rates";
import type { RarityValueRanges } from "@/shared/rarity-value-ranges";
import type { ItemDefinition, ItemInput } from "@/shared/items";

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      // JSON bodies are sent as strings; FormData sets its own multipart Content-Type.
      headers: typeof init?.body === "string" ? { "Content-Type": "application/json", ...init.headers } : init?.headers,
    });
  } catch {
    throw new ApiRequestError("Could not reach the server", 0);
  }
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const err = body as ApiError | null;
    throw new ApiRequestError(err?.error ?? `Request failed (${res.status})`, res.status, err?.fields);
  }
  return body as T;
}

export const categoriesApi = {
  list: () => request<ItemCategory[]>("/api/categories", { cache: "no-store" }),
  create: (input: CategoryInput) =>
    request<ItemCategory>("/api/categories", { method: "POST", body: JSON.stringify(input) }),
  update: (id: string, input: CategoryInput) =>
    request<ItemCategory>(`/api/categories/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(input) }),
  setEnabled: (id: string, enabled: boolean) =>
    request<ItemCategory>(`/api/categories/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify({ enabled } satisfies EnabledInput),
    }),
  remove: (id: string) => request<void>(`/api/categories/${encodeURIComponent(id)}`, { method: "DELETE" }),
};

export const collectionsApi = {
  list: () => request<ItemCollection[]>("/api/collections", { cache: "no-store" }),
  create: (input: CollectionInput) =>
    request<ItemCollection>("/api/collections", { method: "POST", body: JSON.stringify(input) }),
  update: (id: string, input: CollectionInput) =>
    request<ItemCollection>(`/api/collections/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(input),
    }),
  setItems: (id: string, itemIds: string[]) =>
    request<ItemCollection>(`/api/collections/${encodeURIComponent(id)}/items`, {
      method: "PUT",
      body: JSON.stringify({ itemIds } satisfies CollectionItemsInput),
    }),
  remove: (id: string) => request<void>(`/api/collections/${encodeURIComponent(id)}`, { method: "DELETE" }),
};

export const itemsApi = {
  list: () => request<ItemDefinition[]>("/api/items", { cache: "no-store" }),
  create: (input: ItemInput) => request<ItemDefinition>("/api/items", { method: "POST", body: JSON.stringify(input) }),
  update: (id: string, input: ItemInput) =>
    request<ItemDefinition>(`/api/items/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(input) }),
  setEnabled: (id: string, enabled: boolean) =>
    request<ItemDefinition>(`/api/items/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify({ enabled } satisfies EnabledInput),
    }),
  remove: (id: string) => request<void>(`/api/items/${encodeURIComponent(id)}`, { method: "DELETE" }),
};

export const rarityRatesApi = {
  get: () => request<RarityRates>("/api/rarity-rates", { cache: "no-store" }),
  save: (rates: RarityRates) =>
    request<RarityRates>("/api/rarity-rates", { method: "PUT", body: JSON.stringify(rates) }),
};

export const rarityValueRangesApi = {
  get: () => request<RarityValueRanges>("/api/rarity-value-ranges", { cache: "no-store" }),
  save: (ranges: RarityValueRanges) =>
    request<RarityValueRanges>("/api/rarity-value-ranges", { method: "PUT", body: JSON.stringify(ranges) }),
};

export const boxSizeApi = {
  get: () => request<BoxSize>("/api/box-size", { cache: "no-store" }),
  save: (size: BoxSize) => request<BoxSize>("/api/box-size", { method: "PUT", body: JSON.stringify(size) }),
};

export const boxesApi = {
  preview: (seed?: number) =>
    request<BoxPreview>("/api/boxes/preview", { method: "POST", body: JSON.stringify({ seed }) }),
};

export const uploadsApi = {
  /** Uploads an image file; resolves to the URL to store as an item image or category icon. */
  uploadImage: (file: File) => {
    const form = new FormData();
    form.append("file", file);
    return request<{ url: string }>("/api/uploads", { method: "POST", body: form });
  },
};
