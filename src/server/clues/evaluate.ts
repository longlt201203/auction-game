// Clue kinds: how each kind computes its answer from a box. Pure and deterministic for a given RNG.
// The params, placeholders and variants of every kind are documented on CLUE_KIND_PARAMS (src/shared/clues.ts).
import type { GeneratedBox, PlacedItem } from "@/shared/boxes";
import type { CategorySummary } from "@/shared/categories";
import type { CatalogCollection } from "@/shared/collections";
import {
  BOX_QUADRANTS,
  clueValueIn,
  type BoxQuadrant,
  type ClueContent,
  type ClueDefinition,
  type ClueKind,
  type ClueMark,
  type ClueParams,
  type ClueValues,
} from "@/shared/clues";
import { formatNumber, localize, type Locale, type Localized } from "@/shared/i18n";
import { ITEM_RARITIES, MAX_CASH_RATIO_BP, MIN_CASH_RATIO_BP, type ItemRarity } from "@/shared/game-constants";

type Rng = () => number;

export interface ClueContext {
  box: GeneratedBox;
  /** Categories that box generation can draw from (have catalog items), for `category_count` without a category. */
  categories: Pick<CategorySummary, "id" | "name">[];
  /** The game's collections (section 7.12), as snapshotted at game start; empty when it has none. */
  collections: Pick<CatalogCollection, "id" | "name" | "minItems" | "itemIds">[];
}

export interface ClueResult {
  /** Selects the text variant; falls back to "default". */
  variant: string;
  /** Phrases that read differently per language are Localized; renderClueText picks the right one. */
  values: ClueValues;
  /** Grid positions the answer reveals (only what the text reveals). */
  marks?: ClueMark[];
}

type Evaluator<K extends ClueKind> = (params: ClueParams<K>, ctx: ClueContext, rng: Rng) => ClueResult | null;

const countVariant = (n: number) => (n === 0 ? "none" : n === 1 ? "one" : "many");
const area = (i: PlacedItem) => i.width * i.height;
const rarityRank = (r: ItemRarity) => ITEM_RARITIES.indexOf(r);
const pick = <T>(rng: Rng, list: readonly T[]): T => list[Math.floor(rng() * list.length)];
const percent = (bp: number) => `${Number((bp / 100).toFixed(2))}%`;
/** 1-based, as players read the grid. */
const position = (i: Pick<PlacedItem, "x" | "y">): Localized => ({
  en: `row ${i.y + 1}, column ${i.x + 1}`,
  vi: `hàng ${i.y + 1}, cột ${i.x + 1}`,
});
/** "rows 1–3, columns 8–10" */
const areaText = (x: number, y: number, w: number, h: number): Localized => ({
  en: `rows ${y + 1}–${y + h}, columns ${x + 1}–${x + w}`,
  vi: `hàng ${y + 1}–${y + h}, cột ${x + 1}–${x + w}`,
});
const QUADRANT_NAMES: Record<BoxQuadrant, Localized> = {
  "top-left": { en: "top-left", vi: "phía trên bên trái" },
  "top-right": { en: "top-right", vi: "phía trên bên phải" },
  "bottom-left": { en: "bottom-left", vi: "phía dưới bên trái" },
  "bottom-right": { en: "bottom-right", vi: "phía dưới bên phải" },
};
/** Joins per-language phrases list-wise. */
const joinLocalized = (parts: Localized[], separator: string): Localized =>
  localize((l) => parts.map((p) => p[l]).join(separator));

/** A round step for a range of this width: 1, 10, 100, ... about a tenth of the width. */
function niceStep(width: number): number {
  return 10 ** Math.max(0, Math.floor(Math.log10(Math.max(width / 10, 1))));
}

type ItemAttribute = ClueParams<"reveal_item">["reveal"][number];

/**
 * A grid mark for an item, carrying only the attributes the clue reveals. Null without a revealed position:
 * only a position can be drawn. `implied` are attributes the text gives away through the clue's filter
 * ("4 A-rarity items: ...", "a Z-rarity ... at ..."), even though they aren't listed per item.
 */
