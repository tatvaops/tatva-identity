"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LOCALES, localeLabels, type AppLocale } from "@/lib/i18n";
import { saveLocalePreference } from "@/lib/i18n/actions";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { useDictionary } from "@/components/providers/locale-provider";

export function LanguageForm({ current }: Readonly<{ current: AppLocale }>) {
  const router = useRouter();
  const copy = useDictionary();
  // The same rule as the other settings forms: with the unsaved-changes guard on, Save waits for a change.
  const guard = useFeature("settings-unsaved-guard");
  const [value, setValue] = useState<string>(current);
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
        {/* The settings select: 16px text on phones, so iOS does not zoom in on focus, and one quiet chevron. */}
        <span className="relative mt-1 block w-full sm:w-56">
          <select
            name="locale"
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              setStatus("idle");
            }}
            className="block h-11 w-full cursor-pointer appearance-none truncate rounded-md border border-input bg-white pl-3 pr-8 text-base text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10 sm:text-sm"
          >
            {LOCALES.map((locale) => (
              <option key={locale} value={locale} lang={locale}>
                {localeLabels[locale]}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden
            className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          />
        </span>
      </label>
      <Button type="submit" className="mt-3 h-11 sm:h-9" disabled={pending || (guard && value === current)} aria-busy={pending}>
        {pending ? copy.actions.saving : copy.settings.saveLanguage}
      </Button>
      {/* Always mounted so "saved" is announced, but empty it takes no room under the button. */}
      <p className={status === "saved" ? "mt-2 text-sm" : "text-sm"} role="status" aria-live="polite">
        {status === "saved" ? <span className="text-muted-foreground">{copy.settings.languageSaved}</span> : null}
      </p>
      {status === "failed" ? (
        <p className="mt-2 text-sm text-destructive" role="alert">
          {copy.settings.languageFailed}
        </p>
      ) : null}
    </form>
  );
}
