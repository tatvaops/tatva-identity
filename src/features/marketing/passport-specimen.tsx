import Link from "next/link";
import { ArrowRight, Info, MapPin, ScanLine } from "lucide-react";
import { BrandMark } from "@/components/brand/identiti-mark";
import { DemoBadge } from "@/components/identity/demo-badge";
import { PhotoFrame } from "@/components/identity/media-photo";
import { InitialsAvatar } from "@/components/identity/visuals";
import { formatCount } from "@/lib/domain/count-line";
import { DEMO_CHECKS_NOTE } from "@/lib/domain/demo";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { personHandleLabel } from "@/lib/domain/public-handle";
import { cn } from "@/lib/utils";
import type { PassportSpecimen, SpecimenRow, SpecimenRung } from "@/features/marketing/specimen";

/**
 * One real passport, drawn as a document: the IDENTITI seal, the person's
 * photograph (or the initials fallback), the three evidence labels with what
 * each is made of, and the QR code that opens the same page. The whole card
 * is one link to that passport.
 *
 * A demonstration person carries the Demo label, says "Example passport" in
 * its header, and shows no checks (see DEMO_CHECKS_NOTE). Server component:
 * plain data in, no client JavaScript of its own.
 */

const RUNG_STYLE: Record<SpecimenRung, { dot: string; ink: string }> = {
  claimed: { dot: "bg-[color-mix(in_srgb,var(--foreground)_38%,white)]", ink: "text-foreground" },
  evidence_backed: { dot: "bg-brand", ink: "text-brand" },
  verified: { dot: "bg-verify", ink: "text-verify" },
};

function firstName(name: string) {
  return name.trim().split(/\s+/)[0] ?? name;
}

export function PassportSpecimenCard({
  specimen,
  className,
}: Readonly<{
  specimen: PassportSpecimen;
  className?: string;
}>) {
  // A demonstration record's seeded handle is not printed; the card still opens its page.
  const handle = personHandleLabel(specimen.id, specimen.handle);
  const kind = specimen.kind === "gig_worker" ? "Gig worker passport" : "Professional passport";
  const meta = [specimen.city, handle].filter((item): item is string => Boolean(item));
  return (
    <figure className={cn("relative mx-auto w-full max-w-[26.5rem] lg:mr-0 lg:max-w-[28rem]", className)}>
      {/* The sheet and the card share their own box, so the sheet stops under the card and never covers the caption. */}
      <div className="relative">
        {/* A second sheet behind the card, so the passport reads as a document rather than a widget. */}
        <div
          aria-hidden
          className="absolute inset-x-4 -bottom-2 top-4 rotate-[1.5deg] rounded-2xl border border-border bg-white/80 shadow-[var(--shadow-card)]"
        />
        <article
          className={cn(
            "group relative overflow-hidden rounded-2xl border border-border bg-white shadow-[var(--shadow-float)]",
            "transition-[border-color,box-shadow] duration-200 ease-out hover:border-border-strong motion-reduce:transition-none",
            "focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-background",
          )}
        >
          <header className="flex min-h-11 items-center gap-2.5 border-b border-border bg-[color-mix(in_srgb,var(--brand)_4%,white)] px-4 py-2">
            <BrandMark size="sm" />
            <p className="min-w-0 flex-1 truncate text-[11px] font-semibold uppercase tracking-[0.12em] text-text-secondary">
              IDENTITI<span aria-hidden className="mx-1.5 text-muted-foreground">·</span>
              {specimen.demo ? "Example passport" : kind}
            </p>
            <DemoBadge id={specimen.id} />
          </header>

          <div className="flex items-start gap-3.5 px-4 py-4">
            <InitialsAvatar
              initials={initialsFromName(specimen.name)}
              hue={hueFromId(specimen.id)}
              size={56}
              src={specimen.avatarPath}
              loading="eager"
              className="shadow-[0_0_0_1px_var(--border)]"
            />
            <div className="min-w-0 flex-1">
              <p className="text-[17px] font-semibold leading-6 tracking-[-0.015em] text-foreground">
                <Link
                  href={specimen.href}
                  className="break-words outline-none after:absolute after:inset-0 after:z-10 after:content-[''] group-hover:text-brand"
                >
                  {specimen.name}
                  <span className="sr-only">
                    {specimen.demo ? ": open this example passport" : ": open this passport"}
                  </span>
                </Link>
              </p>
              {specimen.line ? (
                <p className="mt-0.5 line-clamp-2 break-words text-[13px] leading-5 text-text-secondary">{specimen.line}</p>
              ) : null}
              {meta.length > 0 ? (
                <p className="mt-1 flex min-w-0 items-center gap-1 text-[12px] leading-5 text-muted-foreground">
                  {specimen.city ? <MapPin className="size-3.5 shrink-0" aria-hidden /> : null}
                  <span className="truncate">{meta.join(" · ")}</span>
                </p>
              ) : null}
            </div>
            {specimen.qrSvg ? (
              <div className="shrink-0" aria-hidden>
                <div
                  className="size-[4.25rem] overflow-hidden rounded-lg border border-border bg-white p-1.5 sm:size-[4.75rem] [&_svg]:block [&_svg]:size-full"
                  dangerouslySetInnerHTML={{ __html: specimen.qrSvg }}
                />
                <p className="mt-1 text-center text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                  Scan
                </p>
              </div>
            ) : null}
          </div>

          <dl className="grid grid-cols-3 divide-x divide-border border-t border-border">
            {specimen.rows.map((row) => (
              <RungCell key={row.rung} row={row} demo={specimen.demo} />
            ))}
          </dl>

          {specimen.demo ? (
            <p className="flex items-start gap-2 border-t border-dashed border-border-strong/70 bg-surface-muted/40 px-4 py-2.5 text-[12px] leading-5 text-text-secondary">
              <Info className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <span>{DEMO_CHECKS_NOTE}</span>
            </p>
          ) : null}

          {specimen.photos.length > 0 ? (
            <ul className="hidden grid-cols-3 gap-1.5 border-t border-border p-3 sm:grid" aria-label="Work on this passport">
              {specimen.photos.map((photo) => (
                <li key={photo.src} className="min-w-0">
                  <PhotoFrame src={photo.src} alt={photo.alt} className="aspect-[4/3] w-full rounded-md" fallback={false} />
                </li>
              ))}
            </ul>
          ) : null}

          <footer className="flex min-h-11 items-center justify-between gap-3 border-t border-border px-4 py-2 text-[12px] leading-5 text-muted-foreground">
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <ScanLine className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">One link for clients, crews and recruiters</span>
            </span>
            <span aria-hidden className="inline-flex shrink-0 items-center gap-1 font-medium text-brand">
              Open
              <ArrowRight className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" />
            </span>
          </footer>
        </article>
      </div>
      <figcaption className="mt-4 px-2 text-center text-[12px] leading-5 text-muted-foreground">
        {specimen.demo
          ? `${firstName(specimen.name)} is a demonstration record that shows how a passport reads, not a real person. `
          : `A live passport from the network. Every number is counted from what is published on ${firstName(specimen.name)}'s passport. `}
        <Link
          href="/trust"
          className="font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
        >
          How the labels work
        </Link>
      </figcaption>
    </figure>
  );
}

