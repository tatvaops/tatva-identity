"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { LOCALES, localeLabels, type AppLocale } from "@/lib/i18n";
import { saveLocalePreference } from "@/lib/i18n/actions";
import { useDictionary } from "@/components/providers/locale-provider";

export function LanguageForm({ current }: Readonly<{ current: AppLocale }>) {
  const router = useRouter();
  const copy = useDictionary();
  const [pending, start] = useTransition();
  const [status, setStatus] = useState<"idle" | "saved" | "failed">("idle");
  return (
    <form
      className="mt-3"
      onSubmit={(event) => {
        event.preventDefault();
        const locale = String(new FormData(event.currentTarget).get("locale") ?? "en");
        setStatus("idle");
        start(async () => {
          try {
            await saveLocalePreference(locale);
            setStatus("saved");
            router.refresh();
          } catch {
            setStatus("failed");
          }
        });
      }}
    >
      <label className="block text-sm">
        <span className="font-medium">{copy.language}</span>
        <select
          name="locale"
          defaultValue={current}
          className="mt-1 h-10 w-full rounded-lg border border-input bg-white px-3 text-sm"
        >
          {LOCALES.map((locale) => (
            <option key={locale} value={locale} lang={locale}>
              {localeLabels[locale]}
            </option>
          ))}
        </select>
      </label>
      <button
        type="submit"
        disabled={pending}
        aria-disabled={pending}
        className="mt-3 h-10 rounded-lg bg-primary px-4 text-sm font-medium text-white disabled:opacity-60"
      >
        {pending ? copy.actions.saving : copy.settings.saveLanguage}
      </button>
      <p className="mt-2 min-h-5 text-sm" role="status" aria-live="polite">
        {status === "saved" ? <span className="text-muted-foreground">{copy.settings.languageSaved}</span> : null}
      </p>
      {status === "failed" ? (
        <p className="text-sm text-destructive" role="alert">
          {copy.settings.languageFailed}
        </p>
      ) : null}
    </form>
  );
}
