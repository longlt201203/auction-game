"use client";

// Shared anime.js helpers for the game UI. Every effect here is skipped when the player's system asks for
// reduced motion, and everything an effect changed is reverted when its component unmounts or re-runs.
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type DependencyList } from "react";
import { animate, createScope, utils, type JSAnimation } from "animejs";
import { currentConfetti, type ConfettiShape } from "@/lib/theme";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** Whether the player asked for reduced motion; false during server rendering. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion, () => false);
}

/**
 * Runs anime.js animations on the element the returned ref is attached to. `setup` runs in a scope rooted at
 * that element, so selector targets (`animate("[data-x]", …)`) only match inside it. The scope is reverted
 * (inline styles restored) when `deps` change and on unmount. Layout effect, so an entrance's first frame is
 * applied before the browser paints.
 */
export function useAnime<T extends HTMLElement = HTMLDivElement>(setup: (root: T) => void, deps: DependencyList) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root || prefersReducedMotion()) return;
    const scope = createScope({ root }).add(() => setup(root));
    return () => scope.revert();
    // The caller lists what `setup` depends on, as with useEffect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}

/**
 * Plays `play` on the ref's element whenever `value` changes, but not on mount. For "this just changed"
 * feedback such as a new highest bid. `enabled: false` skips the animation (the value is still tracked).
 */
