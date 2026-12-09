// Languages the game is played in. Admin pages stay English.
// UI strings live in src/i18n/; clue titles and answers in src/config/clues.json carry one text per locale.
export const LOCALES = ["en", "vi"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";

/** A text in every supported language. */
export type Localized<T = string> = Record<Locale, T>;

export const isLocale = (v: unknown): v is Locale => LOCALES.includes(v as Locale);

/** Number formatting per locale (vi groups digits with "."). */
export const NUMBER_LOCALES: Record<Locale, string> = { en: "en-US", vi: "vi-VN" };

const numberFormats = Object.fromEntries(
  LOCALES.map((l) => [l, new Intl.NumberFormat(NUMBER_LOCALES[l])]),
) as Record<Locale, Intl.NumberFormat>;

export const formatNumber = (n: number, locale: Locale) => numberFormats[locale].format(n);

/** Builds a Localized value by running `f` for each locale. */
export const localize = <T,>(f: (locale: Locale) => T): Localized<T> =>
  Object.fromEntries(LOCALES.map((l) => [l, f(l)])) as Localized<T>;
