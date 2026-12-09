"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { RotateCcwIcon } from "lucide-react";
import { toast } from "sonner";
import { RarityBadge } from "@/components/items/item-visuals";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ApiRequestError, rarityRatesApi, rarityValueRangesApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  DEFAULT_RARITY_VALUE_RANGES,
  ITEM_RARITIES,
  MAX_ITEM_VALUE,
  RATE_TOTAL_BP,
  type ItemRarity,
} from "@/shared/game-constants";
import type { RarityRates } from "@/shared/rarity-rates";
import type { RarityValueRanges } from "@/shared/rarity-value-ranges";

type RangeInputs = Record<ItemRarity, { min: string; max: string }>;

const numberFormat = new Intl.NumberFormat("en-US");

const toInputs = (ranges: RarityValueRanges): RangeInputs =>
  Object.fromEntries(
    ITEM_RARITIES.map((r) => [r, { min: String(ranges[r].min), max: String(ranges[r].max) }]),
  ) as RangeInputs;

/** Whole number in [0, MAX_ITEM_VALUE], or null. */
function parseValue(input: string): number | null {
  if (!/^\d+$/.test(input.trim())) return null;
  const n = Number(input);
  return n <= MAX_ITEM_VALUE ? n : null;
}

export function RarityValueRangesForm() {
  const [saved, setSaved] = useState<RarityValueRanges | null>(null);
  const [inputs, setInputs] = useState<RangeInputs | null>(null);
  const [rates, setRates] = useState<RarityRates | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    let cancelled = false;
    Promise.all([rarityValueRangesApi.get(), rarityRatesApi.get()]).then(
      ([ranges, currentRates]) => {
        if (cancelled) return;
        setSaved(ranges);
        setInputs(toInputs(ranges));
        setRates(currentRates);
        setLoadError(null);
      },
      (err: unknown) => {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : "Could not load value ranges");
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => load(), [load]);

  const parsed = useMemo(() => {
    if (!inputs) return null;
    const rows = ITEM_RARITIES.map((rarity) => {
      const min = parseValue(inputs[rarity].min);
      const max = parseValue(inputs[rarity].max);
      const error =
        min === null || max === null
          ? `Values must be whole numbers from 0 to ${numberFormat.format(MAX_ITEM_VALUE)}`
          : max < min
            ? "Max must be at least min"
            : null;
      return { rarity, min, max, error };
    });
    const valid = rows.every((r) => r.error === null);
    const ranges = valid
      ? (Object.fromEntries(rows.map((r) => [r.rarity, { min: r.min!, max: r.max! }])) as RarityValueRanges)
      : null;
    const dirty = !!saved && rows.some((r) => r.min !== saved[r.rarity].min || r.max !== saved[r.rarity].max);
    // Soft check: a higher rarity whose range starts below the previous rarity's max.
    const overlaps = rows
      .slice(1)
      .filter((r, i) => r.min !== null && rows[i].max !== null && r.min < rows[i].max!)
      .map((r) => r.rarity);
    return { rows, valid, ranges, dirty, overlaps };
  }, [inputs, saved]);

  /** Expected value of one placed item under the current rates: Σ rate × midpoint. */
  const averageValue = useMemo(() => {
    if (!rates || !parsed?.ranges) return null;
    const ranges = parsed.ranges;
    return ITEM_RARITIES.reduce((sum, r) => sum + (rates[r] / RATE_TOTAL_BP) * ((ranges[r].min + ranges[r].max) / 2), 0);
  }, [rates, parsed]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!parsed?.ranges) return;
    setSaving(true);
    try {
      const next = await rarityValueRangesApi.save(parsed.ranges);
      setSaved(next);
      setInputs(toInputs(next));
      toast.success("Value ranges saved");
    } catch (err) {
      toast.error(err instanceof ApiRequestError ? err.message : "Could not save value ranges");
    } finally {
      setSaving(false);
    }
  }

  if (!inputs || !parsed) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Rarity value ranges</CardTitle>
          <CardDescription className={cn(loadError && "text-destructive")}>{loadError ?? "Loading…"}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const setField = (rarity: ItemRarity, field: "min" | "max", value: string) =>
    setInputs({ ...inputs, [rarity]: { ...inputs[rarity], [field]: value } });

  return (
    <Card>
      <form onSubmit={onSubmit} className="contents">
        <CardHeader>
          <CardTitle>Rarity value ranges</CardTitle>
          <CardDescription>
            When an item is placed in a mystery box, its value is a random whole number between its rarity&apos;s min
            and max (inclusive).
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Rarity</TableHead>
                <TableHead>Min value</TableHead>
                <TableHead>Max value</TableHead>
                <TableHead className="text-right">Average</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {parsed.rows.map(({ rarity, min, max, error }) => (
                <TableRow key={rarity} className="align-top">
                  <TableCell className="pt-3.5">
                    <RarityBadge rarity={rarity} />
                  </TableCell>
                  <TableCell>
                    <Input
                      aria-label={`Minimum value for rarity ${rarity}`}
                      inputMode="numeric"
                      value={inputs[rarity].min}
                      onChange={(e) => setField(rarity, "min", e.target.value)}
                      aria-invalid={min === null}
                      className="tabular-nums"
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      aria-label={`Maximum value for rarity ${rarity}`}
                      inputMode="numeric"
                      value={inputs[rarity].max}
                      onChange={(e) => setField(rarity, "max", e.target.value)}
                      aria-invalid={max === null || (min !== null && max < min)}
                      className="tabular-nums"
                    />
                    {error && <p className="mt-1 text-xs whitespace-normal text-destructive">{error}</p>}
                  </TableCell>
                  <TableCell className="pt-3.5 text-right text-muted-foreground tabular-nums">
                    {error ? "–" : numberFormat.format(Math.round((min! + max!) / 2))}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <div className="flex flex-col gap-1 text-sm">
            {averageValue !== null && (
              <p>
                Average value per placed item with the current rarity rates:{" "}
                <span className="font-medium tabular-nums">{numberFormat.format(Math.round(averageValue))}</span>
              </p>
            )}
            {parsed.overlaps.length > 0 && (
              <p className="text-muted-foreground">
                Overlapping ranges: {parsed.overlaps.join(", ")} can be worth less than the rarity below it. That&apos;s
                allowed, but may not be intended.
              </p>
            )}
          </div>
        </CardContent>
        <CardFooter className="gap-2">
          <Button type="submit" disabled={saving || !parsed.valid || !parsed.dirty}>
            {saving ? "Saving…" : "Save ranges"}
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
            onClick={() => setInputs(toInputs(DEFAULT_RARITY_VALUE_RANGES))}
          >
            <RotateCcwIcon /> Use defaults
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
