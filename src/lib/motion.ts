"use client";

// Shared anime.js helpers for the game UI. Every effect here is skipped when the player's system asks for
// reduced motion, and everything an effect changed is reverted when its component unmounts or re-runs.
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type DependencyList } from "react";
import { animate, createScope, eases, utils, type JSAnimation } from "animejs";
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

/**
 * CSS easings for Web Animations (`el.animate`), named like anime.js's. Web Animations of transform and opacity
 * run on the compositor, so they stay smooth while React or anything else keeps the main thread busy; use them
 * for one-shot effects with many elements (the box opening's sparks and rings). anime.js runs in JavaScript on
 * every frame. In a keyframe list, give each keyframe its own `easing`: the option's easing would ease the
 * whole run instead of each step, unlike anime.js.
 */
export const CSS_EASE = {
  outQuad: "cubic-bezier(0.5, 1, 0.89, 1)",
  inQuad: "cubic-bezier(0.11, 0, 0.5, 0)",
  inOutSine: "cubic-bezier(0.37, 0, 0.63, 1)",
  outExpo: "cubic-bezier(0.16, 1, 0.3, 1)",
  /** anime.js's outElastic(1, .5) as a CSS linear() curve (sampled once). */
  get outElastic() {
    return (elastic ??= linearEasing(eases.outElastic(1, 0.5), 48));
  },
};
let elastic: string | undefined;

/** Samples an easing function into a CSS `linear()` easing; falls back to ease-out where linear() is missing. */
function linearEasing(fn: (t: number) => number, samples: number): string {
  const value = `linear(${Array.from({ length: samples + 1 }, (_, i) => +fn(i / samples).toFixed(4)).join(", ")})`;
  return typeof CSS !== "undefined" && CSS.supports("transition-timing-function", value) ? value : "ease-out";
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
    case "feather":
      // A long, soft vane: white at the tip, tinted towards the quill.
      s.width = `${w * 0.65}px`;
      s.height = `${w * 2}px`;
      s.borderRadius = "50% 50% 45% 45% / 85% 85% 15% 15%";
      s.background = `linear-gradient(180deg, oklch(0.99 0.005 260), ${color})`;
      break;
  }
}

/**
 * Bursts confetti, in the current theme's shapes and colours (THEME_CONFETTI), from a point on screen (viewport
 * coordinates; default: the top centre), like a party popper: the pieces shoot up in a fan, slow to a peak and
 * fall back down under gravity, spinning. They live in a fixed, click-through layer that removes itself when
 * they have fallen. Returns a cleanup that removes it early.
 *
 * Each piece's flight is worked out up front (launch, light air drag, gravity) and played as one Web Animation
 * of `translate` and `rotate`, which the compositor runs without the main thread.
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
  const DRAG = 0.9; // per second: light air resistance, so pieces arc rather than float
  const GRAVITY = 2000; // px/s²
  const terminal = GRAVITY / DRAG;
  /** Height reached by a piece launched straight up at `v` px/s. */
  const peak = (v: number) => v / DRAG - (terminal / DRAG) * Math.log(1 + v / terminal);
  // The launch speed that takes the fastest pieces about this high above the origin (bisection).
  const height = Math.min(window.innerHeight * 0.45, 420);
  let lo = 0;
  let hi = 10000;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (peak(mid) < height) lo = mid;
    else hi = mid;
  }
  const launch = lo;
  // Below the bottom of the screen, where a piece is gone.
  const floor = window.innerHeight - originY + 40;
  const FRAMES = 28;

  let longest = 0;
  for (let i = 0; i < count; i++) {
    const piece = document.createElement("span");
    Object.assign(piece.style, { position: "absolute", left: `${originX}px`, top: `${originY}px` });
    styleConfettiPiece(piece, style.shapes[i % style.shapes.length], style.colors[i % style.colors.length], utils.random(6, 11));
    layer.appendChild(piece);

    // A fan of directions around straight up, faster near the middle.
    const angle = utils.random(-1, 1, 3) * 0.9;
    const speed = launch * utils.random(0.55, 1, 3) * (1 - 0.2 * Math.abs(angle));
    const vx = Math.sin(angle) * speed;
    const vy = -Math.cos(angle) * speed;
    const spin = utils.random(-1, 1, 2) * utils.random(360, 1080); // deg/s
    const at = (t: number) => {
      const slow = (1 - Math.exp(-DRAG * t)) / DRAG;
      return { px: vx * slow, py: terminal * t + (vy - terminal) * slow };
    };
    // Flies until it has fallen off the screen (at most 3.5 s).
    let end = 0.2;
    while (end < 3.5 && at(end).py < floor) end += 0.05;
    const duration = end * 1000;
    longest = Math.max(longest, duration);

    const frames: Keyframe[] = [];
    for (let f = 0; f <= FRAMES; f++) {
      const t = (f / FRAMES) * end;
      const { px, py } = at(t);
      frames.push({ translate: `${px.toFixed(1)}px ${py.toFixed(1)}px`, rotate: `${(spin * t).toFixed(1)}deg` });
    }
    piece.animate(frames, { duration, fill: "forwards" });
    piece.animate([{ opacity: 1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration, fill: "forwards" });
  }

  let done = false;
  const remove = () => {
    if (done) return;
    done = true;
    window.clearTimeout(timer);
    layer.remove();
  };
  const timer = window.setTimeout(remove, longest + 100);
  return remove;
}
