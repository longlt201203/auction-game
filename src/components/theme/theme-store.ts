"use client";

// The player's theme and whether its effects are on, both kept in localStorage and mirrored on <html>
// (`data-theme`, `data-theme-fx="off"`), which THEME_INIT_SCRIPT also sets on load.
import { useSyncExternalStore } from "react";
import { DEFAULT_THEME, isTheme, THEME_FX_STORAGE_KEY, THEME_STORAGE_KEY, type ThemeId } from "@/lib/theme";

const listeners = new Set<() => void>();

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // storage unavailable
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // not remembered, but still switch for this page
  }
}

function readTheme(): ThemeId {
  const stored = read(THEME_STORAGE_KEY);
  return isTheme(stored) ? stored : DEFAULT_THEME;
}

function readEffects(): boolean {
  return read(THEME_FX_STORAGE_KEY) !== "off";
}

function applyToDocument() {
  const root = document.documentElement;
  root.dataset.theme = readTheme();
  if (readEffects()) delete root.dataset.themeFx;
  else root.dataset.themeFx = "off";
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  // Another tab changed it.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== THEME_STORAGE_KEY && e.key !== THEME_FX_STORAGE_KEY) return;
    applyToDocument();
    onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

function changed() {
  applyToDocument();
  listeners.forEach((l) => l());
}

export function setTheme(theme: ThemeId) {
  write(THEME_STORAGE_KEY, theme);
  changed();
}

export function setThemeEffects(on: boolean) {
  write(THEME_FX_STORAGE_KEY, on ? "on" : "off");
  changed();
}

/**
 * The player's theme; the default during server rendering. It's applied to <html> by THEME_INIT_SCRIPT on load
 * and by setTheme (or another tab's change) after that, never here: during hydration this returns the default.
 */
export function useTheme(): ThemeId {
  return useSyncExternalStore(subscribe, readTheme, () => DEFAULT_THEME);
}

/** Whether the player wants theme effects (particles, overlays, animated decorations). Off during server rendering. */
export function useThemeEffects(): boolean {
  return useSyncExternalStore(subscribe, readEffects, () => false);
}
