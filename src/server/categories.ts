// Item category data access. Used by the HTTP API in src/app/api/categories/.
import { and, asc, count, eq, ne, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { itemCategories, itemDefinitions } from "@/server/db/schema";
import { HttpError } from "@/server/errors";
import { deleteUploadedImage } from "@/server/uploads";
import type { CategoryInput, CategorySummary, ItemCategory } from "@/shared/categories";

const columns = {
  id: itemCategories.id,
  name: itemCategories.name,
  iconUrl: itemCategories.iconUrl,
  valueMultiplierBp: itemCategories.valueMultiplierBp,
};

type Db = ReturnType<typeof getDb>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Names are unique ignoring case (item_categories_name_uq); checked here for a readable 409. */
function assertNameFree(tx: Tx, name: string, exceptId?: string) {
  const clash = tx
    .select({ id: itemCategories.id })
    .from(itemCategories)
    .where(
      and(
        sql`lower(${itemCategories.name}) = lower(${name})`,
        exceptId ? ne(itemCategories.id, exceptId) : undefined,
      ),
    )
    .get();
  if (clash) throw new HttpError(`A category named "${name}" already exists`, 409);
}

function itemCount(tx: Tx | Db, id: string): number {
  return tx.select({ n: count() }).from(itemDefinitions).where(eq(itemDefinitions.categoryId, id)).get()?.n ?? 0;
}

/** All categories sorted by name, with how many catalog items each has. */
export function listCategories(): ItemCategory[] {
  return getDb()
    .select({ ...columns, itemCount: count(itemDefinitions.id) })
    .from(itemCategories)
    .leftJoin(itemDefinitions, eq(itemDefinitions.categoryId, itemCategories.id))
    .groupBy(itemCategories.id)
    .orderBy(asc(sql`lower(${itemCategories.name})`))
    .all();
}

export function getCategory(id: string): ItemCategory {
  const db = getDb();
  const row = db.select(columns).from(itemCategories).where(eq(itemCategories.id, id)).get();
  if (!row) throw new HttpError("Category not found", 404);
  return { ...row, itemCount: itemCount(db, id) };
}

export function createCategory(input: CategoryInput): ItemCategory {
  return getDb().transaction((tx) => {
    assertNameFree(tx, input.name);
    const row = tx.insert(itemCategories).values(input).returning(columns).get();
    return { ...row, itemCount: 0 };
  });
}

export async function updateCategory(id: string, input: CategoryInput): Promise<ItemCategory> {
  const { previous, row } = getDb().transaction((tx) => {
    const previous = tx.select(columns).from(itemCategories).where(eq(itemCategories.id, id)).get();
    if (!previous) throw new HttpError("Category not found", 404);
    assertNameFree(tx, input.name, id);
    const row = tx.update(itemCategories).set(input).where(eq(itemCategories.id, id)).returning(columns).get()!;
    return { previous, row: { ...row, itemCount: itemCount(tx, id) } };
  });
  // Clean up the old uploaded icon when it was replaced or removed.
  if (previous.iconUrl !== row.iconUrl) await deleteUploadedImage(previous.iconUrl);
  return row;
}

/** 409 while any catalog item still uses the category. */
export async function deleteCategory(id: string): Promise<void> {
  const deleted: CategorySummary = getDb().transaction((tx) => {
    const row = tx.select(columns).from(itemCategories).where(eq(itemCategories.id, id)).get();
    if (!row) throw new HttpError("Category not found", 404);
    const uses = itemCount(tx, id);
    if (uses > 0) {
      throw new HttpError(`Category has ${uses} item(s); move or delete them first`, 409);
    }
    tx.delete(itemCategories).where(eq(itemCategories.id, id)).run();
    return row;
  });
  await deleteUploadedImage(deleted.iconUrl);
}

/** 400 when the category doesn't exist, for item create/update. */
export function assertCategoryExists(id: string) {
  const row = getDb().select({ id: itemCategories.id }).from(itemCategories).where(eq(itemCategories.id, id)).get();
  if (!row) throw new HttpError("Category does not exist", 400);
}
