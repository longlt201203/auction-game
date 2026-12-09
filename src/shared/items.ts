// Item catalog validation shared by the admin UI and the HTTP API.
import { z } from "zod";
import { imageUrlSchema, type CategorySummary } from "./categories";

/**
 * A catalog item is identity only. Rarity, size and value are generated per placement in a box
 * (see src/server/boxes/generate.ts).
 */
export const itemInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80, "Name is too long"),
  categoryId: z.string("Pick a category").min(1, "Pick a category"),
  /** Uploaded image path or external http(s) URL; null = no image (category icon is shown). */
  imageUrl: imageUrlSchema,
});

export type ItemInput = z.infer<typeof itemInputSchema>;
/** Input before defaults are applied (imageUrl may be omitted). */
export type ItemInputDraft = z.input<typeof itemInputSchema>;
/** A catalog item with its category embedded. */
export type ItemDefinition = ItemInput & { id: string; category: CategorySummary };

export const itemIdSchema = z.string().min(1);
