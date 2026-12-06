"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { LOCALE_COOKIE, LOCALE_COOKIE_OPTIONS, parseLocale, type AppLocale } from "@/lib/i18n";

/**
 * Persist the interface language. The cookie is a display preference only (no
 * account data), readable on every path for a year; the root layout reads it
 * for `<html lang>` and the dictionary.
 */
export async function saveLocalePreference(value: string): Promise<{ ok: true; locale: AppLocale }> {
  const locale = parseLocale(value);
  (await cookies()).set(LOCALE_COOKIE, locale, LOCALE_COOKIE_OPTIONS);
  revalidatePath("/", "layout");
  return { ok: true, locale };
}
