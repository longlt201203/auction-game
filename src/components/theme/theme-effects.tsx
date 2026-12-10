"use client";

// Each theme's ambient effects: particles behind the content ("back") and a few in front of it ("front"), plus
// a screen overlay styled in themes.css (`.theme-overlay[data-overlay=…]`). Mounted on the player pages, not
// admin. Nothing renders when the player turned effects off; particles also stop for reduced motion (the
// overlays' CSS animations stop on their own).
import type { CSSProperties } from "react";
import { useReducedMotion } from "@/lib/motion";
import type { ThemeId } from "@/lib/theme";
import { AmbientParticles, type Emitter } from "./ambient-particles";
import { useTheme, useThemeEffects } from "./theme-store";

interface ThemeEffect {
  back: readonly Emitter[];
  front: readonly Emitter[];
  /** Overlay layers; the count of child spans is what the CSS for that theme expects. */
  overlay: { layer: "back" | "front"; spans: number }[];
}

const WHITE = "oklch(0.99 0.005 230)";
const ICE = "oklch(0.9 0.05 220)";

const EFFECTS: Record<ThemeId, ThemeEffect> = {
  midnight: {
    back: [
      { kind: "star", density: 9, max: 200, size: [2, 5], speed: [0, 0], colors: [WHITE, "oklch(0.9 0.08 85)", "oklch(0.85 0.06 280)"], opacity: [0.4, 0.9] },
      { kind: "meteor", density: 0.3, max: 3, size: [1.5, 2.2], speed: [700, 1000], colors: ["oklch(0.95 0.04 85)"], opacity: [0.7, 0.9] },
    ],
    front: [],
    overlay: [{ layer: "back", spans: 2 }],
  },
  winter: {
    back: [
      { kind: "snow", density: 3, max: 70, size: [2, 5], speed: [15, 35], colors: [WHITE, ICE], opacity: [0.3, 0.7] },
      { kind: "flake", density: 0.35, max: 8, size: [14, 24], speed: [12, 24], colors: [WHITE, ICE], opacity: [0.25, 0.5] },
    ],
    // A few big, faint flakes drifting past "near the camera".
    front: [{ kind: "snow", density: 0.1, max: 3, size: [8, 14], speed: [40, 70], colors: [WHITE], opacity: [0.08, 0.2] }],
    overlay: [{ layer: "front", spans: 0 }],
  },
  casino: {
    back: [
      { kind: "glint", density: 2.2, max: 50, size: [8, 18], speed: [4, 12], colors: ["oklch(0.9 0.13 90)", "oklch(0.97 0.04 95)"], opacity: [0.5, 0.95] },
      { kind: "mote", density: 2, max: 40, size: [2, 4], speed: [3, 8], colors: ["oklch(0.85 0.14 85)"], opacity: [0.2, 0.5] },
    ],
    front: [],
    overlay: [{ layer: "back", spans: 2 }],
  },
  velvet: {
    back: [
      { kind: "petal", density: 1.3, max: 30, size: [12, 20], speed: [20, 40], colors: ["oklch(0.82 0.11 10)", "oklch(0.74 0.15 5)", "oklch(0.88 0.06 20)"], opacity: [0.55, 0.9] },
      { kind: "mote", density: 1.5, max: 30, size: [2, 4], speed: [3, 7], colors: ["oklch(0.85 0.1 45)"], opacity: [0.2, 0.45] },
    ],
    front: [],
    overlay: [{ layer: "back", spans: 0 }],
  },
  abyss: {
    back: [
      { kind: "bubble", density: 1.5, max: 34, size: [6, 18], speed: [20, 50], colors: ["oklch(0.88 0.1 195)", "oklch(0.8 0.1 215)"], opacity: [0.35, 0.75] },
      { kind: "mote", density: 4, max: 80, size: [2, 4], speed: [2, 6], colors: ["oklch(0.85 0.12 185)", "oklch(0.8 0.1 160)"], opacity: [0.2, 0.55] },
    ],
    front: [],
    overlay: [{ layer: "back", spans: 5 }],
  },
  ember: {
    back: [
      { kind: "ember", density: 3, max: 70, size: [4, 10], speed: [25, 70], colors: ["oklch(0.8 0.17 60)", "oklch(0.7 0.2 40)", "oklch(0.88 0.15 85)"], opacity: [0.6, 1] },
    ],
    front: [{ kind: "ember", density: 0.3, max: 8, size: [3, 6], speed: [50, 100], colors: ["oklch(0.85 0.16 70)"], opacity: [0.4, 0.7] }],
    overlay: [{ layer: "back", spans: 0 }],
  },
};

export function ThemeEffects() {
  const theme = useTheme();
  const enabled = useThemeEffects();
  const reducedMotion = useReducedMotion();
  if (!enabled) return null;
  const fx = EFFECTS[theme];
  return (
    // `key`: a new theme starts its particles and overlay animations afresh.
    <div key={theme} aria-hidden className="contents">
      {fx.overlay.map(({ layer, spans }, i) => (
        <div key={i} className="theme-overlay" data-overlay={theme} data-layer={layer}>
          {Array.from({ length: spans }, (_, j) => (
            <span key={j} style={{ "--i": j } as CSSProperties} />
          ))}
        </div>
      ))}
      {!reducedMotion && fx.back.length > 0 && <AmbientParticles emitters={fx.back} className="-z-10" />}
      {/* Below the box reveal effects (z-40) and dialogs (z-50), above the grid's tiles and rarity auras. */}
      {!reducedMotion && fx.front.length > 0 && <AmbientParticles emitters={fx.front} className="z-[35]" />}
    </div>
  );
}
