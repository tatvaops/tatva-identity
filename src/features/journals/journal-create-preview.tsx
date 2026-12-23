"use client";

import { useEffect, useState } from "react";
import { format } from "date-fns";
import { CalendarDays, Eye, MapPin, NotebookPen } from "lucide-react";
import { CoverBand } from "@/components/identity/visuals";
import { cn } from "@/lib/utils";

export type JournalPreviewValues = {
  title: string;
  projectType: string;
  budgetRange: string;
  city: string;
  region: string;
  startDate: string;
  visibility: string;
  tags: string;
  description: string;
};

export const EMPTY_JOURNAL_PREVIEW: JournalPreviewValues = {
  title: "",
  projectType: "",
  budgetRange: "",
  city: "",
  region: "",
  startDate: "",
  visibility: "public",
  tags: "",
  description: "",
};

const VISIBILITY_COPY: Record<string, string> = {
  public: "Public once published",
  unlisted: "Unlisted · link only",
  private: "Private · you and contributors",
};

function readField(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

/** Read the create form's current values for the preview. */
export function previewValuesFromForm(form: HTMLFormElement): JournalPreviewValues {
  const data = new FormData(form);
  return {
    title: readField(data, "title"),
    projectType: readField(data, "project_type"),
    budgetRange: readField(data, "budget_range"),
    city: readField(data, "city"),
    region: readField(data, "region"),
    startDate: readField(data, "timeline_start_date"),
    visibility: readField(data, "visibility") || "public",
    tags: readField(data, "tags"),
    description: readField(data, "description"),
  };
}

function startedLabel(value: string) {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : format(date, "d MMM yyyy");
}

/** A finished http(s) image link, as opposed to one the member is still typing. */
function completeImageLink(value: string) {
  const text = value.trim();
  if (!/^https?:\/\//i.test(text)) return null;
  try {
    const url = new URL(text);
    return url.hostname.includes(".") && url.pathname.length > 1 ? text : null;
  } catch {
    return null;
  }
}

/**
 * The cover the preview may load. An uploaded photo shows at once; a pasted
 * link shows only when it is complete and the member has stopped typing, so
 * the preview does not request an image for every keystroke.
 */
function usePreviewCover(cover: string, uploaded: boolean) {
  const link = uploaded ? null : completeImageLink(cover);
  const [settled, setSettled] = useState<string | null>(null);
  useEffect(() => {
    if (!link) return;
    const timer = setTimeout(() => setSettled(link), 400);
    return () => clearTimeout(timer);
  }, [link]);
  if (uploaded) return cover;
  return link && settled === link ? link : null;
}

/**
 * Feature: projects-journal-create-preview.
 * How the new journal will read, built only from what the member has typed
 * and uploaded. Empty fields show as gaps to fill, never as sample content.
 */
export function JournalCreatePreview({
  values,
  cover,
  coverUploaded = false,
}: Readonly<{
  values: JournalPreviewValues;
  cover: string;
  /** True when `cover` is the storage id of a photo uploaded in this form, not typed text. */
  coverUploaded?: boolean;
}>) {
  const previewCover = usePreviewCover(cover, coverUploaded);
  const place = [values.city.trim(), values.region.trim()].filter(Boolean).join(", ");
  const started = startedLabel(values.startDate);
  const tags = values.tags
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean)
    .slice(0, 6);
  const title = values.title.trim();
  const description = values.description.trim();

  return (
    <aside aria-labelledby="journal-preview-heading" className="min-w-0">
      <p id="journal-preview-heading" className="type-micro mb-2 inline-flex items-center gap-1.5">
        <Eye className="size-3.5" aria-hidden />
        Live preview
      </p>
      <article className="overflow-hidden rounded-lg border border-border bg-white shadow-[var(--shadow-xs)]">
        <CoverBand key={previewCover ?? "none"} tone="site" src={previewCover} className="aspect-[16/9]">
          <div className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-gradient-to-t from-black/55 to-transparent p-3">
            <span className="rounded-sm bg-white/95 px-1.5 py-0.5 text-[11px] font-semibold text-foreground">Draft</span>
            <span className="rounded-sm bg-black/35 px-1.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
              {VISIBILITY_COPY[values.visibility] ?? VISIBILITY_COPY.public}
            </span>
          </div>
        </CoverBand>
        <div className="space-y-2.5 p-3.5 sm:p-4">
          <p className="type-micro text-brand">Site journal</p>
          <p
            className={cn(
              "type-card break-words text-[1.05rem] leading-snug",
              title ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {title || "Your journal title"}
          </p>
          <ul className="space-y-1 text-sm text-text-secondary">
            <li className={cn("flex items-center gap-1.5", !place && "text-muted-foreground")}>
              <MapPin className="size-3.5 shrink-0" aria-hidden />
              {place || "City and region"}
            </li>
            <li className={cn("flex items-center gap-1.5", !started && "text-muted-foreground")}>
              <CalendarDays className="size-3.5 shrink-0" aria-hidden />
              {started ? `Started ${started}` : "Start date"}
            </li>
          </ul>
          {values.projectType.trim() || values.budgetRange.trim() ? (
            <div className="flex flex-wrap gap-1.5">
              {values.projectType.trim() ? (
                <span className="rounded-sm border border-border px-1.5 py-0.5 text-[11px] font-medium text-text-secondary">
                  {values.projectType.trim()}
                </span>
              ) : null}
              {values.budgetRange.trim() ? (
                <span className="rounded-sm border border-border px-1.5 py-0.5 text-[11px] font-medium text-text-secondary">
                  {values.budgetRange.trim()}
                </span>
              ) : null}
            </div>
          ) : null}
          {description ? (
            <p className="line-clamp-4 whitespace-pre-line break-words text-sm leading-6 text-text-secondary">{description}</p>
          ) : null}
          {tags.length > 0 ? (
            <ul className="flex flex-wrap gap-1.5" aria-label="Tags">
              {tags.map((tag) => (
                <li key={tag} className="rounded-sm bg-surface-muted px-1.5 py-0.5 text-[11px] text-text-secondary">
                  {tag}
                </li>
              ))}
            </ul>
          ) : null}
          <p className="flex items-center gap-1.5 border-t border-border pt-2.5 text-xs text-muted-foreground">
            <NotebookPen className="size-3.5 shrink-0" aria-hidden />
            No weekly entries yet. You add them after creating the draft.
          </p>
        </div>
      </article>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">
        Only you and invited contributors see the draft. The Tatva team reviews it before anything is public.
      </p>
    </aside>
  );
}
