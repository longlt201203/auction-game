"use client";

// Shared anime.js helpers for the game UI. Every effect here is skipped when the player's system asks for
// reduced motion, and everything an effect changed is reverted when its component unmounts or re-runs.
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type DependencyList } from "react";
import { animate, createScope, utils, type JSAnimation } from "animejs";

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

const CONFETTI_COLORS = [
  "oklch(0.82 0.15 82)", // gold
  "oklch(0.75 0.17 160)", // emerald
  "oklch(0.72 0.14 235)", // sky
  "oklch(0.68 0.2 300)", // violet
  "oklch(0.72 0.19 15)", // rose
];

/**
 * Bursts confetti from a point on screen (viewport coordinates; default: the top centre). The pieces live
 * in a fixed, click-through layer that removes itself when they have fallen. Returns a cleanup that removes
 * it early.
 */
export function burstConfetti({ x, y, count = 90 }: { x?: number; y?: number; count?: number } = {}): () => void {
  if (prefersReducedMotion()) return () => {};
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  Object.assign(layer.style, { position: "fixed", inset: "0", pointerEvents: "none", zIndex: "60", overflow: "hidden" });
  document.body.appendChild(layer);

  const originX = x ?? window.innerWidth / 2;
  const originY = y ?? window.innerHeight * 0.25;
  const pieces: HTMLElement[] = [];
  for (let i = 0; i < count; i++) {
    const piece = document.createElement("span");
    const w = utils.random(6, 11);
    Object.assign(piece.style, {
      position: "absolute",
      left: `${originX}px`,
      top: `${originY}px`,
      width: `${w}px`,
      height: `${w * utils.random(0.4, 1, 2)}px`,
      background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      borderRadius: i % 3 === 0 ? "9999px" : "2px",
    });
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
