// `bun run db:seed`: insert sample categories and catalog items. Idempotent: categories and items whose
// name already exists (categories ignoring case) are skipped. Items are identity only (name + category);
// rarity, size and value are generated per box placement.
import { inArray, sql } from "drizzle-orm";
import { categoryInputSchema } from "../../shared/categories";
import { itemInputSchema } from "../../shared/items";
import { closeDb, DATABASE_PATH, getDb, runMigrations } from "./index";
import { itemCategories, itemDefinitions } from "./schema";

/** Category name → item names. Categories are seeded without icons (the UI shows a generic one). */
const SAMPLE_CATALOG: Record<string, string[]> = {
  Food: [
    "Canned Beans",
    "Olive Oil Tin",
    "Instant Noodle Crate",
    "Aged Cheddar Wheel",
    "Vintage Red Wine",
    "Premium Tea Chest",
    "Wagyu Beef Box",
    "White Truffle Case",
  ],
  Jewelry: ["Silver Ring", "Pearl Earrings", "Gold Chain", "Jade Bracelet", "Sapphire Necklace", "Diamond Tiara"],
  "Household Goods": [
    "Ceramic Mug Set",
    "Toolbox",
    "Cast Iron Skillet",
    "Wool Rug",
    "Antique Clock",
    "Persian Carpet",
    "Porcelain Vase",
  ],
  Electronics: [
    "USB Flash Drive",
    "Wireless Earbuds",
    "Smartphone",
    "Gaming Console",
    "Laptop",
    "4K Television",
    "Prototype Quantum Chip",
  ],
};

/** Starting value multiplier (basis points, 10000 = ×1) for new sample categories. Migration 0006 uses the same. */
const SAMPLE_MULTIPLIERS_BP: Record<string, number> = {
  Food: 6_000,
  Jewelry: 15_000,
  "Household Goods": 9_000,
  Electronics: 12_000,
};

runMigrations();
const db = getDb();

const { categoriesAdded, itemsAdded, itemsSkipped } = db.transaction((tx) => {
  // Categories: reuse an existing one with the same name (ignoring case), otherwise create it.
  const categoryIds = new Map<string, string>();
  let categoriesAdded = 0;
  for (const name of Object.keys(SAMPLE_CATALOG)) {
    const input = categoryInputSchema.parse({ name, valueMultiplierBp: SAMPLE_MULTIPLIERS_BP[name] });
    const existing = tx
      .select({ id: itemCategories.id })
      .from(itemCategories)
      .where(sql`lower(${itemCategories.name}) = lower(${input.name})`)
      .get();
    if (existing) {
      categoryIds.set(name, existing.id);
    } else {
      categoryIds.set(name, tx.insert(itemCategories).values(input).returning({ id: itemCategories.id }).get().id);
      categoriesAdded++;
    }
  }

  const items = Object.entries(SAMPLE_CATALOG).flatMap(([category, names]) =>
    names.map((name) => itemInputSchema.parse({ name, categoryId: categoryIds.get(category) })),
  );
  const existingItems = new Set(
    tx
      .select({ name: itemDefinitions.name })
      .from(itemDefinitions)
      .where(
        inArray(
          itemDefinitions.name,
          items.map((i) => i.name),
        ),
      )
      .all()
      .map((r) => r.name),
  );
  const toInsert = items.filter((i) => !existingItems.has(i.name));
  if (toInsert.length > 0) tx.insert(itemDefinitions).values(toInsert).run();
  return { categoriesAdded, itemsAdded: toInsert.length, itemsSkipped: existingItems.size };
});
closeDb();

console.log(
  `Seeded ${categoriesAdded} categor${categoriesAdded === 1 ? "y" : "ies"} and ${itemsAdded} item(s) into ${DATABASE_PATH}` +
    (itemsSkipped ? ` (${itemsSkipped} item(s) already present, skipped)` : ""),
);
