"use client";

// The box as the viewing player knows it: an empty grid (the game's box size) with what their clues place on it
// (revealed items, scanned regions, the most valuable quarter), plus a fact sheet for clues that aren't about a place.
// Marks and facts share a "focused clue": hovering one highlights the other.
import { useMemo } from "react";
import { MapPinIcon, PackageSearchIcon, StarIcon } from "lucide-react";
import { RARITY_TILE_STYLES } from "@/components/items/item-visuals";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { clueValueIn, type ClueMark } from "@/shared/clues";
import type { BoxValueModel, KnownClue } from "@/shared/game";
import type { BoxSize } from "@/shared/box-size";
import { DEFAULT_BOX_SIZE, type ItemRarity } from "@/shared/game-constants";
import { deriveBoxFacts, FACT_GROUPS } from "./box-facts";
import { useI18n } from "@/i18n";
import { ITEM_TOOLTIP_DELAY_MS, ItemTooltipBody, usePinnableTooltip } from "@/components/boxes/item-tooltip";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ValueEstimate } from "./value-estimate";
import { RevealedCollections } from "./revealed-collections";
import { SplitOverlay, type BoxSplitView } from "@/components/boxes/split-overlay";
import { estimateItemValue, modelValueRanges, type BoxEstimate, type Range } from "@/shared/estimate";

export interface ClueFocus {
  focusedClueId: string | null;
  onFocusClue: (clueId: string | null) => void;
}

/** "#n" numbers for clues, in the order the player learned them. */
export function clueNumbers(clues: KnownClue[]): Map<string, number> {
  return new Map(clues.map((c, i) => [c.clueId, i + 1]));
}

/** Hover and keyboard/tap focus handlers that focus one clue. (No click toggle: focus already fires on click.) */
function focusHandlers(clueId: string, { onFocusClue }: ClueFocus) {
  return {
    onMouseEnter: () => onFocusClue(clueId),
    onMouseLeave: () => onFocusClue(null),
    onFocus: () => onFocusClue(clueId),
    onBlur: () => onFocusClue(null),
  };
}

export function ClueNumber({ n, className }: { n: number | undefined; className?: string }) {
  if (n === undefined) return null;
  return (
    <span
      className={cn(
        "inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-foreground/80 px-1 text-[10px] leading-none font-semibold text-background tabular-nums",
        className,
      )}
    >
      {n}
    </span>
  );
}

