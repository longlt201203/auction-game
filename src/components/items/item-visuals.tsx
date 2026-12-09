// Shared visual language for items: rarity colors (catalog, box grid, rates pages).
// Category icons are admin-uploaded: see CategoryIcon / ItemImage in item-image.tsx.
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { ItemRarity } from "@/shared/game-constants";

/** Soft badge colors. */
export const RARITY_BADGE_STYLES: Record<ItemRarity, string> = {
  C: "bg-zinc-200 text-zinc-800 dark:bg-zinc-700 dark:text-zinc-100",
  B: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-100",
  A: "bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-100",
  S: "bg-violet-100 text-violet-800 dark:bg-violet-900 dark:text-violet-100",
  Z: "bg-amber-100 text-amber-900 dark:bg-amber-900 dark:text-amber-100",
};

/** Item tiles on the box grid: fill + border per rarity. */
export const RARITY_TILE_STYLES: Record<ItemRarity, string> = {
  C: "bg-zinc-200 border-zinc-400 text-zinc-800 dark:bg-zinc-700 dark:border-zinc-500 dark:text-zinc-100",
  B: "bg-emerald-200 border-emerald-500 text-emerald-900 dark:bg-emerald-900 dark:border-emerald-600 dark:text-emerald-100",
  A: "bg-sky-200 border-sky-500 text-sky-900 dark:bg-sky-900 dark:border-sky-600 dark:text-sky-100",
  S: "bg-violet-200 border-violet-500 text-violet-900 dark:bg-violet-900 dark:border-violet-500 dark:text-violet-100",
  Z: "bg-amber-200 border-amber-500 text-amber-950 dark:bg-amber-800 dark:border-amber-400 dark:text-amber-50",
};

export function RarityBadge({ rarity, className }: { rarity: ItemRarity; className?: string }) {
  return (
    <Badge className={cn("w-7 justify-center font-semibold", RARITY_BADGE_STYLES[rarity], className)}>{rarity}</Badge>
  );
}
