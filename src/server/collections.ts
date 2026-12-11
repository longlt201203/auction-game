// Item collection data access. Used by the HTTP API in src/app/api/collections/.
import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { itemCollectionItems, itemCollections, itemDefinitions } from "@/server/db/schema";
import { HttpError } from "@/server/errors";
import { deleteUploadedImage } from "@/server/uploads";
import type { CatalogCollection, CollectionInput, ItemCollection } from "@/shared/collections";

const columns = {
  id: itemCollections.id,
  name: itemCollections.name,
  description: itemCollections.description,
  imageUrl: itemCollections.imageUrl,
  bonusPerItemBp: itemCollections.bonusPerItemBp,
  minItems: itemCollections.minItems,
};

type Db = ReturnType<typeof getDb>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Row = Omit<ItemCollection, "itemIds">;

/** Names are unique ignoring case (item_collections_name_uq); checked here for a readable 409. */
function assertNameFree(tx: Tx, name: string, exceptId?: string) {
  const clash = tx
    .select({ id: itemCollections.id })
    .from(itemCollections)
    .where(
      and(
        sql`lower(${itemCollections.name}) = lower(${name})`,
        exceptId ? ne(itemCollections.id, exceptId) : undefined,
      ),
    )
    .get();
  if (clash) throw new HttpError(`A collection named "${name}" already exists`, 409);
}

function itemIdsOf(tx: Tx | Db, id: string): string[] {
  return tx
    .select({ id: itemCollectionItems.itemDefinitionId })
    .from(itemCollectionItems)
    .where(eq(itemCollectionItems.collectionId, id))
    .all()
    .map((r) => r.id);
}

function getRow(tx: Tx | Db, id: string): Row {
  const row = tx.select(columns).from(itemCollections).where(eq(itemCollections.id, id)).get();
  if (!row) throw new HttpError("Collection not found", 404);
  return row;
}

/** All collections sorted by name, each with its item ids. */
export function listCollections(): ItemCollection[] {
  const db = getDb();
  const rows = db
    .select(columns)
    .from(itemCollections)
    .orderBy(asc(sql`lower(${itemCollections.name})`))
    .all();
  const members = new Map<string, string[]>();
  for (const link of db.select().from(itemCollectionItems).all()) {
    const list = members.get(link.collectionId);
    if (list) list.push(link.itemDefinitionId);
    else members.set(link.collectionId, [link.itemDefinitionId]);
  }
  return rows.map((row) => ({ ...row, itemIds: members.get(row.id) ?? [] }));
}

export function getCollection(id: string): ItemCollection {
  const db = getDb();
  return { ...getRow(db, id), itemIds: itemIdsOf(db, id) };
}

export function createCollection(input: CollectionInput): ItemCollection {
  return getDb().transaction((tx) => {
    assertNameFree(tx, input.name);
    const row = tx.insert(itemCollections).values(input).returning(columns).get();
    return { ...row, itemIds: [] };
  });
}

export async function updateCollection(id: string, input: CollectionInput): Promise<ItemCollection> {
  const { previous, collection } = getDb().transaction((tx) => {
    const previous = getRow(tx, id);
    assertNameFree(tx, input.name, id);
    const row = tx.update(itemCollections).set(input).where(eq(itemCollections.id, id)).returning(columns).get()!;
    return { previous, collection: { ...row, itemIds: itemIdsOf(tx, id) } };
  });
  // Clean up the old uploaded cover when it was replaced or removed.
  if (previous.imageUrl !== collection.imageUrl) await deleteUploadedImage(previous.imageUrl);
  return collection;
}

/**
 * Replaces the collection's items with `itemIds` (400 if any doesn't exist). Items that stay keep their
 * original added time.
 */
export function setCollectionItems(id: string, itemIds: string[]): ItemCollection {
  return getDb().transaction((tx) => {
    const row = getRow(tx, id);
    if (itemIds.length > 0) {
      const found = new Set(
        tx
          .select({ id: itemDefinitions.id })
          .from(itemDefinitions)
          .where(inArray(itemDefinitions.id, itemIds))
          .all()
          .map((r) => r.id),
      );
      const unknown = itemIds.filter((i) => !found.has(i));
      if (unknown.length > 0) throw new HttpError(`${unknown.length} item(s) do not exist`, 400);
    }
    const current = new Set(itemIdsOf(tx, id));
    const wanted = new Set(itemIds);
    const removed = [...current].filter((i) => !wanted.has(i));
    const added = itemIds.filter((i) => !current.has(i));
    if (removed.length > 0) {
      tx.delete(itemCollectionItems)
        .where(and(eq(itemCollectionItems.collectionId, id), inArray(itemCollectionItems.itemDefinitionId, removed)))
        .run();
    }
    if (added.length > 0) {
      tx.insert(itemCollectionItems)
        .values(added.map((itemDefinitionId) => ({ collectionId: id, itemDefinitionId })))
        .run();
    }
    return { ...row, itemIds: itemIdsOf(tx, id) };
  });
}

/** Deletes the collection; its items stay in the catalog. */
export async function deleteCollection(id: string): Promise<void> {
  const deleted = getDb().transaction((tx) => {
    const row = getRow(tx, id);
    tx.delete(itemCollections).where(eq(itemCollections.id, id)).run();
    return row;
  });
  await deleteUploadedImage(deleted.imageUrl);
}

/**
 * The collections as a game sees them (snapshotted at game start): only the items in `playable` (what box
 * generation can draw), without collections left empty by that.
 */
export function collectionsForGame(playable: ReadonlySet<string>): CatalogCollection[] {
  return listCollections().flatMap(({ itemIds, ...c }) => {
    const ids = itemIds.filter((id) => playable.has(id));
    return ids.length > 0 ? [{ ...c, itemIds: ids }] : [];
  });
}
