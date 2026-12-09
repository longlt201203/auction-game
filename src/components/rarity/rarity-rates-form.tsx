"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { RotateCcwIcon } from "lucide-react";
import { toast } from "sonner";
import { RarityBadge, RARITY_TILE_STYLES } from "@/components/items/item-visuals";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ApiRequestError, categoriesApi, rarityRatesApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  DEFAULT_RARITY_RATES_BP,
  ITEM_RARITIES,
  RATE_TOTAL_BP,
  type ItemRarity,
} from "@/shared/game-constants";
import { formatRateBp, type RarityRates } from "@/shared/rarity-rates";

type RateInputs = Record<ItemRarity, string>;

const toInputs = (rates: RarityRates): RateInputs =>
  Object.fromEntries(ITEM_RARITIES.map((r) => [r, String(rates[r] / 100)])) as RateInputs;

/** "12.5" → 1250 bp; null when not a number with at most 2 decimals in [0, 100]. */
function percentToBp(input: string): number | null {
  if (!/^\d+(\.\d{1,2})?$/.test(input.trim())) return null;
  const bp = Math.round(Number(input) * 100);
  return bp >= 0 && bp <= RATE_TOTAL_BP ? bp : null;
}

export function RarityRatesForm() {
  const [saved, setSaved] = useState<RarityRates | null>(null);
  const [inputs, setInputs] = useState<RateInputs | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  /** Categories that have catalog items: only those can be drawn, so they share each rarity's rate. */
  const [drawableCategories, setDrawableCategories] = useState(0);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    let cancelled = false;
    Promise.all([rarityRatesApi.get(), categoriesApi.list()]).then(
      ([rates, categories]) => {
        if (cancelled) return;
        setDrawableCategories(categories.filter((c) => c.itemCount > 0).length);
        setSaved(rates);
        setInputs(toInputs(rates));
        setLoadError(null);
      },
      (err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Could not load rarity rates");
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => load(), [load]);

  const parsed = useMemo(() => {
    if (!inputs) return null;
    const bps = Object.fromEntries(ITEM_RARITIES.map((r) => [r, percentToBp(inputs[r])])) as Record<
      ItemRarity,
      number | null
    >;
    const valid = ITEM_RARITIES.every((r) => bps[r] !== null);
    const total = ITEM_RARITIES.reduce((sum, r) => sum + (bps[r] ?? 0), 0);
    const dirty = !!saved && ITEM_RARITIES.some((r) => bps[r] !== saved[r]);
    return { bps, valid, total, dirty };
  }, [inputs, saved]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!parsed?.valid || parsed.total !== RATE_TOTAL_BP) return;
    setSaving(true);
    try {
      const next = await rarityRatesApi.save(parsed.bps as RarityRates);
      setSaved(next);
      setInputs(toInputs(next));
      toast.success("Rarity rates saved");
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : "Could not save rarity rates");
    } finally {
      setSaving(false);
    }
  }

  if (!inputs || !parsed) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Rarity rates</CardTitle>
          <CardDescription className={cn(loadError && "text-destructive")}>{loadError ?? "Loading…"}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const totalOk = parsed.total === RATE_TOTAL_BP;
  const perCategoryLabel = `Per category (÷${drawableCategories})`;

  return (
    <Card>
      <form onSubmit={onSubmit} className="contents">
        <CardHeader>
          <CardTitle>Rarity rates</CardTitle>
          <CardDescription>
            The chance that each item placed in a mystery box gets a given rarity. Categories share each rarity&apos;s
            rate equally: each of the {drawableCategories} categories that have items gets 1/{drawableCategories} of it.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {/* Distribution bar */}
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
            {ITEM_RARITIES.map((r) => (
              <div
                key={r}
                className={cn("h-full border-r last:border-r-0", RARITY_TILE_STYLES[r])}
                style={{ width: `${((parsed.bps[r] ?? 0) / Math.max(parsed.total, RATE_TOTAL_BP)) * 100}%` }}
              />
            ))}
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Rarity</TableHead>
                <TableHead className="w-40">Rate (%)</TableHead>
                <TableHead className="text-right">{perCategoryLabel}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ITEM_RARITIES.map((r) => {
                const bp = parsed.bps[r];
                return (
                  <TableRow key={r}>
                    <TableCell>
                      <RarityBadge rarity={r} />
                    </TableCell>
                    <TableCell>
                      <Input
                        aria-label={`Rate for rarity ${r}, in percent`}
                        inputMode="decimal"
                        value={inputs[r]}
                        onChange={(e) => setInputs({ ...inputs, [r]: e.target.value })}
                        aria-invalid={bp === null}
                        className="tabular-nums"
                      />
                    </TableCell>
                    <TableCell className="text-right text-muted-foreground tabular-nums">
                      {bp === null || drawableCategories === 0 ? "–" : formatRateBp(bp / drawableCategories)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          <div className="flex flex-col gap-1 text-sm">
            <p className={cn("font-medium tabular-nums", totalOk ? "text-foreground" : "text-destructive")}>
              Total: {formatRateBp(parsed.total)}
              {!totalOk && ` (must be 100%; ${parsed.total < RATE_TOTAL_BP ? "add" : "remove"} ${formatRateBp(Math.abs(RATE_TOTAL_BP - parsed.total))})`}
            </p>
            {!parsed.valid && (
              <p className="text-destructive">Each rate must be a number from 0 to 100 with at most 2 decimals.</p>
            )}
          </div>
        </CardContent>
        <CardFooter className="gap-2">
          <Button type="submit" disabled={saving || !parsed.valid || !totalOk || !parsed.dirty}>
            {saving ? "Saving…" : "Save rates"}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={!parsed.dirty || saving}
            onClick={() => saved && setInputs(toInputs(saved))}
          >
            Discard changes
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="ml-auto"
            disabled={saving}
            onClick={() => setInputs(toInputs(DEFAULT_RARITY_RATES_BP))}
          >
            <RotateCcwIcon /> Use defaults
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
