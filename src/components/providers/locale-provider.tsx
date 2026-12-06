"use client";

import { createContext, useContext, type ReactNode } from "react";
import { getDictionary, parseLocale, type AppLocale, type Dictionary } from "@/lib/i18n";

const LocaleContext = createContext<AppLocale>("en");

export function LocaleProvider({ locale, children }: Readonly<{ locale: AppLocale; children: ReactNode }>) {
  return <LocaleContext.Provider value={parseLocale(locale)}>{children}</LocaleContext.Provider>;
}

/** Active locale code (matches `<html lang>`). */
export function useLocale(): AppLocale {
  return useContext(LocaleContext);
}

/** Dictionary for the active locale; untranslated keys fall back to English. */
export function useDictionary(): Dictionary {
  return getDictionary(useContext(LocaleContext));
}
