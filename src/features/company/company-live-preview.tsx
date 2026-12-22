"use client";

import { useEffect, useState } from "react";
import { Building2, CalendarClock, Eye, Factory, MapPin, Users } from "lucide-react";
import { InitialsAvatar, orgInitials } from "@/components/identity/visuals";
import { ProfileCover } from "@/features/identiti/identiti-chrome";
import { hueFromId } from "@/lib/domain/passport-strength";
import { websiteLabel } from "@/lib/domain/company-ui-profile";

type PreviewFields = {
  name: string;
  tagline: string;
  type: string;
  industry: string;
  city: string;
  locality: string;
  foundedYear: string;
  teamSizeLabel: string;
  website: string;
};

const FIELD_NAMES: (keyof PreviewFields)[] = [
  "name",
  "tagline",
  "type",
  "industry",
  "city",
  "locality",
  "foundedYear",
  "teamSizeLabel",
  "website",
];

function readForm(form: HTMLFormElement, previous: PreviewFields): PreviewFields {
  const data = new FormData(form);
  const next = { ...previous };
  for (const field of FIELD_NAMES) {
    const value = data.get(field);
    if (typeof value === "string") next[field] = value;
  }
  return next;
}

/**
 * Feature "company-live-preview": a live replica of the company page header beside the
 * create / edit form. It listens to the form's own input events (the form is untouched),
 * shows the real uploaded logo and cover, and falls back to the branded monogram and
 * drafting-grid cover when none is uploaded. Nothing is invented: empty fields show a
 * clearly marked hint instead of sample content.
 */
export function CompanyLivePreview({
  formContainerId,
  seedId,
  initial,
  logoPath,
  coverPath,
}: {
  /** Element that wraps the organisation form whose fields feed the preview. */
  formContainerId: string;
  /** Stable id for the monogram colour (organisation id when editing). Absent on create: a fixed hue is used. */
  seedId?: string;
  initial: Partial<PreviewFields>;
  logoPath?: string | null;
  coverPath?: string | null;
}) {
  const [fields, setFields] = useState<PreviewFields>(() => ({
    name: initial.name ?? "",
    tagline: initial.tagline ?? "",
    type: initial.type ?? "employer",
    industry: initial.industry ?? "",
    city: initial.city ?? "",
    locality: initial.locality ?? "",
    foundedYear: initial.foundedYear ?? "",
    teamSizeLabel: initial.teamSizeLabel ?? "",
    website: initial.website ?? "",
  }));

  useEffect(() => {
    const container = document.getElementById(formContainerId);
    const form = container?.querySelector("form");
    if (!form) return;
    const sync = () => setFields((previous) => readForm(form, previous));
    form.addEventListener("input", sync);
    form.addEventListener("change", sync);
    return () => {
      form.removeEventListener("input", sync);
      form.removeEventListener("change", sync);
    };
  }, [formContainerId]);

  const name = fields.name.trim();
  const place = [fields.locality.trim(), fields.city.trim()].filter(Boolean).join(", ");
  const founded = /^\d{4}$/.test(fields.foundedYear.trim()) ? `Founded ${fields.foundedYear.trim()}` : null;
  const site = websiteLabel(fields.website);
  const meta = [
    { key: "industry", icon: Factory, text: fields.industry.trim() || null },
    { key: "place", icon: MapPin, text: place || null },
    { key: "founded", icon: CalendarClock, text: founded },
    { key: "team", icon: Users, text: fields.teamSizeLabel.trim() || null },
  ].filter((item) => item.text);

  return (
    <section aria-label="Live preview of your organisation page" className="min-w-0">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="type-micro inline-flex items-center gap-1.5 text-muted-foreground">
          <Eye className="size-3.5" aria-hidden />
          Live preview
        </p>
        <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="inline-flex size-1.5 rounded-full bg-verify" aria-hidden />
          Updates as you type
        </p>
      </div>
      <div className="overflow-hidden rounded-2xl border border-border bg-white/95 shadow-[var(--shadow-card)]">
        <ProfileCover src={coverPath} className="h-20 sm:h-24 lg:h-24" />
        <div className="px-3.5 pb-4 sm:px-4">
          <div className="relative -mt-8">
            {name || logoPath ? (
              <InitialsAvatar
                initials={orgInitials(name)}
                hue={hueFromId(seedId ?? "new-organisation")}
                size={64}
                src={logoPath}
                className="rounded-lg bg-white ring-4 ring-white shadow-sm"
              />
            ) : (
              <span className="org-monogram size-16 rounded-lg shadow-sm ring-4 ring-white" aria-hidden>
                <Building2 className="size-6" strokeWidth={1.75} />
              </span>
            )}
          </div>
          <p className="type-micro mt-2 capitalize text-brand">{fields.type.replaceAll("_", " ")}</p>
          <p
            className={
              name
                ? "type-display mt-1 break-words text-[1.2rem] leading-tight text-foreground"
                : "type-display mt-1 text-[1.2rem] leading-tight text-border-strong"
            }
          >
            {name || "Organisation name"}
          </p>
          {fields.tagline.trim() ? (
            <p className="mt-1 break-words text-sm leading-6 text-text-secondary">{fields.tagline.trim()}</p>
          ) : (
            <p className="mt-1 text-sm leading-6 text-muted-foreground/80 italic">Add a tagline to describe what you do in one line.</p>
          )}
          {meta.length > 0 ? (
            <ul className="mt-2 flex flex-wrap gap-x-3.5 gap-y-1 text-xs text-muted-foreground">
              {meta.map((item) => (
                <li key={item.key} className="inline-flex min-w-0 items-center gap-1">
                  <item.icon className="size-3 shrink-0" aria-hidden />
                  <span className="min-w-0 break-words">{item.text}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {site ? <p className="mt-2 truncate text-xs font-medium text-brand">{site}</p> : null}
          <div className="mt-3 grid grid-cols-2 gap-2" aria-hidden>
            <span className="inline-flex h-8 items-center justify-center rounded-full bg-brand text-xs font-medium text-primary-foreground">
              Contact
            </span>
            <span className="inline-flex h-8 items-center justify-center rounded-full border border-border text-xs font-medium text-foreground">
              Follow
            </span>
          </div>
        </div>
      </div>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">
        {logoPath
          ? "Your uploaded logo is shown."
          : seedId
            ? "No logo yet: the monogram is shown until you upload one."
            : "No logo yet: your initials are shown until you upload one from the edit page."}{" "}
        {coverPath ? "Your cover image is shown." : "Pages without a cover use the drafting-grid band."}
      </p>
    </section>
  );
}
