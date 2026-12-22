import { PenLine } from "lucide-react";
import { PASSPORT_CREDENTIAL_EXPIRY_ALERTS_KEY } from "@/features/passport/credential-expiry-alerts";
import { PassportIdentityCard } from "@/features/passport/passport-identity-card";
import { EditorLink } from "@/features/passport/passport-me-client";
import type { PassportMeData } from "@/features/passport/passport-me-data";
import { PassportSectionRail, PassportSectionTiles } from "@/features/passport/passport-me-nav";
import { PassportMeSectionPage, type PassportEntrySlots } from "@/features/passport/passport-me-sections";
import {
  needsYouItems,
  passportStrengthFor,
  progressUnavailable,
  sectionCounts,
} from "@/features/passport/passport-me-model";
import { PassportNeedsYou } from "@/features/passport/passport-needs-you";
import { PASSPORT_VERIFICATION_TRACKER_KEY } from "@/features/passport/verification-tracker";
import { passportEditHref } from "@/lib/domain/passport-links";
import { passportSectionSummaries, type PassportMeSection } from "@/lib/domain/passport-ui-helpers";
import { publicHandleLabel } from "@/lib/domain/public-handle";
import { flagsFromEvidence, headerFlags } from "@/lib/domain/verification";
import { isFeatureEnabled } from "@/lib/features/flags";
import type { PublicProfile } from "@/lib/types/identity";

/*
 * The member's own passport ("Me"), behind passport-me-layout. Identity and the passport card
 * come first, then one "Needs you" tray, then the sections as tiles (phones) or a rail (lg).
 * A section opens as its own page with a way back. One progress reading, from
 * calculatePassportStrength, is shown here and is the one /insights and the profile can mount.
 */

function AboutCard({ profile }: Readonly<{ profile: PublicProfile }>) {
  const facts = [
    profile.specialisation ? { label: "Specialisation", value: profile.specialisation } : null,
    profile.languages.length > 0 ? { label: "Languages", value: profile.languages.join(", ") } : null,
  ].filter((fact): fact is { label: string; value: string } => fact !== null);
  return (
    <section aria-labelledby="passport-about-heading" className="rounded-xl border border-border bg-white p-3.5 shadow-[var(--shadow-xs)] sm:p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="passport-about-heading" className="type-card">
          About
        </h2>
        <EditorLink
          href={passportEditHref("about")}
          aria-label="Edit your summary"
          className="-mr-1.5 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-text-secondary transition-colors hover:bg-[color-mix(in_srgb,var(--foreground)_5%,transparent)] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9"
        >
          <PenLine className="size-3.5" aria-hidden />
          Edit
        </EditorLink>
      </div>
      {profile.about ? (
        <p className="mt-1 line-clamp-5 text-sm leading-6 whitespace-pre-line text-text-secondary">{profile.about}</p>
      ) : (
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          No summary yet. Two or three lines on the work you do is enough.
        </p>
      )}
      {facts.length > 0 ? (
        <dl className="mt-3 space-y-1.5 border-t border-border pt-3 text-sm">
          {facts.map((fact) => (
            <div key={fact.label} className="flex gap-3">
              <dt className="w-28 shrink-0 text-muted-foreground">{fact.label}</dt>
              <dd className="min-w-0 break-words text-foreground">{fact.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </section>
  );
}

export async function PassportMe({
  profile,
  section,
  data,
  slots,
}: Readonly<{
  profile: PublicProfile;
  section: "identity" | PassportMeSection;
  data: PassportMeData;
  /** Mount points for other features (work confirmations), passed to the section pages. */
  slots?: PassportEntrySlots;
}>) {
  const now = new Date();
  const [expiryOn, trackerOn] = await Promise.all([
    isFeatureEnabled(PASSPORT_CREDENTIAL_EXPIRY_ALERTS_KEY),
    isFeatureEnabled(PASSPORT_VERIFICATION_TRACKER_KEY),
  ]);
  const summaries = passportSectionSummaries(sectionCounts(profile, data, now, { expiryAlerts: expiryOn }));
  const publicPath = `/passport/${profile.handle}`;

  return (
    <div className="mx-auto w-full max-w-[1080px] lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-8">
      <aside className="hidden lg:block">
        <PassportSectionRail
          summaries={summaries}
          current={section}
          profile={{ id: profile.id, fullName: profile.fullName, avatarPath: profile.avatarPath }}
          publicPath={publicPath}
        />
      </aside>
      <div className="min-w-0">
        {section === "identity" ? (
          <div className="space-y-4 sm:space-y-5">
            <PassportIdentityCard
              profile={profile}
              flags={headerFlags(
                flagsFromEvidence({
                  profile,
                  skills: data.skills.data,
                  certifications: data.certifications.data,
                  projects: data.projects.data,
                }),
              )}
              strength={passportStrengthFor(profile, data)}
              progressUnavailable={progressUnavailable(data)}
              publicPath={publicPath}
              handleLabel={publicHandleLabel(profile.handle)}
            />
            <PassportNeedsYou items={needsYouItems(data, now, { expiryAlerts: expiryOn })} requestsFailed={data.requests.failed} />
            <PassportSectionTiles summaries={summaries} className="lg:hidden" />
            <AboutCard profile={profile} />
          </div>
        ) : (
          <PassportMeSectionPage
            section={section}
            profile={profile}
            data={data}
            now={now}
            expiryOn={expiryOn}
            trackerOn={trackerOn}
            slots={slots}
          />
        )}
      </div>
    </div>
  );
}
