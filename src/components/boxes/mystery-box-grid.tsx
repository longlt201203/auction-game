"use client";

import { useEffect } from "react";
import { ItemImage } from "@/components/items/item-image";
import { RARITY_TILE_STYLES } from "@/components/items/item-visuals";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { animate } from "animejs";
import { settle, useAnime } from "@/lib/motion";
import { RarityAura } from "./rarity-aura";
import type { PlacedItem } from "@/shared/boxes";
import {
  EN_ITEM_TOOLTIP_LABELS,
  ITEM_TOOLTIP_DELAY_MS,
  ItemTooltipBody,
  usePinnableTooltip,
  type ItemTooltipLabels,
} from "./item-tooltip";

const enNumber = new Intl.NumberFormat("en-US");

/**
 * Renders a mystery box: a width×height cell grid with items laid over it at their (x, y) positions.
 * Reusable for the admin generator and, later, the in-game reveal.
 */
export function MysteryBoxGrid({
  width,
  height,
  items,
  selectedIndex = null,
  onSelect,
  className,
  tooltipLabels = EN_ITEM_TOOLTIP_LABELS,
  formatNumber = (v) => enNumber.format(v),
  animateIn = false,
  effects = true,
}: {
  width: number;
  height: number;
  items: PlacedItem[];
  /** Index into `items` of the highlighted item. */
  selectedIndex?: number | null;
  /** Called with the clicked item's index, or null when clicking the selected item again. */
  onSelect?: (index: number | null) => void;
  className?: string;
  /** Tooltip wording and number format (game screens pass the player's language). */
  tooltipLabels?: ItemTooltipLabels;
  formatNumber?: (v: number) => string;
  /** Items pop in as a wave from the top-left corner when the grid mounts (the end-of-game reveal). */
  animateIn?: boolean;
  /** Glow, particles and light sweeps on items by rarity (RARITY_EFFECTS). */
  effects?: boolean;
}) {
  // The reveal wave takes about 1.2 s whatever the box size; an item lands after its delay.
  const step = 1200 / (width + height);
  const landingDelay = (item: { x: number; y: number }) => (animateIn ? (item.x + item.y) * step : 0);
  const ref = useAnime<HTMLDivElement>(
    (root) => {
      if (!animateIn) return;
      animate(root.querySelectorAll<HTMLElement>("[data-grid-item]"), {
        scale: [0, 1],
        rotate: [-10, 0],
        duration: 650,
        ease: "outBack(1.7)",
        delay: (el: unknown) => {
          const { x, y } = (el as HTMLElement).dataset;
          return landingDelay({ x: Number(x), y: Number(y) });
        },
        onComplete: settle,
      });
    },
    [animateIn, width, height],
  );

  // A press anywhere other than an item of this grid (or an item tooltip) clears the selection. Presses on
  // items are left to their click handler, which selects that item or, on the selected one, clears it.
  useEffect(() => {
    if (selectedIndex === null || !onSelect) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const tile = target.closest("[data-grid-item]");
      if (tile && ref.current?.contains(tile)) return;
      if (target.closest('[data-slot="tooltip-content"]')) return;
      onSelect(null);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [selectedIndex, onSelect, ref]);

  return (
    <TooltipProvider delay={ITEM_TOOLTIP_DELAY_MS}>
    <div
      ref={ref}
      role="grid"
      aria-label={`Mystery box, ${width} by ${height} cells, ${items.length} items`}
      className={cn("@container grid aspect-square w-full rounded-lg border-2 border-foreground/20 bg-muted/40 p-1", className)}
      style={{
        gridTemplateColumns: `repeat(${width}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${height}, minmax(0, 1fr))`,
      }}
    >
      {/* Empty cell outlines */}
      {Array.from({ length: width * height }, (_, i) => (
        <div
          key={`cell-${i}`}
          aria-hidden
          className="m-px rounded-[3px] border border-dashed border-foreground/10"
          style={{ gridColumn: (i % width) + 1, gridRow: Math.floor(i / width) + 1 }}
        />
      ))}

      {items.map((item, index) => (
        <GridItem
          key={`item-${index}`}
          item={item}
          selected={selectedIndex === index}
          dimmed={selectedIndex !== null && selectedIndex !== index}
          onClick={onSelect ? () => onSelect(selectedIndex === index ? null : index) : undefined}
          tooltipLabels={tooltipLabels}
          formatNumber={formatNumber}
        />
      ))}

      {effects &&
        items.map((item, index) => (
          <RarityAura
            key={`aura-${index}`}
            rarity={item.rarity}
            x={item.x}
            y={item.y}
            width={item.width}
            height={item.height}
            // Effects start once the item has (nearly) landed in the reveal.
            startDelay={animateIn ? landingDelay(item) + 400 : 0}
            dimmed={selectedIndex !== null && selectedIndex !== index}
          />
        ))}
    </div>
    </TooltipProvider>
  );
}

/** One item tile with its tooltip (hover to show, click to pin). */
function GridItem({
  item,
  selected,
  dimmed,
  onClick,
  tooltipLabels,
  formatNumber,
}: {
  item: PlacedItem;
  selected: boolean;
  dimmed: boolean;
  onClick?: () => void;
  tooltipLabels: ItemTooltipLabels;
  formatNumber: (v: number) => string;
}) {
  const { root: pinRoot, trigger: pinTrigger, setTrigger } = usePinnableTooltip();
  const large = item.width >= 2 && item.height >= 2;
  const wide = item.width >= 2;
  return (
    <Tooltip {...pinRoot}>
    <TooltipTrigger
      ref={setTrigger}
      data-grid-item
      data-x={item.x}
      data-y={item.y}
      data-rarity={item.rarity}
      closeOnClick={false}
      onClick={() => {
        pinTrigger.onClick();
        onClick?.();
      }}
      className={cn(
        "relative z-10 m-px flex min-h-0 min-w-0 flex-col items-center justify-center gap-0.5 overflow-hidden rounded-md border-2 p-0.5 text-center shadow-sm transition-[filter,opacity]",
        "hover:z-20 hover:brightness-105 focus-visible:z-20 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        RARITY_TILE_STYLES[item.rarity],
        selected && "z-20 ring-3 ring-foreground",
        dimmed && "opacity-50",
      )}
      style={{
        gridColumn: `${item.x + 1} / span ${item.width}`,
        gridRow: `${item.y + 1} / span ${item.height}`,
      }}
    >
      <ItemImage
        imageUrl={item.imageUrl}
        category={item.category}
        name={item.name}
        className="min-h-0 w-full flex-1 rounded-sm"
        iconClassName={cn(
          "flex-none",
          large ? "size-[clamp(12px,4cqw,28px)]" : "size-[clamp(10px,3cqw,18px)]",
        )}
      />
      {wide && (
        <span className="line-clamp-2 w-full text-[clamp(8px,1.6cqw,13px)] leading-tight font-medium">
          {item.name}
        </span>
      )}
      {large && (
        <span className="text-[clamp(8px,1.4cqw,12px)] tabular-nums opacity-80">{formatNumber(item.value)}</span>
      )}
      <span className="absolute top-0.5 left-1 text-[clamp(7px,1.3cqw,11px)] font-bold opacity-70">
        {item.rarity}
      </span>
    </TooltipTrigger>
    <TooltipContent className="block">
      <ItemTooltipBody
        name={item.name}
        category={item.category.name}
        rarity={item.rarity}
        width={item.width}
        height={item.height}
        value={item.value}
        x={item.x}
        y={item.y}
        labels={tooltipLabels}
        formatNumber={formatNumber}
      />
    </TooltipContent>
    </Tooltip>
  );
}
