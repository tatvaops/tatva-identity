import Link from "next/link";
import { UserCheck } from "lucide-react";
import { DemoBadge } from "@/components/identity/demo-badge";
import { InitialsAvatar } from "@/components/identity/visuals";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import {
  aboutConfirmationLines,
  confirmationDetail,
  confirmationHeadline,
  type PublicConfirmation,
} from "@/lib/domain/work-confirmation";
import { cn } from "@/lib/utils";

/**
 * "Confirmed by <name>" lines under a role or a work photo on public pages.
 * A named person's own statement: it sits under the record's existing label
 * and never replaces or restyles it. No hooks, so server pages and client
 * components (the photo lightbox) can both render it.
 */

const VISIBLE = 2;

type Tone = "light" | "dark";

const TONE: Record<Tone, { name: string; detail: string; note: string; summary: string; about: string; icon: string; link: string }> = {
  light: {
    name: "text-foreground",
    detail: "text-muted-foreground",
    note: "text-text-secondary",
    summary: "text-brand",
    about: "text-text-secondary",
    icon: "text-brand",
    link: "text-brand",
  },
  dark: {
    name: "text-white",
    detail: "text-white/70",
    note: "text-white/80",
    summary: "text-white/85",
    about: "text-white/75",
    icon: "text-white/80",
    link: "text-white",
  },
};

const SUMMARY =
  "inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-sm text-xs font-medium underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-7 [&::-webkit-details-marker]:hidden";

function ConfirmationLine({ confirmation, tone }: { confirmation: PublicConfirmation; tone: Tone }) {
  const colors = TONE[tone];
  const { confirmer } = confirmation;
  return (
    <div className="flex min-w-0 items-start gap-2">
      <InitialsAvatar
        initials={initialsFromName(confirmer.name)}
        hue={hueFromId(confirmer.id)}
        size={22}
        src={confirmer.avatarPath}
        className="mt-px ring-1"
      />
      <div className="min-w-0 flex-1">
        <p className={cn("flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[13px] font-medium leading-5", colors.name)}>
          <UserCheck className={cn("size-3.5 shrink-0", colors.icon)} aria-hidden />
          <span className="min-w-0 break-words">
            Confirmed by{" "}
            <Link href={confirmer.href} className={cn("underline-offset-2 hover:underline", colors.link)}>
              {confirmer.name}
            </Link>
          </span>
          <DemoBadge id={confirmer.id} />
        </p>
        <p className={cn("text-xs leading-5 break-words", colors.detail)}>{confirmationDetail(confirmation)}</p>
        {confirmation.note ? (
          <p className={cn("mt-0.5 text-xs leading-5 break-words", colors.note)}>&ldquo;{confirmation.note}&rdquo;</p>
        ) : null}
        <details className="group">
          <summary className={cn(SUMMARY, colors.summary)}>About this confirmation</summary>
          <ul className={cn("mb-1 space-y-1 text-xs leading-5", colors.about)}>
            {aboutConfirmationLines(confirmation).map((line) => (
              <li key={line}>{line}</li>
            ))}
            <li>
              <Link href="/trust#records" className={cn("font-medium underline underline-offset-2", colors.link)}>
                How records are labelled
              </Link>
            </li>
          </ul>
        </details>
      </div>
    </div>
  );
}

export function ConfirmationLines({
  confirmations,
  tone = "light",
  className,
}: Readonly<{
  confirmations: readonly PublicConfirmation[] | null | undefined;
  tone?: Tone;
  className?: string;
}>) {
  if (!confirmations || confirmations.length === 0) return null;
  const first = confirmations.slice(0, VISIBLE);
  const rest = confirmations.slice(VISIBLE);
  return (
    <div className={cn("mt-2 min-w-0 space-y-2", className)}>
      <ul className="space-y-2" aria-label="Confirmations">
        {first.map((confirmation) => (
          <li key={confirmation.id}>
            <ConfirmationLine confirmation={confirmation} tone={tone} />
          </li>
        ))}
      </ul>
      {rest.length > 0 ? (
        <details>
          <summary className={cn(SUMMARY, TONE[tone].summary)}>
            +{rest.length} more {rest.length === 1 ? "confirmation" : "confirmations"}
          </summary>
          <ul className="mt-1 space-y-2">
            {rest.map((confirmation) => (
              <li key={confirmation.id}>
                <ConfirmationLine confirmation={confirmation} tone={tone} />
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}

/** One quiet chip for tight places (a photo tile): who confirmed, or how many people did. */
export function ConfirmationChip({
  confirmations,
  className,
}: Readonly<{ confirmations: readonly PublicConfirmation[] | null | undefined; className?: string }>) {
  if (!confirmations || confirmations.length === 0) return null;
  const label =
    confirmations.length === 1 ? confirmationHeadline(confirmations[0].confirmer.name) : `Confirmed by ${confirmations.length} people`;
  return (
    <span
      className={cn(
        "inline-flex max-w-full min-w-0 items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[11px] leading-4 font-medium text-brand ring-1 ring-brand/15 ring-inset",
        className,
      )}
    >
      <UserCheck className="size-3 shrink-0" aria-hidden />
      <span className="truncate">{label}</span>
    </span>
  );
}
