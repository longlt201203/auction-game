"use client";

// The browser's player identity: a random id plus a display name, kept in localStorage so a refresh or
// reconnect returns the player to their seat. There is no auth yet.
import { useCallback, useSyncExternalStore } from "react";
import type { PlayerIdentity } from "@/shared/socket-events";

const KEY = "auction-game:player";
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => e.key === KEY && listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** Random id from getRandomValues, which (unlike randomUUID) also works on plain-http LAN addresses. */
function newPlayerId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function parse(raw: string | null): PlayerIdentity | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<PlayerIdentity>;
    return typeof value.playerId === "string" && typeof value.name === "string" && value.name
      ? { playerId: value.playerId, name: value.name }
      : null;
  } catch {
    return null;
  }
}

/**
 * `identity` is undefined until the browser storage has been read (also during server rendering), null when the
 * player has not picked a name yet.
 */
export function usePlayerIdentity(): {
  identity: PlayerIdentity | null | undefined;
  /** Saves the name (creating the id on first use) and returns the saved identity. */
  setName: (name: string) => PlayerIdentity;
} {
  const raw = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(KEY),
    () => undefined,
  );
  const identity = raw === undefined ? undefined : parse(raw);

  const setName = useCallback((name: string) => {
    const current = parse(localStorage.getItem(KEY));
    const next: PlayerIdentity = { playerId: current?.playerId ?? newPlayerId(), name: name.trim() };
    localStorage.setItem(KEY, JSON.stringify(next));
    for (const listener of listeners) listener();
    return next;
  }, []);

  return { identity, setName };
}
