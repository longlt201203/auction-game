// Turns the clues a player knows into a short fact sheet about the box, grouped by topic.
// Value ranges for the same total are intersected, and identical facts from several clues are merged,
// so the sheet shows the tightest thing the player knows. Every fact remembers the clues it came from.
import type { KnownClue } from "@/shared/game";
import type { Messages } from "@/i18n/messages/en";
import { clueValueIn } from "@/shared/clues";
import { formatNumber, type Locale } from "@/shared/i18n";

export const FACT_GROUPS = ["Value", "Cash", "Items", "Rarity", "Categories", "Collections", "Layout"] as const;
export type FactGroup = (typeof FACT_GROUPS)[number];

export interface BoxFact {
  group: FactGroup;
  /** Short name of what is known; null when `value` is a whole sentence. */
  label: string | null;
  value: string;
  clueIds: string[];
}

/** A fact derived from one clue, before merging. `range` lets facts with the same key be intersected. */
interface RawFact {
  key: string;
  group: FactGroup;
  label: string | null;
  value: string;
  range?: { min: number; max: number };
}

/** Turns one clue into a fact, worded in the player's language. */
function rawFact(c: KnownClue, locale: Locale, m: Messages["facts"]): RawFact {
  const v = (key: string) => clueValueIn(c.values[key], locale);
  const num = (x: string | number | undefined) => (typeof x === "number" ? formatNumber(x, locale) : String(x ?? "?"));
  const str = (key: string) => String(v(key) ?? "?");
  const rangeText = (min: number, max: number) =>
    min === max ? formatNumber(min, locale) : `${formatNumber(min, locale)} – ${formatNumber(max, locale)}`;
  /** Fallback: the clue's own answer, as a sentence. */
  const sentence = (group: FactGroup): RawFact => ({ key: `clue:${c.clueId}`, group, label: null, value: c.text[locale] });
  const count = Number(v("count"));
  switch (c.kind) {
    case "item_count":
      return { key: "item_count", group: "Items", label: m.items, value: num(v("count")) };
    case "large_item_count":
      return { key: `large:${str("minArea")}`, group: "Items", label: m.largeItems(Number(v("minArea"))), value: num(v("count")) };
    case "value_above_count":
      return { key: `above:${str("threshold")}`, group: "Value", label: m.worthOver(num(v("threshold"))), value: num(v("count")) };
    case "average_item_value":
      return { key: "average", group: "Value", label: m.average, value: `≈ ${num(v("value"))}` };
    case "top_items_share":
      return { key: `top:${str("count")}`, group: "Value", label: m.topShare(count), value: str("share") };
    case "value_range": {
      if (c.variant === "none") return { key: "cash", group: "Cash", label: m.cash, value: m.none };
      const target = v("target");
      const min = Number(v("min"));
      const max = Number(v("max"));
      if (target !== "items" && target !== "box" && target !== "cash") return sentence("Value");
      const label = { items: m.itemValue, box: m.boxValue, cash: m.cashValue }[target];
      return { key: `range:${target}`, group: target === "cash" ? "Cash" : "Value", label, value: rangeText(min, max), range: { min, max } };
    }
    case "has_cash":
      return { key: "cash", group: "Cash", label: m.cash, value: c.variant === "yes" ? m.yes : m.none };
    case "cash_ratio_range":
      return c.variant === "none"
        ? { key: "cash", group: "Cash", label: m.cash, value: m.none }
        : { key: "cash_ratio", group: "Cash", label: m.cashRatio, value: `${str("min")} – ${str("max")}` };
    case "rarity_count":
      return { key: `rarity:${str("rarity")}`, group: "Rarity", label: m.rarityItems(str("rarity")), value: num(v("count")) };
    case "rarity_at_least_count":
      return { key: `rarity+:${str("rarity")}`, group: "Rarity", label: m.rarityOrBetter(str("rarity")), value: m.itemCount(num(v("count")), count) };
    case "rarity_value":
      return {
        key: `rarity_value:${str("rarity")}`,
        group: "Rarity",
        label: m.rarityValue(str("rarity")),
        value: c.variant === "none" ? m.noSuchItems : `${num(v("value"))} (${m.itemCount(num(v("count")), count)})`,
      };
    case "category_count":
      return { key: `cat:${str("category")}`, group: "Categories", label: m.categoryItems(str("category")), value: num(v("count")) };
    case "category_value":
      return {
        key: `cat_value:${str("category")}`,
        group: "Categories",
        label: m.categoryValue(str("category")),
        value: c.variant === "none" ? m.noSuchItems : `${num(v("value"))} (${m.itemCount(num(v("count")), count)})`,
      };
    case "distinct_categories":
      return { key: "distinct", group: "Categories", label: m.categoriesPresent, value: m.of(num(v("count")), num(v("total"))) };
    case "top_category":
    case "compare_categories":
      return sentence("Categories");
    case "collection_count":
      return {
        key: `collection:${str("collection")}`,
        group: "Collections",
        label: m.collectionItems(str("collection"), num(v("minItems"))),
        value: num(v("count")),
      };
    case "top_collection":
    case "active_collections":
      return sentence("Collections");
    case "filled_cells":
      return { key: "filled", group: "Layout", label: m.spaceUsed, value: m.cells(num(v("cells")), str("percent")) };
    case "quadrant_value":
      return { key: "quadrant", group: "Layout", label: m.richestQuarter, value: `${str("quadrant")} (${str("share")})` };
    case "region":
      return { key: `region:${str("area")}`, group: "Layout", label: str("area"), value: m.itemCount(num(v("count")), count) };
    case "reveal_item":
    case "reveal_items":
      return sentence("Items");
    case "scan_area":
    case "line_scan":
      return sentence("Layout");
  }
}

/** The fact sheet for the clues a player knows, in FACT_GROUPS order. */
export function deriveBoxFacts(clues: KnownClue[], locale: Locale, m: Messages["facts"]): BoxFact[] {
  const merged = new Map<string, RawFact & { clueIds: string[] }>();
  const facts: (RawFact & { clueIds: string[] })[] = [];
  for (const c of clues) {
    const f = rawFact(c, locale, m);
    const prev = merged.get(f.key);
    if (prev && prev.range && f.range) {
      // Both ranges hold the true value, so it's in their overlap.
      const min = Math.max(prev.range.min, f.range.min);
      const max = Math.min(prev.range.max, f.range.max);
      prev.range = { min, max };
      prev.value = min === max ? formatNumber(min, locale) : `${formatNumber(min, locale)} – ${formatNumber(max, locale)}`;
      prev.clueIds.push(c.clueId);
    } else if (prev && prev.value === f.value) {
      prev.clueIds.push(c.clueId);
    } else {
      const entry = { ...f, clueIds: [c.clueId] };
      if (!prev) merged.set(f.key, entry);
      facts.push(entry);
    }
  }
  return facts
    .map(({ group, label, value, clueIds }) => ({ group, label, value, clueIds }))
    .sort((a, b) => FACT_GROUPS.indexOf(a.group) - FACT_GROUPS.indexOf(b.group));
}
