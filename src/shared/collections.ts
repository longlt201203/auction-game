// Item collection validation shared by the admin UI and the HTTP API. A collection groups catalog items
// (many-to-many: an item can be in any number of collections), separately from the item's one category.
import { z } from "zod";
import { imageUrlSchema } from "./categories";
import {
  DEFAULT_COLLECTION_BONUS_PER_ITEM_BP,
  DEFAULT_COLLECTION_MIN_ITEMS,
  MAX_COLLECTION_BONUS_PER_ITEM_BP,
  MAX_COLLECTION_MIN_ITEMS,
  MIN_COLLECTION_BONUS_PER_ITEM_BP,
} from "./game-constants";

export const MAX_COLLECTION_ITEMS = 5000;

export const collectionInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(60, "Name is too long"),
  /** Optional note for admins; empty = none. */
  description: z
    .string()
    .trim()
    .max(500, "Description is too long")
    .nullable()
    .default(null)
    .transform((d) => d || null),
  /** Optional cover picture. */
  imageUrl: imageUrlSchema,
  /** Bonus rate per different item of the collection in a sold part, basis points (100 = 1%). */
  bonusPerItemBp: z
    .number("Enter a bonus")
    .int()
    .min(MIN_COLLECTION_BONUS_PER_ITEM_BP, `At least ${MIN_COLLECTION_BONUS_PER_ITEM_BP / 100}%`)
    .max(MAX_COLLECTION_BONUS_PER_ITEM_BP, `At most ${MAX_COLLECTION_BONUS_PER_ITEM_BP / 100}%`)
    .default(DEFAULT_COLLECTION_BONUS_PER_ITEM_BP),
  /** Different items of the collection a sold part must hold for the bonus to apply. */
  minItems: z
    .number("Enter a number of items")
    .int("Must be a whole number")
    .min(1, "At least 1")
    .max(MAX_COLLECTION_MIN_ITEMS, `At most ${MAX_COLLECTION_MIN_ITEMS}`)
    .default(DEFAULT_COLLECTION_MIN_ITEMS),
});

export type CollectionInput = z.infer<typeof collectionInputSchema>;
export type CollectionInputDraft = z.input<typeof collectionInputSchema>;

/** A collection as listed by the collections API. */
export type ItemCollection = CollectionInput & {
  id: string;
  /** Ids of the catalog items in the collection. */
  itemIds: string[];
};

/** PUT /api/collections/:id/items: replace the collection's items. */
export const collectionItemsInputSchema = z.object({
  itemIds: z
    .array(z.string().min(1))
    .max(MAX_COLLECTION_ITEMS, `At most ${MAX_COLLECTION_ITEMS} items`)
    .transform((ids) => [...new Set(ids)]),
});
export type CollectionItemsInput = z.infer<typeof collectionItemsInputSchema>;

/** A collection as players see it (snapshotted at game start, in BoxValueModel): only items box generation can draw. */
export interface CatalogCollection {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  /** Bonus rate per different item of the collection in a sold part, basis points (100 = 1%). */
  bonusPerItemBp: number;
  /** Different items of it a sold part must hold for the bonus to apply. */
  minItems: number;
  /** Catalog item ids (CatalogCategory items) in the collection. */
  itemIds: string[];
}
