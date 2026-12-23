"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Copy, ExternalLink, Globe, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { VendorContactForm } from "@/features/company/vendor-contact-form";
import type { EnquiryButtonData } from "@/features/enquiries/enquiry-button-data";
import { EnquiryCta } from "@/features/enquiries/enquiry-cta";
import { ReplyTimeLine } from "@/features/enquiries/reply-time-line";
import { publicWebsiteHref, publicWebsiteLabel } from "@/features/company/public-website";
import {
  COMPANY_EDIT_ANCHORS,
  mailtoHref,
  mapsSearchHref,
  telHref,
  whatsappHref,
} from "@/lib/domain/company-ui-profile";
import type { Organisation } from "@/lib/types/identity";
import { cn } from "@/lib/utils";

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="size-11 shrink-0 sm:size-9"
      aria-label={copied ? `${label} copied` : `Copy ${label}`}
      onClick={async () => {
        const ok = await navigator.clipboard
          ?.writeText(value)
          .then(() => true)
          .catch(() => false);
        if (ok) {
          setCopied(true);
          toast.success(`${label.charAt(0).toUpperCase()}${label.slice(1)} copied`);
        } else {
          toast.error("Copy is blocked in this browser. Select the text instead.");
        }
      }}
    >
      {copied ? <Check className="text-verify" aria-hidden /> : <Copy aria-hidden />}
    </Button>
  );
}

const rowLink =
  "inline-flex min-h-11 min-w-0 items-center gap-2 rounded-md font-medium text-foreground underline-offset-4 hover:text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9";

/**
 * Feature "company-contact-card": public contact details with one-tap actions
 * (call, email, WhatsApp, copy, Google Maps search, website) built only from the
 * fields the organisation published. Missing fields are omitted, never guessed.
 */
