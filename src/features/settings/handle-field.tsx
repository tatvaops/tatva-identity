"use client";

import { useId, useState } from "react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { personPublicHref } from "@/lib/domain/onboarding";
import { assessHandle, sanitizeHandleInput } from "@/lib/domain/settings-ui-handle";
import type { OccupationMode } from "@/lib/types/identity";
import { usePublicHost } from "@/features/settings/public-host";

const TONE_ICON = { ok: CheckCircle2, error: AlertCircle, neutral: Info } as const;
const TONE_TEXT = { ok: "text-success", error: "text-destructive", neutral: "text-muted-foreground" } as const;

/**
 * Feature settings-handle-live-check: the handle input checks format as you
 * type and previews the public link it would produce. Whether the handle is
 * free is only known when the server saves it, and the copy says so.
 */
export function HandleField({
  current,
  occupationMode,
  name = "handle",
}: Readonly<{ current: string; occupationMode: OccupationMode; name?: string }>) {
  const id = useId();
  const host = usePublicHost();
  const [value, setValue] = useState(current);
  const assessment = assessHandle(value, current);
  const changed = assessment.handle !== current;
  const Icon = TONE_ICON[assessment.tone];
  const previewHandle = assessment.handle || current;
  const path = personPublicHref(previewHandle, occupationMode);
  const base = path.slice(0, path.length - previewHandle.length);

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-foreground">
        Handle
      </label>
      <div
        className={cn(
          "mt-1.5 flex min-w-0 items-center rounded-md border bg-white focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2",
          assessment.tone === "error" && changed ? "border-destructive/60" : "border-input",
        )}
      >
        <span className="shrink-0 pl-3 text-base text-muted-foreground sm:text-sm" aria-hidden>
          @
        </span>
        <Input
          id={id}
          name={name}
          value={value}
          onChange={(event) => setValue(sanitizeHandleInput(event.target.value))}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          maxLength={64}
          aria-invalid={(assessment.tone === "error" && changed) || undefined}
          aria-describedby={`${id}-status ${id}-preview`}
          className="h-11 min-w-0 border-0 pl-1 text-base focus-visible:ring-0 focus-visible:ring-offset-0 sm:h-10 sm:text-sm"
        />
        <span className="shrink-0 pr-3 text-xs tabular-nums text-muted-foreground" aria-hidden>
          {value.length}/64
        </span>
      </div>
      <p
        id={`${id}-status`}
        className={cn("mt-1.5 flex items-start gap-1.5 text-xs leading-5", TONE_TEXT[assessment.tone])}
        aria-live="polite"
      >
        <Icon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <span>{assessment.message}</span>
      </p>
      <div
        id={`${id}-preview`}
        className="mt-2.5 rounded-md border border-dashed border-border bg-surface-muted/60 px-3 py-2.5 text-xs leading-5"
      >
        <p className="text-muted-foreground">{changed && assessment.canSave ? "New public link" : "Public link"}</p>
        <p className="mt-0.5 break-all text-sm text-text-secondary">
          {host}
          {base}
          <span className={cn("font-medium", changed && assessment.canSave ? "text-brand" : "text-foreground")}>
            {previewHandle}
          </span>
        </p>
        {changed && assessment.canSave ? (
          <p className="mt-1 text-muted-foreground">Saving moves your passport to this link. Share the new one after.</p>
        ) : null}
      </div>
    </div>
  );
}
