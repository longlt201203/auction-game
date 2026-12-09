// The admin seed: everything an admin configures, as a committed file, so a new machine can start with the same
// data. `bun run db:export-seed` writes it from the database (export-seed.ts); `bun run db:seed` loads it
// (seed.ts).
//
// seed/seed.json  categories, items, rarity rates and value ranges
// seed/uploads/   the uploaded images they use (external image URLs are kept as URLs)
import { z } from "zod";
import { categoryInputSchema, imageUrlSchema } from "../../shared/categories";
import { rarityRatesSchema } from "../../shared/rarity-rates";
import { rarityValueRangesSchema } from "../../shared/rarity-value-ranges";

export const SEED_DIR = process.env.SEED_DIR || "seed";
export const SEED_FILE = `${SEED_DIR}/seed.json`;
export const SEED_UPLOADS_DIR = `${SEED_DIR}/uploads`;

export const seedFileSchema = z.object({
  version: z.literal(1),
  categories: z.array(categoryInputSchema),
  items: z.array(
    z.object({
      name: z.string().trim().min(1).max(80),
      /** The category's name. */
      category: z.string().min(1),
      imageUrl: imageUrlSchema,
    }),
  ),
  /** null: none saved, box generation uses the defaults. */
  rarityRates: rarityRatesSchema.nullable(),
  rarityValueRanges: rarityValueRangesSchema.nullable(),
});

export type SeedFile = z.infer<typeof seedFileSchema>;
