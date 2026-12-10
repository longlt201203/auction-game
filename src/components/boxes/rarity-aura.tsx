"use client";

// Glow, particles and a light sweep over an item on the box grid, stronger for rarer items (RARITY_EFFECTS).
// It is a separate, click-through grid child laid over the item's area, so the tile's overflow clipping and
// CSS transitions don't interfere and particles can rise above the tile.
import { animate, utils } from "animejs";
import { RARITY_EFFECTS } from "@/components/items/item-visuals";
import { cn } from "@/lib/utils";
import { useAnime } from "@/lib/motion";
import type { ItemRarity } from "@/shared/game-constants";

/** An outer halo plus an inner rim, so the tile's edge seems lit. */
function glowShadow(rgb: string, blur: number, spread: number, alpha: number) {
  return `0 0 ${blur}px ${spread}px rgba(${rgb}, ${alpha}), inset 0 0 ${blur * 0.6}px 0px rgba(${rgb}, ${alpha * 0.7})`;
}

export function RarityAura({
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
  const ref = useAnime<HTMLDivElement>(
    (root) => {
      if (!fx) return;
      const w = root.offsetWidth;
      const h = root.offsetHeight;

      // A flare as the item appears.
      const flare = root.querySelector<HTMLElement>("[data-flare]");
      if (flare) {
        animate(flare, {
          boxShadow: [
            { from: glowShadow(fx.rgb, 0, 0, 0), to: glowShadow(fx.rgb, 28, 6, Math.min(1, fx.glow + 0.2)), duration: 350, ease: "outQuad" },
            { to: glowShadow(fx.rgb, 0, 0, 0), duration: 900, ease: "inOutSine" },
          ],
          delay: startDelay,
        });
      }

      // The glow breathes.
      const glow = root.querySelector<HTMLElement>("[data-glow]");
      if (glow && fx.pulseMs !== null) {
        animate(glow, {
          boxShadow: [glowShadow(fx.rgb, 6, 0, fx.glow * 0.45), glowShadow(fx.rgb, 16, 3, fx.glow)],
          duration: fx.pulseMs,
          delay: startDelay,
          loop: true,
          alternate: true,
          ease: "inOutSine",
        });
      }

      // Particles drift up from inside the tile and fade out above it; each picks a new path on every loop.
      root.querySelectorAll<HTMLElement>("[data-particle]").forEach((particle) => {
        animate(particle, {
          x: () => {
            const from = utils.random(2, Math.max(2, w - 2));
            return [from, from + utils.random(-10, 10)];
          },
          y: () => [utils.random(h * 0.35, h * 0.95), -utils.random(6, 20)],
          scale: [{ from: 0.3, to: 1.2 }, { to: 0.2 }],
          opacity: [{ from: 0, to: 1 }, { to: 0.9 }, { to: 0 }],
          duration: utils.random(1600, 2600),
          delay: startDelay + utils.random(0, 1800),
          loop: true,
          loopDelay: utils.random(100, 900),
          ease: "outSine",
          onLoop: (animation) => {
            animation.refresh();
          },
        });
      });

      // Now and then, a light sweeps across the tile.
      const shine = root.querySelector<HTMLElement>("[data-shine]");
      if (shine && fx.shimmerEveryMs !== null) {
        animate(shine, {
          x: [0, w * 1.6],
          duration: 900,
          delay: startDelay + utils.random(400, fx.shimmerEveryMs),
          loop: true,
          loopDelay: fx.shimmerEveryMs,
          ease: "inOutQuad",
        });
      }
    },
    [rarity, startDelay, width, height],
  );

  if (!fx) return null;
  return (
    <div
      ref={ref}
      aria-hidden
      className={cn("pointer-events-none relative z-30 m-px transition-opacity", dimmed && "opacity-40")}
      style={{ gridColumn: `${x + 1} / span ${width}`, gridRow: `${y + 1} / span ${height}` }}
    >
      {/* Steady glow; with motion allowed it is animated over this starting value. */}
      <div
        data-glow
        className="absolute inset-0 rounded-md"
        style={{ boxShadow: glowShadow(fx.rgb, 10, 1, fx.glow * 0.7) }}
      />
      <div data-flare className="absolute inset-0 rounded-md" />
      {fx.shimmerEveryMs !== null && (
        <div className="absolute inset-0 overflow-hidden rounded-md">
          {/* Starts just left of the tile, so it stays hidden when motion is reduced. */}
          <div
            data-shine
            className="absolute inset-y-0 -left-[60%] w-[60%] -skew-x-12 bg-linear-to-r from-transparent via-white/40 to-transparent"
          />
        </div>
      )}
      {Array.from({ length: fx.particles }, (_, i) => (
        <span
          key={i}
          data-particle
          className="absolute top-0 left-0 size-1 rounded-full opacity-0"
          style={{ background: `rgb(${fx.rgb})`, boxShadow: `0 0 6px 1px rgba(${fx.rgb}, 0.9)` }}
        />
      ))}
    </div>
  );
}
