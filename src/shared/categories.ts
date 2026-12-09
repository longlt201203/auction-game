// Item category validation shared by the admin UI and the HTTP API. Categories are admin-managed (item_categories).
import { z } from "zod";
import { isValidImageUrl } from "./uploads";

/** Optional picture URL: an uploaded image path or an external http(s) URL; null = none. */
export const imageUrlSchema = z
  .string()
  .trim()
  .max(2048, "URL is too long")
  .refine(isValidImageUrl, "Must be an http(s) image URL or an uploaded image")
  .nullable()
  .default(null);

export const categoryInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(40, "Name is too long"),
  /** Icon shown for the category, and for its items that have no picture. null = generic icon. */
  iconUrl: imageUrlSchema,
});

export type CategoryInput = z.infer<typeof categoryInputSchema>;
export type CategoryInputDraft = z.input<typeof categoryInputSchema>;

/** What other resources embed about a category. */
export type CategorySummary = CategoryInput & { id: string };

/** A category as listed by the categories API. */
export type ItemCategory = CategorySummary & {
  /** Number of catalog items in this category. */
  itemCount: number;
};
