// Item catalog data access. Used by the HTTP API in src/app/api/items/.
import { asc, count, eq, sql } from "drizzle-orm";
import { assertCategoryExists } from "@/server/categories";
import { getDb } from "@/server/db";
import { boxItems, itemCategories, itemDefinitions } from "@/server/db/schema";
import { HttpError } from "@/server/errors";
import { deleteUploadedImage } from "@/server/uploads";
import type { ItemDefinition, ItemInput } from "@/shared/items";

/** Items joined with their category (item_definitions.category_id is NOT NULL with an FK). */
function selectItems() {
  return getDb()
    .select({
      id: itemDefinitions.id,
      name: itemDefinitions.name,
      categoryId: itemDefinitions.categoryId,
      imageUrl: itemDefinitions.imageUrl,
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
    .all();
}

export function getItem(id: string): ItemDefinition {
  const row = selectItems().where(eq(itemDefinitions.id, id)).get();
  if (!row) throw new HttpError("Item not found", 404);
  return row;
}

export function createItem(input: ItemInput): ItemDefinition {
  assertCategoryExists(input.categoryId);
  const { id } = getDb().insert(itemDefinitions).values(input).returning({ id: itemDefinitions.id }).get();
  return getItem(id);
}

export async function updateItem(id: string, input: ItemInput): Promise<ItemDefinition> {
  const previous = getItem(id);
  assertCategoryExists(input.categoryId);
  getDb().update(itemDefinitions).set(input).where(eq(itemDefinitions.id, id)).run();
  const row = getItem(id);
  // Clean up the old uploaded file when the image was replaced or removed.
  if (previous.imageUrl !== row.imageUrl) await deleteUploadedImage(previous.imageUrl);
  return row;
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
