import { MessageCircle, Phone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EnquiryCloseButton } from "@/features/enquiries/enquiry-close-button";
import {
  askTitle,
  enquiryFacts,
  enquiryProgress,
  enquiryReach,
  enquiryReachNote,
  enquiryStatusLabel,
  STATUS_BADGE,
} from "@/features/enquiries/enquiry-format";
import type { EnquiryListRow } from "@/lib/data/enquiries";
import { cn } from "@/lib/utils";

/** Call or WhatsApp for the recipient of an open request, when the person chose one. No hooks: usable anywhere. */
export function EnquiryReachAction({ row, className }: Readonly<{ row: EnquiryListRow; className?: string }>) {
  const reach = enquiryReach(row);
  if (!reach) return null;
  return (
    <Button asChild size="touch" className={cn("gap-1.5", className)}>
      {reach.kind === "call" ? (
        <a href={reach.href}>
          <Phone aria-hidden />
          {reach.label}
        </a>
      ) : (
        <a href={reach.href} target="_blank" rel="noopener noreferrer">
          <MessageCircle aria-hidden />
          {reach.label}
          <span className="sr-only"> (opens WhatsApp)</span>
        </a>
      )}
    </Button>
  );
}

/**
 * The request behind a conversation, above its messages: what was asked, the
 * facts, how to reach the person, where it stands, and Close. Compact, so the
 * conversation stays in view on a phone. No hooks: usable from server and
 * client components.
 */
export function EnquiryThreadCard({
  enquiry,
  className,
  compactOnPhone = false,
}: Readonly<{
  enquiry: EnquiryListRow;
  className?: string;
  /** Below lg, leave out the status and the request: the caller already shows both in the row that opens this card. */
  compactOnPhone?: boolean;
}>) {
  // A no-break space before each "·", so a wrapped line ends with the dot and never starts with one.
  const details = [...enquiryFacts(enquiry), enquiryReachNote(enquiry)].filter(Boolean).join("\u00a0· ");
  return (
    <section
      aria-label="Request details"
      className={cn("rounded-xl border border-border bg-[color-mix(in_srgb,var(--brand)_3%,white)] px-3.5 py-3", className)}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Badge variant={STATUS_BADGE[enquiry.status]} className={cn(compactOnPhone && "max-lg:hidden")}>
          {enquiryStatusLabel(enquiry)}
        </Badge>
        <p className="min-w-0 text-xs text-muted-foreground">
          <span className="font-medium text-text-secondary">{askTitle(enquiry)}</span>
          {"\u00a0· "}
          {enquiryProgress(enquiry)}
        </p>
      </div>
      <p className={cn("mt-1.5 text-sm font-semibold break-words text-foreground", compactOnPhone && "max-lg:hidden")}>
        {enquiry.need}
      </p>
      {details ? <p className="mt-0.5 text-xs leading-5 break-words text-muted-foreground">{details}</p> : null}
      {enquiry.status === "closed" ? null : (
        <div className="mt-2.5 flex flex-wrap gap-2">
          <EnquiryReachAction row={enquiry} />
          <EnquiryCloseButton enquiryId={enquiry.id} otherName={enquiry.party.name} />
        </div>
      )}
      {/* Always here: a thread loads only its newest messages, so the request's first message, which says this too, can be out of view. */}
      <p className="mt-2 text-[11px] leading-4 text-muted-foreground">Not a quote or a booking.</p>
    </section>
  );
}
