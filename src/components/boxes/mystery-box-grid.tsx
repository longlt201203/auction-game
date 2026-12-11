"use client";

import { memo, useEffect, useLayoutEffect, useRef } from "react";
import { ItemImage } from "@/components/items/item-image";
import { RARITY_TILE_STYLES } from "@/components/items/item-visuals";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { animate, stagger } from "animejs";
import { prefersReducedMotion, settle } from "@/lib/motion";
import { RarityAura } from "./rarity-aura";
import { SplitOverlay, type BoxSplitView } from "./split-overlay";
import { playBuffEffect, playItemReveal, RevealCharge, type BonusTone } from "./reveal-effects";
import type { BoxRevealState } from "./use-box-reveal";
import type { PlacedItem } from "@/shared/boxes";
import {
  EN_ITEM_TOOLTIP_LABELS,
  ITEM_TOOLTIP_DELAY_MS,
  ItemTooltipBody,
  usePinnableTooltip,
  type ItemTooltipLabels,
} from "./item-tooltip";

const enNumber = new Intl.NumberFormat("en-US");
const formatEn = (v: number) => enNumber.format(v);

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
  formatNumber = formatEn,
  reveal,
  buffEffect,
  effects = true,
  split,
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
  /**
   * The end-of-game opening (useBoxReveal): only revealed items are drawn, each newly revealed one with its
   * rarity's effect, and the next rare one's place pulses. Omit to show every item.
   */
  reveal?: BoxRevealState;
  /**
   * Plays a buff's effect (playBuffEffect) on each target item, all at once, each time `key` changes. `tone`
   * "collection" plays it in the collection bonus colors (section 7.12) instead.
   */
  buffEffect?: { key: number; targets: { index: number; label: string }[]; tone?: BonusTone } | null;
  /** Glow, particles and light sweeps on items by rarity (RARITY_EFFECTS). */
  effects?: boolean;
  /** A box sold in halves: the cut, and a label per half. */
  split?: BoxSplitView;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const fxLayer = useRef<HTMLDivElement>(null);
  const visible = reveal ? reveal.order.slice(0, reveal.count) : null;
  const shown = visible ? new Set(visible) : null;

  // Plays the effect of each newly revealed item. Items revealed together (skip) just pop in.
  const playedCount = useRef(reveal?.count ?? 0);
  const stopEffects = useRef(new Set<() => void>());
  useLayoutEffect(() => {
    if (!reveal) return;
    const from = playedCount.current;
    playedCount.current = reveal.count;
    const grid = ref.current;
    const layer = fxLayer.current;
    if (!grid || !layer || reveal.count <= from || prefersReducedMotion()) return;
    const tileOf = (index: number) => grid.querySelector<HTMLElement>(`[data-grid-item][data-index="${index}"]`);
    const fresh = reveal.order.slice(from, reveal.count);
    const effectFor = fresh.filter((_, i) => from + i < reveal.animated);
    for (const index of effectFor) {
      const tile = tileOf(index);
      if (!tile) continue;
      const stop = playItemReveal({ grid, layer, tile, rarity: items[index].rarity });
      stopEffects.current.add(stop);
      window.setTimeout(() => stopEffects.current.delete(stop), 2500);
    }
    const rest = fresh.filter((_, i) => from + i >= reveal.animated).map(tileOf).filter((t) => t !== null);
    if (rest.length > 0) {
      animate(rest, { scale: [0, 1], duration: 450, delay: stagger(12), ease: "outBack(1.6)", onComplete: settle });
    }
    // Only the effect cleanup on unmount; an effect outlives the next item's reveal.
  }, [reveal, items]);
  useEffect(() => {
    const stops = stopEffects.current;
    return () => stops.forEach((stop) => stop());
  }, []);

  const buffKey = buffEffect?.key ?? null;
  useLayoutEffect(() => {
    const grid = ref.current;
    const layer = fxLayer.current;
    if (!buffEffect || !grid || !layer) return;
    // Many items at once (e.g. "every item +5%"): labels only on the 6 biggest gains, so they stay readable.
    const labelled = new Set(buffEffect.targets.slice(0, 6).map((t) => t.index));
    for (const { index, label } of buffEffect.targets) {
      const tile = grid.querySelector<HTMLElement>(`[data-grid-item][data-index="${index}"]`);
      if (!tile) continue;
      const stop = playBuffEffect({ layer, tile, label: labelled.has(index) ? label : null, tone: buffEffect.tone });
      stopEffects.current.add(stop);
      window.setTimeout(() => stopEffects.current.delete(stop), 2500);
    }
    // Once per key: a new view with the same step must not replay it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buffKey]);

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
      data-box-grid
      aria-label={`Mystery box, ${width} by ${height} cells, ${visible?.length ?? items.length} items`}
      className={cn("@container relative grid aspect-square w-full rounded-lg border-2 border-grid-frame bg-grid p-1", className)}
      style={{
        gridTemplateColumns: `repeat(${width}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${height}, minmax(0, 1fr))`,
      }}
    >
      <GridCells width={width} height={height} />

      {items.map((item, index) =>
        shown && !shown.has(index) ? null : (
        <GridItem
          key={`item-${index}`}
          index={index}
          item={item}
          selected={selectedIndex === index}
          dimmed={selectedIndex !== null && selectedIndex !== index}
          onSelect={onSelect}
          tooltipLabels={tooltipLabels}
          formatNumber={formatNumber}
        />
        ),
      )}

      {effects &&
        items.map((item, index) =>
          shown && !shown.has(index) ? null : (
          <RarityAura
            key={`aura-${index}`}
            rarity={item.rarity}
            x={item.x}
            y={item.y}
            width={item.width}
            height={item.height}
            // In the opening, the aura starts once the tile has sprung in.
            startDelay={reveal ? 500 : 0}
            dimmed={selectedIndex !== null && selectedIndex !== index}
          />
          ),
        )}

      {reveal && reveal.charging !== null && (
        <RevealCharge
          key={`charge-${reveal.charging}`}
          rarity={items[reveal.charging].rarity}
          x={items[reveal.charging].x}
          y={items[reveal.charging].y}
          width={items[reveal.charging].width}
          height={items[reveal.charging].height}
          durationMs={reveal.chargeMs}
        />
      )}

      {split && <SplitOverlay split={split} size={{ width, height }} />}

      {/* Reveal effects draw here, outside React's children (the layer itself has none). */}
      <div ref={fxLayer} aria-hidden className="pointer-events-none absolute inset-0 z-40" />
    </div>
    </TooltipProvider>
  );
}

/**
 * The empty cell outlines (up to 24×24). Memoized, like GridItem and RarityAura: during the box opening the grid
 * renders once per revealed item, and only the new item should do any work.
 */
const GridCells = memo(function GridCells({ width, height }: { width: number; height: number }) {
  return Array.from({ length: width * height }, (_, i) => (
    <div
      key={`cell-${i}`}
      aria-hidden
      className="m-px rounded-[3px] border border-dashed border-grid-cell"
      style={{ gridColumn: (i % width) + 1, gridRow: Math.floor(i / width) + 1 }}
    />
  ));
});

/** One item tile with its tooltip (hover to show, click to pin). */
const GridItem = memo(function GridItem({
  index,
  item,
  selected,
  dimmed,
  onSelect,
  tooltipLabels,
  formatNumber,
}: {
  index: number;
  item: PlacedItem;
  selected: boolean;
  dimmed: boolean;
  onSelect?: (index: number | null) => void;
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
      data-index={index}
      data-rarity={item.rarity}
      closeOnClick={false}
      onClick={() => {
        pinTrigger.onClick();
        onSelect?.(selected ? null : index);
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
});
