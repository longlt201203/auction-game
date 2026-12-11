"use client";

// Effects of the end-of-game box opening (see useBoxReveal), scaled by rarity through RARITY_REVEAL:
// - RevealCharge: the place of the next rare item pulses in its color, faster and faster, until it appears.
// - playItemReveal: the item springs in with a flash, shockwave rings and sparks; S and Z also shake the box
//   and burst confetti.
// - playBuffEffect: after the box is open, a buff of the winner changes an item (section 7.8 of the concept doc),
//   or a collection bonus is paid on it (section 7.12, tone "collection").
//
// Performance: everything here is a Web Animation (`el.animate`) of transform properties and opacity, which the
// browser runs on the compositor, so the opening stays smooth while React renders the next item. Shadows and
// glows are drawn once and then only moved, scaled or faded, never animated themselves.
import { useEffect, useRef } from "react";
import { utils } from "animejs";
import { RARITY_REVEAL, RARITY_RGB } from "@/components/items/item-visuals";
import { burstConfetti, CSS_EASE, prefersReducedMotion } from "@/lib/motion";
import type { ItemRarity } from "@/shared/game-constants";

/** Adds absolutely positioned, click-through effect elements to `layer`, and removes them all. */
function effectElements(layer: HTMLElement) {
  const created: HTMLElement[] = [];
  return {
    make(style: Partial<CSSStyleDeclaration>, text?: string, className?: string) {
      const el = document.createElement("div");
      if (className) el.className = className;
      Object.assign(el.style, { position: "absolute", pointerEvents: "none" }, style);
      if (text) el.textContent = text;
      layer.appendChild(el);
      created.push(el);
      return el;
    },
    /** Removes them after `ms`; the returned cleanup removes them right away (and runs `extra`). */
    cleanupAfter(ms: number, extra: () => void = () => {}) {
      const remove = () => created.forEach((el) => el.remove());
      const timer = window.setTimeout(remove, ms);
      return () => {
        window.clearTimeout(timer);
        remove();
        extra();
      };
    },
  };
}

/** The tile's box in the layer, and a style that covers it. */
function tileBox(tile: HTMLElement) {
  const box = { left: tile.offsetLeft, top: tile.offsetTop, width: tile.offsetWidth, height: tile.offsetHeight };
  const overTile: Partial<CSSStyleDeclaration> = {
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    borderRadius: "6px",
  };
  return { box, overTile };
}

