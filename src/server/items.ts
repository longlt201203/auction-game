// Item catalog data access. Used by the HTTP API in src/app/api/items/.
import { and, asc, count, eq, sql } from "drizzle-orm";
import { assertCategoryExists } from "@/server/categories";
import { getDb } from "@/server/db";
import { boxItems, itemCategories, itemDefinitions } from "@/server/db/schema";
import { HttpError } from "@/server/errors";
import { deleteUploadedImage } from "@/server/uploads";
import { ITEM_RARITIES } from "@/shared/game-constants";
import type { ItemDefinition, ItemInput } from "@/shared/items";

/** Items joined with their category (item_definitions.category_id is NOT NULL with an FK). */
type ItemRow = Omit<ItemDefinition, "rarities"> & { rarities: ItemDefinition["rarities"] | null };

/** A stored null means every rarity. */
function toItem(row: ItemRow): ItemDefinition {
  return { ...row, rarities: row.rarities ?? [...ITEM_RARITIES] };
}

/** Every rarity is stored as null, so a rarity added later is allowed too. */
function toRow(input: ItemInput) {
  return { ...input, rarities: input.rarities.length === ITEM_RARITIES.length ? null : input.rarities };
}

function selectItems() {
  return getDb()
    .select({
      id: itemDefinitions.id,
      name: itemDefinitions.name,
      categoryId: itemDefinitions.categoryId,
      imageUrl: itemDefinitions.imageUrl,
      enabled: itemDefinitions.enabled,
      rarities: itemDefinitions.rarities,
      fixedPrice: itemDefinitions.fixedPrice,
      categoryEnabled: itemCategories.enabled,
      category: {
        id: itemCategories.id,
        name: itemCategories.name,
        iconUrl: itemCategories.iconUrl,
        valueMultiplierBp: itemCategories.valueMultiplierBp,
      },
    })
    .from(itemDefinitions)
    .innerJoin(itemCategories, eq(itemCategories.id, itemDefinitions.categoryId));
}

export function listItems(): ItemDefinition[] {
  return selectItems()
    .orderBy(asc(sql`lower(${itemDefinitions.name})`))
    .all()
    .map(toItem);
}

/** What box generation may draw: enabled items in enabled categories. */
export function listPlayableItems(): ItemDefinition[] {
  return selectItems()
    .where(and(eq(itemDefinitions.enabled, true), eq(itemCategories.enabled, true)))
    .orderBy(asc(sql`lower(${itemDefinitions.name})`))
    .all()
    .map(toItem);
}

export function getItem(id: string): ItemDefinition {
  const row = selectItems().where(eq(itemDefinitions.id, id)).get();
  if (!row) throw new HttpError("Item not found", 404);
  return toItem(row);
}

export function createItem(input: ItemInput): ItemDefinition {
  assertCategoryExists(input.categoryId);
  const { id } = getDb().insert(itemDefinitions).values(toRow(input)).returning({ id: itemDefinitions.id }).get();
  return getItem(id);
}

export async function updateItem(id: string, input: ItemInput): Promise<ItemDefinition> {
  const previous = getItem(id);
  assertCategoryExists(input.categoryId);
  getDb().update(itemDefinitions).set(toRow(input)).where(eq(itemDefinitions.id, id)).run();
  const row = getItem(id);
  // Clean up the old uploaded file when the image was replaced or removed.
  if (previous.imageUrl !== row.imageUrl) await deleteUploadedImage(previous.imageUrl);
  return row;
}

export function setItemEnabled(id: string, enabled: boolean): ItemDefinition {
  const updated = getDb()
    .update(itemDefinitions)
    .set({ enabled })
    .where(eq(itemDefinitions.id, id))
    .returning({ id: itemDefinitions.id })
    .get();
  if (!updated) throw new HttpError("Item not found", 404);
  return getItem(id);
}

export async function deleteItem(id: string): Promise<void> {
  const { imageUrl } = getItem(id);
  getDb().transaction((tx) => {
    const [{ uses }] = tx.select({ uses: count() }).from(boxItems).where(eq(boxItems.itemDefinitionId, id)).all();
    if (uses > 0) {
      throw new HttpError(`Item is used in ${uses} mystery box placement(s) and cannot be deleted`, 409);
    }
    const deleted = tx
      .delete(itemDefinitions)
      .where(eq(itemDefinitions.id, id))
      .returning({ id: itemDefinitions.id })
      .get();
    if (!deleted) throw new HttpError("Item not found", 404);
  });
  await deleteUploadedImage(imageUrl);
}
