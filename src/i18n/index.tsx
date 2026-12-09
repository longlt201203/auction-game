"use client";

// The player's language: chosen with the EN / VI switcher, remembered in localStorage, and taken from the
// browser's language the first time. Each player picks their own, even within one game room.
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { DEFAULT_LOCALE, formatNumber, isLocale, LOCALES, type Locale, type Localized } from "@/shared/i18n";
import type { AckFailure } from "@/shared/socket-events";
import { cn } from "@/lib/utils";
import { gameErrorMessage } from "./errors";
import { en, type Messages } from "./messages/en";
import { vi } from "./messages/vi";

const MESSAGES: Record<Locale, Messages> = { en, vi };
const STORAGE_KEY = "auction-game:locale";
const listeners = new Set<() => void>();

function readLocale(): Locale {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (isLocale(stored)) return stored;
  } catch {
    // storage unavailable: fall through to the browser language
  }
  return navigator.language.toLowerCase().startsWith("vi") ? "vi" : DEFAULT_LOCALE;
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function setLocale(locale: Locale) {
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // not remembered, but still switch for this page
  }
  listeners.forEach((l) => l());
}

/** The player's language; English during server rendering. */
export function useLocale(): Locale {
  const locale = useSyncExternalStore(subscribe, readLocale, () => DEFAULT_LOCALE);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return locale;
}

export interface I18n {
  locale: Locale;
  t: Messages;
  /** Formats a number (money, counts) for the language. */
  n: (value: number) => string;
  /** Picks this language's text (clue titles and answers). */
  text: (value: Localized) => string;
  /** A failed socket request's message in this language. */
  error: (failure: AckFailure) => string;
}

export function useI18n(): I18n {
  const locale = useLocale();
  return useMemo(
    () => ({
      locale,
      t: MESSAGES[locale],
      n: (value) => formatNumber(value, locale),
      text: (value) => value[locale],
      error: (f) => gameErrorMessage(f.code, f.params as never, locale),
    }),
    [locale],
  );
}

/** EN / VI toggle. */
export function LanguageSwitcher({ className }: { className?: string }) {
  const { locale, t } = useI18n();
  return (
    <div role="group" aria-label={t.common.language} className={cn("inline-flex rounded-md border p-0.5 text-xs", className)}>
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => setLocale(l)}
          aria-pressed={l === locale}
          className={cn(
            "rounded px-2 py-0.5 font-medium uppercase transition-colors",
            l === locale ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
