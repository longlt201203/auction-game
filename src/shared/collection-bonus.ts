// The collection bonus (section 7.12 of the concept doc). Every collection with at least its minItems different
// catalog items in the sold box (or half) pays its own rate (bonusPerItemBp) for each different item of it there:
// at 1%, 2 different items = 2%. Below minItems it pays nothing. Each item of the part that is in a collection earns that collection's rate on its value in the part (a cut item on its
// share, by the cut formula); an item in several collections gets only the highest rate. Copies of one item
// count once towards the rate, but each copy earns it. Pure: safe on client and server.
import type { BoxSize } from "./box-size";
import type { PlacedItem } from "./boxes";
import { itemInPart, itemShare } from "./box-split";
import type { CatalogCollection } from "./collections";
import type { BoxPart } from "./game-constants";

export interface CollectionHit {
  collectionId: string;
  /** Different catalog items of the collection in the part. */
  uniqueItems: number;
  /** Different items it needs to pay (its minItems). */
  minItems: number;
  /** Whether it pays: uniqueItems ≥ minItems. */
  active: boolean;
  /** The collection's rate there: uniqueItems × its bonusPerItemBp; 0 when not active. */
  bonusBp: number;
  /** What the items it applied to earned (items with a higher rate elsewhere count there instead). */
  amount: number;
}

export interface ItemCollectionBonus {
  /** Index into the box's items. */
  itemIndex: number;
  collectionId: string;
  bonusBp: number;
  amount: number;
}

export interface CollectionBonus {
  total: number;
  /**
   * Collections with at least one item in the part, highest rate first; those short of their minimum (not active,
   * rate 0) last, closest to it first.
   */
  collections: CollectionHit[];
  /** Every item of the part that is in a collection, with the rate it got. */
  items: ItemCollectionBonus[];
}

export function collectionBonus(
  items: readonly PlacedItem[],
  collections: readonly CatalogCollection[],
  part: BoxPart,
  size: BoxSize,
): CollectionBonus {
  const inPart = items.map((item, itemIndex) => ({ item, itemIndex })).filter(({ item }) => itemInPart(item, part, size));
  const present = new Set(inPart.map(({ item }) => item.itemDefinitionId));
  const hits = new Map<string, CollectionHit>();
  for (const c of collections) {
    const uniqueItems = c.itemIds.filter((id) => present.has(id)).length;
    if (uniqueItems > 0) {
      const active = uniqueItems >= c.minItems;
      hits.set(c.id, {
        collectionId: c.id,
        uniqueItems,
        minItems: c.minItems,
        active,
        bonusBp: active ? uniqueItems * c.bonusPerItemBp : 0,
        amount: 0,
      });
    }
  }
  const bonuses: ItemCollectionBonus[] = [];
  for (const { item, itemIndex } of inPart) {
    // The highest rate among the item's collections; on a tie, the first collection in the list.
    let best: CollectionHit | null = null;
    for (const c of collections) {
      const hit = hits.get(c.id);
      if (hit?.active && c.itemIds.includes(item.itemDefinitionId) && (!best || hit.bonusBp > best.bonusBp)) best = hit;
    }
    if (!best) continue;
    const amount = Math.floor((itemShare(item, item.value, part, size) * best.bonusBp) / 10_000);
    best.amount += amount;
    bonuses.push({ itemIndex, collectionId: best.collectionId, bonusBp: best.bonusBp, amount });
  }
  return {
    total: bonuses.reduce((sum, b) => sum + b.amount, 0),
    collections: [...hits.values()].sort(
      (a, b) =>
        b.bonusBp - a.bonusBp ||
        b.amount - a.amount ||
        a.minItems - a.uniqueItems - (b.minItems - b.uniqueItems),
    ),
    items: bonuses,
  };
}
