import type { ReactNode } from "react";
import Link from "next/link";
import { MessageCircle, PenLine, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConnectionButton } from "@/components/identity/network-buttons";
import { ProfileShareButton } from "@/features/profile/profile-share";
import { PersonPassportMore } from "@/features/profile/person-passport-more";
import { personMessageHref, personPublicHref } from "@/lib/domain/identiti-routes";
import type { PublicProfile } from "@/lib/types/identity";
import { cn } from "@/lib/utils";

/*
 * Actions for a person passport (switch "profile-passport-summary").
 * - Visitors: "Message {first name}" first, then Connect, "Share passport" and, signed in,
 *   a More menu. Signed out, Message and Connect go to sign-in and come back here, the same
 *   return as before (personMessageHref).
 * - Owner: Edit passport and Share passport.
 * The career or skill passport link lives in the share sheet and the page's aside card.
 * A server component: the client controls below get plain data only.
 */

/** 44px on phones, the compact row height from sm up; full width inside the phone grid. */
const ROW = "h-11 w-full min-w-0 sm:h-9 sm:w-auto";

/** The share trigger is a small outline button by default; here it matches the row. */
const SHARE = "h-11 w-full min-w-0 gap-1.5 px-3 text-sm sm:h-9 sm:w-auto sm:px-3.5";

/** Three buttons share a phone row with More, so the phone label is the short one. */
const SHARE_LABEL_WITH_MORE = (
  <>
    <span className="sm:hidden">Share</span>
    <span className="hidden sm:inline">Share passport</span>
  </>
);

export function PersonPassportActions({
  profile,
  firstName,
  signedIn,
  isOwner,
  connectionState = "connect",
  following = false,
  saved = false,
  blocked = false,
  muted = false,
  organisationName = null,
  passportLabel,
  contactAction,
}: Readonly<{
  profile: PublicProfile;
  firstName: string | null;
  signedIn: boolean;
  isOwner: boolean;
  connectionState?: "connect" | "pending" | "incoming" | "connected";
  following?: boolean;
  saved?: boolean;
  blocked?: boolean;
  muted?: boolean;
  organisationName?: string | null;
  /** "Open career passport" or "Open skill passport", offered in the share sheet. */
  passportLabel: string;
  /**
   * Another way to get in touch (for example an enquiry button), placed right after Message:
   * full width on phones, in the row from sm up. Give it the row height (Button size "touch").
   */
  contactAction?: ReactNode;
}>) {
  const publicHref = personPublicHref(profile.handle, profile.occupationMode);
  const shareProps = {
    handle: profile.handle,
    occupationMode: profile.occupationMode,
    name: profile.fullName,
    contact: profile,
    organisationName,
    owner: isOwner,
    // Print and PDF sit in the share sheet, so the phone grid stays even.
    includePrint: true,
    passportLink: { href: `/passport/${profile.handle}`, label: passportLabel },
  };

  if (isOwner) {
    return (
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
        <Button asChild size="touch" className={ROW}>
          <Link href="/passport">
            <PenLine aria-hidden />
            Edit passport
          </Link>
        </Button>
        <ProfileShareButton {...shareProps} label="Share passport" className={SHARE} />
      </div>
    );
  }

  const more = signedIn ? (
    <PersonPassportMore
      profileId={profile.id}
      name={profile.fullName}
      connectionState={connectionState}
      following={following}
      saved={saved}
      muted={muted}
      blocked={blocked}
      returnTo={publicHref}
    />
  ) : null;

  if (blocked) {
    // Blocked by this viewer: no Message or Connect until they unblock from More.
    return (
      <div className="space-y-2.5">
        <p className="text-sm leading-6 text-text-secondary">
          You blocked {profile.fullName}. Unblock them from More to message or connect again.
        </p>
        <div className="flex items-center gap-2">
          <ProfileShareButton {...shareProps} label="Share passport" className={cn(SHARE, "flex-1 sm:flex-none")} />
          {more}
        </div>
      </div>
    );
  }

  const signInHint = signedIn ? null : <span className="sr-only"> (you will be asked to sign in first)</span>;
  return (
    <div className="space-y-2">
      <div
        className={cn(
          // Dense: with the share sheet off, Print follows Share as a two-column button and
          // More fills the gap beside Share instead of leaving a hole. Top-aligned from sm:
          // every control is h-9, so a button with a note under it (a Demo page's disabled
          // request) keeps its top level with the others.
          "grid grid-flow-row-dense gap-2 sm:flex sm:flex-wrap sm:items-start",
          signedIn ? "grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]" : "grid-cols-2",
        )}
      >
        <Button asChild size="touch" className={cn(ROW, "col-span-full")}>
          {/* No prefetch: opening this link starts or finds the conversation. */}
          <Link href={personMessageHref(profile.id, signedIn, publicHref)} prefetch={false}>
            <MessageCircle aria-hidden />
            {firstName ? `Message ${firstName}` : "Message"}
            {signInHint}
          </Link>
        </Button>
        {contactAction ? <div className="col-span-full min-w-0 sm:contents">{contactAction}</div> : null}
        {signedIn ? (
          // Connect beside the primary Message reads as a bordered button.
          <ConnectionButton
            profileId={profile.id}
            initialState={connectionState}
            returnTo={publicHref}
            variant="outline"
            className={ROW}
          />
        ) : (
          <Button asChild variant="outline" size="touch" className={ROW}>
            <Link href={`/auth/sign-in?next=${encodeURIComponent(publicHref)}`} prefetch={false}>
              <UserPlus aria-hidden />
              Connect
              {signInHint}
            </Link>
          </Button>
        )}
        <ProfileShareButton {...shareProps} label={signedIn ? SHARE_LABEL_WITH_MORE : "Share passport"} className={SHARE} />
        {more}
      </div>
      {signedIn ? null : (
        <p className="type-meta">Message and Connect ask you to sign in, then bring you back to this passport.</p>
      )}
    </div>
  );
}
