// `bun run db:seed`: load the admin seed (seed/seed.json, written by `bun run db:export-seed`) into the database,
// for a new machine. Only adds, never changes or deletes:
// - categories, items and collections whose name already exists (ignoring case) are skipped; a new collection
//   gets the seed's items that exist in the database by then (by name);
// - rarity rates and value ranges are loaded only if none are saved yet;
// - uploaded images are copied from seed/uploads into UPLOAD_DIR.
import { sql } from "drizzle-orm";
import { access, copyFile, mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { ITEM_RARITIES } from "../../shared/game-constants";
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
import { SEED_FILE, SEED_UPLOADS_DIR, seedFileSchema } from "./seed-file";

const UPLOAD_DIR = process.env.UPLOAD_DIR || "data/uploads";

let text: string;
try {
  text = await readFile(SEED_FILE, "utf8");
} catch {
  console.error(`No seed at ${SEED_FILE}. Run \`bun run db:export-seed\` on a machine that has the data, and commit seed/.`);
  process.exit(1);
}
const parsed = seedFileSchema.safeParse(JSON.parse(text));
if (!parsed.success) {
  console.error(`${SEED_FILE} is not valid:\n${parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n")}`);
  process.exit(1);
}
const seed = parsed.data;

const lower = (s: string) => s.toLowerCase();
const categoryNames = new Set(seed.categories.map((c) => lower(c.name)));
const unknown = seed.items.filter((i) => !categoryNames.has(lower(i.category)));
if (unknown.length) {
  console.error(`Items with a category the seed doesn't have: ${unknown.map((i) => `${i.name} (${i.category})`).join(", ")}`);
  process.exit(1);
}

runMigrations();
const db = getDb();

const existingCategories = new Map(
  db
    .select({ id: itemCategories.id, name: itemCategories.name })
    .from(itemCategories)
    .all()
    .map((c) => [lower(c.name), c.id]),
);
const existingItems = new Set(
  db
    .select({ name: itemDefinitions.name })
    .from(itemDefinitions)
    .all()
    .map((i) => lower(i.name)),
);
const existingCollections = new Set(
  db
    .select({ name: itemCollections.name })
    .from(itemCollections)
    .all()
    .map((c) => lower(c.name)),
);
const newCollections = seed.collections.filter((c) => !existingCollections.has(lower(c.name)));
const newCategories = seed.categories.filter((c) => !existingCategories.has(lower(c.name)));
const newItems = seed.items.filter((i) => !existingItems.has(lower(i.name)));

// Copy the images the new rows use before inserting them; one missing from seed/uploads is loaded without it.
await mkdir(UPLOAD_DIR, { recursive: true });
let imagesCopied = 0;
const missing: string[] = [];
async function importImage(url: string | null): Promise<string | null> {
  const name = url ? uploadFileName(url) : null;
  if (!name) return url; // none, or an external URL
  const target = join(UPLOAD_DIR, name);
  const exists = await access(target).then(
    () => true,
    () => false,
  );
  if (exists) return url;
  try {
    await copyFile(join(SEED_UPLOADS_DIR, name), target);
    imagesCopied++;
    return url;
  } catch {
    missing.push(url!);
    return null;
  }
}
for (const c of newCategories) c.iconUrl = await importImage(c.iconUrl);
for (const i of newItems) i.imageUrl = await importImage(i.imageUrl);
for (const c of newCollections) c.imageUrl = await importImage(c.imageUrl);

const result = db.transaction((tx) => {
  const categoryIds = new Map(existingCategories);
  for (const c of newCategories) {
    categoryIds.set(lower(c.name), tx.insert(itemCategories).values(c).returning({ id: itemCategories.id }).get().id);
  }
  if (newItems.length > 0) {
    tx.insert(itemDefinitions)
      .values(
        newItems.map((i) => ({
          name: i.name,
          categoryId: categoryIds.get(lower(i.category))!,
          imageUrl: i.imageUrl,
          enabled: i.enabled,
          rarities: i.rarities.length === ITEM_RARITIES.length ? null : i.rarities,
          fixedPrice: i.fixedPrice,
        })),
      )
      .run();
  }

  const itemIds = new Map(
    tx
      .select({ id: itemDefinitions.id, name: itemDefinitions.name })
      .from(itemDefinitions)
      .all()
      .map((i) => [lower(i.name), i.id]),
  );
  let collectionLinks = 0;
  for (const { items, ...c } of newCollections) {
    const id = tx.insert(itemCollections).values(c).returning({ id: itemCollections.id }).get().id;
    const members = [...new Set(items.flatMap((name) => itemIds.get(lower(name)) ?? []))];
    if (members.length > 0) {
      tx.insert(itemCollectionItems)
        .values(members.map((itemDefinitionId) => ({ collectionId: id, itemDefinitionId })))
        .run();
      collectionLinks += members.length;
    }
  }

  const empty = (table: typeof rarityRates | typeof rarityValueRanges | typeof boxSettings) =>
    (tx.select({ n: sql<number>`count(*)` }).from(table).get()?.n ?? 0) === 0;
  const now = new Date();
  let rates = "none in seed";
  if (seed.rarityRates) {
    if (empty(rarityRates)) {
      tx.insert(rarityRates)
        .values(ITEM_RARITIES.map((rarity) => ({ rarity, rateBp: seed.rarityRates![rarity], updatedAt: now })))
        .run();
      rates = "loaded";
    } else rates = "kept existing";
  }
  let ranges = "none in seed";
  if (seed.rarityValueRanges) {
    if (empty(rarityValueRanges)) {
      tx.insert(rarityValueRanges)
        .values(
          ITEM_RARITIES.map((rarity) => ({
            rarity,
            minValue: seed.rarityValueRanges![rarity].min,
            maxValue: seed.rarityValueRanges![rarity].max,
            updatedAt: now,
          })),
        )
        .run();
      ranges = "loaded";
    } else ranges = "kept existing";
  }
  let boxSize = "none in seed";
  if (seed.boxSize) {
    if (empty(boxSettings)) {
      tx.insert(boxSettings).values({ id: 1, ...seed.boxSize, updatedAt: now }).run();
      boxSize = "loaded";
    } else boxSize = "kept existing";
  }
  return { rates, ranges, boxSize, collectionLinks };
});
closeDb();

const skipped =
  seed.categories.length -
  newCategories.length +
  (seed.items.length - newItems.length) +
  (seed.collections.length - newCollections.length);
console.log(
  `Seeded ${newCategories.length} categories, ${newItems.length} items, ${newCollections.length} collections ` +
    `(${result.collectionLinks} item links) and ${imagesCopied} image(s) into ${DATABASE_PATH}; ` +
    `rarity rates: ${result.rates}, value ranges: ${result.ranges}, box size: ${result.boxSize}` +
    (skipped ? ` (${skipped} already present, skipped)` : ""),
);
if (missing.length) console.warn(`Images missing from ${SEED_UPLOADS_DIR}, loaded without a picture:\n  ${missing.join("\n  ")}`);
