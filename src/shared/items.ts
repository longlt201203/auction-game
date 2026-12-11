// Item catalog validation shared by the admin UI and the HTTP API.
import { z } from "zod";
import { imageUrlSchema, type CategorySummary } from "./categories";
import { ITEM_RARITIES, type ItemRarity } from "./game-constants";

/** The highest fixed price an item can have. */
export const MAX_FIXED_PRICE = 1_000_000_000;

/** Sorted from lowest to highest rarity, without repeats. */
export function sortRarities(rarities: readonly ItemRarity[]): ItemRarity[] {
  return ITEM_RARITIES.filter((r) => rarities.includes(r));
}

/**
 * A catalog item is identity only. Rarity, size and value are generated per placement in a box
 * (see src/server/boxes/generate.ts).
 */
export const itemInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80, "Name is too long"),
  categoryId: z.string("Pick a category").min(1, "Pick a category"),
  /** Uploaded image path or external http(s) URL; null = no image (category icon is shown). */
  imageUrl: imageUrlSchema,
  /** The rarities its placements may get (at least one). Default: every rarity. */
  rarities: z
    .array(z.enum(ITEM_RARITIES))
    .min(1, "Pick at least one rarity")
    .transform(sortRarities)
    .default([...ITEM_RARITIES]),
  /**
   * Every placement is worth exactly this, whatever its rarity, without the category multiplier. null: the value
   * is drawn from the rarity's value range as usual.
   */
  fixedPrice: z
    .number("Enter a price")
    .int("Whole numbers only")
    .min(0, "Can't be negative")
    .max(MAX_FIXED_PRICE, "Too high")
    .nullable()
    .default(null),
});

export type ItemInput = z.infer<typeof itemInputSchema>;
/** Input before defaults are applied (imageUrl may be omitted). */
export type ItemInputDraft = z.input<typeof itemInputSchema>;
/** A catalog item with its category embedded. */
export type ItemDefinition = ItemInput & {
  id: string;
  category: CategorySummary;
  /** Off: box generation skips the item (set with PATCH, not in ItemInput). */
  enabled: boolean;
  /** Whether its category is enabled: the item is only drawn when both are. */
  categoryEnabled: boolean;
};

export const itemIdSchema = z.string().min(1);
