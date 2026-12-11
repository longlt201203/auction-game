"use client";

// Reference card: the item catalog the game's box was drawn from. Each category shows its value bonus (an item
// is worth its rarity value × its category's multiplier) and opens to list its items. A search box filters
// items by name (or a whole category by its name), ignoring case and Vietnamese diacritics.
import { useMemo, useState } from "react";
import { ChevronDownIcon, SearchIcon, XIcon } from "lucide-react";
import { CategoryIcon, ItemImage } from "@/components/items/item-image";
import { RarityBadge } from "@/components/items/item-visuals";
import { ITEM_RARITIES } from "@/shared/game-constants";
import { Money } from "./money";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import type { CatalogCategory } from "@/shared/game";

export function CatalogCard({ catalog }: { catalog: CatalogCategory[] }) {
  const { t } = useI18n();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [query, setQuery] = useState("");
  const needle = normalize(query.trim());
  const searching = needle.length > 0;

  // While searching: a category whose name matches keeps all its items; otherwise only matching items are
  // kept, and categories with none are hidden. Matching categories are shown expanded.
  const visible = useMemo(() => {
    if (!searching) return catalog;
    return catalog.flatMap((category) => {
      if (normalize(category.name).includes(needle)) return [category];
      const items = category.items.filter((item) => normalize(item.name).includes(needle));
      return items.length > 0 ? [{ ...category, items }] : [];
    });
  }, [catalog, needle, searching]);

  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{t.catalog.title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <div className="relative">
          <SearchIcon
            className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setQuery("");
            }}
            placeholder={t.catalog.searchPlaceholder}
            aria-label={t.catalog.searchPlaceholder}
            className="pr-7 pl-7 [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              title={t.catalog.clearSearch}
              aria-label={t.catalog.clearSearch}
              className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <XIcon className="size-3.5" aria-hidden />
            </button>
          )}
        </div>
        {searching && visible.length === 0 && (
          <p className="px-1 py-2 text-sm text-muted-foreground">{t.catalog.noMatches(query.trim())}</p>
        )}
        <ul className="flex flex-col gap-1">
          {visible.map((category) => {
            const expanded = searching || open.has(category.id);
            return (
              <li key={category.id}>
                <button
                  type="button"
                  onClick={() => toggle(category.id)}
                  disabled={searching}
                  aria-expanded={expanded}
                  title={searching ? undefined : expanded ? t.catalog.hideItems : t.catalog.showItems}
                  className="flex w-full items-center gap-2 rounded-md px-1 py-1 text-left text-sm enabled:hover:bg-muted/60"
                >
                  <ChevronDownIcon
                    className={cn("size-3.5 shrink-0 text-muted-foreground transition-transform", !expanded && "-rotate-90")}
                    aria-hidden
                  />
                  <CategoryIcon category={category} className="size-4 shrink-0" iconClassName="text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate font-medium">{category.name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {t.catalog.itemCount(category.items.length)}
                  </span>
                  <MultiplierBadge bp={category.valueMultiplierBp} />
                </button>
                {expanded && (
                  <ul className="mt-1 mb-2 ml-6 flex flex-col gap-1">
                    {category.items.map((item) => (
                      <li key={item.id} className="flex items-center gap-2 text-sm">
                        <ItemImage
                          imageUrl={item.imageUrl}
                          category={category}
                          name={item.name}
                          className="size-6 shrink-0 rounded object-cover"
                          iconClassName="size-4 text-muted-foreground"
                        />
                        <span className="truncate">{item.name}</span>
                        {item.rarities && item.rarities.length < ITEM_RARITIES.length && (
                          <span className="flex shrink-0 gap-0.5" title={t.catalog.raritiesHint(item.rarities.join(", "))}>
                            {item.rarities.map((r) => (
                              <RarityBadge key={r} rarity={r} className="h-4 w-5 px-0 text-[10px]" />
                            ))}
                          </span>
                        )}
                        {item.fixedPrice != null && (
                          <span className="ml-auto shrink-0 text-xs" title={t.catalog.fixedPriceHint}>
                            <Money amount={item.fixedPrice} tone="price" />
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}

/** Lowercase, without diacritics ("Đồng hồ" → "dong ho"), so searches match with or without accents. */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/đ/g, "d");
}

/** "×1.5 (+50%)": green above ×1, red below. */
export function MultiplierBadge({ bp, className }: { bp: number; className?: string }) {
  const { t, n } = useI18n();
  const percent = Math.round((bp - 10_000) / 100);
  return (
    <span
      title={t.catalog.multiplierHint(n(bp / 10_000))}
      className={cn(
        "shrink-0 rounded px-1.5 py-0.5 text-xs font-semibold tabular-nums",
        percent > 0 && "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
        percent < 0 && "bg-red-500/15 text-red-700 dark:text-red-300",
        percent === 0 && "bg-muted text-muted-foreground",
        className,
      )}
    >
      ×{n(bp / 10_000)}
      {percent !== 0 && <span className="ml-1 font-normal opacity-80">({percent > 0 ? `+${percent}` : `−${-percent}`}%)</span>}
    </span>
  );
}
