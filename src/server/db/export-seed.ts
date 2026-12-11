// `bun run db:export-seed`: write the admin data in the database (categories, items, collections, rarity rates, value ranges
// and the uploaded images they use) to seed/, to commit and load on another machine with `bun run db:seed`.
// Replaces the previous export.
import { asc, eq, sql } from "drizzle-orm";
import { copyFile, mkdir, readdir, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ITEM_RARITIES } from "../../shared/game-constants";
import type { RarityRates } from "../../shared/rarity-rates";
import type { RarityValueRanges } from "../../shared/rarity-value-ranges";
import { uploadFileName } from "../../shared/uploads";
import { closeDb, DATABASE_PATH, getDb, runMigrations } from "./index";
import {
  boxSettings,
  itemCategories,
  itemCollectionItems,
  itemCollections,
  itemDefinitions,
  rarityRates,
  rarityValueRanges,
} from "./schema";
import { SEED_FILE, SEED_UPLOADS_DIR, seedFileSchema, type SeedFile } from "./seed-file";

const UPLOAD_DIR = process.env.UPLOAD_DIR || "data/uploads";

runMigrations();
const db = getDb();

const categories = db
  .select({
    name: itemCategories.name,
    iconUrl: itemCategories.iconUrl,
    valueMultiplierBp: itemCategories.valueMultiplierBp,
    enabled: itemCategories.enabled,
  })
  .from(itemCategories)
  .orderBy(asc(sql`lower(${itemCategories.name})`))
  .all();
const items = db
  .select({
    name: itemDefinitions.name,
    category: itemCategories.name,
    imageUrl: itemDefinitions.imageUrl,
    enabled: itemDefinitions.enabled,
    rarities: itemDefinitions.rarities,
    fixedPrice: itemDefinitions.fixedPrice,
  })
  .from(itemDefinitions)
  .innerJoin(itemCategories, eq(itemCategories.id, itemDefinitions.categoryId))
  .orderBy(asc(sql`lower(${itemCategories.name})`), asc(sql`lower(${itemDefinitions.name})`))
  .all();

const collectionRows = db
  .select({
    id: itemCollections.id,
    name: itemCollections.name,
    description: itemCollections.description,
    imageUrl: itemCollections.imageUrl,
    bonusPerItemBp: itemCollections.bonusPerItemBp,
    minItems: itemCollections.minItems,
  })
  .from(itemCollections)
  .orderBy(asc(sql`lower(${itemCollections.name})`))
  .all();
const memberRows = db
  .select({ collectionId: itemCollectionItems.collectionId, name: itemDefinitions.name })
  .from(itemCollectionItems)
  .innerJoin(itemDefinitions, eq(itemDefinitions.id, itemCollectionItems.itemDefinitionId))
  .orderBy(asc(sql`lower(${itemDefinitions.name})`))
  .all();

// Only saved settings: a rarity without a row uses the built-in default, so a partial table exports as null.
const rateRows = db.select().from(rarityRates).all();
const rangeRows = db.select().from(rarityValueRanges).all();
const complete = (rows: { rarity: string }[]) => ITEM_RARITIES.every((r) => rows.some((row) => row.rarity === r));
const rates = complete(rateRows)
  ? (Object.fromEntries(rateRows.map((r) => [r.rarity, r.rateBp])) as RarityRates)
  : null;
const ranges = complete(rangeRows)
  ? (Object.fromEntries(rangeRows.map((r) => [r.rarity, { min: r.minValue, max: r.maxValue }])) as RarityValueRanges)
  : null;
const boxRow = db.select().from(boxSettings).get();
const boxSize = boxRow ? { width: boxRow.width, height: boxRow.height } : null;
closeDb();

// Copy the uploaded images into seed/uploads; an upload whose file is missing is exported without a picture.
await mkdir(SEED_UPLOADS_DIR, { recursive: true });
const kept = new Set<string>();
const missing: string[] = [];
async function exportImage(url: string | null): Promise<string | null> {
  const name = url ? uploadFileName(url) : null;
  if (!name) return url; // none, or an external URL
  try {
    await copyFile(join(UPLOAD_DIR, name), join(SEED_UPLOADS_DIR, name));
    kept.add(name);
    return url;
  } catch {
    missing.push(url!);
    return null;
  }
}

const seed: SeedFile = seedFileSchema.parse({
  version: 1,
  categories: await Promise.all(categories.map(async (c) => ({ ...c, iconUrl: await exportImage(c.iconUrl) }))),
  items: await Promise.all(
    // A stored null means every rarity; the seed lists them.
    items.map(async (i) => ({ ...i, rarities: i.rarities ?? [...ITEM_RARITIES], imageUrl: await exportImage(i.imageUrl) })),
  ),
  collections: await Promise.all(
    collectionRows.map(async ({ id, ...c }) => ({
      ...c,
      imageUrl: await exportImage(c.imageUrl),
      items: memberRows.filter((m) => m.collectionId === id).map((m) => m.name),
    })),
  ),
  rarityRates: rates,
  rarityValueRanges: ranges,
  boxSize,
});
await writeFile(SEED_FILE, `${JSON.stringify(seed)}\n`);

// Images from an earlier export that nothing uses any more.
let removed = 0;
for (const file of await readdir(SEED_UPLOADS_DIR)) {
  if (!kept.has(file) && file !== ".gitkeep") {
    await unlink(join(SEED_UPLOADS_DIR, file));
    removed++;
  }
}

console.log(
  `Exported ${seed.categories.length} categories, ${seed.items.length} items, ${seed.collections.length} collections, ` +
  `rarity rates: ${rates ? "saved" : "defaults"}, value ranges: ${ranges ? "saved" : "defaults"}, ` +
  `${kept.size} image(s) from ${DATABASE_PATH} to ${SEED_FILE}` +
  (removed ? ` (removed ${removed} unused image(s))` : ""),
);
if (missing.length) {
  console.warn(`Missing upload file(s), exported without a picture:\n  ${missing.join("\n  ")}`);
}
