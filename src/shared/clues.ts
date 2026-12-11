// Clue definitions: the format of src/config/clues.json, and the shape of an evaluated clue.
//
// Clue *kinds* are code (src/server/clues/evaluate.ts): each kind knows how to compute an answer from a box.
// Clue *definitions* are data (src/config/clues.json): which kind, its params, the wording and the price.
// Any clue can be drawn in any phase of any round. Add or tune clues in the JSON; add a kind here + in evaluate.ts when a new computation is needed.
import { z } from "zod";
import { ITEM_RARITIES, MAX_BOX_SIDE, type CluePhase, type ItemRarity } from "./game-constants";
import { LOCALES, type Locale, type Localized } from "./i18n";

const rarity = z.enum(ITEM_RARITIES);

/** Which placed item a `reveal_item` clue is about. */
export const ITEM_PICKS = ["random", "most_valuable", "least_valuable", "largest", "smallest"] as const;
/** Attributes a `reveal_item` clue can reveal; each becomes a {placeholder} of the same name. */
export const ITEM_ATTRIBUTES = ["name", "category", "rarity", "value", "size", "position"] as const;

/**
 * Params per kind. The comment on each lists the {placeholders} its text can use and the variants it
 * returns (text can be one string, or an object keyed by variant with an optional "default").
 */
