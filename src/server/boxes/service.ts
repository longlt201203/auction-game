// Box generation wired to the DB: reads the catalog and rarity rates, optionally persists for a game.
import { collectionsForGame } from "@/server/collections";
import { getDb } from "@/server/db";
import { boxItems, mysteryBoxes } from "@/server/db/schema";
import { HttpError } from "@/server/errors";
import { listPlayableItems } from "@/server/items";
import { getBoxSize } from "@/server/box-size";
import { getRarityRates } from "@/server/rarity-rates";
import { getRarityValueRanges } from "@/server/rarity-value-ranges";
import { getClueDefinitions } from "@/server/clues/definitions";
import { drawGameClues } from "@/server/clues/draw";
import { buildClue, type ClueContext } from "@/server/clues/evaluate";
import type { BoxPreview, GeneratedBox } from "@/shared/boxes";
import { collectionBonus } from "@/shared/collection-bonus";
import type { CatalogCollection } from "@/shared/collections";
import type { ItemDefinition } from "@/shared/items";
import type { BoxValueModel, CatalogCategory } from "@/shared/game";
import { simulateEstimatePrior } from "./prior";
import { BoxGenerationError, createRng, generateBox } from "./generate";

/** Generates a box from the given catalog and the current rarity rates, value ranges and box size. */
function generate(
  catalog: ItemDefinition[],
  seed?: number,
  valueRanges = getRarityValueRanges(),
  rates = getRarityRates(),
  size = getBoxSize(),
): GeneratedBox {
  try {
    return generateBox({ catalog, rates, valueRanges, size, seed });
  } catch (err) {
    if (err instanceof BoxGenerationError) throw new HttpError(err.message, 409);
    throw err;
  }
}

/** Clue context for a box: the categories box generation could draw from, and the game's collections. */
export function clueContext(box: GeneratedBox, catalog: ItemDefinition[], collections: CatalogCollection[]): ClueContext {
  const categories = new Map(catalog.map((i) => [i.category.id, i.category]));
  return { box, categories: [...categories.values()], collections };
}

/** The catalog as players see it: categories that have items, highest multiplier first, then by name. */
export function catalogForPlayers(catalog: ItemDefinition[]): CatalogCategory[] {
  const byId = new Map<string, CatalogCategory>();
  for (const item of catalog) {
    const { id, name, iconUrl, valueMultiplierBp } = item.category;
    let entry = byId.get(id);
    if (!entry) byId.set(id, (entry = { id, name, iconUrl, valueMultiplierBp, items: [] }));
    entry.items.push({
      id: item.id,
      name: item.name,
      imageUrl: item.imageUrl,
      rarities: item.rarities,
      fixedPrice: item.fixedPrice,
    });
  }
  return [...byId.values()].sort(
    (a, b) => b.valueMultiplierBp - a.valueMultiplierBp || a.name.localeCompare(b.name),
  );
}

/** Players simulated in the preview's sample game. The player count per game is not decided yet. */
const PREVIEW_PLAYERS = ["Player 1", "Player 2", "Player 3", "Player 4"];

/** Admin preview, not saved: a box plus a sample clue draw and every clue evaluated against it. */
export function previewBox(seed?: number): BoxPreview {
  const catalog = listPlayableItems();
  const box = generate(catalog, seed);
  const definitions = getClueDefinitions();
  const collections = collectionsForGame(new Set(catalog.map((i) => i.id)));
  const ctx = clueContext(box, catalog, collections);
  // Clue randomness derives from the box seed, so the same seed previews the same clues.
  const clueSeed = (box.seed ^ 0x9e3779b9) >>> 0;
  const all = definitions.map((def) => {
    const clue = buildClue(def, ctx, createRng(clueSeed));
    const { id, kind, title, price } = def;
    // The admin preview is English.
    return { id, kind, title: title.en, price, text: clue?.text.en ?? null };
  });
  const bonus = collectionBonus(box.items, collections, "whole", box);
  const names = new Map(collections.map((c) => [c.id, c.name]));
  return {
    ...box,
    clues: { draw: drawGameClues(definitions, ctx, createRng(clueSeed), PREVIEW_PLAYERS), all },
    collections,
    collectionBonus: {
      total: bonus.total,
      collections: bonus.collections.map(({ collectionId, ...hit }) => ({ name: names.get(collectionId)!, ...hit })),
    },
  };
}

/**
 * Generates and stores the mystery box for a game (one per game; boxes are immutable).
 * Generated rarity, size and value are stored per placement in box_items.
 */
export function createBoxForGame(
  gameId: string,
  seed?: number,
): { box: GeneratedBox; clueContext: ClueContext; valueModel: BoxValueModel } {
  const catalog = listPlayableItems();
  const valueRanges = getRarityValueRanges();
  const rates = getRarityRates();
  const size = getBoxSize();
  const box = generate(catalog, seed, valueRanges, rates, size);
  // Typical boxes for these settings, for the players' value estimate. Sampled from other seeds than this box.
  const prior = simulateEstimatePrior({ catalog, rates, valueRanges, size, firstSeed: (box.seed ^ 0x5bd1e995) >>> 0 });
  getDb().transaction((tx) => {
    const { id: boxId } = tx
      .insert(mysteryBoxes)
      .values({
        gameId,
        width: box.width,
        height: box.height,
        cashRatioBp: box.cashRatioBp,
        totalItemValue: box.totalItemValue,
        cashValue: box.cashValue,
      })
      .returning({ id: mysteryBoxes.id })
      .get();
    if (box.items.length > 0) {
      tx.insert(boxItems)
        .values(
          box.items.map((i) => ({
            boxId,
            itemDefinitionId: i.itemDefinitionId,
            rarity: i.rarity,
            x: i.x,
            y: i.y,
            width: i.width,
            height: i.height,
            value: i.value,
          })),
        )
        .run();
    }
    });
  const collections = collectionsForGame(new Set(catalog.map((i) => i.id)));
  return {
    box,
    clueContext: clueContext(box, catalog, collections),
    valueModel: {
      boxSize: size,
      valueRanges,
      catalog: catalogForPlayers(catalog),
      collections,
      prior,
    },
  };
}
