"use client";

// The player's estimate of the box's total value, from their own clues (src/shared/estimate.ts).
import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { estimateBoxValue, modelValueRanges, type BoxEstimate, type Range } from "@/shared/estimate";
import type { GameView } from "@/shared/game";
import { useI18n } from "@/i18n";

/** Null before the game starts (or without a view). */
export function useBoxEstimate(view: GameView | null): BoxEstimate | null {
  const knownClues = view?.knownClues;
  const valueModel = view?.valueModel;
  return useMemo(
    () =>
      knownClues && valueModel
        ? estimateBoxValue(
            knownClues,
            modelValueRanges(valueModel),
            valueModel.catalog.map((c) => ({ name: c.name, multiplierBp: c.valueMultiplierBp })),
            valueModel.boxSize.width * valueModel.boxSize.height,
            valueModel.prior,
          )
        : null,
    [knownClues, valueModel],
  );
}


export function ValueEstimate({ estimate, className }: { estimate: BoxEstimate; className?: string }) {
  const { total } = estimate.likely ?? estimate.guaranteed;
  const exact = total.min === total.max;
  const { t, n } = useI18n();
  const rangeText = (r: Range) => (r.min === r.max ? n(r.min) : `${n(r.min)} – ${n(r.max)}`);
  return (
    <div className={cn("rounded-lg border border-amber-500/40 bg-amber-500/5 p-3", className)}>
      <div className="text-xs text-muted-foreground">{t.estimate.title}</div>
      <div className="text-2xl font-bold text-amber-700 tabular-nums dark:text-amber-300">{rangeText(total)}</div>
      {(exact || estimate.cluesUsed === 0) && (
        <p className="mt-1 text-xs text-muted-foreground">{exact ? t.estimate.exact : t.estimate.typical}</p>
      )}
    </div>
  );
}
