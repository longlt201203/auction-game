"use client";

// The cut through a box sold in halves (section 7.9 of the concept doc): grid children for a box grid, drawn over
// the items and click-through. The half being sold is outlined and the other dimmed; each half can carry a label.
import { cn } from "@/lib/utils";
import { partRect } from "@/shared/box-split";
import type { BoxSize } from "@/shared/box-size";
import type { BoxPart } from "@/shared/game-constants";

export interface BoxSplitView {
  /** The halves, in the order sold. Fewer than two (the whole box) draws nothing. */
  parts: BoxPart[];
  /** The half being sold now, if any. */
  active?: BoxPart | null;
  labels?: Partial<Record<BoxPart, string>>;
}

export function SplitOverlay({ split, size }: { split: BoxSplitView; size: BoxSize }) {
  if (split.parts.length < 2) return null;
  return split.parts.map((part, i) => {
    const r = partRect(part, size);
    const active = split.active === part;
    const dimmed = split.active != null && !active;
    const vertical = part === "left" || part === "right";
    const label = split.labels?.[part];
    return (
      <div
        key={`split-${part}`}
        aria-hidden
        className={cn(
          "pointer-events-none relative z-30 rounded-md",
          active && "bg-primary/5 ring-2 ring-primary ring-inset",
          dimmed && "bg-black/40",
        )}
        style={{ gridColumn: `${r.x + 1} / span ${r.width}`, gridRow: `${r.y + 1} / span ${r.height}` }}
      >
        {/* The cut line, along the first half's inner edge. */}
        {i === 0 && (
          <div
            className={cn(
              "absolute border-dashed border-primary",
              vertical ? "inset-y-0 -right-px border-r-2" : "inset-x-0 -bottom-px border-b-2",
            )}
          />
        )}
        {label && (
          <span
            className={cn(
              "absolute top-1 left-1 max-w-[calc(100%-0.5rem)] truncate rounded bg-background/85 px-1.5 py-0.5 text-[clamp(9px,1.4cqw,12px)] font-medium",
              active && "text-primary",
            )}
          >
            {label}
          </span>
        )}
      </div>
    );
  });
}
