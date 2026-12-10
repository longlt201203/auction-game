// Selling the box in halves (section 7.9 of the concept doc). Without a final call, the final auction sells the box
// as two halves, one auction each: top then bottom (horizontal cut) or left then right (vertical cut), picked at
// random when the final auction starts. After a final call the box is sold whole.
//
// An item crossing the cut is split: each half gets value / (width + height) × k, where k is how many of the
// item's rows (horizontal cut) or columns (vertical cut) lie in that half. The two pieces add up to less than the
// item, so cutting destroys value. Cash is split evenly. Pure: safe on client and server.
import type { PlacedItem } from "./boxes";
import type { BoxSize } from "./box-size";
import type { BoxPart } from "./game-constants";

export type SplitAxis = "horizontal" | "vertical";

/** The two halves of each cut, in the order they're sold. */
export const SPLIT_HALVES: Record<SplitAxis, readonly [BoxPart, BoxPart]> = {
  horizontal: ["top", "bottom"],
  vertical: ["left", "right"],
};

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The cells a part covers. On an odd side, the first half (top / left) is the smaller one. */
export function partRect(part: BoxPart, size: BoxSize): Rect {
  const midY = Math.floor(size.height / 2);
  const midX = Math.floor(size.width / 2);
  switch (part) {
    case "whole":
      return { x: 0, y: 0, width: size.width, height: size.height };
    case "top":
      return { x: 0, y: 0, width: size.width, height: midY };
    case "bottom":
      return { x: 0, y: midY, width: size.width, height: size.height - midY };
    case "left":
      return { x: 0, y: 0, width: midX, height: size.height };
    case "right":
      return { x: midX, y: 0, width: size.width - midX, height: size.height };
  }
}

type Footprint = Pick<PlacedItem, "x" | "y" | "width" | "height">;

/** Rows (top / bottom) or columns (left / right) of the item inside the part; 0 when it's outside. */
function linesInside(item: Footprint, part: BoxPart, size: BoxSize): number {
  const r = partRect(part, size);
  const cols = Math.max(0, Math.min(item.x + item.width, r.x + r.width) - Math.max(item.x, r.x));
  const rows = Math.max(0, Math.min(item.y + item.height, r.y + r.height) - Math.max(item.y, r.y));
  if (cols === 0 || rows === 0) return 0;
  return part === "left" || part === "right" ? cols : rows;
}

/** Whether any of the item's cells is in the part. */
export function itemInPart(item: Footprint, part: BoxPart, size: BoxSize): boolean {
  return linesInside(item, part, size) > 0;
}

/** Whether the cut goes through the item (it's in the part, but not all of it). */
export function isCut(item: Footprint, part: BoxPart, size: BoxSize): boolean {
  const k = linesInside(item, part, size);
  const span = part === "left" || part === "right" ? item.width : item.height;
  return k > 0 && k < span;
}

/** What an item worth `value` gives the part: all of it, nothing, or value / (w + h) × k when the cut crosses it. */
export function itemShare(item: Footprint, value: number, part: BoxPart, size: BoxSize): number {
  if (part === "whole") return value;
  const k = linesInside(item, part, size);
  const span = part === "left" || part === "right" ? item.width : item.height;
  if (k === 0) return 0;
  if (k >= span) return value;
  return Math.floor((value * k) / (item.width + item.height));
}

/** The part's share of the cash: all of it for the whole box; half each, the odd unit to the second half. */
export function cashShare(cashValue: number, part: BoxPart): number {
  if (part === "whole") return cashValue;
  const first = Math.floor(cashValue / 2);
  return part === "top" || part === "left" ? first : cashValue - first;
}

export interface PartValue {
  items: number;
  cash: number;
  total: number;
}

/** What a part is worth: its items (cut ones by the cut formula) plus its cash share. */
export function partValue(items: readonly PlacedItem[], cashValue: number, part: BoxPart, size: BoxSize): PartValue {
  const itemsValue = items.reduce((sum, item) => sum + itemShare(item, item.value, part, size), 0);
  const cash = cashShare(cashValue, part);
  return { items: itemsValue, cash, total: itemsValue + cash };
}