export const CLUE_KIND_PARAMS = {
  /** {count}. Variants: none, one, many. */
  item_count: z.object({}).strict(),
  /** {count} {rarity}. Variants: none, one, many. */
  rarity_count: z.object({ rarity }).strict(),
  /** {count} {category}. Variants: none, one, many. Omit category to pick one of the drawable categories at random. */
  category_count: z.object({ category: z.string().min(1).optional() }).strict(),
  /** {count} {minArea}: items covering at least minArea cells. Variants: none, one, many. */
  large_item_count: z.object({ minArea: z.int().min(1).max(16) }).strict(),
  /** {count} {threshold}: items worth more than threshold. Variants: none, one, many. */
  value_above_count: z.object({ threshold: z.int().min(0) }).strict(),
  /** {cells} {empty} {total} {percent}: occupied cells, out of {total} in the grid. Variant: default only. */
  filled_cells: z.object({}).strict(),
  /** No placeholders. Variants: yes, no. */
  has_cash: z.object({}).strict(),
  /** {min} {max}: a percent band of width `step` holding the cash ratio. Variants: cash, none (no cash). */
  cash_ratio_range: z.object({ step: z.int().min(1).max(39).default(10) }).strict(),
  /**
   * {min} {max}: a range around a total (`items` = sum of item values, `box` = items + cash, `cash` = the cash).
   * The range is `spread` × the true value wide and the true value sits at a random point inside it.
   * Variants: default, and none for `cash` when the box holds no cash.
   */
  value_range: z
    .object({ target: z.enum(["items", "box", "cash"]), spread: z.number().min(0.05).max(2) })
    .strict(),
  /** {value} {count} {rarity}: total value of items of that rarity. Variants: none, some. */
  rarity_value: z.object({ rarity }).strict(),
  /**
   * Reveals some attributes of one placed item. Placeholders: one per revealed attribute
   * ({name} {category} {rarity} {value} {size} {position}). Variants: default, and none when no item matches
   * (e.g. minRarity Z in a box without Z items); none has no placeholders. A clue with minRarity must give
   * a "none" text. The clue is still offered when nothing matches, so being offered it reveals nothing.
   */
  reveal_item: z
    .object({
      pick: z.enum(ITEM_PICKS),
      reveal: z.array(z.enum(ITEM_ATTRIBUTES)).min(1),
      /** Only consider items of at least this rarity. */
      minRarity: rarity.optional(),
    })
    .strict(),
  /** {category} {count} {value}: the category with the most items (`by: count`) or value (`by: value`). Variants: single, tie ({category} lists the tied ones). */
  top_category: z.object({ by: z.enum(["count", "value"]) }).strict(),
  /**
   * {area} {count} {items}: items overlapping a random width×height area of the grid. Sizes larger than the box are
   * cut to it (use MAX_BOX_SIDE for "a full row" on any box size). Variants: empty, some.
   */
  region: z.object({ width: z.int().min(1).max(MAX_BOX_SIDE), height: z.int().min(1).max(MAX_BOX_SIDE) }).strict(),
  /**
   * {value} {count} {category}: total value of one category's items. Omit category to pick one of the
   * drawable categories at random. Variants: none, some.
   */
  category_value: z.object({ category: z.string().min(1).optional() }).strict(),
  /** {count} {rarity}: items of at least this rarity. Variants: none, one, many. */
  rarity_at_least_count: z.object({ rarity }).strict(),
  /** {value}: average item value, rounded to `roundTo`. Variant: default only. */
  average_item_value: z.object({ roundTo: z.int().min(1).default(10) }).strict(),
  /** {count} {share}: the share of the total item value held by the `count` most valuable items. Variant: default only. */
  top_items_share: z.object({ count: z.int().min(1).max(20) }).strict(),
  /**
   * {quadrant} {share}: the quarter of the grid (top-left, top-right, bottom-left, bottom-right) holding the most
   * item value. An item spanning quarters counts in each by the share of its cells. Variants: single, tie.
   */
  quadrant_value: z.object({}).strict(),
  /** {count} {total}: how many different categories the box holds, out of {total} in the catalog. Variants: one, many. */
  distinct_categories: z.object({}).strict(),
  /**
   * {first} {second}: compares two different categories picked at random, by item count or total value.
   * Variants: first (first has more), second, equal. Needs at least two drawable categories.
   */
  compare_categories: z.object({ by: z.enum(["count", "value"]) }).strict(),
  /**
   * Reveals up to `count` items, chosen by `order` among the items that pass the filters, with the `reveal`
   * attributes of each. Revealed positions are drawn on the player's box. Placeholders: {count} (items revealed),
   * {items} (a list describing each), {value} (their total value, only when "value" is revealed), {filter}
   * (the filter in words, e.g. "A-rarity", "Jewelry"; empty without filters). Variants: none, one, many.
   * A clue with a filter must give a "none" text.
   */
  reveal_items: z
    .object({
      order: z.enum(ITEM_PICKS),
      count: z.int().min(1).max(12),
      reveal: z.array(z.enum(ITEM_ATTRIBUTES)).min(1),
      /** Only items of exactly this rarity. */
      rarity: rarity.optional(),
      /** Only items of at least this rarity. */
      minRarity: rarity.optional(),
      /** Only items of this category (by name). */
      category: z.string().min(1).optional(),
      /** Only items of one drawable category picked at random. */
      randomCategory: z.boolean().optional(),
      /** Only items of this collection (by name; section 7.12). */
      collection: z.string().min(1).optional(),
      /** Only items of one of the game's collections picked at random. */
      randomCollection: z.boolean().optional(),
    })
    .strict(),
  /**
   * Scans a random width×height area and reveals every item overlapping it: its position and size always, plus
   * the `reveal` attributes. The area and the items' full footprints are drawn on the player's box.
   * Placeholders: {area} {count} {items}. Variants: empty, some.
   */
  scan_area: z
    .object({
      width: z.int().min(1).max(MAX_BOX_SIDE),
      height: z.int().min(1).max(MAX_BOX_SIDE),
      reveal: z.array(z.enum(ITEM_ATTRIBUTES)).default([]),
    })
    .strict(),
  /**
   * Reveals which cells of one random row or column are occupied (not by what). Drawn cell by cell.
   * Placeholders: {line} (e.g. "row 5"), {filled} {empty} (cell counts). Variants: empty, full, some.
   */
  line_scan: z.object({ line: z.enum(["row", "column"]) }).strict(),
  /**
   * {collection} {count} {minItems}: how many different items of one collection (section 7.12) the box holds.
   * Omit collection to pick one of the game's collections at random. Variants: none, one, many.
   * Not offered in a game without collections.
   */
  collection_count: z.object({ collection: z.string().min(1).optional() }).strict(),
  /**
   * {collection} {count}: the collection with the most different items in the box. Variants: single, tie
   * ({collection} lists the tied ones), none (no item of any collection).
   */
  top_collection: z.object({}).strict(),
  /**
   * {count} {collections}: the collections that would pay a bonus on the whole box (at least their minimum of
   * different items), each with its count. Variants: none, one, many.
   */
  active_collections: z.object({}).strict(),
} as const;

