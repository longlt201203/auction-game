// Glow, particles and a light sweep over an item on the box grid, stronger for rarer items (RARITY_EFFECTS).
// It is a separate, click-through grid child laid over the item's area, so the tile's overflow clipping and
// CSS transitions don't interfere and particles can rise above the tile.
//
// Performance: a box can hold dozens of these, running for the whole game. So everything here is a CSS
// animation of opacity and transform only (keyframes `rarity-*` in globals.css), which the browser runs on the
// compositor without repainting: shadows are drawn once on their own layers and only faded in and out. Under
// reduced motion the CSS doesn't animate, and the steady glow stays.
import { memo, type CSSProperties } from "react";
import { RARITY_EFFECTS } from "@/components/items/item-visuals";
import { cn } from "@/lib/utils";
import type { ItemRarity } from "@/shared/game-constants";

/** An outer halo plus an inner rim, so the tile's edge seems lit. */
function glowShadow(rgb: string, blur: number, spread: number, alpha: number) {
  return `0 0 ${blur}px ${spread}px rgba(${rgb}, ${alpha}), inset 0 0 ${blur * 0.6}px 0px rgba(${rgb}, ${alpha * 0.7})`;
}

/** A stable pseudo-random number in [0, 1) for a seed, so renders don't change the CSS (and restart it). */
function noise(seed: number) {
  const v = Math.sin(seed * 12.9898) * 43758.5453;
  return v - Math.floor(v);
}

/** Memoized: its props are plain values, and the box opening re-renders the grid once per item. */
export const RarityAura = memo(function RarityAura({
  rarity,
  x,
  y,
  width,
  height,
  startDelay = 0,
  dimmed = false,
}: {
  rarity: ItemRarity;
  /** The item's placement, in cells. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Ms before the effects start, e.g. until the item has landed in the end-of-game reveal. */
  startDelay?: number;
  dimmed?: boolean;
}) {
  const fx = RARITY_EFFECTS[rarity];
  if (!fx) return null;
  const seed = x * 31 + y * 7 + 1;
  const rnd = (i: number, min: number, max: number) => min + noise(seed + i * 101) * (max - min);
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none relative z-30 m-px transition-opacity", dimmed && "opacity-40")}
      style={{ gridColumn: `${x + 1} / span ${width}`, gridRow: `${y + 1} / span ${height}` }}
    >
      {/* Steady glow. */}
      <div className="absolute inset-0 rounded-md" style={{ boxShadow: glowShadow(fx.rgb, 6, 0, fx.glow * 0.45) }} />
      {/* The glow breathes: a brighter glow fading in and out over it (half on, when it doesn't move). */}
      {fx.pulseMs !== null && (
        <div
          className="rarity-breathe absolute inset-0 rounded-md"
          style={
            {
              boxShadow: glowShadow(fx.rgb, 16, 3, fx.glow),
              "--fx-duration": `${fx.pulseMs}ms`,
              "--fx-delay": `${startDelay}ms`,
            } as CSSProperties
          }
        />
      )}
      {/* A flare as the item appears. */}
      <div
        className="rarity-flare absolute inset-0 rounded-md"
        style={
          {
            boxShadow: glowShadow(fx.rgb, 28, 6, Math.min(1, fx.glow + 0.2)),
            "--fx-delay": `${startDelay}ms`,
          } as CSSProperties
        }
      />
      {/* Now and then, a light sweeps across the tile. */}
      {fx.shimmerEveryMs !== null && (
        <div className="absolute inset-0 overflow-hidden rounded-md">
          <div
            className="rarity-shine absolute inset-y-0 -left-[60%] w-[60%] -skew-x-12 bg-linear-to-r from-transparent via-white/40 to-transparent"
            style={
              {
                "--fx-duration": `${fx.shimmerEveryMs + 900}ms`,
                "--fx-delay": `${startDelay + rnd(0, 400, fx.shimmerEveryMs)}ms`,
              } as CSSProperties
            }
          />
        </div>
      )}
      {/* Particles drift up from inside the tile and fade out above it. Each is a tile-sized track (so its
          translate can be a share of the tile's height) carrying one dot. */}
      {Array.from({ length: fx.particles }, (_, i) => {
        const timing = {
          "--fx-duration": `${Math.round(rnd(i * 4 + 1, 1600, 2600) + rnd(i * 4 + 2, 100, 900))}ms`,
          "--fx-delay": `${Math.round(startDelay + rnd(i * 4 + 3, 0, 1800))}ms`,
        };
        const top = rnd(i * 4 + 4, 35, 95);
        return (
          <div
            key={i}
            className="rarity-rise absolute inset-0"
            style={
              {
                ...timing,
                "--rise-x": `${Math.round(rnd(i * 4 + 5, -10, 10))}px`,
                "--rise-y": `calc(${-top}% - ${Math.round(rnd(i * 4 + 6, 6, 20))}px)`,
              } as CSSProperties
            }
          >
            <span
              className={cn(
                "rarity-spark absolute opacity-0",
                // Z sparks take the theme's particle shape and color (themes.css).
                rarity === "Z" ? "z-spark" : "size-1 rounded-full",
              )}
              style={
                {
                  ...timing,
                  left: `${rnd(i * 4 + 7, 5, 95)}%`,
                  top: `${top}%`,
                  ...(rarity !== "Z" && { background: `rgb(${fx.rgb})`, boxShadow: `0 0 6px 1px rgba(${fx.rgb}, 0.9)` }),
                } as CSSProperties
              }
            />
          </div>
        );
      })}
    </div>
  );
});
