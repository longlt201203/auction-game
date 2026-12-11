"use client";

// Buffs at the end of the game (section 7.8 of the concept doc). Once the box is fully open, the winners' buffs
// apply one buff at a time on the grid (useBuffReveal); then BuffsCard lists every buff bought in the game,
// which were secret until now.
import { useEffect, useMemo, useState } from "react";
import { SparklesIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { prefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n";
import type { PlacedItem } from "@/shared/boxes";
import type { BuffEffect, RevealedBuff } from "@/shared/buffs";
import type { Localized } from "@/shared/i18n";
import type { GameView } from "@/shared/game";
import { Money } from "./money";

/** Pause before the first buff (after the last item appears), and between buffs. */
const FIRST_STEP_MS = 400;
const STEP_MS = 800;

/** One buff with what it changed: applied in one step, however many items it touches. */
type Step = { title: Localized; effects: BuffEffect[] };

export interface BuffReveal {
  /** The box's items with the buffs applied so far. */
  items: PlacedItem[];
  /** The buff just applied, for MysteryBoxGrid's buffEffect (one label per changed item). */
  current: { key: number; targets: { index: number; label: string }[]; title: Localized } | null;
  /** Value added so far. */
  bonus: number;
  done: boolean;
}

const gainOf = (effects: BuffEffect[]) => effects.reduce((sum, e) => sum + e.after.value - e.before.value, 0);

/** Applies the box winner's buffs one buff at a time, starting once `start` is true (the box is open). */
export function useBuffReveal(items: PlacedItem[], buffs: RevealedBuff[], start: boolean): BuffReveal {
  const { n } = useI18n();
  // Buffs that changed nothing have no step: they'd only add a pause.
  const steps = useMemo<Step[]>(
    () =>
      buffs
        .filter((b) => (b.result?.effects.length ?? 0) > 0)
        .map((b) => ({ title: b.title, effects: b.result!.effects })),
    [buffs],
  );
  const [applied, setApplied] = useState(() => (prefersReducedMotion() ? Number.MAX_SAFE_INTEGER : 0));
  const shown = Math.min(applied, steps.length);

  useEffect(() => {
    if (!start || shown >= steps.length) return;
    const id = window.setTimeout(() => setApplied((a) => a + 1), shown === 0 ? FIRST_STEP_MS : STEP_MS);
    return () => window.clearTimeout(id);
  }, [start, shown, steps.length]);

  const changed = useMemo(() => {
    const out = [...items];
    for (const effect of steps.slice(0, shown).flatMap((s) => s.effects)) {
      out[effect.itemIndex] = { ...out[effect.itemIndex], rarity: effect.after.rarity, value: effect.after.value };
    }
    return out;
  }, [items, steps, shown]);

  const last = shown > 0 && start ? steps[shown - 1] : null;
  const label = (e: BuffEffect) => {
    const gain = `+${n(e.after.value - e.before.value)}`;
    return e.after.rarity !== e.before.rarity ? `${e.before.rarity} → ${e.after.rarity} · ${gain}` : gain;
  };
  return {
    items: changed,
    current: last && {
      key: shown,
      // Biggest gain first: the grid labels only the first few.
      targets: [...last.effects]
        .sort((a, b) => b.after.value - b.before.value - (a.after.value - a.before.value))
        .map((e) => ({ index: e.itemIndex, label: label(e) })),
      title: last.title,
    },
    bonus: steps.slice(0, shown).reduce((sum, s) => sum + gainOf(s.effects), 0),
    done: start && shown >= steps.length,
  };
}

/** Every buff bought in the game and what it did; nothing when nobody bought one. */
export function BuffsCard({ view, buffs }: { view: GameView; buffs: RevealedBuff[] }) {
  const { t, text } = useI18n();
  if (buffs.length === 0) return null;
  const nameOf = (id: string) => view.players.find((p) => p.id === id)?.name ?? "?";
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <SparklesIcon className="size-5 text-violet-300" aria-hidden /> {t.results.buffsTitle}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-2 text-sm">
          {buffs.map((b) => {
            // Item buffs of players who won nothing have no result; rule buffs always have one.
            const applied = b.result !== null && (b.result.bonus > 0 || !!b.result.used);
            return (
              <li
                key={b.buffId}
                className={cn(
                  "flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border p-2.5",
                  applied ? "border-violet-400/50 bg-violet-500/10" : "opacity-70",
                )}
              >
                <span className="font-medium">{nameOf(b.playerId)}</span>
                <span className="min-w-0 flex-1">{text(b.title)}</span>
                <span className="text-xs text-muted-foreground">
                  {b.result === null
                    ? t.results.buffWasted
                    : b.result.bonus > 0
                      ? b.result.saved
                        ? t.results.buffSaved(<Money amount={b.result.bonus} tone="gain" />)
                        : t.results.buffAdded(<Money amount={b.result.bonus} tone="gain" signed />)
                      : b.result.used
                        ? t.results.buffUsed
                        : t.results.buffNoTarget}
                </span>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
