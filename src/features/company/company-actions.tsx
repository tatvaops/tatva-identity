"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { MoreHorizontal } from "lucide-react";
import { FollowButton } from "@/components/identity/network-buttons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { QuoteBoundary } from "@/features/company/quote-boundary";
import { VendorContactForm } from "@/features/company/vendor-contact-form";
import { ReportEntityButton } from "@/components/identity/safety-actions";
import { SaveButton } from "@/components/identity/save-button";
import { useFeature } from "@/components/providers/feature-flags-provider";
import type { EnquiryButtonData } from "@/features/enquiries/enquiry-button-data";
import { EnquiryCta } from "@/features/enquiries/enquiry-cta";
import { isDemoRecordId } from "@/lib/domain/demo";
import { ENQUIRIES_FEATURE } from "@/lib/domain/enquiry";
import { vertexQuoteAvailable } from "@/lib/integrations/vertex";
import { cn } from "@/lib/utils";

const QUOTE_TYPES = new Set([
  "service_provider",
  "vendor",
  "subcontractor",
  "consultancy",
  "manufacturer",
  "staffing_agency",
]);

/**
 * The company page's request button while structured requests are off (the earlier contact
 * dialog). Shared with the live preview, so it shows the label this page shows.
 */
export function legacyRequestLabel(type: string): string {
  return QUOTE_TYPES.has(type) ? "Request this vendor" : "Contact this company";
}

export function CompanyActionBar({
  organisationId,
  organisationName,
  slug,
  createdBy,
  following,
  signedIn,
  type,
  saved = false,
  share = null,
  enquiry = null,
}: {
  organisationId: string;
  organisationName: string;
  slug: string;
  createdBy: string | null;
  following: boolean;
  signedIn: boolean;
  type: string;
  saved?: boolean;
  /** Share control, placed with the other actions so it never sits alone on its own row. */
  share?: ReactNode;
  /** The request button's data (getEnquiryPageContext). Without it, the earlier contact dialog. */
  enquiry?: EnquiryButtonData | null;
}) {
  const showQuote = QUOTE_TYPES.has(type);
  const isOwner = Boolean(createdBy);
  const next = `/companies/${slug}`;
  const messageHref = signedIn ? `/messages?org=${slug}` : `/auth/sign-in?next=${encodeURIComponent(next)}`;
  const legacyLabel = legacyRequestLabel(type);
  const legacyIntent = showQuote ? "request" : "contact";
  // Structured requests on: staff and blocked pairs get no request button, and the quote
  // placeholder (Vertex is not connected) leaves the menu. Off: everything as it was.
  const requestsOn = useFeature(ENQUIRIES_FEATURE) && Boolean(enquiry);
  const primaryShown = !isOwner && !(requestsOn && (enquiry?.state.own || enquiry?.state.blocked));
  const showQuotePlaceholder = vertexQuoteAvailable || !requestsOn;
  // With requests on, Message would only be refused where the request button already says why
  // (a demo page, a blocked pair, nobody receiving), so it leaves the menu there.
  const showMessage = !(
    requestsOn &&
    (isDemoRecordId(organisationId) || enquiry?.state.blocked || enquiry?.state.noRecipient)
  );
  // Fragment: the parent ActionRow lays these out (two-column 44px grid on phones).
  return (
    <>
      {!isOwner && enquiry ? (
        <EnquiryCta
          target={{ kind: "organisation", id: organisationId, name: organisationName }}
          viewerId={enquiry.viewerId}
          path={enquiry.path}
          state={enquiry.state}
          label="Request a callback"
          primary
          className="col-span-2 sm:col-span-1"
          legacy={{ label: legacyLabel, intent: legacyIntent, className: "col-span-2 sm:col-span-1" }}
        />
      ) : !isOwner ? (
        <VendorContactForm
          organisationId={organisationId}
          organisationName={organisationName}
          signedIn={signedIn}
          signInHref={`/auth/sign-in?next=${encodeURIComponent(next)}`}
          label={legacyLabel}
          intent={legacyIntent}
          className="col-span-2 sm:col-span-1"
        />
      ) : null}
      {/* Signing in from here returns to this company, not to the people directory. */}
      <FollowButton organisationId={organisationId} following={following} returnTo={next} />
      {signedIn ? <SaveButton kind="organisation" id={organisationId} saved={saved} /> : null}
      {share}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {/* On the two-column phone grid the last button spans the row when it would sit alone on it. */}
          <Button
            variant="outline"
            size="icon"
            aria-label="More organisation actions"
            className={cn("sm:size-9", primaryShown ? "last:even:col-span-2" : "last:odd:col-span-2")}
          >
            <MoreHorizontal />
            <span className="sm:hidden">More</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuItem asChild>
            <Link href={`/org/${slug}/passport`}>Public business passport</Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href={`/companies/${slug}/followers`}>Followers</Link>
          </DropdownMenuItem>
          {showQuote ? (
            <>
              {showMessage ? (
                <DropdownMenuItem asChild>
                  <Link href={messageHref}>Message</Link>
                </DropdownMenuItem>
              ) : null}
              {showQuotePlaceholder ? (
                <div className="p-1">
                  <QuoteBoundary label="Vertex quote" variant="outline" fullWidth />
                </div>
              ) : null}
            </>
          ) : showQuotePlaceholder ? (
            <div className="p-1">
              <QuoteBoundary label="Enquire" variant="outline" fullWidth />
            </div>
          ) : null}
          {signedIn ? (
            <div className="p-1">
              <ReportEntityButton entityKind="organisation" entityId={organisationId} />
            </div>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
