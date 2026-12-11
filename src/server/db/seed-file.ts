// The admin seed: everything an admin configures, as a committed file, so a new machine can start with the same
// data. `bun run db:export-seed` writes it from the database (export-seed.ts); `bun run db:seed` loads it
// (seed.ts).
//
// seed/seed.json  categories, items, collections, rarity rates and value ranges, box size
// seed/uploads/   the uploaded images they use (external image URLs are kept as URLs)
import { z } from "zod";
import { categoryInputSchema, imageUrlSchema } from "../../shared/categories";
import { collectionInputSchema } from "../../shared/collections";
import { itemInputSchema } from "../../shared/items";
import { boxSizeSchema } from "../../shared/box-size";
import { rarityRatesSchema } from "../../shared/rarity-rates";
import { rarityValueRangesSchema } from "../../shared/rarity-value-ranges";

export const SEED_DIR = process.env.SEED_DIR || "seed";
export const SEED_FILE = `${SEED_DIR}/seed.json`;
export const SEED_UPLOADS_DIR = `${SEED_DIR}/uploads`;

export const seedFileSchema = z.object({
  version: z.literal(1),
  /** `enabled` missing (seeds from before it existed): enabled. */
  categories: z.array(categoryInputSchema.extend({ enabled: z.boolean().default(true) })),
  items: z.array(
    z.object({
      name: z.string().trim().min(1).max(80),
      /** The category's name. */
      category: z.string().min(1),
      imageUrl: imageUrlSchema,
      enabled: z.boolean().default(true),
      /** Missing: every rarity, no fixed price. */
      rarities: itemInputSchema.shape.rarities,
      fixedPrice: itemInputSchema.shape.fixedPrice,
    }),
  ),
  /** Missing (seeds from before collections existed): none. Items are listed by name. */
  collections: z
    .array(collectionInputSchema.extend({ items: z.array(z.string().min(1)).default([]) }))
    .default([]),
  /** null: none saved, box generation uses the defaults. */
  rarityRates: rarityRatesSchema.nullable(),
  rarityValueRanges: rarityValueRangesSchema.nullable(),
  /** null or missing (seeds from before it existed): box generation uses DEFAULT_BOX_SIZE. */
  boxSize: boxSizeSchema.nullable().optional(),
});

export type SeedFile = z.infer<typeof seedFileSchema>;
