// The body of an item's tooltip on a box grid: what is known about the item, one row per attribute.
// Used by the full box (MysteryBoxGrid: everything known) and the player's box view (only what clues revealed).
import { useEffect, useState, type ReactNode } from "react";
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
  /** Marks a value range worked out from the item's rarity and category, not revealed by a clue. */
  estimated: string;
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
  estimated: "estimate",
};

const enNumber = new Intl.NumberFormat("en-US");

/**
 * Hover delay for item tooltips on a box grid (Base UI's default is 600 ms, which feels like no tooltip).
 * Grids wrap their items in a TooltipProvider with this delay, so moving between items switches instantly.
 */
export const ITEM_TOOLTIP_DELAY_MS = 100;

/**
 * An item tooltip that also opens on click and stays open (pinned) until the item is clicked again, the player
 * clicks elsewhere or presses Escape. Hover still opens it as usual. Spread `root` on <Tooltip> and `trigger`
 * on <TooltipTrigger> (if the trigger has its own click handler, pass `setTrigger` as its ref and call
 * `trigger.onClick` yourself).
 */
export function usePinnableTooltip() {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  // A callback ref (state setter), so the trigger element can be read in the effect below.
  const [triggerEl, setTriggerEl] = useState<HTMLButtonElement | null>(null);

  // While pinned, a press anywhere else unpins it: on another item (which then pins its own), on the page or
  // outside the box. Presses on this trigger are left to its click toggle, and presses inside a tooltip keep
  // it open so its text can be selected.
  useEffect(() => {
    if (!pinned) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node) || triggerEl?.contains(target)) return;
      if (target instanceof Element && target.closest('[data-slot="tooltip-content"]')) return;
      setPinned(false);
      setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [pinned, triggerEl]);

  return {
    pinned,
    /** The trigger's ref, for callers that don't spread `trigger`. */
    setTrigger: setTriggerEl,
    root: {
      open: open || pinned,
      onOpenChange: (next: boolean, details: { reason: string }) => {
        // Pinned: moving the pointer away or losing focus doesn't close it.
        if (!next && pinned && (details.reason === "trigger-hover" || details.reason === "trigger-focus")) return;
        setOpen(next);
        if (!next) setPinned(false);
      },
    },
    trigger: {
      ref: setTriggerEl,
      closeOnClick: false,
      onClick: () => {
        setPinned(!pinned);
        setOpen(!pinned);
      },
    },
  };
}

/** Attributes left undefined show as unknown. */
export function ItemTooltipBody({
  name,
  category,
  rarity,
  width,
  height,
  value,
  valueEstimate,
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
  /** Shown in place of an unknown value. */
  valueEstimate?: { min: number; max: number };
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
        <dd className="tabular-nums">
          {value !== undefined ? (
            formatNumber(value)
          ) : valueEstimate ? (
            <>
              {valueEstimate.min === valueEstimate.max
                ? formatNumber(valueEstimate.min)
                : `${formatNumber(valueEstimate.min)} – ${formatNumber(valueEstimate.max)}`}{" "}
              <span className="opacity-60">({labels.estimated})</span>
            </>
          ) : (
            unknown
          )}
        </dd>
        <dt className="opacity-70">{labels.size}</dt>
        <dd className="tabular-nums">{width !== undefined && height !== undefined ? `${width}×${height}` : unknown}</dd>
        <dt className="opacity-70">{labels.position}</dt>
        <dd className="tabular-nums">{labels.cell(y + 1, x + 1)}</dd>
      </dl>
      {footer && <div className="border-t border-background/20 pt-1.5">{footer}</div>}
    </div>
  );
}
