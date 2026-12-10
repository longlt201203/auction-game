"use client";

// The end-of-game box opening: items appear one at a time, least rare (and cheapest) first, so the rarest
// items come last. Rare items get a longer, "charging" pause before they appear (RARITY_REVEAL).
import { useCallback, useEffect, useMemo, useState } from "react";
import { RARITY_REVEAL } from "@/components/items/item-visuals";
import { prefersReducedMotion } from "@/lib/motion";
import type { PlacedItem } from "@/shared/boxes";
import { ITEM_RARITIES, type ItemRarity } from "@/shared/game-constants";

/** What MysteryBoxGrid needs to draw a reveal in progress. */
export type BoxRevealState = {
  /** Indices into `items`, in reveal order; the first `count` are shown. */
  order: number[];
  count: number;
  /** How many items were revealed one by one (with effects); the rest appeared at once (skip). */
  animated: number;
  /** The item whose place is pulsing before it appears, if any. */
  charging: number | null;
  /** That item's pause, in ms (the charge lasts as long). */
  chargeMs: number;
};

export type BoxReveal = BoxRevealState & {
  done: boolean;
  /** Total value of the items shown so far. */
  revealedValue: number;
  /** Shows every remaining item at once. */
  skip: () => void;
};

const RANK = Object.fromEntries(ITEM_RARITIES.map((r, i) => [r, i])) as Record<ItemRarity, number>;

/** Least rare first, then cheapest first, then by position on the grid. */
export function revealOrder(items: PlacedItem[]): number[] {
  return items
    .map((_, i) => i)
    .sort((a, b) => {
      const x = items[a];
      const y = items[b];
      return RANK[x.rarity] - RANK[y.rarity] || x.value - y.value || x.y - y.y || x.x - y.x;
    });
}

/**
 * Runs the reveal. `startDelayMs` is the pause before the first item (while the results card enters).
 * With reduced motion every item is shown at once.
 */
export function useBoxReveal(items: PlacedItem[], { startDelayMs = 900 }: { startDelayMs?: number } = {}): BoxReveal {
  const order = useMemo(() => revealOrder(items), [items]);
  const total = order.length;
  const [count, setCount] = useState(() => (prefersReducedMotion() ? total : 0));
  const [skippedAt, setSkippedAt] = useState<number | null>(() => (prefersReducedMotion() ? 0 : null));

  // Common items go by faster on a box with many items, so the whole opening stays around 10-15 s.
  const quick = Math.min(1, 30 / Math.max(1, total));
  const waitFor = useCallback(
    (rarity: ItemRarity) => {
      const { waitMs } = RARITY_REVEAL[rarity];
      return rarity === "C" || rarity === "B" ? Math.max(70, waitMs * quick) : waitMs;
    },
    [quick],
  );

  const shown = Math.min(count, total);
  const nextItem = shown < total ? items[order[shown]] : null;
  // Keyed on the rarity, not the item object: a new game view (same box) must not restart the pause.
  const nextRarity = nextItem?.rarity ?? null;

  useEffect(() => {
    if (!nextRarity) return;
    const wait = (shown === 0 ? startDelayMs : 0) + waitFor(nextRarity);
    const id = window.setTimeout(() => setCount((c) => c + 1), wait);
    return () => window.clearTimeout(id);
  }, [shown, nextRarity, startDelayMs, waitFor]);

  const skip = useCallback(() => {
    setSkippedAt((s) => s ?? count);
    setCount(total);
  }, [count, total]);

  const revealedValue = useMemo(
    () => order.slice(0, shown).reduce((sum, i) => sum + items[i].value, 0),
    [order, shown, items],
  );

  const charging = nextItem && RARITY_REVEAL[nextItem.rarity].charge ? order[shown] : null;
  return {
    order,
    count: shown,
    animated: Math.min(skippedAt ?? shown, shown),
    charging,
    chargeMs: nextItem ? waitFor(nextItem.rarity) : 0,
    done: shown >= total,
    revealedValue,
    skip,
  };
}