function RungCell({ row, demo }: Readonly<{ row: SpecimenRow; demo: boolean }>) {
  const style = RUNG_STYLE[row.rung];
  // Nobody checks a demonstration record, so its Verified count is withheld rather than shown as a bare zero.
  const withheld = demo && row.rung === "verified";
  const empty = row.count === 0;
  return (
    <div className="min-w-0 px-3 py-3 sm:px-4 sm:py-3.5">
      <dt className="flex items-center gap-1.5 text-[12px] font-medium leading-4 text-text-secondary">
        <span
          aria-hidden
          className={cn("size-1.5 shrink-0 rounded-full", empty ? "bg-[color-mix(in_srgb,var(--foreground)_18%,white)]" : style.dot)}
        />
        <span className="min-w-0">
          {row.label}
          <span className="sr-only">: {row.hint}</span>
        </span>
      </dt>
      <dd className="mt-1.5 min-w-0">
        {withheld ? (
          <>
            <span aria-hidden className="type-display block text-[1.75rem] leading-none text-muted-foreground/60 sm:text-[2rem]">
              –
            </span>
            <span className="sr-only">Not shown on a demonstration record.</span>
          </>
        ) : (
          <span
            className={cn(
              "type-display block text-[1.75rem] leading-none tabular-nums sm:text-[2rem]",
              empty ? "text-muted-foreground/70" : style.ink,
            )}
          >
            {formatCount(row.count)}
          </span>
        )}
        {withheld ? null : (
          <span className="mt-1.5 block text-[12px] leading-4 text-muted-foreground">
            {row.parts.length > 0
              ? row.parts.map((part) => (
                  <span key={part} className="block break-words">
                    {part}
                  </span>
                ))
              : "None yet"}
          </span>
        )}
      </dd>
    </div>
  );
}
