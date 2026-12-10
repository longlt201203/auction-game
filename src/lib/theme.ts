// The player's theme. A theme is:
//   - a palette and static surface decorations (CSS: src/app/themes.css, keyed by `data-theme` on <html>);
//   - ambient effects: particles and a screen overlay (src/components/theme/theme-effects.tsx);
//   - its confetti (THEME_CONFETTI below, used by burstConfetti).
// The picker (src/components/theme/theme-picker.tsx) stores the choice in localStorage; each player picks their
// own, like the language. Effects can be turned off; `data-theme-fx="off"` on <html> then also stops the CSS
// animations. Server-safe (no hooks): the root layout imports THEME_INIT_SCRIPT.

export const THEMES = ["midnight", "winter", "casino", "velvet", "abyss", "ember", "moon"] as const;
export type ThemeId = (typeof THEMES)[number];
export const DEFAULT_THEME: ThemeId = "midnight";
export const THEME_STORAGE_KEY = "auction-game:theme";
export const THEME_FX_STORAGE_KEY = "auction-game:theme-fx";

export function isTheme(value: unknown): value is ThemeId {
  return typeof value === "string" && (THEMES as readonly string[]).includes(value);
}

/** Runs inline in <head>, before React, so a stored theme never flashes the default one first. */
export const THEME_INIT_SCRIPT = `try{var d=document.documentElement,t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(${JSON.stringify(THEMES)}.indexOf(t)>-1)d.dataset.theme=t;if(localStorage.getItem(${JSON.stringify(THEME_FX_STORAGE_KEY)})==="off")d.dataset.themeFx="off"}catch(e){}`;

// ---------------------------------------------------------------------------------------------------------
// Confetti
// ---------------------------------------------------------------------------------------------------------

/** How a confetti piece is drawn (burstConfetti in src/lib/motion.ts). */
export type ConfettiShape =
  | "rect"
  | "circle"
  | "snowflake"
  | "shard"
  | "coin"
  | "petal"
  | "bubble"
  | "spark"
  | "star"
  | "feather";

export interface ConfettiStyle {
  colors: string[];
  /** Picked in turn, piece by piece. */
  shapes: ConfettiShape[];
}

export const THEME_CONFETTI: Record<ThemeId, ConfettiStyle> = {
  midnight: {
    colors: ["oklch(0.82 0.15 82)", "oklch(0.75 0.17 160)", "oklch(0.72 0.14 235)", "oklch(0.68 0.2 300)", "oklch(0.72 0.19 15)"],
    shapes: ["rect", "rect", "circle", "star"],
  },
  winter: {
    colors: ["oklch(0.99 0 0)", "oklch(0.92 0.04 220)", "oklch(0.86 0.11 220)", "oklch(0.75 0.13 240)"],
    shapes: ["shard", "snowflake", "shard", "star"],
  },
  casino: {
    colors: ["oklch(0.86 0.15 88)", "oklch(0.78 0.16 75)", "oklch(0.62 0.2 25)", "oklch(0.97 0.01 90)", "oklch(0.55 0.14 160)"],
    shapes: ["coin", "coin", "rect", "star"],
  },
  velvet: {
    colors: ["oklch(0.85 0.09 10)", "oklch(0.75 0.14 5)", "oklch(0.8 0.11 45)", "oklch(0.93 0.04 20)"],
    shapes: ["petal", "petal", "petal", "circle"],
  },
  abyss: {
    colors: ["oklch(0.88 0.1 195)", "oklch(0.78 0.12 210)", "oklch(0.95 0.03 200)", "oklch(0.72 0.14 170)"],
    shapes: ["bubble", "bubble", "spark", "circle"],
  },
  ember: {
    colors: ["oklch(0.9 0.15 90)", "oklch(0.78 0.17 60)", "oklch(0.68 0.21 38)", "oklch(0.6 0.22 28)"],
    shapes: ["spark", "spark", "shard", "circle"],
  },
  moon: {
    colors: ["oklch(0.99 0.005 260)", "oklch(0.88 0.07 255)", "oklch(0.74 0.13 268)", "oklch(0.7 0.2 330)"],
    shapes: ["feather", "feather", "petal", "star"],
  },
};

/** The confetti of the theme on <html> (browser only). */
export function currentConfetti(): ConfettiStyle {
  const theme = typeof document === "undefined" ? undefined : document.documentElement.dataset.theme;
  return THEME_CONFETTI[isTheme(theme) ? theme : DEFAULT_THEME];
}
