"use client";

import { Check, Circle, MapPin } from "lucide-react";
import { CoverBand, InitialsAvatar } from "@/components/identity/visuals";
import { SafeMediaImg } from "@/components/identity/media-photo";
import { cn } from "@/lib/utils";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { handleIsGenerated, handleIsReserved, isValidHandle, normalizeHandle } from "@/lib/domain/onboarding";
import {
  availabilityIsOpen,
  previewChecklist,
  previewProgress,
  type PreviewInput,
} from "@/lib/domain/onboarding-ui-preview";

export type PassportPreviewData = PreviewInput & {
  profileId: string;
  avatarPath: string | null;
  coverPath: string | null;
  /** Object URL of a photo picked during onboarding, shown until the page reloads with the saved one. */
  localPhotoUrl: string | null;
  suggestedHandle: string;
  publicBase: string;
  state: string;
  titleLabel: string | null;
  availabilityLabel: string;
  /** Availability status value; the dot is green only for the open statuses. */
  availability?: string;
  kindLabel: string;
  organisation: string;
};

function Placeholder({ children }: { children: React.ReactNode }) {
  return <span className="text-muted-foreground/80">{children}</span>;
}

/**
 * Feature settings-onboarding-live-preview: the passport as others will see
 * it, built from exactly what has been entered, plus an honest checklist.
 */
export function PassportPreviewCard({ data, compact = false }: Readonly<{ data: PassportPreviewData; compact?: boolean }>) {
  const items = previewChecklist(data);
  const progress = previewProgress(items);
  const name = data.fullName.trim();
  // Only a handle the person typed gets a link: a skipped handle keeps the generated one, which has no public link.
  const typedHandle = normalizeHandle(data.handle);
  const handle =
    isValidHandle(typedHandle) && !handleIsGenerated(typedHandle) && !handleIsReserved(typedHandle) ? typedHandle : "";
  const location = [data.city.trim(), data.state.trim()].filter(Boolean).join(", ");
  const craft = [data.titleLabel, data.specialisation.trim()].filter(Boolean).join(" · ");
  const tags = [data.skill.trim(), data.service.trim()].filter((tag) => tag.length >= 2);
  const open = availabilityIsOpen(data.availability);

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-white shadow-[var(--shadow-xs)]">
      <CoverBand tone="office" src={data.coverPath} className="h-16" />
      <div className="px-4 pb-4">
        <div className="relative -mt-7 inline-block">
          <InitialsAvatar
            initials={initialsFromName(name || "?")}
            hue={hueFromId(data.profileId)}
            size={56}
            src={data.localPhotoUrl ? null : data.avatarPath}
            className="ring-[3px]"
          />
          {data.localPhotoUrl ? (
            <SafeMediaImg
              src={data.localPhotoUrl}
              alt=""
              className="absolute inset-0 size-14 rounded-full object-cover ring-[3px] ring-white"
            />
          ) : null}
        </div>
        <p className="mt-2 break-words text-[1.05rem] font-semibold leading-snug tracking-tight text-foreground">
          {name || <Placeholder>Your name</Placeholder>}
        </p>
        <p className="mt-0.5 break-words text-sm leading-6 text-text-secondary">
          {data.headline.trim() || <Placeholder>Your headline appears here</Placeholder>}
        </p>
        <dl className="mt-2.5 space-y-1.5 text-xs leading-5">
          <div>
            <dt className="sr-only">Work</dt>
            <dd className="text-text-secondary">{craft || <Placeholder>{data.kindLabel}</Placeholder>}</dd>
          </div>
          <div>
            <dt className="sr-only">Location</dt>
            <dd className="flex items-start gap-1.5 text-text-secondary">
              <MapPin className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              {location || <Placeholder>City not added</Placeholder>}
            </dd>
          </div>
          <div>
            <dt className="sr-only">Availability</dt>
            <dd className="flex items-center gap-1.5 text-text-secondary">
              <span
                aria-hidden
                className={cn("ml-1 mr-0.5 size-1.5 shrink-0 rounded-full", open ? "bg-success" : "bg-muted-foreground/50")}
              />
              {data.availabilityLabel}
            </dd>
          </div>
        </dl>
        {tags.length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Skills and services">
            {tags.map((tag) => (
              <li
                key={tag}
                className="max-w-full truncate rounded-full border border-border bg-surface-muted/70 px-2.5 py-0.5 text-xs text-foreground"
              >
                {tag}
              </li>
            ))}
          </ul>
        ) : null}
        {data.role.trim().length >= 2 || data.projectName.trim().length >= 2 ? (
          <div className="mt-3 space-y-1 border-t border-border pt-3 text-xs leading-5 text-text-secondary">
            {data.role.trim().length >= 2 ? (
              <p className="break-words">
                <span className="font-medium text-foreground">{data.role.trim()}</span>
                {data.organisation.trim() ? ` at ${data.organisation.trim()}` : null}
              </p>
            ) : null}
            {data.projectName.trim().length >= 2 ? (
              <p className="break-words">
                Project: <span className="text-foreground">{data.projectName.trim()}</span>
                <span className="text-muted-foreground"> · claimed</span>
              </p>
            ) : null}
          </div>
        ) : null}
        <p
          className={cn(
            "mt-3 rounded-md bg-surface-muted/70 px-2.5 py-1.5 text-xs text-muted-foreground",
            handle ? "break-all" : "break-words",
          )}
        >
          {handle ? (
            <>
              {data.publicBase}
              <span className="font-medium text-foreground">{handle}</span>
            </>
          ) : (
            "Public link appears once you choose a handle"
          )}
        </p>
      </div>
      {compact ? null : (
        <div className="border-t border-border px-4 py-3.5">
          <div className="flex items-baseline justify-between gap-2 text-xs">
            <p className="font-medium text-foreground">Passport details</p>
            <p className="tabular-nums text-muted-foreground">
              {progress.done} of {progress.total}
            </p>
          </div>
          <div
            className="mt-2 h-1 overflow-hidden rounded-full bg-border"
            role="progressbar"
            aria-label="Passport details added"
            aria-valuemin={0}
            aria-valuemax={progress.total}
            aria-valuenow={progress.done}
          >
            <div
              className="h-full rounded-full bg-brand transition-[width] duration-300 motion-reduce:transition-none"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
          <ul className="mt-3 grid grid-cols-1 gap-x-3 gap-y-1.5 text-xs">
            {items.map((item) => (
              <li key={item.key} className="flex items-center gap-2">
                {item.done ? (
                  <Check className="size-3.5 shrink-0 text-success" aria-hidden />
                ) : (
                  <Circle className="size-3.5 shrink-0 text-border-strong" aria-hidden />
                )}
                <span className={item.done ? "text-foreground" : "text-muted-foreground"}>{item.label}</span>
                <span className="sr-only">{item.done ? "(added)" : "(not added yet)"}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
