// The body of an item's tooltip on a box grid: what is known about the item, one row per attribute.
// Used by the full box (MysteryBoxGrid: everything known) and the player's box view (only what clues revealed).
import type { ReactNode } from "react";
import { RarityBadge } from "@/components/items/item-visuals";
import type { ItemRarity } from "@/shared/game-constants";

export interface ItemTooltipLabels {
  category: string;
  rarity: string;
  size: string;
  value: string;
  position: string;
  /** "Row 3, column 4" (1-based) */
  cell: (row: number, column: number) => string;
  unknown: string;
}

/** Admin pages aren't translated; game screens pass their own labels (t.itemTooltip). */
export const EN_ITEM_TOOLTIP_LABELS: ItemTooltipLabels = {
  category: "Category",
  rarity: "Rarity",
  size: "Size",
  value: "Value",
  position: "Position",
  cell: (row, column) => `Row ${row}, column ${column}`,
  unknown: "Unknown",
};

const enNumber = new Intl.NumberFormat("en-US");

/** Attributes left undefined show as unknown. */
export function ItemTooltipBody({
  name,
  category,
  rarity,
  width,
  height,
  value,
  x,
  y,
  labels = EN_ITEM_TOOLTIP_LABELS,
  formatNumber = (v) => enNumber.format(v),
  footer,
}: {
  name?: string;
  category?: string;
  rarity?: ItemRarity;
  width?: number;
  height?: number;
  value?: number;
  x: number;
  y: number;
  labels?: ItemTooltipLabels;
  formatNumber?: (v: number) => string;
  /** Extra lines under the attributes, e.g. the clues the item came from. */
  footer?: ReactNode;
}) {
  const unknown = <span className="opacity-60">{labels.unknown}</span>;
  return (
    <div className="flex min-w-40 flex-col gap-1.5 py-0.5">
      <div className="flex items-center gap-2 text-sm font-semibold">
        {rarity && <RarityBadge rarity={rarity} />}
        <span>{name ?? (category ? `${category} ?` : "?")}</span>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        <dt className="opacity-70">{labels.category}</dt>
        <dd>{category ?? unknown}</dd>
        <dt className="opacity-70">{labels.rarity}</dt>
        <dd>{rarity ?? unknown}</dd>
        <dt className="opacity-70">{labels.value}</dt>
        <dd className="tabular-nums">{value !== undefined ? formatNumber(value) : unknown}</dd>
        <dt className="opacity-70">{labels.size}</dt>
        <dd className="tabular-nums">{width !== undefined && height !== undefined ? `${width}×${height}` : unknown}</dd>
        <dt className="opacity-70">{labels.position}</dt>
        <dd className="tabular-nums">{labels.cell(y + 1, x + 1)}</dd>
      </dl>
      {footer && <div className="border-t border-background/20 pt-1.5">{footer}</div>}
    </div>
  );
}
