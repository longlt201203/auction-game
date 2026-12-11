"use client";

// Under the box grid while playing: the collections (section 7.12) that the items your clues name already count
// towards, with how close each is to paying. Only named items count, so the real box can only hold more.
// Whole box only: a half's collections depend on where the cut falls.
import { useMemo } from "react";
import { CollectionCover } from "@/components/items/item-image";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import type { KnownClue, BoxValueModel } from "@/shared/game";

interface RevealedCollection {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  bonusPerItemBp: number;
  minItems: number;
  /** Names of the different collection items the clues reveal. */
  found: string[];
}

/**
 * Collections with at least one revealed item, paying ones first, then closest to paying. Item marks are
 * deduplicated by position (several clues can name one item). A name matches the catalog items of that name
 * (and category, when the mark has one); different items count once each.
 */
export function revealedCollections(clues: readonly KnownClue[], model: BoxValueModel): RevealedCollection[] {
  if (model.collections.length === 0) return [];
  const named = new Map<string, { name: string; category?: string }>();
  for (const clue of clues) {
    for (const mark of clue.marks ?? []) {
      if (mark.type === "item" && mark.name) named.set(`${mark.x},${mark.y}`, { name: mark.name, category: mark.category });
    }
  }
  if (named.size === 0) return [];

  // Catalog item ids for each revealed item kind (name + category), deduplicated across positions.
  const kinds = new Map<string, { name: string; ids: Set<string> }>();
  for (const { name, category } of named.values()) {
    const ids = new Set<string>();
    for (const cat of model.catalog) {
      if (category && cat.name !== category) continue;
      for (const item of cat.items) if (item.name === name) ids.add(item.id);
    }
    if (ids.size === 0) continue;
    const key = [...ids].sort().join("|");
    if (!kinds.has(key)) kinds.set(key, { name, ids });
  }

  const result: RevealedCollection[] = [];
  for (const c of model.collections) {
    const members = new Set(c.itemIds);
    const found = [...kinds.values()].filter((k) => [...k.ids].some((id) => members.has(id))).map((k) => k.name);
    if (found.length === 0) continue;
    result.push({
      id: c.id,
      name: c.name,
      description: c.description,
      imageUrl: c.imageUrl,
      bonusPerItemBp: c.bonusPerItemBp,
      minItems: c.minItems,
      found: found.sort((a, b) => a.localeCompare(b)),
    });
  }
  const missing = (c: RevealedCollection) => Math.max(0, c.minItems - c.found.length);
  const rate = (c: RevealedCollection) => (missing(c) === 0 ? c.found.length * c.bonusPerItemBp : 0);
  return result.sort((a, b) => rate(b) - rate(a) || missing(a) - missing(b) || a.name.localeCompare(b.name));
}

export function RevealedCollections({ clues, valueModel }: { clues: KnownClue[]; valueModel: BoxValueModel | null }) {
  const { t, n } = useI18n();
  const list = useMemo(() => (valueModel ? revealedCollections(clues, valueModel) : []), [clues, valueModel]);
  if (!valueModel || valueModel.collections.length === 0) return null;
  const percent = (bp: number) => `${n(bp / 100)}%`;

  return (
    <section className="flex flex-col gap-1.5 text-sm">
      <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{t.revealedCollections.title}</h3>
      {list.length === 0 ? (
        <p className="text-muted-foreground">{t.revealedCollections.none}</p>
      ) : (
        <ul className="grid gap-1.5 sm:grid-cols-2">
            {list.map((c) => {
              const missing = Math.max(0, c.minItems - c.found.length);
              const active = missing === 0;
              return (
                <li
                  key={c.id}
                  title={c.description ?? undefined}
                  className={cn(
                    "flex items-center gap-2 rounded-md border px-2 py-1.5",
                    active ? "border-cyan-500/40 bg-cyan-500/10" : "border-border bg-muted/30",
                  )}
                >
                  <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded border bg-muted/40">
                    <CollectionCover collection={c} className="size-full object-cover" iconClassName="size-4 text-muted-foreground" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-1.5">
                      <span className="truncate font-medium">{c.name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                        {t.revealedCollections.progress(c.found.length, c.minItems)}
                      </span>
                    </span>
                    <span className="block truncate text-xs text-muted-foreground" title={c.found.join(", ")}>
                      {c.found.join(", ")}
                    </span>
                  </span>
                  {active ? (
                    <span className="shrink-0 rounded bg-cyan-500/15 px-1.5 py-0.5 text-xs font-semibold text-cyan-300 tabular-nums">
                      {t.revealedCollections.pays(percent(c.found.length * c.bonusPerItemBp))}
                    </span>
                  ) : (
                    <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground tabular-nums">
                      {t.revealedCollections.needMore(missing)}
                    </span>
                  )}
                </li>
              );
            })}
        </ul>
      )}
    </section>
  );
}