function itemMark(item: PlacedItem, reveal: readonly ItemAttribute[], implied: readonly ItemAttribute[] = []): ClueMark | null {
  if (!reveal.includes("position")) return null;
  const has = (a: ItemAttribute) => reveal.includes(a) || implied.includes(a);
  return {
    type: "item",
    x: item.x,
    y: item.y,
    ...(has("size") && { width: item.width, height: item.height }),
    ...(has("name") && { name: item.name }),
    ...(has("category") && { category: item.category.name }),
    ...(has("rarity") && { rarity: item.rarity }),
    ...(has("value") && { value: item.value }),
  };
}

/** A minimum rarity pins the rarity down only when it is the highest one. */
const impliesRarity = (minRarity: ItemRarity | undefined) => minRarity === ITEM_RARITIES[ITEM_RARITIES.length - 1];

/** One item in words, with only the revealed attributes: "Ruby Ring (Jewelry), A, worth 1,200, 2×1 at row 3, column 4". */
function describeItem(item: PlacedItem, reveal: readonly ItemAttribute[]): Localized {
  const has = (a: ItemAttribute) => reveal.includes(a);
  const words = {
    en: { item: "an item", categoryItem: (c: string) => `a ${c} item`, rarity: (r: string) => r, worth: "worth", at: "at" },
    vi: { item: "một vật phẩm", categoryItem: (c: string) => `một vật phẩm ${c}`, rarity: (r: string) => `hạng ${r}`, worth: "trị giá", at: "ở" },
  };
  return localize((l) => {
    const w = words[l];
    let text = has("name") ? item.name : has("category") ? w.categoryItem(item.category.name) : w.item;
    if (has("name") && has("category")) text += ` (${item.category.name})`;
    const details = [
      has("rarity") && w.rarity(item.rarity),
      has("value") && `${w.worth} ${formatNumber(item.value, l)}`,
      has("size") && `${item.width}×${item.height}`,
    ].filter(Boolean);
    if (details.length) text += `, ${details.join(", ")}`;
    if (has("position")) text += ` ${w.at} ${position(item)[l]}`;
    return text;
  });
}

/** Items in the given order; random order is a seeded shuffle. Ties go to the more valuable item. */
function orderItems(items: PlacedItem[], how: ClueParams<"reveal_item">["pick"], rng: Rng): PlacedItem[] {
  const list = [...items];
  switch (how) {
    case "random":
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
      return list;
    case "most_valuable":
      return list.sort((a, b) => b.value - a.value);
    case "least_valuable":
      return list.sort((a, b) => a.value - b.value);
    case "largest":
      return list.sort((a, b) => area(b) - area(a) || b.value - a.value);
    case "smallest":
      return list.sort((a, b) => area(a) - area(b) || b.value - a.value);
  }
}

function pickItem(items: PlacedItem[], how: ClueParams<"reveal_item">["pick"], rng: Rng): PlacedItem {
  const best = (score: (i: PlacedItem) => number) =>
    items.reduce((a, b) => (score(b) > score(a) ? b : a));
  switch (how) {
    case "random":
      return pick(rng, items);
    case "most_valuable":
      return best((i) => i.value);
    case "least_valuable":
      return best((i) => -i.value);
    case "largest":
      return best((i) => area(i) * 1e12 + i.value); // ties: the more valuable one
    case "smallest":
      return best((i) => -area(i) * 1e12 + i.value);
  }
}

