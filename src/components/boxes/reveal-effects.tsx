"use client";

// Effects of the end-of-game box opening (see useBoxReveal), scaled by rarity through RARITY_REVEAL:
// - RevealCharge: the place of the next rare item pulses in its color, faster and faster, until it appears.
// - playItemReveal: the item springs in with a flash, shockwave rings and sparks; S and Z also shake the box
//   and burst confetti.
// - playBuffEffect: after the box is open, a buff of the winner changes an item (section 7.8 of the concept doc).
import { animate, utils } from "animejs";
import { RARITY_REVEAL, RARITY_RGB } from "@/components/items/item-visuals";
import { burstConfetti, prefersReducedMotion, settle, useAnime } from "@/lib/motion";
import type { ItemRarity } from "@/shared/game-constants";

/** Plays the reveal of one item. `layer` is an empty, absolutely positioned overlay of the grid. Returns a cleanup. */
export function playItemReveal({
  grid,
  layer,
  tile,
  rarity,
}: {
  grid: HTMLElement;
  layer: HTMLElement;
  tile: HTMLElement;
  rarity: ItemRarity;
}): () => void {
  if (prefersReducedMotion()) return () => {};
  const fx = RARITY_REVEAL[rarity];
  const rgb = RARITY_RGB[rarity];
  const big = fx.shake > 0;

  // The tile springs in. Only transform: the tile has a CSS transition on opacity and filter.
  animate(tile, {
    scale: [
      { from: 0, to: fx.overshoot, duration: big ? 260 : 180, ease: "outQuad" },
      { to: 1, duration: big ? 900 : 550, ease: "outElastic(1, .5)" },
    ],
    ...(big && { rotate: [{ from: -12, to: 6, duration: 260 }, { to: 0, duration: 500, ease: "outElastic(1, .5)" }] }),
    onComplete: settle,
  });

  const created: HTMLElement[] = [];
  const box = { left: tile.offsetLeft, top: tile.offsetTop, width: tile.offsetWidth, height: tile.offsetHeight };
  const make = (style: Partial<CSSStyleDeclaration>) => {
    const el = document.createElement("div");
    Object.assign(el.style, { position: "absolute", pointerEvents: "none" }, style);
    layer.appendChild(el);
    created.push(el);
    return el;
  };
  const overTile = {
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    borderRadius: "6px",
  };

  // A flash of the rarity's color over the tile.
  if (rarity !== "C") {
    const flash = make({ ...overTile, background: `rgba(${rgb}, 0.85)`, boxShadow: `0 0 24px 6px rgba(${rgb}, 0.7)` });
    animate(flash, { opacity: [1, 0], scale: [1, 1.12], duration: big ? 700 : 450, ease: "outQuad" });
  }

  // Shockwave rings.
  for (let i = 0; i < fx.rings; i++) {
    const ring = make({ ...overTile, border: `2px solid rgba(${rgb}, 0.95)`, boxShadow: `0 0 12px 2px rgba(${rgb}, 0.6)` });
    animate(ring, {
      opacity: [0.95, 0],
      scale: [1, 1.6 + i * 0.5 + (big ? 0.6 : 0)],
      duration: 700 + i * 150,
      delay: i * 120,
      ease: "outExpo",
    });
  }

  // Sparks flung out from the centre.
  const cx = box.left + box.width / 2;
  const cy = box.top + box.height / 2;
  const reach = Math.max(box.width, box.height) / 2 + (big ? 50 : 24);
  for (let i = 0; i < fx.particles; i++) {
    const size = utils.random(3, big ? 7 : 5);
    const spark = make({
      left: `${cx - size / 2}px`,
      top: `${cy - size / 2}px`,
      width: `${size}px`,
      height: `${size}px`,
      borderRadius: "9999px",
      background: i % 4 === 0 ? "#fff" : `rgb(${rgb})`,
      boxShadow: `0 0 8px 2px rgba(${rgb}, 0.9)`,
    });
    const angle = (i / fx.particles) * Math.PI * 2 + utils.random(-0.3, 0.3, 2);
    const dist = reach * utils.random(0.6, 1.3, 2);
    animate(spark, {
      x: [0, Math.cos(angle) * dist],
      y: [0, Math.sin(angle) * dist],
      scale: [{ from: 0.4, to: 1.3, duration: 150 }, { to: 0, duration: 700 }],
      opacity: [{ from: 1, to: 1, duration: 400 }, { to: 0, duration: 450 }],
      duration: utils.random(700, 1100),
      ease: "outExpo",
    });
  }

  // The whole box shakes for the rarest items.
  if (fx.shake > 0) {
    const a = fx.shake;
    animate(grid, {
      x: [
        { to: -a, duration: 45 },
        { to: a, duration: 60 },
        { to: -a * 0.7, duration: 60 },
        { to: a * 0.5, duration: 60 },
        { to: -a * 0.25, duration: 60 },
        { to: 0, duration: 70 },
      ],
      y: [
        { to: a * 0.4, duration: 60 },
        { to: -a * 0.4, duration: 80 },
        { to: 0, duration: 80 },
      ],
      ease: "inOutSine",
      onComplete: settle,
    });
  }

  let stopConfetti = () => {};
  if (fx.confetti > 0) {
    const r = tile.getBoundingClientRect();
    stopConfetti = burstConfetti({ x: r.left + r.width / 2, y: r.top + r.height / 2, count: fx.confetti });
  }

  // Everything above is over within ~1.4 s.
  const timer = window.setTimeout(() => created.forEach((el) => el.remove()), 1600);
  return () => {
    window.clearTimeout(timer);
    created.forEach((el) => el.remove());
    stopConfetti();
  };
}

