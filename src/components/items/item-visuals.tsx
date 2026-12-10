// Shared visual language for items: rarity colors (catalog, box grid, rates pages).
// Category icons are admin-uploaded: see CategoryIcon / ItemImage in item-image.tsx.
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { ItemRarity } from "@/shared/game-constants";

// Rarity colors, lowest to highest: C green, B blue, A purple, S gold, Z red. The app is dark-only, so these
// are dark-surface colors.

/** Soft badge colors. */
export const RARITY_BADGE_STYLES: Record<ItemRarity, string> = {
  C: "bg-emerald-900 text-emerald-100",
  B: "bg-blue-900 text-blue-100",
  A: "bg-violet-900 text-violet-100",
  S: "bg-amber-800 text-amber-50",
  Z: "bg-red-900 text-red-50",
};

/** Item tiles on the box grid: fill + border per rarity. */
export const RARITY_TILE_STYLES: Record<ItemRarity, string> = {
  C: "bg-emerald-900 border-emerald-600 text-emerald-100",
  B: "bg-blue-900 border-blue-500 text-blue-100",
  A: "bg-violet-900 border-violet-500 text-violet-100",
  S: "bg-amber-800 border-amber-400 text-amber-50",
  Z: "bg-red-900 border-red-500 text-red-50",
};

export function RarityBadge({ rarity, className }: { rarity: ItemRarity; className?: string }) {
  return (
    <Badge className={cn("w-7 justify-center font-semibold", RARITY_BADGE_STYLES[rarity], className)}>{rarity}</Badge>
  );
}

/**
 * Box grid effects per rarity (see RarityAura): rarer items glow brighter, give off more particles and get a
 * light sweep. `rgb` is "r, g, b" for rgba(); `glow` is the peak glow opacity; `pulseMs` is one breath of the
 * glow (null: a steady glow).
 */
export type RarityEffect = { rgb: string; glow: number; pulseMs: number | null; particles: number; shimmerEveryMs: number | null };

export const RARITY_EFFECTS: Record<ItemRarity, RarityEffect | null> = {
  C: null,
  B: { rgb: "96, 165, 250", glow: 0.3, pulseMs: null, particles: 0, shimmerEveryMs: null },
  A: { rgb: "167, 139, 250", glow: 0.5, pulseMs: 2200, particles: 2, shimmerEveryMs: null },
  S: { rgb: "251, 191, 36", glow: 0.7, pulseMs: 1800, particles: 4, shimmerEveryMs: 4500 },
  Z: { rgb: "248, 113, 113", glow: 0.9, pulseMs: 1400, particles: 7, shimmerEveryMs: 2800 },
};