const EVALUATORS: { [K in ClueKind]: Evaluator<K> } = {
  item_count: (_p, { box }) => ({
    variant: countVariant(box.items.length),
    values: { count: box.items.length },
  }),

  rarity_count: ({ rarity }, { box }) => {
    const count = box.items.filter((i) => i.rarity === rarity).length;
    return { variant: countVariant(count), values: { count, rarity } };
  },

  category_count: ({ category }, { box, categories }, rng) => {
    let name: string;
    if (category) {
      const match = categories.find((c) => c.name.toLowerCase() === category.toLowerCase());
      if (!match) return null; // category not in the catalog (renamed or removed): don't offer this clue
      name = match.name;
    } else {
      if (categories.length === 0) return null;
      name = pick(rng, categories).name;
    }
    const count = box.items.filter((i) => i.category.name === name).length;
    return { variant: countVariant(count), values: { count, category: name } };
  },

  large_item_count: ({ minArea }, { box }) => {
    const count = box.items.filter((i) => area(i) >= minArea).length;
    return { variant: countVariant(count), values: { count, minArea } };
  },

  value_above_count: ({ threshold }, { box }) => {
    const count = box.items.filter((i) => i.value > threshold).length;
    return { variant: countVariant(count), values: { count, threshold } };
  },

  filled_cells: (_p, { box }) => {
    const total = box.width * box.height;
    const cells = box.items.reduce((sum, i) => sum + area(i), 0);
    return {
      variant: "default",
      values: { cells, empty: total - cells, total, percent: `${Math.round((cells / total) * 100)}%` },
    };
  },

  has_cash: (_p, { box }) => ({ variant: box.cashRatioBp > 0 ? "yes" : "no", values: {} }),

  cash_ratio_range: ({ step }, { box }): ClueResult => {
    if (box.cashRatioBp === 0) return { variant: "none", values: {} };
    const stepBp = step * 100;
    // Bands aligned to multiples of `step`, clamped to the allowed cash ratio range.
    let lo = Math.floor(box.cashRatioBp / stepBp) * stepBp;
    if (lo >= MAX_CASH_RATIO_BP) lo = MAX_CASH_RATIO_BP - stepBp;
    const min = Math.max(lo, MIN_CASH_RATIO_BP);
    const max = Math.min(lo + stepBp, MAX_CASH_RATIO_BP);
    return { variant: "cash", values: { min: percent(min), max: percent(max) } };
  },

  value_range: ({ target, spread }, { box }, rng): ClueResult => {
    // {target} isn't a documented placeholder; it's there so the client knows which total the range is about.
    if (target === "cash" && box.cashValue === 0) return { variant: "none", values: { target } };
    const actual = target === "items" ? box.totalItemValue : target === "box" ? box.totalValue : box.cashValue;
    const width = actual * spread;
    const step = niceStep(width);
    const lo = actual - rng() * width;
    const min = Math.max(0, Math.floor(lo / step) * step);
    const max = Math.ceil((lo + width) / step) * step;
    return { variant: "default", values: { min, max, target } };
  },

  rarity_value: ({ rarity }, { box }) => {
    const items = box.items.filter((i) => i.rarity === rarity);
    const value = items.reduce((sum, i) => sum + i.value, 0);
    return { variant: items.length ? "some" : "none", values: { value, count: items.length, rarity } };
  },

  reveal_item: ({ pick: how, reveal, minRarity }, { box }, rng) => {
    const pool = minRarity ? box.items.filter((i) => rarityRank(i.rarity) >= rarityRank(minRarity)) : box.items;
    if (pool.length === 0) return { variant: "none", values: {} };
    const item = pickItem(pool, how, rng);
    const all = {
      name: item.name,
      category: item.category.name,
      rarity: item.rarity,
      value: item.value,
      size: `${item.width}×${item.height}`,
      position: position(item),
    };
    // {pick} isn't a placeholder: it tells the value estimate which item this is (e.g. most valuable = upper bound per item).
    // {minRarity} isn't a placeholder either: with it, "most valuable" means among those rarities only.
    const values: ClueValues = {
      ...Object.fromEntries(reveal.map((a) => [a, all[a]])),
      pick: how,
      ...(minRarity && { minRarity }),
    };
    const mark = itemMark(item, reveal, impliesRarity(minRarity) ? ["rarity"] : []);
    return { variant: "default", values, marks: mark ? [mark] : [] };
  },

  top_category: ({ by }, { box }) => {
    if (box.items.length === 0) return null;
    const totals = new Map<string, { count: number; value: number }>();
    for (const i of box.items) {
      const t = totals.get(i.category.name) ?? { count: 0, value: 0 };
      totals.set(i.category.name, { count: t.count + 1, value: t.value + i.value });
    }
    const best = Math.max(...[...totals.values()].map((t) => t[by]));
    const top = [...totals].filter(([, t]) => t[by] === best).map(([name]) => name).sort();
    const first = totals.get(top[0])!;
    return {
      variant: top.length > 1 ? "tie" : "single",
      // count and value are the first tied category's; `by` is for the value estimate, not a placeholder.
      values: { category: top.join(", "), count: first.count, value: first.value, by },
    };
  },

  region: ({ width, height }, { box }, rng) => {
    const w = Math.min(width, box.width);
    const h = Math.min(height, box.height);
    const x = Math.floor(rng() * (box.width - w + 1));
    const y = Math.floor(rng() * (box.height - h + 1));
    const inside = box.items.filter(
      (i) => i.x < x + w && i.x + i.width > x && i.y < y + h && i.y + i.height > y,
    );
    return {
      variant: inside.length ? "some" : "empty",
      values: {
        area: areaText(x, y, w, h),
        count: inside.length,
        items: inside.map((i) => `${i.name} (${i.rarity})`).join(", "),
      },
      marks: [{ type: "region", x, y, width: w, height: h, count: inside.length }],
    };
  },

  category_value: ({ category }, { box, categories }, rng) => {
    const name = resolveCategory(category, categories, rng);
    if (name === null) return null;
    const items = box.items.filter((i) => i.category.name === name);
    const value = items.reduce((sum, i) => sum + i.value, 0);
    return { variant: items.length ? "some" : "none", values: { value, count: items.length, category: name } };
  },

  rarity_at_least_count: ({ rarity }, { box }) => {
    const count = box.items.filter((i) => rarityRank(i.rarity) >= rarityRank(rarity)).length;
    return { variant: countVariant(count), values: { count, rarity } };
  },

  average_item_value: ({ roundTo }, { box }) => {
    const avg = box.items.length ? box.totalItemValue / box.items.length : 0;
    // {roundTo} isn't a placeholder: the value estimate needs it to know how far the rounded average can be off.
    return { variant: "default", values: { value: Math.round(avg / roundTo) * roundTo, roundTo } };
  },

  top_items_share: ({ count }, { box }) => {
    const top = [...box.items].sort((a, b) => b.value - a.value).slice(0, count);
    const value = top.reduce((sum, i) => sum + i.value, 0);
    const share = box.totalItemValue ? Math.round((value / box.totalItemValue) * 100) : 0;
    return { variant: "default", values: { count: top.length, share: `${share}%` } };
  },

  quadrant_value: (_p, { box }) => {
    const halfW = box.width / 2;
    const halfH = box.height / 2;
    const names = BOX_QUADRANTS;
    const totals = [0, 0, 0, 0];
    for (const item of box.items) {
      const perCell = item.value / area(item);
      for (let y = item.y; y < item.y + item.height; y++) {
        for (let x = item.x; x < item.x + item.width; x++) totals[(y < halfH ? 0 : 2) + (x < halfW ? 0 : 1)] += perCell;
      }
    }
    const rounded = totals.map(Math.round);
    const best = Math.max(...rounded);
    const winners = names.filter((_, i) => rounded[i] === best);
    const share = box.totalItemValue ? Math.round((best / box.totalItemValue) * 100) : 0;
    return {
      variant: winners.length > 1 ? "tie" : "single",
      values: { quadrant: joinLocalized(winners.map((q) => QUADRANT_NAMES[q]), ", "), share: `${share}%` },
      marks: [{ type: "quadrant", quadrants: winners, share: `${share}%` }],
    };
  },

  distinct_categories: (_p, { box, categories }) => {
    const count = new Set(box.items.map((i) => i.category.id)).size;
    return { variant: count === 1 ? "one" : "many", values: { count, total: categories.length } };
  },

  compare_categories: ({ by }, { box, categories }, rng) => {
    if (categories.length < 2) return null; // needs two categories in the catalog
    const first = pick(rng, categories);
    const second = pick(rng, categories.filter((c) => c.id !== first.id));
    const score = (id: string) =>
      box.items.filter((i) => i.category.id === id).reduce((sum, i) => sum + (by === "count" ? 1 : i.value), 0);
    const a = score(first.id);
    const b = score(second.id);
    return {
      variant: a > b ? "first" : a < b ? "second" : "equal",
      values: { first: first.name, second: second.name },
    };
  },

  reveal_items: (
    { order, count, reveal, rarity, minRarity, category, randomCategory, collection, randomCollection },
    { box, categories, collections },
    rng,
  ) => {
    let pool = box.items;
    const filter: Localized[] = [];
    if (rarity) {
      pool = pool.filter((i) => i.rarity === rarity);
      filter.push({ en: `${rarity}-rarity`, vi: `hạng ${rarity}` });
    }
    if (minRarity) {
      pool = pool.filter((i) => rarityRank(i.rarity) >= rarityRank(minRarity));
      filter.push({ en: `${minRarity}-rarity-or-better`, vi: `hạng ${minRarity} trở lên` });
    }
    if (category || randomCategory) {
      const name = resolveCategory(category, categories, rng);
      if (name === null) return null; // category not in the catalog
      pool = pool.filter((i) => i.category.name === name);
      filter.push({ en: name, vi: name });
    }
    if (collection || randomCollection) {
      const c = resolveCollection(collection, collections, rng);
      if (c === null) return null; // no such collection in this game
      const ids = new Set(c.itemIds);
      pool = pool.filter((i) => ids.has(i.itemDefinitionId));
      filter.push({ en: `${c.name} collection`, vi: `thuộc bộ sưu tập ${c.name}` });
    }
    const chosen = orderItems(pool, order, rng).slice(0, count);
    const implied: ItemAttribute[] = [];
    if (rarity || impliesRarity(minRarity)) implied.push("rarity");
    if (category || randomCategory) implied.push("category");
    const values: ClueValues = {
      count: chosen.length,
      items: joinLocalized(chosen.map((i) => describeItem(i, reveal)), "; "),
      filter: joinLocalized(filter, " "),
      // {order} isn't a placeholder: it tells the value estimate how the items were chosen.
      order,
    };
    if (reveal.includes("value")) values.value = chosen.reduce((sum, i) => sum + i.value, 0);
    return {
      variant: countVariant(chosen.length),
      values,
      marks: chosen.map((i) => itemMark(i, reveal, implied)).filter((m): m is ClueMark => m !== null),
    };
  },

  scan_area: ({ width, height, reveal }, { box }, rng) => {
    const w = Math.min(width, box.width);
    const h = Math.min(height, box.height);
    const x = Math.floor(rng() * (box.width - w + 1));
    const y = Math.floor(rng() * (box.height - h + 1));
    const inside = box.items.filter((i) => i.x < x + w && i.x + i.width > x && i.y < y + h && i.y + i.height > y);
    const shown: ItemAttribute[] = [...new Set<ItemAttribute>([...reveal, "position", "size"])];
    const values: ClueValues = {
      area: areaText(x, y, w, h),
      count: inside.length,
      items: joinLocalized(inside.map((i) => describeItem(i, shown)), "; "),
    };
    if (reveal.includes("value")) values.value = inside.reduce((sum, i) => sum + i.value, 0);
    return {
      variant: inside.length ? "some" : "empty",
      values,
      marks: [
        { type: "region", x, y, width: w, height: h, count: inside.length },
        ...inside.map((i) => itemMark(i, shown)!),
      ],
    };
  },

  line_scan: ({ line }, { box }, rng) => {
    const isRow = line === "row";
    const index = Math.floor(rng() * (isRow ? box.height : box.width));
    const length = isRow ? box.width : box.height;
    const cells = Array.from({ length }, (_, k) => {
      const x = isRow ? k : index;
      const y = isRow ? index : k;
      const filled = box.items.some((i) => x >= i.x && x < i.x + i.width && y >= i.y && y < i.y + i.height);
      return { x, y, filled };
    });
    const filled = cells.filter((c) => c.filled).length;
    return {
      variant: filled === 0 ? "empty" : filled === length ? "full" : "some",
      values: {
        line: isRow ? { en: `row ${index + 1}`, vi: `hàng ${index + 1}` } : { en: `column ${index + 1}`, vi: `cột ${index + 1}` },
        filled,
        empty: length - filled,
      },
      marks: [{ type: "cells", cells }],
    };
  },

  collection_count: ({ collection }, { box, collections }, rng) => {
    const c = resolveCollection(collection, collections, rng);
    if (c === null) return null; // the game has no (such) collection
    const count = distinctItemsOf(c, box.items);
    return { variant: countVariant(count), values: { count, collection: c.name, minItems: c.minItems } };
  },

  top_collection: (_p, { box, collections }) => {
    if (collections.length === 0) return null;
    const counts = collections.map((c) => ({ name: c.name, count: distinctItemsOf(c, box.items) }));
    const best = Math.max(...counts.map((c) => c.count));
    if (best === 0) return { variant: "none", values: { collection: "", count: 0 } };
    const top = counts.filter((c) => c.count === best).map((c) => c.name).sort();
    return { variant: top.length > 1 ? "tie" : "single", values: { collection: top.join(", "), count: best } };
  },

  active_collections: (_p, { box, collections }) => {
    if (collections.length === 0) return null;
    const active = collections
      .map((c) => ({ name: c.name, count: distinctItemsOf(c, box.items), minItems: c.minItems }))
      .filter((c) => c.count > 0 && c.count >= c.minItems)
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    return {
      variant: countVariant(active.length),
      values: {
        count: active.length,
        collections: joinLocalized(
          active.map((c) => ({ en: `${c.name} (${c.count} different items)`, vi: `${c.name} (${c.count} vật phẩm khác nhau)` })),
          "; ",
        ),
      },
    };
  },
};