/** Pulses over the place of the next item to appear, speeding up over `durationMs`. A click-through grid child. */
export function RevealCharge({
  rarity,
  x,
  y,
  width,
  height,
  durationMs,
}: {
  rarity: ItemRarity;
  x: number;
  y: number;
  width: number;
  height: number;
  durationMs: number;
}) {
  const rgb = RARITY_RGB[rarity];
  const ref = useAnime<HTMLDivElement>(
    (root) => {
      // Beats that get shorter until they fill the pause, then a last, brighter one as the item appears.
      const beats: number[] = [];
      let left = durationMs;
      let beat = 520;
      while (left > 0) {
        const d = Math.min(beat, left);
        beats.push(d);
        left -= d;
        beat = Math.max(110, beat * 0.78);
      }
      const n = beats.length;
      const glow = root.querySelector<HTMLElement>("[data-charge-glow]");
      if (glow) {
        animate(glow, {
          scale: beats.flatMap((d, i) => [
            { to: 1.04 + (0.08 * i) / n, duration: d * 0.4, ease: "outQuad" },
            { to: 0.96, duration: d * 0.6, ease: "inQuad" },
          ]),
          boxShadow: beats.flatMap((d, i) => {
            const a = 0.35 + (0.6 * i) / n;
            return [
              { to: `0 0 ${12 + 14 * (i / n)}px ${2 + 4 * (i / n)}px rgba(${rgb}, ${a})`, duration: d * 0.4, ease: "outQuad" },
              { to: `0 0 6px 0px rgba(${rgb}, ${a * 0.4})`, duration: d * 0.6, ease: "inQuad" },
            ];
          }),
        });
      }
      const mark = root.querySelector<HTMLElement>("[data-charge-mark]");
      if (mark) {
        animate(mark, {
          rotate: [
            { to: -10, duration: 80 },
            { to: 10, duration: 80 },
            { to: 0, duration: 80 },
          ],
          scale: [{ from: 0.6, to: 1, duration: 300, ease: "outBack(2)" }],
          loop: true,
          loopDelay: Math.max(120, durationMs / 6),
          ease: "inOutSine",
        });
      }
    },
    [rarity, durationMs],
  );
  return (
    <div
      ref={ref}
      aria-hidden
      className="pointer-events-none relative z-30 m-px"
      style={{ gridColumn: `${x + 1} / span ${width}`, gridRow: `${y + 1} / span ${height}` }}
    >
      <div
        data-charge-glow
        className="absolute inset-0 grid place-items-center rounded-md border-2 border-dashed"
        style={{
          borderColor: `rgba(${rgb}, 0.9)`,
          background: `radial-gradient(circle, rgba(${rgb}, 0.35), rgba(${rgb}, 0.08) 70%)`,
          boxShadow: `0 0 10px 1px rgba(${rgb}, 0.5)`,
        }}
      >
        <span
          data-charge-mark
          className="inline-block text-[clamp(10px,3cqw,28px)] font-black"
          style={{ color: `rgb(${rgb})`, textShadow: `0 0 8px rgba(${rgb}, 0.9)` }}
        >
          ?
        </span>
      </div>
    </div>
  );
}

