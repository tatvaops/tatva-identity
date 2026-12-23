"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, MapPin, MessageSquareText, PhoneCall, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { VendorContactForm } from "@/features/company/vendor-contact-form";
import { EnquirySheet, type EnquirySheetTarget } from "@/features/enquiries/enquiry-sheet";
import type { EnquiryCtaState } from "@/features/enquiries/enquiry-button-data";
import { isDemoRecordId } from "@/lib/domain/demo";
import {
  DEMO_REQUESTS_NOTE,
  ENQUIRE_PARAM,
  ENQUIRIES_FEATURE,
  enquirySignInHref,
  noRecipientMessage,
  PERSON_CALLBACK_FEATURE,
  sentToast,
  type EnquiryAsk,
} from "@/lib/domain/enquiry";
import { cn } from "@/lib/utils";

/** The earlier free-text dialog, shown for organisations when structured requests are switched off. */
export type EnquiryCtaLegacy = Readonly<{
  label: string;
  intent?: "contact" | "request";
  variant?: "default" | "outline" | "secondary";
  className?: string;
  fullWidth?: boolean;
}>;

export type EnquiryCtaProps = Readonly<{
  target: EnquirySheetTarget;
  /** The signed-in member, or null. */
  viewerId: string | null;
  /** This page's path: sign-in comes back here. */
  path: string;
  state?: EnquiryCtaState;
  label?: string;
  defaultAsk?: EnquiryAsk;
  /** Starts "What is it about?", for a button on one service or product. */
  defaultNeed?: string | null;
  /** The page's main request button: signing in from it reopens the sheet. One per page. */
  primary?: boolean;
  variant?: "default" | "outline" | "secondary" | "soft";
  className?: string;
  fullWidth?: boolean;
  /** Show "Demo page: requests are not delivered." under the disabled button (off in tight bars). */
  showNotes?: boolean;
  needSuggestions?: readonly string[];
  placeSuggestions?: readonly string[];
  legacy?: EnquiryCtaLegacy | null;
}>;

const BUTTON = "h-11 sm:h-9";

const ASK_ICON: Record<EnquiryAsk, LucideIcon> = { callback: PhoneCall, site_visit: MapPin, details: MessageSquareText };

/** Removes ?enquire=1 once the sheet has opened, so Back and reloads do not reopen it. */
function dropEnquireParam() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(ENQUIRE_PARAM)) return;
  url.searchParams.delete(ENQUIRE_PARAM);
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
}

/**
 * "Request a callback": opens the request sheet. Signed out it leads to
 * sign-in; with a request already open it reads "Request sent · View";
 * on a demonstration page it is disabled and says why. Owners, staff and
 * blocked pairs get nothing. With the switch off, organisations get the
 * earlier contact dialog and people's pages get nothing.
 */
export function EnquiryCta({
  target,
  viewerId,
  path,
  state,
  label = "Request a callback",
  defaultAsk = "callback",
  defaultNeed = null,
  primary = false,
  variant = "default",
  className,
  fullWidth = false,
  showNotes = true,
  needSuggestions,
  placeSuggestions,
  legacy,
}: EnquiryCtaProps) {
  const router = useRouter();
  const enquiriesOn = useFeature(ENQUIRIES_FEATURE);
  const personOn = useFeature(PERSON_CALLBACK_FEATURE);
  // null until first opened; then kept mounted (true open, false closed) so a closed sheet keeps what was typed.
  const [sheet, setSheet] = useState<boolean | null>(null);
  const noteId = useId();
  const on = enquiriesOn && (target.kind === "organisation" || personOn);
  const demo = isDemoRecordId(target.id);
  const usable = on && Boolean(viewerId) && !demo && !state?.own && !state?.blocked && !state?.noRecipient && !state?.open;

  // Signing in from the primary button comes back with ?enquire=1: open the sheet once.
  useEffect(() => {
    if (!primary || !usable) return;
    if (new URLSearchParams(window.location.search).get(ENQUIRE_PARAM) !== "1") return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- opening once from the sign-in return link, after mount
    setSheet(true);
    dropEnquireParam();
  }, [primary, usable]);

  const width = fullWidth ? "w-full" : undefined;
  const Icon = ASK_ICON[defaultAsk];

  // Switched off: exactly the earlier dialog where the page had one (callers decide where), nothing elsewhere.
  if (!on) {
    if (target.kind !== "organisation" || !legacy) return null;
    return (
      <VendorContactForm
        organisationId={target.id}
        organisationName={target.name}
        signedIn={Boolean(viewerId)}
        signInHref={enquirySignInHref(path, false)}
        label={legacy.label}
        intent={legacy.intent}
        variant={legacy.variant}
        fullWidth={legacy.fullWidth}
        className={legacy.className}
      />
    );
  }
  if (state?.own || state?.blocked) return null;

  if (demo || state?.noRecipient) {
    const note = demo ? DEMO_REQUESTS_NOTE : noRecipientMessage(target.name);
    // On a Demo page the disabled request reads as a faint outline, not a grey filled main action.
    const button = (
      <Button
        type="button"
        variant={demo ? "outline" : variant}
        disabled
        aria-describedby={noteId}
        className={cn(BUTTON, width, showNotes ? undefined : className)}
      >
        <Icon aria-hidden />
        {label}
      </Button>
    );
    return showNotes ? (
      <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
        {button}
        <p id={noteId} className="text-xs leading-5 text-muted-foreground">
          {note}
        </p>
      </div>
    ) : (
      <>
        {button}
        <span id={noteId} className="sr-only">
          {note}
        </span>
      </>
    );
  }

  if (!viewerId) {
    return (
      <Button variant={variant} className={cn(BUTTON, width, className)} asChild>
        <Link href={enquirySignInHref(path, primary)}>
          <Icon aria-hidden />
          {label}
        </Link>
      </Button>
    );
  }

  if (state?.open) {
    return (
      <Button variant="outline" className={cn(BUTTON, width, className)} asChild>
        <Link href={`/messages?c=${state.open.conversationId}`}>
          <Check aria-hidden className="text-verify" />
          Request sent · View
        </Link>
      </Button>
    );
  }

  return (
    <>
      <Button type="button" variant={variant} className={cn(BUTTON, width, className)} onClick={() => setSheet(true)}>
        <Icon aria-hidden />
        {label}
      </Button>
      {sheet === null ? null : (
        <EnquirySheet
          open={sheet}
          onClose={() => setSheet(false)}
          target={target}
          viewerId={viewerId}
          defaultAsk={defaultAsk}
          defaultNeed={defaultNeed}
          defaultCity={state?.viewerCity ?? null}
          needSuggestions={needSuggestions}
          placeSuggestions={placeSuggestions}
          onSent={(result) => {
            setSheet(false);
            if (result.existing) {
              toast(`You already have an open request with ${target.name}`, { description: "Opening that conversation." });
            } else {
              toast.success(sentToast(target.name), { description: "Replies arrive in Messages." });
            }
            router.push(`/messages?c=${result.conversationId}`);
          }}
        />
      )}
    </>
  );
}
