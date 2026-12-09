"use client";

// Reference card: the item catalog the game's box was drawn from. Each category shows its value bonus (an item
// is worth its rarity value × its category's multiplier) and opens to list its items.
import { useState } from "react";
import { ChevronDownIcon } from "lucide-react";
import { CategoryIcon, ItemImage } from "@/components/items/item-image";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import type { CatalogCategory } from "@/shared/game";

export function CatalogCard({ catalog }: { catalog: CatalogCategory[] }) {
  const { t } = useI18n();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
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
        <CardDescription>{t.catalog.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-1">
          {catalog.map((category) => {
            const expanded = open.has(category.id);
            return (
              <li key={category.id}>
                <button
                  type="button"
                  onClick={() => toggle(category.id)}
                  aria-expanded={expanded}
                  title={expanded ? t.catalog.hideItems : t.catalog.showItems}
                  className="flex w-full items-center gap-2 rounded-md px-1 py-1 text-left text-sm hover:bg-muted/60"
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