/** Different catalog items of a collection among the given items (copies count once, as for the bonus). */
function distinctItemsOf(c: ClueContext["collections"][number], items: readonly PlacedItem[]): number {
  const present = new Set(items.map((i) => i.itemDefinitionId));
  return c.itemIds.filter((id) => present.has(id)).length;
}

/** A named collection, or a random one of the game's when omitted; null when there is none (or no such name). */
function resolveCollection(
  name: string | undefined,
  collections: ClueContext["collections"],
  rng: Rng,
): ClueContext["collections"][number] | null {
  if (name) return collections.find((c) => c.name.toLowerCase() === name.toLowerCase()) ?? null;
  return collections.length ? pick(rng, collections) : null;
}

/** A named category's display name, or a random drawable one when omitted; null when the name isn't in the catalog. */
function resolveCategory(category: string | undefined, categories: ClueContext["categories"], rng: Rng): string | null {
  if (category) return categories.find((c) => c.name.toLowerCase() === category.toLowerCase())?.name ?? null;
  return categories.length ? pick(rng, categories).name : null;
}

/** Computes a clue's answer for a box; null when the clue doesn't apply (it should not be offered). */
export function evaluateClue(def: ClueDefinition, ctx: ClueContext, rng: Rng): ClueResult | null {
  const evaluator = EVALUATORS[def.kind] as Evaluator<ClueKind>;
  return evaluator(def.params as ClueParams<ClueKind>, ctx, rng);
}

