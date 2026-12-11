// Mystery box shapes returned by the box API and rendered by MysteryBoxGrid.
import type { CategorySummary } from "./categories";
import type { CluePreview } from "./clues";
import type { CatalogCollection } from "./collections";
import type { ItemRarity } from "./game-constants";

/**
 * An item placed on the grid. (x, y) is the top-left cell, 0-based.
 * name/category/imageUrl come from the catalog item; rarity, size and value are generated for this placement.
 */
export interface PlacedItem {
  itemDefinitionId: string;
  name: string;
  category: CategorySummary;
  rarity: ItemRarity;
  x: number;
  y: number;
  width: number;
  height: number;
  value: number;
  /** Item picture, or null to show the category icon. */
  imageUrl: string | null;
}

export interface GeneratedBox {
  /** RNG seed: generating again with the same seed, catalog and rates yields the same box. */
  seed: number;
  width: number;
  height: number;
  items: PlacedItem[];
  totalItemValue: number;
  /** 0 = no cash, otherwise 100..4000 (1%..40%). */
  cashRatioBp: number;
  cashValue: number;
  totalValue: number;
}

/** POST /api/boxes/preview response: a generated box plus the clues it would produce. */
export interface BoxPreview extends GeneratedBox {
  clues: CluePreview;
  /** The collections a game would start with now (only items box generation can draw). */
  collections: CatalogCollection[];
  /** The collection bonus if the whole box were sold (section 7.12). */
  collectionBonus: {
    total: number;
    collections: {
      name: string;
      uniqueItems: number;
      minItems: number;
      active: boolean;
      bonusBp: number;
      amount: number;
    }[];
  };
}