export function CompanyContactCard({
  org,
  signedIn,
  canEdit = false,
  canEditDetails = canEdit,
  enquiry = null,
}: {
  org: Organisation;
  signedIn: boolean;
  /** Organisation staff (owner, admin or recruiter): no "message" button to themselves. */
  canEdit?: boolean;
  /** Owner/admin only: may open the edit form. Defaults to `canEdit`. */
  canEditDetails?: boolean;
  /** The request button's data and reply time. Without it, the earlier contact dialog. */
  enquiry?: EnquiryButtonData | null;
}) {
  const officeArea = org.officeLocality?.trim() || null;
  // A workplace area saved the same as the area would print twice.
  const office = officeArea && officeArea.toLowerCase() !== org.locality?.trim().toLowerCase() ? officeArea : null;
  const place = [org.locality, org.city, org.state].filter(Boolean).join(", ");
  const addressLine = [office, place].filter(Boolean).join(" · ");
  const maps = mapsSearchHref([org.name, office, org.locality, org.city, org.state]);
  const tel = telHref(org.publicPhone);
  const whatsapp = whatsappHref(
    org.publicPhone,
    org.country,
    `Hello ${org.name}, I found you on IDENTITI.`,
  );
  const mail = mailtoHref(org.publicEmail, `Enquiry via IDENTITI: ${org.name}`);
  // http(s) only, and never a placeholder host such as example.invalid.
  const site = publicWebsiteHref(org.website);
  const siteLabel = publicWebsiteLabel(org.website);
  const headingId = `org-contact-${org.id}`;
  const hasDirect = Boolean(tel || mail);
  const isStaff = canEdit || org.isOwner;

  return (
    <section
      className="rounded-2xl border border-border bg-white/95 p-3.5 shadow-[var(--shadow-xs)] sm:p-4"
      aria-labelledby={headingId}
    >
      <h2 id={headingId} className="type-card">
        Contact
      </h2>

      <ul className="mt-2 divide-y divide-border text-sm">
        {addressLine ? (
          <li className="flex items-start gap-2.5 py-2.5 first:pt-1">
            <MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="break-words text-text-secondary">{addressLine}</p>
              {maps ? (
                <a
                  href={maps}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-0.5 inline-flex min-h-11 items-center gap-1 text-xs font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0"
                >
                  Search on Google Maps
                  <ExternalLink className="size-3" aria-hidden />
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              ) : null}
            </div>
          </li>
        ) : null}

        {tel && org.publicPhone ? (
          <li className="flex items-center gap-1.5 py-1.5">
            <a href={tel} className={cn(rowLink, "flex-1")}>
              <Phone className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="truncate tabular-nums">{org.publicPhone}</span>
              <span className="sr-only">(call)</span>
            </a>
            <CopyButton value={org.publicPhone} label="phone number" />
          </li>
        ) : null}

        {mail && org.publicEmail ? (
          <li className="flex items-center gap-1.5 py-1.5">
            <a href={mail} className={cn(rowLink, "flex-1")}>
              <Mail className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="truncate">{org.publicEmail}</span>
              <span className="sr-only">(email)</span>
            </a>
            <CopyButton value={org.publicEmail} label="email address" />
          </li>
        ) : null}

        {site && siteLabel ? (
          <li className="py-1.5">
            <a href={site} target="_blank" rel="noopener noreferrer" className={rowLink}>
              <Globe className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="truncate text-brand">{siteLabel}</span>
              <ExternalLink className="size-3 shrink-0 text-muted-foreground" aria-hidden />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </li>
        ) : null}
      </ul>

      {org.serviceAreas.length > 0 ? (
        <div className="mt-2.5 border-t border-border pt-2.5">
          <p className="type-micro">Serves</p>
          <ul className="mt-1.5 flex flex-wrap gap-1.5" aria-label="Service areas">
            {org.serviceAreas.slice(0, 10).map((area) => (
              <li key={area} className="rounded-full border border-border bg-white px-2 py-0.5 text-xs text-text-secondary">
                {area}
              </li>
            ))}
            {org.serviceAreas.length > 10 ? (
              <li className="px-1 py-0.5 text-xs text-muted-foreground">+{org.serviceAreas.length - 10} more</li>
            ) : null}
          </ul>
        </div>
      ) : null}

      {!hasDirect && !addressLine && !site ? (
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          {isStaff
            ? "No public phone, email or address on file yet. Visitors can still message this organisation on IDENTITI."
            : "No public phone, email or address on file. Send a message below; replies arrive in your inbox."}
        </p>
      ) : null}

      {canEditDetails && !hasDirect ? (
        <Link
          href={`/companies/${org.slug}/edit#${COMPANY_EDIT_ANCHORS.details}`}
          className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0"
        >
          Add a public phone or email
        </Link>
      ) : null}

      <div className="mt-3 grid gap-2">
        {whatsapp ? (
          <Button variant="outline" asChild className="h-11 w-full sm:h-9">
            <a href={whatsapp} target="_blank" rel="noopener noreferrer">
              <MessageCircle aria-hidden />
              WhatsApp
              <span className="sr-only">(opens WhatsApp in a new tab)</span>
            </a>
          </Button>
        ) : null}
        {!isStaff && enquiry ? (
          <EnquiryCta
            target={{ kind: "organisation", id: org.id, name: org.name }}
            viewerId={enquiry.viewerId}
            path={enquiry.path}
            state={enquiry.state}
            label="Ask a question"
            defaultAsk="details"
            variant="outline"
            fullWidth
            placeSuggestions={org.serviceAreas}
            legacy={{ label: "Message on IDENTITI", intent: "contact", variant: "outline", fullWidth: true, className: "h-11 sm:h-9" }}
          />
        ) : !isStaff ? (
          <VendorContactForm
            organisationId={org.id}
            organisationName={org.name}
            signedIn={signedIn}
            signInHref={`/auth/sign-in?next=${encodeURIComponent(`/companies/${org.slug}`)}`}
            label="Message on IDENTITI"
            intent="contact"
            variant="outline"
            fullWidth
            className="h-11 sm:h-9"
          />
        ) : null}
      </div>
      <ReplyTimeLine line={enquiry?.replyTime} className="mt-2.5" />
    </section>
  );
}