export class ClueTemplateError extends Error {}

/** Fills the definition's text in one language. Throws ClueTemplateError for a missing variant or placeholder. */
export function renderClueText(def: ClueDefinition, result: ClueResult, locale: Locale): string {
  const t = def.text[locale];
  const template = typeof t === "string" ? t : (t[result.variant] ?? t.default ?? null);
  if (template === null) {
    throw new ClueTemplateError(`Clue "${def.id}": no ${locale} text for variant "${result.variant}" and no "default"`);
  }
  return template.replace(/\{(\w+)\}/g, (_, key: string) => {
    if (!(key in result.values)) {
      throw new ClueTemplateError(`Clue "${def.id}": unknown placeholder {${key}} (${locale}, variant "${result.variant}")`);
    }
    const v = clueValueIn(result.values[key], locale)!;
    return typeof v === "number" ? formatNumber(v, locale) : v;
  });
}

/** Evaluates and renders a clue into the content stored for a game; null when it doesn't apply. */
export function buildClue(def: ClueDefinition, ctx: ClueContext, rng: Rng): ClueContent | null {
  const result = evaluateClue(def, ctx, rng);
  if (!result) return null;
  return {
    definitionId: def.id,
    kind: def.kind,
    price: def.price,
    title: def.title,
    text: localize((l) => renderClueText(def, result, l)),
    variant: result.variant,
    values: result.values,
    marks: result.marks ?? [],
  };
}
