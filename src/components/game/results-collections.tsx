"use client";

// The collection bonus at the results (section 7.12). After the buffs, useCollectionReveal pays each sold part's
// collections on the grid, one collection at a time; then CollectionBonusCard lists each part's collections, their
// rate and what they paid its winner. Worked out with the same pure function the server pays with.
import { useEffect, useMemo, useState } from "react";
import { LibraryIcon } from "lucide-react";
import { CollectionCover } from "@/components/items/item-image";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useI18n } from "@/i18n";
import { prefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { collectionBonus } from "@/shared/collection-bonus";
import type { CatalogCollection } from "@/shared/collections";
import type { BoxSale, GameView } from "@/shared/game";
import type { GeneratedBox, PlacedItem } from "@/shared/boxes";
import { Money } from "./money";

/** Pause before the first collection (after the last buff), and between collections. */
const FIRST_STEP_MS = 500;
const STEP_MS = 900;
/** Keys for MysteryBoxGrid's buffEffect, kept apart from the buff steps' (1, 2, …). */
const KEY_BASE = 1_000_000;

type Step = { name: string; bonusBp: number; amount: number; targets: { index: number; amount: number }[] };

export interface CollectionReveal {
  /** The collection just paid, for MysteryBoxGrid's buffEffect (one label per item it paid). */
  current: {
    key: number;
    tone: "collection";
    targets: { index: number; label: string }[];
    name: string;
    bonusBp: number;
  } | null;
  /** Paid so far. */
  bonus: number;
  done: boolean;
}

/**
 * Pays the collection bonus on the opened box one collection at a time (each sold part's, in sale order), starting
 * once `start` is true (the box is open and the buffs are applied). Only parts with a winner pay.
 */
export function useCollectionReveal(
  items: PlacedItem[],
  collections: CatalogCollection[],
  sales: BoxSale[],
  size: { width: number; height: number },
  start: boolean,
): CollectionReveal {
  const { n } = useI18n();
  const { width, height } = size;
  const steps = useMemo<Step[]>(() => {
    const byId = new Map(collections.map((c) => [c.id, c]));
    return sales
      .filter((sale) => sale.winnerId !== null)
      .flatMap((sale) => {
        const bonus = collectionBonus(items, collections, sale.part, { width, height });
        return bonus.collections
          .filter((hit) => hit.active && hit.amount > 0)
          .map((hit) => ({
            name: byId.get(hit.collectionId)?.name ?? "?",
            bonusBp: hit.bonusBp,
            amount: hit.amount,
            targets: bonus.items
              .filter((b) => b.collectionId === hit.collectionId && b.amount > 0)
              .sort((a, b) => b.amount - a.amount)
              .map((b) => ({ index: b.itemIndex, amount: b.amount })),
          }));
      });
  }, [items, collections, sales, width, height]);
  const [applied, setApplied] = useState(() => (prefersReducedMotion() ? Number.MAX_SAFE_INTEGER : 0));
  const shown = Math.min(applied, steps.length);

  useEffect(() => {
    if (!start || shown >= steps.length) return;
    const id = window.setTimeout(() => setApplied((a) => a + 1), shown === 0 ? FIRST_STEP_MS : STEP_MS);
    return () => window.clearTimeout(id);
  }, [start, shown, steps.length]);

  const last = shown > 0 && start ? steps[shown - 1] : null;
  return {
    current: last && {
      key: KEY_BASE + shown,
      tone: "collection",
      // Biggest first: the grid labels only the first few.
      targets: last.targets.map((x) => ({ index: x.index, label: `+${n(x.amount)}` })),
      name: last.name,
      bonusBp: last.bonusBp,
    },
    bonus: start ? steps.slice(0, shown).reduce((sum, x) => sum + x.amount, 0) : 0,
    done: start && shown >= steps.length,
  };
}

export function CollectionBonusCard({
  view,
  box,
  sales,
  collections,
}: {
  view: GameView;
  box: GeneratedBox;
  sales: BoxSale[];
  collections: CatalogCollection[];
}) {
  const { t, n } = useI18n();
  const byId = useMemo(() => new Map(collections.map((c) => [c.id, c])), [collections]);
  const parts = useMemo(
    () => sales.map((sale) => ({ sale, bonus: collectionBonus(box.items, collections, sale.part, box) })),
    [sales, box, collections],
  );
  if (collections.length === 0) return null;
  const halves = sales.length > 1;
  const any = parts.some((p) => p.bonus.collections.length > 0);
  const nameOf = (id: string) =>
    id === view.you.id ? t.common.you : (view.players.find((p) => p.id === id)?.name ?? t.common.unknownPlayer);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <LibraryIcon className="size-5 text-cyan-300" aria-hidden /> {t.results.collectionsTitle}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {!any && <p className="text-sm text-muted-foreground">{t.results.collectionsNone}</p>}
        {any &&
          parts.map(({ sale, bonus }) =>
            bonus.collections.length === 0 ? null : (
              <section key={sale.part} className="flex flex-col gap-2">
                {halves && (
                  <h3 className="flex flex-wrap items-baseline gap-x-2 text-sm font-medium">
                    {t.results.partName(sale.part)}
                    <span className="text-xs font-normal text-muted-foreground">
                      {sale.winnerId ? nameOf(sale.winnerId) : t.results.collectionPartUnsold}
                    </span>
                  </h3>
                )}
                <ul className="flex flex-col gap-1.5 text-sm">
                  {bonus.collections.map((hit) => {
                    const c = byId.get(hit.collectionId);
                    if (!c) return null;
                    const paid = sale.winnerId !== null && hit.active && hit.amount > 0;
                    return (
                      <li
                        key={hit.collectionId}
                        className={cn(
                          "flex items-center gap-3 rounded-lg border p-2",
                          paid ? "border-cyan-400/50 bg-cyan-500/10" : "opacity-70",
                        )}
                      >
                        <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded border bg-muted/40">
                          <CollectionCover
                            collection={c}
                            className="size-full object-cover"
                            iconClassName="size-4 text-muted-foreground"
                          />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{c.name}</span>
                          <span className="block text-xs text-muted-foreground">
                            {hit.active
                              ? t.results.collectionHit({ unique: hit.uniqueItems, percent: `${n(hit.bonusBp / 100)}%` })
                              : t.results.collectionShort({ unique: hit.uniqueItems, min: hit.minItems })}
                          </span>
                        </span>
                        {sale.winnerId !== null && hit.active && <Money amount={hit.amount} tone="gain" signed />}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ),
          )}
      </CardContent>
    </Card>
  );
}