/** Gives every keyframe the same easing, so each step is eased (as anime.js does), not the whole run. */
const eachStep = (frames: Keyframe[], easing: string) => frames.map((k) => ({ easing, ...k }));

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

  // The tile springs in. Only transform properties: the tile has a CSS transition on opacity and filter.
  const rise = big ? 260 : 180;
  const land = big ? 900 : 550;
  tile.animate(
    [
      { scale: 0, easing: CSS_EASE.outQuad },
      { scale: fx.overshoot, offset: rise / (rise + land), easing: CSS_EASE.outElastic },
      { scale: 1 },
    ],
    { duration: rise + land },
  );
  if (big) {
    tile.animate(
      [
        { rotate: "-12deg", easing: CSS_EASE.outQuad },
        { rotate: "6deg", offset: 260 / 760, easing: CSS_EASE.outElastic },
        { rotate: "0deg" },
      ],
      { duration: 760 },
    );
  }

  const fxEls = effectElements(layer);
  const { box, overTile } = tileBox(tile);

  // A flash of the rarity's color over the tile.
  if (rarity !== "C") {
    const flash = fxEls.make({ ...overTile, background: `rgba(${rgb}, 0.85)`, boxShadow: `0 0 24px 6px rgba(${rgb}, 0.7)` });
    flash.animate(
      { opacity: [1, 0], scale: [1, 1.12] },
      { duration: big ? 700 : 450, easing: CSS_EASE.outQuad, fill: "forwards" },
    );
  }

  // Shockwave rings.
  for (let i = 0; i < fx.rings; i++) {
    const ring = fxEls.make({
      ...overTile,
      border: `2px solid rgba(${rgb}, 0.95)`,
      boxShadow: `0 0 12px 2px rgba(${rgb}, 0.6)`,
      opacity: "0",
    });
    ring.animate(
      { opacity: [0.95, 0], scale: [1, 1.6 + i * 0.5 + (big ? 0.6 : 0)] },
      { duration: 700 + i * 150, delay: i * 120, easing: CSS_EASE.outExpo, fill: "forwards" },
    );
  }

  // Sparks flung out from the centre.
  const cx = box.left + box.width / 2;
  const cy = box.top + box.height / 2;
  const reach = Math.max(box.width, box.height) / 2 + (big ? 50 : 24);
  for (let i = 0; i < fx.particles; i++) {
    // Z sparks are the theme's particle (`.z-spark` in themes.css sets their shape, size and color).
    const themed = rarity === "Z";
    const size = themed ? 8 : utils.random(3, big ? 7 : 5);
    const spark = themed
      ? fxEls.make({ left: `${cx - size / 2}px`, top: `${cy - size / 2}px` }, undefined, "z-spark")
      : fxEls.make({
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
    spark.animate(
      { translate: ["0 0", `${Math.cos(angle) * dist}px ${Math.sin(angle) * dist}px`] },
      { duration: utils.random(700, 1100), easing: CSS_EASE.outExpo, fill: "forwards" },
    );
    spark.animate(eachStep([{ scale: 0.4 }, { scale: 1.3, offset: 150 / 850 }, { scale: 0 }], CSS_EASE.outExpo), {
      duration: 850,
      fill: "forwards",
    });
    spark.animate(eachStep([{ opacity: 1 }, { opacity: 1, offset: 400 / 850 }, { opacity: 0 }], CSS_EASE.outExpo), {
      duration: 850,
      fill: "forwards",
    });
  }

  // The whole box shakes for the rarest items: sideways (translate) and up-down (transform) on their own timings.
  if (fx.shake > 0) {
    const a = fx.shake;
    const xAt = (ms: number) => ms / 355;
    grid.animate(
      eachStep(
        [
          { translate: "0 0" },
          { translate: `${-a}px 0`, offset: xAt(45) },
          { translate: `${a}px 0`, offset: xAt(105) },
          { translate: `${-a * 0.7}px 0`, offset: xAt(165) },
          { translate: `${a * 0.5}px 0`, offset: xAt(225) },
          { translate: `${-a * 0.25}px 0`, offset: xAt(285) },
          { translate: "0 0" },
        ],
        CSS_EASE.inOutSine,
      ),
      { duration: 355 },
    );
    grid.animate(
      eachStep(
        [
          { transform: "translateY(0)" },
          { transform: `translateY(${a * 0.4}px)`, offset: 60 / 220 },
          { transform: `translateY(${-a * 0.4}px)`, offset: 140 / 220 },
          { transform: "translateY(0)" },
        ],
        CSS_EASE.inOutSine,
      ),
      { duration: 220 },
    );
  }

  let stopConfetti = () => {};
  if (fx.confetti > 0) {
    const r = tile.getBoundingClientRect();
    stopConfetti = burstConfetti({ x: r.left + r.width / 2, y: r.top + r.height / 2, count: fx.confetti });
  }

  // Everything above is over within ~1.4 s.
  return fxEls.cleanupAfter(1600, stopConfetti);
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
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root || prefersReducedMotion()) return;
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
    // One keyframe list for all the beats: up over 40% of a beat (outQuad), down over the rest (inQuad).
    const beatFrames = (prop: "scale" | "opacity", start: number, peak: (i: number) => number, low: (i: number) => number) => {
      const frames: Keyframe[] = [{ [prop]: start, offset: 0, easing: CSS_EASE.outQuad }];
      let t = 0;
      beats.forEach((d, i) => {
        frames.push({ [prop]: peak(i), offset: (t + d * 0.4) / durationMs, easing: CSS_EASE.inQuad });
        t += d;
        frames.push({ [prop]: low(i), offset: Math.min(1, t / durationMs), easing: CSS_EASE.outQuad });
      });
      return frames;
    };
    const running: Animation[] = [];
    const glow = root.querySelector<HTMLElement>("[data-charge-glow]");
    if (glow) {
      running.push(
        glow.animate(beatFrames("scale", 1, (i) => 1.04 + (0.08 * i) / n, () => 0.96), { duration: durationMs, fill: "forwards" }),
      );
    }
    // Each beat flashes a halo drawn once at full strength, brighter as the beats speed up. Fading it keeps
    // the beat on the compositor; animating box-shadow would repaint on every frame.
    const halo = root.querySelector<HTMLElement>("[data-charge-halo]");
    if (halo) {
      const peak = (i: number) => 0.35 + (0.65 * i) / n;
      running.push(
        halo.animate(beatFrames("opacity", 0, peak, (i) => peak(i) * 0.3), { duration: durationMs, fill: "forwards" }),
      );
    }
    // The "?" wobbles, then rests, on a loop.
    const mark = root.querySelector<HTMLElement>("[data-charge-mark]");
    if (mark) {
      const cycle = 300 + Math.max(120, durationMs / 6);
      const at = (ms: number) => ms / cycle;
      running.push(
        mark.animate(
          eachStep(
            [
              { rotate: "0deg", scale: 0.6 },
              { rotate: "-10deg", offset: at(80) },
              { rotate: "10deg", offset: at(160) },
              { rotate: "0deg", offset: at(240) },
              { scale: 1, offset: at(300) },
              { rotate: "0deg", scale: 1 },
            ],
            CSS_EASE.inOutSine,
          ),
          { duration: cycle, iterations: Infinity },
        ),
      );
    }
    return () => running.forEach((anim) => anim.cancel());
  }, [rarity, durationMs]);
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
        <div
          data-charge-halo
          className="pointer-events-none absolute -inset-0.5 rounded-md opacity-0"
          style={{ boxShadow: `0 0 26px 6px rgba(${rgb}, 0.95)` }}
        />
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

