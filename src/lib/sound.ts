"use client";

// Sound effects, synthesized with the Web Audio API: no audio files. playSound(name) plays one; the recipes are
// in src/lib/sounds.ts. The player's settings (on/off, volume) are kept in localStorage like the theme, and the
// sound button next to the theme picker changes them (src/components/sound/sound-toggle.tsx).
//
// Browsers only let a page start audio after the user interacts with it, so the AudioContext is created (or
// resumed) on the first pointer or key press. Sounds asked for before that, or while the tab is hidden, are
// skipped rather than queued.
import { useSyncExternalStore } from "react";
import { SOUNDS, type SoundName, type SoundOptions } from "./sounds";

export type { SoundName, SoundOptions } from "./sounds";

const VOLUME_KEY = "sfx-volume";
const MUTED_KEY = "sfx-muted";
const DEFAULT_VOLUME = 0.6;
/** The same sound again within this window is skipped (e.g. several state updates at once). */
const REPEAT_GAP_MS = 35;

// ---------------------------------------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------------------------------------

const listeners = new Set<() => void>();

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // not remembered, but still applied to this page
  }
}

function readVolume(): number {
  const stored = Number.parseFloat(read(VOLUME_KEY) ?? "");
  return Number.isFinite(stored) ? Math.min(1, Math.max(0, stored)) : DEFAULT_VOLUME;
}

function readMuted(): boolean {
  return read(MUTED_KEY) === "1";
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  const onStorage = (e: StorageEvent) => {
    if (e.key !== VOLUME_KEY && e.key !== MUTED_KEY) return;
    applyVolume();
    onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

function changed() {
  applyVolume();
  listeners.forEach((l) => l());
}

export function setSoundVolume(volume: number) {
  write(VOLUME_KEY, String(Math.min(1, Math.max(0, volume))));
  changed();
}

export function setSoundMuted(muted: boolean) {
  write(MUTED_KEY, muted ? "1" : "0");
  changed();
}

/** 0–1. The default during server rendering. */
export function useSoundVolume(): number {
  return useSyncExternalStore(subscribe, readVolume, () => DEFAULT_VOLUME);
}

/** Whether the player turned sound off. Off (muted) during server rendering. */
export function useSoundMuted(): boolean {
  return useSyncExternalStore(subscribe, readMuted, () => true);
}

// ---------------------------------------------------------------------------------------------------------
// Engine
// ---------------------------------------------------------------------------------------------------------

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const lastPlayed = new Map<SoundName, number>();

/** Loudness the player chose; the master gain is squared so the slider feels even. */
function masterLevel(): number {
  const v = readVolume();
  return readMuted() ? 0 : v * v;
}

function applyVolume() {
  if (ctx && master) master.gain.setTargetAtTime(masterLevel(), ctx.currentTime, 0.02);
}

/** Creates or resumes the audio context; must run from a user gesture the first time. */
function unlock() {
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return; // no Web Audio
    }
    // A gentle limiter, so several sounds at once don't clip.
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 12;
    limiter.ratio.value = 6;
    master = ctx.createGain();
    master.gain.value = masterLevel();
    master.connect(limiter).connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
}

if (typeof window !== "undefined") {
  for (const type of ["pointerdown", "keydown"] as const) {
    window.addEventListener(type, unlock, { capture: true, passive: true });
  }
}

const NOOP = () => {};

/**
 * Plays a sound effect. Returns a function that fades it out early (for long sounds such as the reveal charge);
 * calling it after the sound ended does nothing. Does nothing when muted, before the first interaction, or in a
 * hidden tab.
 */
export function playSound(name: SoundName, options: SoundOptions = {}): () => void {
  if (!ctx || !master || ctx.state !== "running" || readMuted() || readVolume() === 0) return NOOP;
  if (typeof document !== "undefined" && document.hidden) return NOOP;
  const now = performance.now();
  if (now - (lastPlayed.get(name) ?? -Infinity) < REPEAT_GAP_MS) return NOOP;
  lastPlayed.set(name, now);

  // Each sound gets its own bus, so it can be stopped on its own.
  const bus = ctx.createGain();
  bus.connect(master);
  const audio = ctx;
  let length = 0;
  try {
    length = SOUNDS[name]({ ctx: audio, out: bus, at: audio.currentTime + 0.01 }, options);
  } catch {
    bus.disconnect();
    return NOOP;
  }
  const cleanup = window.setTimeout(() => bus.disconnect(), (length + 0.5) * 1000);
  return () => {
    bus.gain.setTargetAtTime(0, audio.currentTime, 0.04);
    window.clearTimeout(cleanup);
    window.setTimeout(() => bus.disconnect(), 300);
  };
}
