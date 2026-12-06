import { bn } from "./dictionaries/bn";
import { en } from "./dictionaries/en";
import { gu } from "./dictionaries/gu";
import { hi } from "./dictionaries/hi";
import { kn } from "./dictionaries/kn";
import { mr } from "./dictionaries/mr";
import { ta } from "./dictionaries/ta";
import { te } from "./dictionaries/te";
import { mergeWithFallback } from "./merge";
import { ENGLISH_ONLY_NAMESPACES, type Dictionary, type LocaleDictionary } from "./types";

export const LOCALES = ["en", "hi", "kn", "ta", "te", "mr", "bn", "gu"] as const;
export type AppLocale = (typeof LOCALES)[number];
export const LOCALE_COOKIE = "tatva-locale";

/** Cookie attributes for the locale preference: whole site, one year, sent on top-level navigations. */
export const LOCALE_COOKIE_OPTIONS = {
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
  sameSite: "lax",
} as const;

export type { Dictionary, LocaleDictionary };
export { ENGLISH_ONLY_NAMESPACES };
export { formatMessage } from "./merge";

const partials: Record<AppLocale, LocaleDictionary | undefined> = {
  en: undefined,
  hi,
  kn,
  ta,
  te,
  mr,
  bn,
  gu,
};

// Merge once at module load so every caller shares stable objects.
const dictionaries = Object.fromEntries(
  LOCALES.map((locale) => [locale, mergeWithFallback(en, partials[locale], ENGLISH_ONLY_NAMESPACES)]),
) as Record<AppLocale, Dictionary>;

export function parseLocale(value?: string | null): AppLocale {
  return LOCALES.includes(value as AppLocale) ? (value as AppLocale) : "en";
}

/** Full dictionary for a locale: translated keys where present, English for everything else. Safe on server and client. */
export function getDictionary(locale?: string | null): Dictionary {
  return dictionaries[parseLocale(locale)];
}

export const localeLabels: Record<AppLocale, string> = {
  en: "English",
  hi: "हिन्दी",
  kn: "ಕನ್ನಡ",
  ta: "தமிழ்",
  te: "తెలుగు",
  mr: "मराठी",
  bn: "বাংলা",
  gu: "ગુજરાતી",
};
