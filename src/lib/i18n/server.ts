import { cookies } from "next/headers";
import { getDictionary, LOCALE_COOKIE, parseLocale, type AppLocale, type Dictionary } from "@/lib/i18n";

/** Locale from the request's preference cookie (English when absent or unknown). Server Components, actions and route handlers only. */
export async function getRequestLocale(): Promise<AppLocale> {
  return parseLocale((await cookies()).get(LOCALE_COOKIE)?.value);
}

/** Dictionary for the current request, with English fallback per key. */
export async function getRequestDictionary(): Promise<Dictionary> {
  return getDictionary(await getRequestLocale());
}
