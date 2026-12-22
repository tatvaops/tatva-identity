import type { CSSProperties, ReactNode } from "react";
import { SafeMediaImg } from "@/components/identity/media-photo";
import { DemoBadge } from "@/components/identity/demo-badge";
import { publicMediaUrl } from "@/lib/media/public-url";
import { cn } from "@/lib/utils";

/*
 * Header card for person passports (switch "profile-passport-summary"): a slim band, the
 * photo, the name as the page h1, the headline and two fact lines, then the actions and the
 * passport summary the page passes in. The actions come first so "Message" stays on a
 * phone's first screen; the summary follows straight after. Pure presentation, safe in
 * server trees.
 */

/** A quiet brand tint. Never a stock or grid surface. */
const BAND_TINT: CSSProperties = {
  backgroundColor: "color-mix(in srgb, var(--brand) 7%, #f6f7f9)",
  backgroundImage:
    "linear-gradient(115deg, color-mix(in srgb, var(--brand) 12%, transparent) 0%, transparent 55%), linear-gradient(180deg, transparent 50%, rgb(255 255 255 / 0.5))",
};

/**
 * The band behind the photo. Without an image it is a 56px tint. A personal cover stays
 * short on phones; a gig worker's work photo gets a little more room, since it is evidence.
 */
export type PassportCover = Readonly<{ src: string | null | undefined; kind: "personal" | "work" }>;

function bandHeight(cover: PassportCover | null, image: string | null) {
  if (!image) return "h-14";
  return cover?.kind === "work" ? "h-24 sm:h-36 lg:h-44" : "h-20 sm:h-32 lg:h-40";
}

export function PersonPassportHeader({
  cover = null,
  avatar,
  eyebrow,
  demoId,
  name,
  headline,
  facts,
  idLine,
  status,
  note,
  summary,
  summaryClassName,
  actions,
  afterActions,
  children,
  footer,
}: Readonly<{
  cover?: PassportCover | null;
  avatar: ReactNode;
  eyebrow: ReactNode;
  demoId: string;
  /** The page h1. */
  name: string;
  headline?: ReactNode;
  /** Work facts: role or trade, experience, organisation. */
  facts?: ReactNode;
  /** Handle, city and languages. */
  idLine?: ReactNode;
  /** Chips beside the photo, such as availability. */
  status?: ReactNode;
  /** A short clarification under the fact lines. */
  note?: ReactNode;
  /** The passport summary. */
  summary?: ReactNode;
  /** Where the summary shows, e.g. "lg:hidden" when a desktop rail carries it instead. */
  summaryClassName?: string;
  actions?: ReactNode;
  /** Rendered inside the actions' positioned box, e.g. an absolutely placed scroll marker. */
  afterActions?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
}>) {
  const image = publicMediaUrl(cover?.src);
  return (
    <section
      aria-label={`${name} passport`}
      className="overflow-hidden rounded-xl border border-border bg-white shadow-[var(--shadow-card)] motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500"
    >
      <div className={cn("relative overflow-hidden border-b border-border", bandHeight(cover, image))} aria-hidden>
        <div className="absolute inset-0" style={BAND_TINT} />
        {image ? <SafeMediaImg src={image} alt="" className="absolute inset-0 h-full w-full object-cover" /> : null}
      </div>
      <div className="px-3.5 pb-4 sm:px-5 sm:pb-5 lg:px-6">
        <div className="-mt-10 flex items-end justify-between gap-3">
          <div className="relative shrink-0">{avatar}</div>
          {status ? <div className="flex min-w-0 flex-wrap justify-end gap-1.5 pb-1">{status}</div> : null}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <p className="type-micro text-brand">{eyebrow}</p>
          <DemoBadge id={demoId} />
        </div>
        <h1 className="type-page mt-1 break-words text-foreground">{name}</h1>
        {headline ? (
          <div className="mt-1.5 max-w-2xl text-[15px] leading-6 text-text-secondary sm:text-base sm:leading-7">{headline}</div>
        ) : null}
        {facts ? <div className="mt-2.5">{facts}</div> : null}
        {idLine ? <div className="mt-1.5">{idLine}</div> : null}
        {note}
        {/* relative: a page can mark the end of its actions (the phone hire bar's sentinel). */}
        {actions ? (
          <div className="relative mt-4">
            {actions}
            {afterActions}
          </div>
        ) : null}
        {summary ? <div className={cn("mt-4", summaryClassName)}>{summary}</div> : null}
        {children}
      </div>
      {footer}
    </section>
  );
}