export function useAnimateOnChange<T extends HTMLElement | SVGElement = HTMLElement>(
  value: unknown,
  play: (el: T) => void,
  enabled = true,
) {
  const ref = useRef<T>(null);
  const previous = useRef(value);
  useEffect(() => {
    const el = ref.current;
    const changed = !Object.is(previous.current, value);
    previous.current = value;
    if (!el || !changed || !enabled || prefersReducedMotion()) return;
    const scope = createScope({ root: el }).add(() => play(el));
    return () => scope.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return ref;
}

// ---------------------------------------------------------------------------------------------------------
// Reusable animations
// ---------------------------------------------------------------------------------------------------------

/**
 * `onComplete` for animations that end on the element's natural style: removes the inline styles they left
 * (such as `opacity: 1`), which would otherwise override classes like `opacity-60` that change later.
 */
export const settle = (animation: JSAnimation) => {
  animation.revert();
};

/** A quick scale bump with an elastic settle. The target must not be `display: inline`. */
export function pop(el: HTMLElement | HTMLElement[], strength = 1.15) {
  return animate(el, {
    scale: [
      { to: strength, duration: 140, ease: "outQuad" },
      { to: 1, duration: 650, ease: "outElastic(1, .45)" },
    ],
    onComplete: settle,
  });
}

/** A pulse with a short shake, for warnings such as the last seconds of a timer. */
export function alarm(el: HTMLElement) {
  return animate(el, {
    scale: [
      { to: 1.25, duration: 120, ease: "outQuad" },
      { to: 1, duration: 600, ease: "outElastic(1, .45)" },
    ],
    x: [
      { to: -4, duration: 50, ease: "inOutSine" },
      { to: 4, duration: 70, ease: "inOutSine" },
      { to: -3, duration: 70, ease: "inOutSine" },
      { to: 0, duration: 80, ease: "inOutSine" },
    ],
    onComplete: settle,
  });
}

export type Entrance = "rise" | "pop" | "flip" | "slide";

/** How an element enters; `delay` in ms. */
export function enter(
  targets: HTMLElement | NodeListOf<Element> | HTMLCollection,
  kind: Entrance,
  delay: number | ((i: number) => number) = 0,
) {
  const delayFn = typeof delay === "number" ? () => delay : (_: unknown, i?: number) => delay(i ?? 0);
  const t = targets instanceof HTMLElement ? targets : Array.from(targets);
  const common = { delay: delayFn, onComplete: settle };
  switch (kind) {
    case "rise":
      return animate(t, { opacity: [0, 1], y: [18, 0], duration: 650, ease: "outExpo", ...common });
    case "pop":
      return animate(t, { opacity: [0, 1], scale: [0.85, 1], duration: 600, ease: "outBack(1.8)", ...common });
    case "flip":
      return animate(t, {
        // perspective() must come before the rotation in the transform.
        perspective: "800px",
        opacity: [0, 1],
        rotateY: ["90deg", "0deg"],
        duration: 800,
        ease: "outBack(1.4)",
        ...common,
      });
    case "slide":
      return animate(t, { opacity: [0, 1], x: [-16, 0], duration: 500, ease: "outExpo", ...common });
  }
}

// ---------------------------------------------------------------------------------------------------------
// Confetti
// ---------------------------------------------------------------------------------------------------------

// Shapes drawn with a mask take the piece's colour as their background.
const svgMask = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'>${svg}</svg>`)}")`;
const SNOWFLAKE_MASK = svgMask(
  "<g stroke='black' stroke-width='2' stroke-linecap='round' fill='none'>" +
    [0, 60, 120].map((r) => `<g transform='rotate(${r} 12 12)'><path d='M12 2v20M9 4.5l3 3 3-3M9 19.5l3-3 3 3'/></g>`).join("") +
    "</g>",
);
const STAR_CLIP = "polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)";

/** Sizes and styles one confetti piece (`w` px wide) in the theme's shape and colour. */
function styleConfettiPiece(piece: HTMLElement, shape: ConfettiShape, color: string, w: number) {
  const s = piece.style;
  s.width = `${w}px`;
  s.height = `${w}px`;
  s.background = color;
  switch (shape) {
    case "rect":
      s.height = `${w * utils.random(0.4, 1, 2)}px`;
      s.borderRadius = "2px";
      break;
    case "circle":
      s.borderRadius = "9999px";
      break;
    case "snowflake":
      s.width = s.height = `${w * 1.7}px`;
      s.maskImage = SNOWFLAKE_MASK;
      s.maskSize = "100% 100%";
      break;
    case "shard":
      s.width = `${w * 0.55}px`;
      s.height = `${w * 1.6}px`;
      s.clipPath = "polygon(50% 0%, 100% 70%, 50% 100%, 0% 70%)";
      break;
    case "coin":
      s.width = s.height = `${w * 1.3}px`;
      s.borderRadius = "9999px";
      s.background = `radial-gradient(circle at 35% 30%, oklch(0.97 0.05 95), ${color} 55%, oklch(0.5 0.1 70))`;
      s.boxShadow = "inset 0 0 0 1.5px oklch(0.55 0.1 70 / 70%)";
      break;
    case "petal":
      s.width = `${w * 1.2}px`;
      s.height = `${w * 0.8}px`;
      s.borderRadius = "100% 0 100% 0";
      s.background = `linear-gradient(135deg, ${color}, oklch(0.97 0.02 20))`;
      break;
    case "bubble":
      s.width = s.height = `${w * 1.4}px`;
      s.borderRadius = "9999px";
      s.background = "radial-gradient(circle at 32% 30%, oklch(1 0 0 / 85%) 0 12%, transparent 14%)";
      s.boxShadow = `inset 0 0 0 1.5px ${color}, inset 0 0 6px ${color}`;
      break;
    case "spark":
      s.width = s.height = `${w * 0.5}px`;
      s.borderRadius = "9999px";
      s.boxShadow = `0 0 ${w}px ${w * 0.3}px ${color}`;
      break;
    case "star":
      s.width = s.height = `${w * 1.4}px`;
      s.clipPath = STAR_CLIP;
      break;
  }
}

/**
 * Bursts confetti, in the current theme's shapes and colours (THEME_CONFETTI), from a point on screen (viewport coordinates; default: the top centre). The pieces live
 * in a fixed, click-through layer that removes itself when they have fallen. Returns a cleanup that removes
 * it early.
 */
export function burstConfetti({ x, y, count = 90 }: { x?: number; y?: number; count?: number } = {}): () => void {
  if (prefersReducedMotion()) return () => {};
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  Object.assign(layer.style, { position: "fixed", inset: "0", pointerEvents: "none", zIndex: "60", overflow: "hidden" });
  document.body.appendChild(layer);

  const style = currentConfetti();
  const originX = x ?? window.innerWidth / 2;
  const originY = y ?? window.innerHeight * 0.25;
  const pieces: HTMLElement[] = [];
  for (let i = 0; i < count; i++) {
    const piece = document.createElement("span");
    Object.assign(piece.style, { position: "absolute", left: `${originX}px`, top: `${originY}px` });
    styleConfettiPiece(piece, style.shapes[i % style.shapes.length], style.colors[i % style.colors.length], utils.random(6, 11));
    layer.appendChild(piece);
    pieces.push(piece);
  }

  let done = false;
  const remove = () => {
    if (done) return;
    done = true;
    layer.remove();
  };
  const fall = window.innerHeight - originY + 80;
  animate(pieces, {
    x: () => utils.random(-1, 1, 3) * Math.min(window.innerWidth * 0.45, 520),
    y: [
      { to: () => -utils.random(80, 260), duration: () => utils.random(350, 550), ease: "outQuad" },
      { to: () => fall, duration: () => utils.random(1300, 2200), ease: "inQuad" },
    ],
    rotate: () => utils.random(-720, 720),
    opacity: [{ to: 1, duration: 1400 }, { to: 0, duration: 500 }],
    ease: "outSine",
    onComplete: remove,
  });
  return remove;
}