export type ClueKind = keyof typeof CLUE_KIND_PARAMS;
export type ClueParams<K extends ClueKind> = z.infer<(typeof CLUE_KIND_PARAMS)[K]>;

/** One language's answer template: a string, or an object of variants. */
const template = z.union([
  z.string().min(1),
  z.record(z.string(), z.string().min(1)).refine((t) => Object.keys(t).length > 0, "Give at least one variant"),
]);
export type ClueTemplate = z.infer<typeof template>;

/** One value per locale (LOCALES in src/shared/i18n.ts). */
const localized = <T extends z.ZodType>(schema: T) => z.object({ en: schema, vi: schema }).strict();
const text = localized(template);

const base = z.object({
  /** Stable id, unique in the file. Stored with every clue drawn in a game. */
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use kebab-case: lowercase letters, digits and dashes"),
  /** What the clue tells you about, shown before it is bought or won (no answer in it). One per language. */
  title: localized(z.string().min(1)),
  /**
   * Answer template per language. {placeholders} are filled from the kind's values in that language; numbers are
   * formatted for it. Every language must have the same variants and use the same placeholders in each.
   */
  text,
  /** Price to buy this clue in the personal purchase phase, in game money. */
  price: z.int().min(0),
  /** Relative draw chance among the clues that can still be drawn. */
  weight: z.number().positive().default(1),
});

const definitionSchemas = (Object.keys(CLUE_KIND_PARAMS) as ClueKind[]).map((kind) =>
  base.extend({ kind: z.literal(kind), params: CLUE_KIND_PARAMS[kind] }),
);

export const clueDefinitionSchema = z.discriminatedUnion(
  "kind",
  definitionSchemas as unknown as [(typeof definitionSchemas)[number], ...(typeof definitionSchemas)[number][]],
);

