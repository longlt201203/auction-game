"use client";

// Reference card: the item collections of the game (section 7.12), snapshotted at game start. Each collection
// shows its cover, how many items it has and its bonus per item (the most it can pay on hover), and opens to
// list its items. A search box
// filters by collection or item name, ignoring case and Vietnamese diacritics (like the catalog card).
import { useMemo, useState } from "react";
import { ChevronDownIcon, SearchIcon, XIcon } from "lucide-react";
import { CollectionCover, ItemImage } from "@/components/items/item-image";
import { RarityBadge } from "@/components/items/item-visuals";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import type { CatalogCollection } from "@/shared/collections";
import { ITEM_RARITIES } from "@/shared/game-constants";
import type { CatalogCategory } from "@/shared/game";
import { normalize } from "./catalog-card";

type CatalogItem = CatalogCategory["items"][number] & { category: CatalogCategory };

export function CollectionsCard({
  collections,
  catalog,
}: {
  collections: CatalogCollection[];
  catalog: CatalogCategory[];
}) {
  const { t, n } = useI18n();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [query, setQuery] = useState("");
  const needle = normalize(query.trim());
  const searching = needle.length > 0;
  const percent = (bp: number) => `${n(bp / 100)}%`;

  const itemsById = useMemo(() => {
    const map = new Map<string, CatalogItem>();
    for (const category of catalog) for (const item of category.items) map.set(item.id, { ...item, category });
    return map;
  }, [catalog]);
  /** For each item, the names of the collections it's in. */
  const membership = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const c of collections) {
      for (const id of c.itemIds) map.set(id, [...(map.get(id) ?? []), c.name]);
    }
    return map;
  }, [collections]);

  const resolved = useMemo(
    () =>
      collections.map((c) => ({
        ...c,
        items: c.itemIds
          .flatMap((id) => itemsById.get(id) ?? [])
          .sort((a, b) => a.name.localeCompare(b.name)),
      })),
    [collections, itemsById],
  );

  // While searching: a collection whose name matches keeps all its items; otherwise only matching items are kept.
  const visible = useMemo(() => {
    if (!searching) return resolved;
    return resolved.flatMap((c) => {
      if (normalize(c.name).includes(needle)) return [c];
      const items = c.items.filter((item) => normalize(item.name).includes(needle));
      return items.length > 0 ? [{ ...c, items }] : [];
    });
  }, [resolved, needle, searching]);

  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>{t.collections.title}</CardTitle>
        <CardDescription>{t.collections.intro}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {collections.length === 0 ? (
          <p className="px-1 py-2 text-sm text-muted-foreground">{t.collections.empty}</p>
        ) : (
          <>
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
                placeholder={t.collections.searchPlaceholder}
                aria-label={t.collections.searchPlaceholder}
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
              <p className="px-1 py-2 text-sm text-muted-foreground">{t.collections.noMatches(query.trim())}</p>
            )}
            <ul className="flex flex-col gap-1">
              {visible.map((c) => {
                const expanded = searching || open.has(c.id);
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => toggle(c.id)}
                      disabled={searching}
                      aria-expanded={expanded}
                      title={c.description ?? undefined}
                      className="flex w-full items-center gap-2 rounded-md px-1 py-1 text-left text-sm enabled:hover:bg-muted/60"
                    >
                      <ChevronDownIcon
                        className={cn(
                          "size-3.5 shrink-0 text-muted-foreground transition-transform",
                          !expanded && "-rotate-90",
                        )}
                        aria-hidden
                      />
                      <span className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded border bg-muted/40">
                        <CollectionCover collection={c} className="size-full object-cover" iconClassName="size-4 text-muted-foreground" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{c.name}</span>
                        {c.description && (
                          <span className="block truncate text-xs text-muted-foreground">{c.description}</span>
                        )}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                        {t.collections.itemCount(c.itemIds.length)}
                      </span>
                      <span
                        className="shrink-0 rounded bg-cyan-500/15 px-1.5 py-0.5 text-xs font-semibold text-cyan-300 tabular-nums"
                        title={
                          c.itemIds.length >= c.minItems
                            ? t.collections.maxBonus(percent(c.itemIds.length * c.bonusPerItemBp))
                            : undefined
                        }
                      >
                        {t.collections.perItem(percent(c.bonusPerItemBp))}
                      </span>
                      {c.minItems > 1 && (
                        <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground tabular-nums">
                          {t.collections.minItems(c.minItems)}
                        </span>
                      )}
                    </button>
                    {expanded && (
                      <ul className="mt-1 mb-2 ml-6 flex flex-col gap-1">
                        {c.items.map((item) => {
                          const others = (membership.get(item.id) ?? []).filter((name) => name !== c.name);
                          return (
                            <li key={item.id} className="flex items-center gap-2 text-sm">
                              <ItemImage
                                imageUrl={item.imageUrl}
                                category={item.category}
                                name={item.name}
                                className="size-6 shrink-0 rounded object-cover"
                                iconClassName="size-4 text-muted-foreground"
                              />
                              <span className="min-w-0 truncate">{item.name}</span>
                              {item.rarities && item.rarities.length < ITEM_RARITIES.length && (
                                <span className="flex shrink-0 gap-0.5">
                                  {item.rarities.map((r) => (
                                    <RarityBadge key={r} rarity={r} className="h-4 w-5 px-0 text-[10px]" />
                                  ))}
                                </span>
                              )}
                              <span className="ml-auto shrink-0 truncate text-xs text-muted-foreground">
                                {item.category.name}
                              </span>
                              {others.length > 0 && (
                                <span
                                  className="shrink-0 rounded bg-muted px-1 text-[10px] text-muted-foreground"
                                  title={t.collections.alsoIn(others.join(", "))}
                                >
                                  +{others.length}
                                </span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}
