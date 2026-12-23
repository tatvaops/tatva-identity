"use client";

import { useEffect, useState } from "react";
import { Building2, CalendarClock, Eye, Factory, MapPin, Users } from "lucide-react";
import { InitialsAvatar, orgInitials } from "@/components/identity/visuals";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { legacyRequestLabel } from "@/features/company/company-actions";
import { ProfileCover } from "@/features/identiti/identiti-chrome";
import { ENQUIRIES_FEATURE } from "@/lib/domain/enquiry";
import { organisationTypeLabel } from "@/lib/domain/org-config";
import { hueFromId } from "@/lib/domain/passport-strength";

type PreviewFields = {
  name: string;
  tagline: string;
  type: string;
  /** The form's page style: "service_brand", "product_brand" or "other" (a company page). */
  passportKind: string;
  industry: string;
  city: string;
  foundedYear: string;
  teamSizeLabel: string;
};

const FIELD_NAMES: (keyof PreviewFields)[] = [
  "name",
  "tagline",
  "type",
  "passportKind",
  "industry",
  "city",
  "foundedYear",
  "teamSizeLabel",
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
 * The page's main request button as a visitor sees it. With the company-enquiries switch off,
 * each page keeps its earlier contact button and that button's label.
 */
function requestButtonLabel(brandKind: "service_brand" | "product_brand" | null, type: string, requestsOn: boolean): string {
  if (brandKind === "product_brand") return requestsOn ? "Ask the brand" : "Contact this brand";
  if (brandKind === "service_brand") return requestsOn ? "Request a callback" : "Request this vendor";
  return requestsOn ? "Request a callback" : legacyRequestLabel(type);
}

/**
 * Feature "company-live-preview": a live replica of the public page header beside the
 * create / edit form, for the page style chosen in the form: a brand page or a company page,
 * with the label, details and visitor buttons that page shows. It listens to the form's own
 * input events (the form is untouched), shows the real uploaded logo and cover, and falls
 * back to the branded monogram and drafting-grid cover when none is uploaded. Nothing is
 * invented: empty fields show a clearly marked hint instead of sample content.
 */
export function CompanyLivePreview({
  formContainerId,
  seedId,
  initial,
  logoPath,
  coverPath,
  categoryLabel = null,
}: {
  /** Element that wraps the organisation form whose fields feed the preview. */
  formContainerId: string;
  /** Stable id for the monogram colour (organisation id when editing). Absent on create: a fixed hue is used. */
  seedId?: string;
  initial: Partial<PreviewFields>;
  logoPath?: string | null;
  coverPath?: string | null;
  /** The category a brand page prints above its name instead of "Service brand" or "Product brand". */
  categoryLabel?: string | null;
}) {
  const [fields, setFields] = useState<PreviewFields>(() => ({
    name: initial.name ?? "",
    tagline: initial.tagline ?? "",
    type: initial.type ?? "employer",
    passportKind: initial.passportKind ?? "other",
    industry: initial.industry ?? "",
    city: initial.city ?? "",
    foundedYear: initial.foundedYear ?? "",
    teamSizeLabel: initial.teamSizeLabel ?? "",
  }));
  const requestsOn = useFeature(ENQUIRIES_FEATURE);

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
  const brandKind = fields.passportKind === "service_brand" || fields.passportKind === "product_brand" ? fields.passportKind : null;
  const brandLabel = brandKind === "product_brand" ? "Product brand" : "Service brand";
  // As the visitor's page prints it: a brand page names its category (or its kind) and shows
  // only its city; a company page names its type and shows industry, city, founding year and team size.
  const eyebrow = brandKind ? categoryLabel?.trim() || brandLabel : organisationTypeLabel(fields.type);
  const city = fields.city.trim() || null;
  const founded = /^\d{4}$/.test(fields.foundedYear.trim()) ? `Founded ${fields.foundedYear.trim()}` : null;
  const meta = (
    brandKind
      ? [{ key: "city", icon: MapPin, text: city }]
      : [
          { key: "industry", icon: Factory, text: fields.industry.trim() || null },
          { key: "city", icon: MapPin, text: city },
          { key: "founded", icon: CalendarClock, text: founded },
          { key: "team", icon: Users, text: fields.teamSizeLabel.trim() || null },
        ]
  ).filter((item) => item.text);
  // A visitor's first two buttons on that page.
  const requestLabel = requestButtonLabel(brandKind, fields.type, requestsOn);
  const secondLabel = brandKind ? "Save" : "Follow";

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
          <p className="type-micro mt-2 text-brand">{eyebrow}</p>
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
          <div className="mt-3 grid grid-cols-2 gap-2" aria-hidden>
            <span className="inline-flex h-8 items-center justify-center rounded-full bg-brand text-xs font-medium text-primary-foreground">
              {requestLabel}
            </span>
            <span className="inline-flex h-8 items-center justify-center rounded-full border border-border text-xs font-medium text-foreground">
              {secondLabel}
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