export function BoxIntelCard({
  clues,
  focus,
  estimate,
  valueModel,
  split,
}: {
  clues: KnownClue[];
  focus: ClueFocus;
  estimate: BoxEstimate | null;
  /** Public generation settings, for each revealed item's possible value. */
  valueModel: BoxValueModel | null;
  /** In the final auction, when the box is sold in halves: the cut and the half being sold. */
  split?: BoxSplitView;
}) {
  const numbers = useMemo(() => clueNumbers(clues), [clues]);
  const { t, locale } = useI18n();
  const facts = useMemo(() => deriveBoxFacts(clues, locale, t.facts), [clues, locale, t]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <PackageSearchIcon className="size-5" aria-hidden /> {t.intel.title}
        </CardTitle>
      </CardHeader>
      {/* The grid first (the room's centre), then the estimate and facts in columns underneath. */}
      <CardContent className="flex flex-col gap-4">
        <KnownBoxGrid clues={clues} numbers={numbers} focus={focus} valueModel={valueModel} split={split} />
        {estimate && <ValueEstimate estimate={estimate} />}
        <div className="gap-x-6 text-sm sm:columns-2 xl:columns-3 [&>section]:mb-3 [&>section]:break-inside-avoid">
          {facts.length === 0 ? (
            <p className="text-muted-foreground">{t.intel.noFacts}</p>
          ) : (
            FACT_GROUPS.map((group) => {
              const list = facts.filter((f) => f.group === group);
              if (list.length === 0) return null;
              return (
                <section key={group}>
                  <h3 className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">{t.facts.groups[group]}</h3>
                  <ul className="flex flex-col gap-0.5">
                    {list.map((f, i) => {
                      const focused = focus.focusedClueId !== null && f.clueIds.includes(focus.focusedClueId);
                      return (
                        <li key={i}>
                          <button
                            type="button"
                            {...focusHandlers(f.clueIds[0], focus)}
                            className={cn(
                              "flex w-full items-start gap-2 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-muted",
                              focused && "bg-muted ring-1 ring-foreground/20",
                            )}
                          >
                            {f.label === null ? (
                              <span className="min-w-0 flex-1">{f.value}</span>
                            ) : (
                              <>
                                <span className="min-w-0 flex-1 text-muted-foreground">{f.label}</span>
                                <span className="text-right font-medium tabular-nums">{f.value}</span>
                              </>
                            )}
                            <span className="flex gap-0.5 pt-0.5">
                              {f.clueIds.map((id) => (
                                <ClueNumber key={id} n={numbers.get(id)} />
                              ))}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })
          )}
        </div>
        <RevealedCollections clues={clues} valueModel={valueModel} />
      </CardContent>
    </Card>
  );
}

/** Draw order: quarters, then scanned cells, then regions, then items on top. */
const LAYER: Record<ClueMark["type"], number> = { quadrant: 0, cells: 1, region: 2, item: 3 };

/** A mark to draw and every clue it came from. */
interface Drawn {
  key: string;
  mark: ClueMark;
  clues: KnownClue[];
}

/** Picks that always name the same item, whichever clue uses them (the server breaks ties the same way). */
const SAME_ITEM_PICKS = new Set(["most_valuable", "least_valuable", "largest", "smallest"]);

/** Where a known clue places the item `pick` names among all items (e.g. the most valuable one), if any does. */
function locatePick(pick: string, clues: KnownClue[]): { x: number; y: number } | null {
  for (const clue of clues) {
    const first = clue.marks[0];
    if (first?.type !== "item") continue;
    if (clue.kind === "reveal_item" && clue.values.pick === pick && clue.values.minRarity === undefined) return first;
    // A list in that order, unfiltered, with every item placed: its first mark is the item.
    if (
      clue.kind === "reveal_items" &&
      clue.values.order === pick &&
      clueValueIn(clue.values.filter, "en") === "" &&
      clue.marks.length === clue.values.count
    ) {
      return first;
    }
  }
  return null;
}

/**
 * Item marks for clues that describe a picked item without its position ("the smallest item is a Z-rarity
 * Wagyu Beef Box, 1×1") when another clue places that same item: what they reveal belongs on its tile.
 */
function impliedItemMarks(clues: KnownClue[]): { clue: KnownClue; mark: ClueMark }[] {
  const found: { clue: KnownClue; mark: ClueMark }[] = [];
  for (const clue of clues) {
    const { pick, minRarity, name, category, rarity, value, size } = clue.values;
    if (clue.kind !== "reveal_item" || clue.marks.length > 0 || clue.variant === "none") continue;
    if (typeof pick !== "string" || !SAME_ITEM_PICKS.has(pick) || minRarity !== undefined) continue;
    const at = locatePick(pick, clues);
    if (!at) continue;
    const [width, height] = typeof size === "string" ? size.split("×").map(Number) : [];
    found.push({
      clue,
      mark: {
        type: "item",
        x: at.x,
        y: at.y,
        ...(width > 0 && height > 0 && { width, height }),
        ...(typeof name === "string" && { name }),
        ...(typeof category === "string" && { category }),
        ...(typeof rarity === "string" && { rarity: rarity as ItemRarity }),
        ...(typeof value === "number" && { value }),
      },
    });
  }
  return found;
}

/**
 * Collects the marks of all known clues. The same item revealed by several clues becomes one tile carrying
 * everything known about it; a scanned cell is drawn once however many scans covered it.
 */
function collectMarks(clues: KnownClue[]): Drawn[] {
  const items = new Map<string, Drawn>();
  const cells = new Map<string, Drawn>();
  const others: Drawn[] = [];
  const all = [
    ...clues.flatMap((clue) => clue.marks.map((mark, i) => ({ clue, mark, i }))),
    ...impliedItemMarks(clues).map(({ clue, mark }) => ({ clue, mark, i: -1 })),
  ];
  for (const { clue, mark, i } of all) {
    if (mark.type === "item") {
      const key = `item-${mark.x}-${mark.y}`;
      const prev = items.get(key);
      if (!prev) items.set(key, { key, mark, clues: [clue] });
      else {
        // Items never overlap, so a shared top-left cell means the same item: merge what each clue revealed.
        const known = Object.fromEntries(Object.entries(mark).filter(([, v]) => v !== undefined));
        prev.mark = { ...prev.mark, ...known } as ClueMark;
        if (!prev.clues.includes(clue)) prev.clues.push(clue);
      }
    } else if (mark.type === "cells") {
      for (const cell of mark.cells) {
        const key = `cell-${cell.x}-${cell.y}`;
        const prev = cells.get(key);
        if (prev) {
          if (!prev.clues.includes(clue)) prev.clues.push(clue);
        } else cells.set(key, { key, mark: { type: "cells", cells: [cell] }, clues: [clue] });
      }
    } else {
      others.push({ key: `${clue.clueId}-${i}`, mark, clues: [clue] });
    }
  }
  return [...others, ...cells.values(), ...items.values()].sort((a, b) => LAYER[a.mark.type] - LAYER[b.mark.type]);
}

function KnownBoxGrid({
  clues,
  numbers,
  focus,
  valueModel,
  split,
}: {
  clues: KnownClue[];
  numbers: Map<string, number>;
  focus: ClueFocus;
  valueModel: BoxValueModel | null;
  split?: BoxSplitView;
}) {
  const drawn = collectMarks(clues);
  const categories = useMemo(
    () => valueModel?.catalog.map((c) => ({ name: c.name, multiplierBp: c.valueMultiplierBp })) ?? [],
    [valueModel],
  );
  // The catalog is public, so an item's name gives away its category (when only one category has that name).
  const categoryByItemName = useMemo(() => {
    const found = new Map<string, string | null>();
    for (const category of valueModel?.catalog ?? []) {
      for (const item of category.items) {
        const prev = found.get(item.name);
        found.set(item.name, prev === undefined || prev === category.name ? category.name : null);
      }
    }
    return found;
  }, [valueModel]);
  // Fixed prices are public too: an item known by name (one catalog item with that name) is worth exactly that.
  const fixedPriceByItemName = useMemo(() => {
    const found = new Map<string, number | null>();
    for (const category of valueModel?.catalog ?? []) {
      for (const item of category.items) {
        found.set(item.name, found.has(item.name) ? null : (item.fixedPrice ?? null));
      }
    }
    return found;
  }, [valueModel]);
  const valueRanges = useMemo(() => (valueModel ? modelValueRanges(valueModel) : null), [valueModel]);
  const focusedId = focus.focusedClueId;
  const anyFocused = focusedId !== null && drawn.some((d) => d.clues.some((c) => c.clueId === focusedId));
  const { t, text } = useI18n();
  // Before the value model arrives there is no game box; the default size only keeps the layout stable.
  const { width: BOX_WIDTH, height: BOX_HEIGHT } = valueModel?.boxSize ?? DEFAULT_BOX_SIZE;

  return (
    <TooltipProvider delay={ITEM_TOOLTIP_DELAY_MS}>
    <div
      role="grid"
      data-box-grid
      aria-label={t.intel.gridLabel(BOX_WIDTH, BOX_HEIGHT)}
      className="@container relative mx-auto grid aspect-square w-full max-w-[min(48rem,calc(100dvh-7rem))] rounded-lg border-2 border-grid-frame bg-grid p-1"
      style={{
        gridTemplateColumns: `repeat(${BOX_WIDTH}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${BOX_HEIGHT}, minmax(0, 1fr))`,
      }}
    >
      {Array.from({ length: BOX_WIDTH * BOX_HEIGHT }, (_, i) => (
        <div
          key={`cell-${i}`}
          aria-hidden
          className="m-px rounded-[3px] border border-dashed border-grid-cell"
          style={{ gridColumn: (i % BOX_WIDTH) + 1, gridRow: Math.floor(i / BOX_WIDTH) + 1 }}
        />
      ))}
      {drawn.map(({ key, mark: revealed, clues: from }) => {
        const mark =
          revealed.type === "item" && revealed.name !== undefined && revealed.category === undefined
            ? { ...revealed, category: categoryByItemName.get(revealed.name) ?? undefined }
            : revealed;
        const focused = focusedId !== null && from.some((c) => c.clueId === focusedId);
        const dimmed = anyFocused && !focused;
        const first = from[0];
        return (
          <MarkView
            key={key}
            mark={mark}
            boxSize={{ width: BOX_WIDTH, height: BOX_HEIGHT }}
            numbers={from.map((c) => numbers.get(c.clueId)!)}
            title={from.map((c) => `#${numbers.get(c.clueId)} ${text(c.title)}: ${text(c.text)}`).join("\n")}
            handlers={focusHandlers(first.clueId, focus)}
            valueEstimate={
              mark.type === "item" && mark.value === undefined && valueRanges
                ? fixedValue(mark.name === undefined ? null : (fixedPriceByItemName.get(mark.name) ?? null)) ??
                  estimateItemValue(mark, valueRanges, categories)
                : undefined
            }
            className={cn(focused && "z-30 ring-3 ring-foreground", dimmed && "opacity-40")}
          />
        );
      })}
      {split && <SplitOverlay split={split} size={{ width: BOX_WIDTH, height: BOX_HEIGHT }} />}
    </div>
    </TooltipProvider>
  );
}

function MarkView({
  mark,
  numbers,
  title,
  handlers,
  valueEstimate,
  boxSize,
  className,
}: {
  mark: ClueMark;
  boxSize: BoxSize;
  /** Item marks with an unknown value: its possible range. */
  valueEstimate?: Range;
  /** Numbers of the clues this mark comes from. */
  numbers: number[];
  title: string;
  handlers: ReturnType<typeof focusHandlers>;
  className?: string;
}) {
  const base = "relative m-px min-h-0 min-w-0 overflow-hidden text-left transition focus-visible:outline-none";
  const area = (x: number, y: number, w: number, h: number) => ({
    gridColumn: `${x + 1} / span ${w}`,
    gridRow: `${y + 1} / span ${h}`,
  });
  const label = "text-[clamp(8px,1.6cqw,13px)] leading-tight font-medium";
  const n = numbers[0];
  const { t, n: num } = useI18n();
  const pin = usePinnableTooltip();

  switch (mark.type) {
    case "cells":
      return mark.cells.map((cell) => (
        <button
          key={`${cell.x}-${cell.y}`}
          type="button"
          tabIndex={-1}
          title={`${title}\n(${cell.filled ? t.intel.occupiedCell : t.intel.emptyCell})`}
          {...handlers}
          className={cn(
            base,
            "z-[5] rounded-[3px]",
            cell.filled
              ? "border border-foreground/30 bg-foreground/20"
              : "flex items-center justify-center border border-emerald-500/40 bg-emerald-400/10 text-emerald-700/70 dark:text-emerald-300/70",
            className,
          )}
          style={area(cell.x, cell.y, 1, 1)}
        >
          {!cell.filled && <span className="text-[clamp(7px,1.4cqw,12px)] leading-none">×</span>}
        </button>
      ));
    case "quadrant": {
      // Same split as the quadrant_value clue: with an odd size, the middle column / row is in the left / top half.
      const leftW = Math.ceil(boxSize.width / 2);
      const topH = Math.ceil(boxSize.height / 2);
      return mark.quadrants.map((q, i) => (
        <button
          key={q}
          type="button"
          title={title}
          {...handlers}
          className={cn(base, "z-0 rounded-md border-2 border-dashed border-amber-500/70 bg-amber-300/20 p-1", className)}
          style={area(
            q.endsWith("right") ? leftW : 0,
            q.startsWith("bottom") ? topH : 0,
            q.endsWith("right") ? boxSize.width - leftW : leftW,
            q.startsWith("bottom") ? boxSize.height - topH : topH,
          )}
        >
          <span className={cn(label, "flex items-center gap-1 text-amber-700 dark:text-amber-300")}>
            {i === 0 && <ClueNumber n={n} />}
            <StarIcon className="size-[clamp(8px,1.6cqw,13px)]" aria-hidden />
            {t.intel.mostValue(mark.share)}
          </span>
        </button>
      ));
    }
    case "region":
      return (
        <button
          type="button"
          title={title}
          {...handlers}
          className={cn(base, "z-10 rounded-md border-2 border-dashed border-sky-500 bg-sky-400/15 p-0.5", className)}
          style={area(mark.x, mark.y, mark.width, mark.height)}
        >
          <span className={cn(label, "flex items-center gap-1 text-sky-800 dark:text-sky-200")}>
            <ClueNumber n={n} />
            {t.intel.regionItems(mark.count)}
          </span>
        </button>
      );
    case "item": {
      const sized = mark.width !== undefined && mark.height !== undefined;
      const tile = mark.rarity ? RARITY_TILE_STYLES[mark.rarity] : "border-foreground/40 bg-card";
      // What the clues revealed about the item (the rest shows as unknown or estimated).
      const tooltip = (
        <TooltipContent className="block">
          <ItemTooltipBody
            {...mark}
            valueEstimate={valueEstimate}
            labels={t.itemTooltip}
            formatNumber={num}
          />
        </TooltipContent>
      );
      if (!sized) {
        // Size unknown: pin the top-left cell only, so the mark doesn't suggest a size.
        return (
          <Tooltip {...pin.root}>
            <TooltipTrigger
              aria-label={t.intel.sizeUnknown}
              {...handlers}
              {...pin.trigger}
              className={cn(base, "z-20 flex items-center justify-center rounded-full border-2 shadow-sm", tile, className)}
              style={area(mark.x, mark.y, 1, 1)}
            >
              <MapPinIcon className="size-[clamp(8px,2.5cqw,16px)]" aria-hidden />
              <ClueNumber n={n} className="absolute -top-0.5 -right-0.5 scale-75" />
            </TooltipTrigger>
            {tooltip}
          </Tooltip>
        );
      }
      const wide = mark.width! >= 2;
      return (
        <Tooltip {...pin.root}>
        <TooltipTrigger
          {...handlers}
          {...pin.trigger}
          className={cn(
            base,
            "z-20 flex flex-col items-center justify-center gap-0.5 rounded-md border-2 p-0.5 text-center shadow-sm",
            tile,
            className,
          )}
          style={area(mark.x, mark.y, mark.width!, mark.height!)}
        >
          <span className="absolute top-0.5 left-0.5 flex origin-top-left scale-75 gap-0.5">
            {numbers.map((k) => (
              <ClueNumber key={k} n={k} />
            ))}
          </span>
          {mark.rarity && (
            <span className="absolute top-0.5 right-1 text-[clamp(7px,1.3cqw,11px)] font-bold opacity-70">{mark.rarity}</span>
          )}
          {wide && <span className={cn(label, "line-clamp-2 w-full")}>{mark.name ?? mark.category ?? "?"}</span>}
          {!wide && !mark.name && <span className={label}>?</span>}
          {wide && mark.value !== undefined && (
            <span className="text-[clamp(8px,1.4cqw,12px)] tabular-nums opacity-80">{num(mark.value)}</span>
          )}
        </TooltipTrigger>
        {tooltip}
        </Tooltip>
      );
    }
  }
}

/** An exact range for a fixed price; null without one. */
function fixedValue(price: number | null): Range | null {
  return price === null ? null : { min: price, max: price };
}