const BUFF_RGB = "196, 181, 253"; // violet-300, the buff color in the purchase panel

/**
 * A buff applied to a revealed item (after the box is open): violet rings and rising sparkles around the tile,
 * which pops, and a floating label with what changed ("+4,200", "B → A"). Returns a cleanup.
 */
export function playBuffEffect({
  layer,
  tile,
  label,
}: {
  layer: HTMLElement;
  tile: HTMLElement;
  /** Null: no floating label (when many items change at once). */
  label: string | null;
}): () => void {
  if (prefersReducedMotion()) return () => {};
  animate(tile, {
    scale: [{ to: 1.18, duration: 220, ease: "outQuad" }, { to: 1, duration: 700, ease: "outElastic(1, .5)" }],
    onComplete: settle,
  });
  const created: HTMLElement[] = [];
  const box = { left: tile.offsetLeft, top: tile.offsetTop, width: tile.offsetWidth, height: tile.offsetHeight };
  const make = (style: Partial<CSSStyleDeclaration>, text?: string) => {
    const el = document.createElement("div");
    Object.assign(el.style, { position: "absolute", pointerEvents: "none" }, style);
    if (text) el.textContent = text;
    layer.appendChild(el);
    created.push(el);
    return el;
  };
  const overTile = {
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    borderRadius: "6px",
  };
  const glow = make({ ...overTile, background: `rgba(${BUFF_RGB}, 0.45)`, boxShadow: `0 0 28px 8px rgba(${BUFF_RGB}, 0.7)` });
  animate(glow, { opacity: [0, 1, 0], duration: 900, ease: "inOutSine" });
  for (let i = 0; i < 2; i++) {
    const ring = make({ ...overTile, border: `2px solid rgba(${BUFF_RGB}, 0.95)` });
    animate(ring, { opacity: [0.95, 0], scale: [1, 1.5 + i * 0.4], duration: 800, delay: i * 160, ease: "outExpo" });
  }
  // Sparkles rising from the tile.
  for (let i = 0; i < 14; i++) {
    const size = utils.random(3, 6);
    const spark = make({
      left: `${box.left + utils.random(0, box.width)}px`,
      top: `${box.top + box.height * utils.random(0.3, 1, 2)}px`,
      width: `${size}px`,
      height: `${size}px`,
      borderRadius: "9999px",
      background: i % 3 === 0 ? "#fff" : `rgb(${BUFF_RGB})`,
      boxShadow: `0 0 8px 2px rgba(${BUFF_RGB}, 0.9)`,
    });
    animate(spark, {
      y: [0, -utils.random(30, 70)],
      opacity: [{ from: 0, to: 1, duration: 150 }, { to: 0, duration: 700 }],
      delay: utils.random(0, 300),
      duration: 900,
      ease: "outQuad",
    });
  }
  // What changed, floating up from the tile's centre.
  if (label === null) return cleanupLater(created);
  const text = make(
    {
      left: `${box.left + box.width / 2}px`,
      top: `${box.top + box.height / 2}px`,
      transform: "translate(-50%, -50%)",
      whiteSpace: "nowrap",
      padding: "2px 8px",
      borderRadius: "9999px",
      background: "rgba(46, 16, 101, 0.92)",
      border: `1px solid rgba(${BUFF_RGB}, 0.9)`,
      color: "#ede9fe",
      fontSize: "13px",
      fontWeight: "700",
      boxShadow: `0 0 16px 2px rgba(${BUFF_RGB}, 0.6)`,
      zIndex: "1",
    },
    label,
  );
  animate(text, {
    translateY: ["-50%", "-180%"],
    translateX: ["-50%", "-50%"],
    opacity: [{ from: 0, to: 1, duration: 150 }, { to: 1, duration: 700 }, { to: 0, duration: 350 }],
    scale: [{ from: 0.6, to: 1.1, duration: 220 }, { to: 1, duration: 300 }],
    duration: 1200,
    ease: "outQuad",
  });
  return cleanupLater(created);
}

/** Removes the effect's elements once it has played; the returned cleanup removes them right away. */
function cleanupLater(created: HTMLElement[]): () => void {
  const timer = window.setTimeout(() => created.forEach((el) => el.remove()), 1700);
  return () => {
    window.clearTimeout(timer);
    created.forEach((el) => el.remove());
  };
}