/** Whose bonus an effect shows: a buff (violet, as in the purchase panel) or a collection (cyan). */
export type BonusTone = "buff" | "collection";

const BONUS_COLORS: Record<BonusTone, { rgb: string; labelBg: string; labelText: string }> = {
  buff: { rgb: "196, 181, 253", labelBg: "rgba(46, 16, 101, 0.92)", labelText: "#ede9fe" }, // violet-300
  collection: { rgb: "103, 232, 249", labelBg: "rgba(8, 51, 68, 0.92)", labelText: "#ecfeff" }, // cyan-300
};

/**
 * A buff (or a collection bonus) applied to a revealed item, after the box is open: rings and rising sparkles
 * around the tile, which pops, and a floating label with what changed ("+4,200", "B → A"). Returns a cleanup.
 */
export function playBuffEffect({
  layer,
  tile,
  label,
  tone = "buff",
}: {
  layer: HTMLElement;
  tile: HTMLElement;
  /** Null: no floating label (when many items change at once). */
  label: string | null;
  tone?: BonusTone;
}): () => void {
  if (prefersReducedMotion()) return () => {};
  const { rgb: BUFF_RGB, labelBg, labelText } = BONUS_COLORS[tone];
  tile.animate(
    [{ scale: 1, easing: CSS_EASE.outQuad }, { scale: 1.18, offset: 220 / 920, easing: CSS_EASE.outElastic }, { scale: 1 }],
    { duration: 920 },
  );
  const fxEls = effectElements(layer);
  const { box, overTile } = tileBox(tile);
  const glow = fxEls.make({
    ...overTile,
    background: `rgba(${BUFF_RGB}, 0.45)`,
    boxShadow: `0 0 28px 8px rgba(${BUFF_RGB}, 0.7)`,
    opacity: "0",
  });
  glow.animate(eachStep([{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }], CSS_EASE.inOutSine), { duration: 900, fill: "forwards" });
  for (let i = 0; i < 2; i++) {
    const ring = fxEls.make({ ...overTile, border: `2px solid rgba(${BUFF_RGB}, 0.95)`, opacity: "0" });
    ring.animate(
      { opacity: [0.95, 0], scale: [1, 1.5 + i * 0.4] },
      { duration: 800, delay: i * 160, easing: CSS_EASE.outExpo, fill: "forwards" },
    );
  }
  // Sparkles rising from the tile.
  for (let i = 0; i < 14; i++) {
    const size = utils.random(3, 6);
    const spark = fxEls.make({
      left: `${box.left + utils.random(0, box.width)}px`,
      top: `${box.top + box.height * utils.random(0.3, 1, 2)}px`,
      width: `${size}px`,
      height: `${size}px`,
      borderRadius: "9999px",
      background: i % 3 === 0 ? "#fff" : `rgb(${BUFF_RGB})`,
      boxShadow: `0 0 8px 2px rgba(${BUFF_RGB}, 0.9)`,
      opacity: "0",
    });
    const delay = utils.random(0, 300);
    spark.animate(
      { translate: ["0 0", `0 ${-utils.random(30, 70)}px`] },
      { duration: 900, delay, easing: CSS_EASE.outQuad, fill: "forwards" },
    );
    spark.animate(eachStep([{ opacity: 0 }, { opacity: 1, offset: 150 / 850 }, { opacity: 0 }], CSS_EASE.outQuad), {
      duration: 850,
      delay,
      fill: "forwards",
    });
  }
  // What changed, floating up from the tile's centre.
  if (label === null) return fxEls.cleanupAfter(1700);
  const text = fxEls.make(
    {
      left: `${box.left + box.width / 2}px`,
      top: `${box.top + box.height / 2}px`,
      transform: "translate(-50%, -50%)",
      whiteSpace: "nowrap",
      padding: "2px 8px",
      borderRadius: "9999px",
      background: labelBg,
      border: `1px solid rgba(${BUFF_RGB}, 0.9)`,
      color: labelText,
      fontSize: "13px",
      fontWeight: "700",
      boxShadow: `0 0 16px 2px rgba(${BUFF_RGB}, 0.6)`,
      zIndex: "1",
      opacity: "0",
    },
    label,
  );
  // `transform` keeps it centred on that point; `translate` and `scale` move and pop it.
  text.animate(
    { translate: ["0 0", `0 ${-1.3 * text.offsetHeight}px`] },
    { duration: 1200, easing: CSS_EASE.outQuad, fill: "forwards" },
  );
  text.animate(
    eachStep([{ scale: 0.6 }, { scale: 1.1, offset: 220 / 1200 }, { scale: 1, offset: 520 / 1200 }, { scale: 1 }], CSS_EASE.outQuad),
    { duration: 1200, fill: "forwards" },
  );
  text.animate(
    eachStep([{ opacity: 0 }, { opacity: 1, offset: 150 / 1200 }, { opacity: 1, offset: 850 / 1200 }, { opacity: 0 }], CSS_EASE.outQuad),
    { duration: 1200, fill: "forwards" },
  );
  return fxEls.cleanupAfter(1700);
}
