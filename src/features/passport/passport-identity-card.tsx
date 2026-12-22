import Link from "next/link";
import { Camera, ExternalLink, Lock, MapPin, PenLine, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DemoBadge } from "@/components/identity/demo-badge";
import { AvailabilityBadge, VerificationBadge } from "@/components/identity/verification";
import { CoverBand, InitialsAvatar } from "@/components/identity/visuals";
import { EditorLink, PassportShareSheet } from "@/features/passport/passport-me-client";
import { PassportProgressCard } from "@/features/passport/passport-progress";
import { ProfileSectionEdit } from "@/features/profile/profile-edit";
import { passportEditHref } from "@/lib/domain/passport-links";
import { hueFromId, initialsFromName, type PassportStrength } from "@/lib/domain/passport-strength";
import type { VerificationFlag } from "@/lib/domain/verification";
import type { PublicProfile } from "@/lib/types/identity";

/**
 * The top of the member's own passport: who they are as others see them, the checks on record,
 * the one progress reading with its next step, and how to share it. It renders the "about" edit
 * window (its Edit profile button) and the photo window (opened from the camera buttons).
 */
export function PassportIdentityCard({
  profile,
  flags,
  strength,
  progressUnavailable,
  publicPath,
  handleLabel,
}: Readonly<{
  profile: PublicProfile;
  /** headerFlags(flagsFromEvidence(...)): completed or pending checks only. */
  flags: VerificationFlag[];
  strength: PassportStrength;
  /** A section that counts toward progress could not be read: no percentage is shown. */
  progressUnavailable: boolean;
  publicPath: string;
  /** "@handle" once chosen, else null: a generated signup handle is never printed. */
  handleLabel: string | null;
}>) {
  const place = [profile.city, profile.state].filter(Boolean).join(", ");
  return (
    <section
      aria-labelledby="passport-owner-name"
      className="overflow-hidden rounded-2xl border border-border bg-white shadow-[var(--shadow-card)] motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500"
    >
      <div className="relative">
        <CoverBand tone="office" src={profile.coverPath} className="h-20 sm:h-28" />
        <EditorLink
          href={passportEditHref("photo")}
          className="absolute top-2.5 right-2.5 inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-white/95 px-3 text-xs font-medium text-foreground shadow-sm backdrop-blur-sm transition-colors hover:border-brand/40 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-11"
        >
          <Camera className="size-3.5" aria-hidden />
          {profile.coverPath ? "Change cover" : "Add a cover"}
        </EditorLink>
      </div>
      <div className="px-4 pb-4 sm:px-5 sm:pb-5">
        <div className="-mt-10 flex items-start justify-between gap-3 sm:-mt-11">
          <span className="relative shrink-0">
            <InitialsAvatar
              initials={initialsFromName(profile.fullName)}
              hue={hueFromId(profile.id)}
              size={80}
              src={profile.avatarPath}
              className="shadow-sm ring-4 ring-white"
            />
            <EditorLink
              href={passportEditHref("photo")}
              aria-label={profile.avatarPath ? "Change your photo" : "Add a photo"}
              className="absolute -right-1 -bottom-1 grid size-11 place-items-center rounded-full border border-border bg-white text-foreground shadow-sm transition-colors hover:border-brand/40 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:size-9"
            >
              <Camera className="size-4" aria-hidden />
            </EditorLink>
          </span>
          <ProfileSectionEdit
            kind="about"
            label="Edit profile"
            variant="outline"
            size="touch"
            icon={<PenLine aria-hidden />}
            className="mt-12 gap-1.5 bg-white"
          />
          {/* Windows opened from the camera buttons and "Request a check" (and from ?edit= links). */}
          <ProfileSectionEdit kind="photo" label="Photos" trigger={false} />
          <ProfileSectionEdit kind="verification" label="Request a check" trigger={false} />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <p className="type-micro flex items-center gap-1.5">
            <Lock className="size-3" aria-hidden />
            Your passport
          </p>
          <DemoBadge id={profile.id} />
        </div>
        <h1
          id="passport-owner-name"
          className="mt-1.5 font-display text-[clamp(1.75rem,1.3rem+1.8vw,2.5rem)] leading-[1.05] font-medium tracking-[-0.03em] break-words text-foreground"
        >
          {profile.fullName}
        </h1>
        {profile.headline ? (
          <p className="mt-1.5 text-[15px] leading-6 text-text-secondary sm:text-base">{profile.headline}</p>
        ) : (
          <EditorLink
            href={passportEditHref("about")}
            className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-8"
          >
            Add a headline under your name
          </EditorLink>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
          {place ? (
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <MapPin className="size-3.5 shrink-0" aria-hidden />
              <span className="break-words">{place}</span>
            </span>
          ) : null}
          <AvailabilityBadge status={profile.availabilityStatus} />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {flags.map((flag) => (
            <VerificationBadge key={flag.kind} flag={flag} />
          ))}
          <EditorLink
            href={passportEditHref("verification")}
            className="inline-flex min-h-11 items-center gap-1 rounded-md px-1 text-[13px] font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-7"
          >
            {flags.length === 0 ? (
              <>
                <ShieldCheck className="size-3.5" aria-hidden />
                No checks yet · Request one
              </>
            ) : (
              "Request a check"
            )}
          </EditorLink>
        </div>

        <PassportProgressCard
          strength={strength}
          unavailable={progressUnavailable}
          bare
          className="mt-4 border-t border-border pt-4"
        />

        <div className="mt-4 grid grid-cols-2 gap-2 border-t border-border pt-4">
          <PassportShareSheet path={publicPath} name={profile.fullName} handleLabel={handleLabel} className="w-full" />
          <Button asChild variant="outline" size="touch" className="w-full gap-1.5">
            <Link href={publicPath}>
              <ExternalLink aria-hidden />
              View public
            </Link>
          </Button>
        </div>
        <p className="mt-2.5 text-xs leading-5 text-muted-foreground">
          {handleLabel ? (
            <>
              Public link <span className="font-medium text-foreground">{handleLabel}</span>
            </>
          ) : (
            <>
              No public link chosen yet.{" "}
              <Link
                href="/settings#profile"
                className="inline-flex min-h-11 items-center font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0"
              >
                Choose your link
              </Link>
            </>
          )}
        </p>
      </div>
    </section>
  );
}
