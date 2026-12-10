"use client";

// Statistics for the revealed box at the end of the game: totals, the standout items, and breakdowns by
// rarity and by category.
import { useMemo } from "react";
import { BarChart3Icon } from "lucide-react";
import { CategoryIcon } from "@/components/items/item-image";
import { RarityBadge } from "@/components/items/item-visuals";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import { animate } from "animejs";
import { settle, useAnime } from "@/lib/motion";
import type { GeneratedBox, PlacedItem } from "@/shared/boxes";
import type { CategorySummary } from "@/shared/categories";
import { MultiplierBadge } from "./catalog-card";
import { ITEM_RARITIES } from "@/shared/game-constants";
import { formatRateBp } from "@/shared/rarity-rates";

const area = (i: PlacedItem) => i.width * i.height;

export function BoxStatsCard({ box }: { box: GeneratedBox }) {
  const { t, n } = useI18n();
  const s = t.stats;

  const stats = useMemo(() => {
    const cells = box.items.reduce((sum, i) => sum + area(i), 0);
    const share = (value: number) => (box.totalItemValue ? Math.round((value / box.totalItemValue) * 100) : 0);
    const byRarity = [...ITEM_RARITIES].reverse().map((rarity) => {
      const items = box.items.filter((i) => i.rarity === rarity);
      const value = items.reduce((sum, i) => sum + i.value, 0);
      return { rarity, count: items.length, value, share: share(value) };
    });
    const categories = new Map<string, { category: CategorySummary; count: number; value: number }>();
    for (const i of box.items) {
      const c = categories.get(i.category.id) ?? { category: i.category, count: 0, value: 0 };
      categories.set(i.category.id, { ...c, count: c.count + 1, value: c.value + i.value });
    }
    const byCategory = [...categories.values()]
      .map((c) => ({ ...c, share: share(c.value) }))
      .sort((a, b) => b.value - a.value);
    const best = (score: (i: PlacedItem) => number) =>
      box.items.length ? box.items.reduce((a, b) => (score(b) > score(a) ? b : a)) : null;
    return {
      cells,
      fill: Math.round((cells / (box.width * box.height)) * 100),
      average: box.items.length ? Math.round(box.totalItemValue / box.items.length) : 0,
      mostValuable: best((i) => i.value),
      largest: best((i) => area(i) * 1e12 + i.value),
      byRarity,
      byCategory,
    };
  }, [box]);

  const item = (i: PlacedItem | null) =>
    i ? (
      <span className="inline-flex items-center gap-1.5">
        <RarityBadge rarity={i.rarity} />
        {i.name} · {i.width}×{i.height} · {n(i.value)}
      </span>
    ) : (
      "–"
    );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <BarChart3Icon className="size-5" aria-hidden /> {s.title}
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-6 lg:grid-cols-2">
        <dl className="grid grid-cols-[auto_1fr] content-start gap-x-4 gap-y-1.5 text-sm">
          <dt className="text-muted-foreground">{s.items}</dt>
          <dd className="text-right tabular-nums">{box.items.length}</dd>
          <dt className="text-muted-foreground">{s.spaceUsed}</dt>
          <dd className="text-right tabular-nums">{s.cells(n(stats.cells), n(box.width * box.height), stats.fill)}</dd>
          <dt className="text-muted-foreground">{s.itemValue}</dt>
          <dd className="text-right tabular-nums">{n(box.totalItemValue)}</dd>
          <dt className="text-muted-foreground">{s.cash}</dt>
          <dd className="text-right tabular-nums">
            {box.cashValue > 0 ? `${n(box.cashValue)} (${formatRateBp(box.cashRatioBp)})` : s.noCash}
          </dd>
          <dt className="border-t pt-1.5 font-medium">{s.total}</dt>
          <dd className="border-t pt-1.5 text-right font-semibold tabular-nums">{n(box.totalValue)}</dd>
          <dt className="text-muted-foreground">{s.average}</dt>
          <dd className="text-right tabular-nums">{n(stats.average)}</dd>
          <dt className="text-muted-foreground">{s.mostValuable}</dt>
          <dd className="text-right">{item(stats.mostValuable)}</dd>
          <dt className="text-muted-foreground">{s.largest}</dt>
          <dd className="text-right">{item(stats.largest)}</dd>
        </dl>

        <div className="flex flex-col gap-4">
          <section>
            <h3 className="mb-1 text-sm font-medium">{s.byRarity}</h3>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{s.rarity}</TableHead>
                  <TableHead className="text-right">{s.count}</TableHead>
                  <TableHead className="text-right">{s.value}</TableHead>
                  <TableHead className="w-28">{s.share}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stats.byRarity.map((r) => (
                  <TableRow key={r.rarity} className={cn(r.count === 0 && "text-muted-foreground")}>
                    <TableCell>
                      <RarityBadge rarity={r.rarity} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{r.count}</TableCell>
                    <TableCell className="text-right tabular-nums">{n(r.value)}</TableCell>
                    <TableCell>
                      <ShareBar percent={r.share} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </section>

          <section>
            <h3 className="mb-1 text-sm font-medium">{s.byCategory}</h3>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{s.category}</TableHead>
                  <TableHead className="text-right">{s.count}</TableHead>
                  <TableHead className="text-right">{s.value}</TableHead>
                  <TableHead className="w-28">{s.share}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stats.byCategory.map((c) => (
                  <TableRow key={c.category.id}>
                    <TableCell>
                      <span className="flex items-center gap-2">
                        <CategoryIcon category={c.category} className="size-5" iconClassName="size-4 text-muted-foreground" />
                        {c.category.name}
                        <MultiplierBadge bp={c.category.valueMultiplierBp} />
                      </span>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{c.count}</TableCell>
                    <TableCell className="text-right tabular-nums">{n(c.value)}</TableCell>
                    <TableCell>
                      <ShareBar percent={c.share} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </section>
        </div>
      </CardContent>
    </Card>
  );
}

/** Share of the total item value, as a small bar with the percentage. The bar grows in on mount. */
function ShareBar({ percent }: { percent: number }) {
  const ref = useAnime<HTMLSpanElement>(
    (el) => animate(el, { scaleX: [0, 1], duration: 1000, delay: 900, ease: "outExpo", onComplete: settle }),
    [],
  );
  return (
    <span className="flex items-center gap-2">
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
        <span ref={ref} className="block h-full origin-left rounded-full bg-amber-500" style={{ width: `${percent}%` }} />
      </span>
      <span className="w-9 text-right text-xs tabular-nums">{percent}%</span>
    </span>
  );
}
