// Shared visual language for items: rarity colors (catalog, box grid, rates pages).
// Category icons are admin-uploaded: see CategoryIcon / ItemImage in item-image.tsx.
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { ItemRarity } from "@/shared/game-constants";

// Rarity colors, lowest to highest: C green, B blue, A purple, S gold. They are the same in every theme. Z is
// the exception: it takes the current theme's look (colors, tile texture, particle shape), styled by
// `.rarity-z`, `.rarity-z-badge`, `.z-spark` and `--z-rgb` in the "Z rarity" section of src/app/themes.css. The
// app is dark-only, so these are dark-surface colors.

/** Soft badge colors. */
export const RARITY_BADGE_STYLES: Record<ItemRarity, string> = {
  C: "bg-emerald-900 text-emerald-100",
  B: "bg-blue-900 text-blue-100",
  A: "bg-violet-900 text-violet-100",
  S: "bg-amber-800 text-amber-50",
  Z: "rarity-z-badge",
};

/** Item tiles on the box grid: fill + border per rarity. */
export const RARITY_TILE_STYLES: Record<ItemRarity, string> = {
  C: "bg-emerald-900 border-emerald-600 text-emerald-100",
  B: "bg-blue-900 border-blue-500 text-blue-100",
  A: "bg-violet-900 border-violet-500 text-violet-100",
  S: "bg-amber-800 border-amber-400 text-amber-50",
  Z: "rarity-z",
};

export function RarityBadge({ rarity, className }: { rarity: ItemRarity; className?: string }) {
  return (
    <Badge className={cn("w-7 justify-center font-semibold", RARITY_BADGE_STYLES[rarity], className)}>{rarity}</Badge>
  );
}

/**
 * Box grid effects per rarity (see RarityAura): rarer items glow brighter, give off more particles and get a
 * light sweep. `rgb` is "r, g, b" for rgba() (Z's is `var(--z-rgb)`, set by the theme, so only use it in CSS
 * values); `glow` is the peak glow opacity; `pulseMs` is one breath of the glow (null: a steady glow).
 */
export type RarityEffect = { rgb: string; glow: number; pulseMs: number | null; particles: number; shimmerEveryMs: number | null };

export const RARITY_EFFECTS: Record<ItemRarity, RarityEffect | null> = {
  C: null,
  B: { rgb: "96, 165, 250", glow: 0.3, pulseMs: null, particles: 0, shimmerEveryMs: null },
  A: { rgb: "167, 139, 250", glow: 0.5, pulseMs: 2200, particles: 2, shimmerEveryMs: null },
  S: { rgb: "251, 191, 36", glow: 0.7, pulseMs: 1800, particles: 4, shimmerEveryMs: 4500 },
  Z: { rgb: "var(--z-rgb)", glow: 0.9, pulseMs: 1400, particles: 7, shimmerEveryMs: 2800 },
};

/** "r, g, b" of each rarity's color, for effects drawn in code (C has no aura, but its reveal still uses it). */
export const RARITY_RGB: Record<ItemRarity, string> = {
  C: "52, 211, 153",
  B: RARITY_EFFECTS.B!.rgb,
  A: RARITY_EFFECTS.A!.rgb,
  S: RARITY_EFFECTS.S!.rgb,
  Z: RARITY_EFFECTS.Z!.rgb,
};

/**
 * How each item is revealed in the end-of-game box opening (useBoxReveal, playItemReveal), cheapest first:
 * - `waitMs`: the pause before this item appears; for C and B it shrinks on boxes with many items.
 * - `charge`: during that pause the item's place pulses in its color, so a rare item is seen coming.
 * - `overshoot`: how far the tile overgrows before settling; `rings`: shockwaves; `particles`: sparks flung out.
 * - `shake`: px the whole box shakes; `confetti`: pieces burst from the item (0: none).
 */
export type RarityReveal = {
  waitMs: number;
  charge: boolean;
  overshoot: number;
  rings: number;
  particles: number;
  shake: number;
  confetti: number;
};

export const RARITY_REVEAL: Record<ItemRarity, RarityReveal> = {
  C: { waitMs: 220, charge: false, overshoot: 1.08, rings: 0, particles: 0, shake: 0, confetti: 0 },
  B: { waitMs: 360, charge: false, overshoot: 1.15, rings: 1, particles: 6, shake: 0, confetti: 0 },
  A: { waitMs: 900, charge: true, overshoot: 1.25, rings: 1, particles: 12, shake: 0, confetti: 0 },
  S: { waitMs: 1500, charge: true, overshoot: 1.4, rings: 2, particles: 20, shake: 4, confetti: 40 },
  Z: { waitMs: 2200, charge: true, overshoot: 1.6, rings: 3, particles: 32, shake: 9, confetti: 120 },
};
