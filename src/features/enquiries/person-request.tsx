import type { ReactNode } from "react";
import { enquiryButtonData } from "@/features/enquiries/enquiry-button-data";
import { EnquiryCta } from "@/features/enquiries/enquiry-cta";
import type { GlanceRow } from "@/features/profile/passport-summary-model";
import type { EnquiryPageContext } from "@/lib/data/enquiries";
import { isOpenToWork } from "@/lib/domain/availability";
import type { ProfileService, PublicProfile } from "@/lib/types/identity";

/**
 * "Request a callback" and the reply time for a professional or gig-worker
 * page, as the props ProfessionalView and GigWorkerView take. Server-side:
 * the button is plain data plus a client component, never a function.
 *
 * The button shows only with both switches on (company-enquiries and
 * posting-pro-callback), to visitors (never the person themself), never
 * between blocked people, and only for someone open to work or offering
 * services. The reply row shows only with an honest figure.
 */
export function personRequestProps(input: Readonly<{
  context: EnquiryPageContext;
  profile: PublicProfile;
  services: readonly ProfileService[];
  viewerId: string | null;
  /** The page's own path, for sign-in. */
  path: string;
  isOwner: boolean;
  /** The viewer blocked this person (the page's own read). */
  blocked: boolean;
}>): { contactAction?: ReactNode; glanceRows?: readonly GlanceRow[] } {
  const { context, profile } = input;
  const glanceRows = context.replyWithin ? [{ label: "Replies", value: `Usually ${context.replyWithin}` }] : undefined;
  const offersWork = isOpenToWork(profile.availabilityStatus) || input.services.length > 0;
  if (input.isOwner || input.blocked || context.blocked || !offersWork) return { glanceRows };
  // Null while requests are off for people's pages (switches off or table missing).
  const data = enquiryButtonData(context, { viewerId: input.viewerId, path: input.path });
  if (!data) return { glanceRows };
  return {
    glanceRows,
    contactAction: (
      <EnquiryCta
        target={{ kind: "profile", id: profile.id, name: profile.fullName }}
        viewerId={data.viewerId}
        path={data.path}
        state={data.state}
        label="Request a callback"
        primary
        variant="outline"
        className="w-full sm:w-auto"
        needSuggestions={input.services.map((service) => service.name)}
        placeSuggestions={profile.city ? [profile.city] : undefined}
      />
    ),
  };
}