export const clueFileSchema = z
  .object({
    $schema: z.string().optional(),
    clues: z.array(clueDefinitionSchema),
  })
  .superRefine((file, ctx) => {
    const seen = new Set<string>();
    file.clues.forEach((c, i) => {
      if (seen.has(c.id)) ctx.addIssue({ code: "custom", path: ["clues", i, "id"], message: `Duplicate id "${c.id}"` });
      seen.add(c.id);
      const filtered =
        (c.kind === "reveal_item" && "minRarity" in c.params && c.params.minRarity) ||
        (c.kind === "reveal_items" &&
          ["rarity", "minRarity", "category", "randomCategory", "collection", "randomCollection"].some((k) => k in c.params)) ||
        c.kind === "collection_count";
      if (filtered && (typeof c.text.en === "string" || !c.text.en.none)) {
        ctx.addIssue({
          code: "custom",
          path: ["clues", i, "text"],
          message: `"${c.id}" filters items, so its text needs a "none" variant for boxes without such an item`,
        });
      }
      // Every language must offer the same variants, each with the same placeholders as English.
      const variants = (t: ClueTemplate) => (typeof t === "string" ? { default: t } : t);
      const placeholders = (s: string) => [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort().join(", ");
      const en = variants(c.text.en);
      for (const locale of LOCALES.filter((l) => l !== "en")) {
        const other = variants(c.text[locale]);
        const keys = (t: Record<string, string>) => Object.keys(t).sort().join(", ");
        if (keys(en) !== keys(other)) {
          ctx.addIssue({
            code: "custom",
            path: ["clues", i, "text", locale],
            message: `"${c.id}": ${locale} variants (${keys(other)}) differ from en (${keys(en)})`,
          });
          continue;
        }
        for (const [variant, s] of Object.entries(en)) {
          if (placeholders(s) !== placeholders(other[variant])) {
            ctx.addIssue({
              code: "custom",
              path: ["clues", i, "text", locale, variant],
              message: `"${c.id}" ${locale}/${variant} uses {${placeholders(other[variant])}}, en uses {${placeholders(s)}}`,
            });
          }
        }
      }
    });
  });

type Base = z.infer<typeof base>;
/** A validated clue definition, typed per kind. */
export type ClueDefinition = { [K in ClueKind]: Base & { kind: K; params: ClueParams<K> } }[ClueKind];

/** A value a clue text is rendered from: a number, a language-neutral string (a name, "2×3", "12%"), or a phrase per language. */
export type ClueValue = string | number | Localized;
export type ClueValues = Record<string, ClueValue>;

/** A value as it reads in one language. */
export function clueValueIn(v: ClueValue | undefined, locale: Locale): string | number | undefined {
  return typeof v === "object" ? v[locale] : v;
}

export const BOX_QUADRANTS = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;
export type BoxQuadrant = (typeof BOX_QUADRANTS)[number];

/**
 * Something a clue says about a place in the box, for drawing on the grid. Cells are 0-based like PlacedItem.
 * A mark carries only what the clue's text reveals: an item mark without width/height means the size is unknown.
 */
export type ClueMark =
  | {
      type: "item";
      x: number;
      y: number;
      width?: number;
      height?: number;
      name?: string;
      category?: string;
      rarity?: ItemRarity;
      value?: number;
    }
  /** A scanned area and how many items overlap it. */
  | { type: "region"; x: number; y: number; width: number; height: number; count: number }
  /** Cells known to be occupied (filled) or empty, e.g. from a row scan. */
  | { type: "cells"; cells: { x: number; y: number; filled: boolean }[] }
  /** The quarter(s) of the grid holding the most item value. */
  | { type: "quadrant"; quadrants: BoxQuadrant[]; share: string };

/** A clue evaluated against one box: what is stored in clues.content and shown to players who know it. */
export interface ClueContent {
  definitionId: string;
  kind: ClueKind;
  /** The text variant the answer used (e.g. "none", "yes"); missing in clues stored before it was added. */
  variant?: string;
  /** Personal purchase price, copied from the definition when drawn. */
  price: number;
  title: Localized;
  /** Rendered answer text per language. Stored so later edits to clues.json don't change past games. */
  text: Localized;
  /** Values the text was rendered from, for UI that wants more than the text. */
  values: ClueValues;
  /** Grid positions the answer reveals; missing or empty for clues that aren't about a place. */
  marks?: ClueMark[];
}

/** Clues offered to one player in a personal purchase phase. */
export interface PersonalClueOffer {
  playerId: string;
  clues: ClueContent[];
}

/**
 * The clues drawn for one round and phase. Personal purchase offers are drawn per player;
 * shared reveal and clue auction draws are the same for everyone.
 */
export type ClueDrawStep =
  | { round: number; phase: "personal_purchase"; offers: PersonalClueOffer[] }
  | { round: number; phase: Exclude<CluePhase, "personal_purchase">; clues: ClueContent[] };

/** Admin preview of the clues for one box. */
export interface CluePreview {
  /** A sample draw for a whole game, in play order. */
  draw: ClueDrawStep[];
  /** Every definition evaluated against the box; text is null when the clue doesn't apply to it. */
  all: (Pick<ClueDefinition, "id" | "kind" | "price"> & {
    /** English: the admin pages aren't translated. */
    title: string;
    text: string | null;
  })[];
}
