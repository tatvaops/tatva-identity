import QRCode from "qrcode";
import { InitialsAvatar } from "@/components/identity/visuals";
import { ProfilePrintPortal } from "@/features/profile/profile-print-portal";
import { visibleAbout } from "@/features/identiti/identiti-chrome";
import { isFeatureEnabled } from "@/lib/features/flags";
import { appOrigin, personPublicHref } from "@/lib/domain/identiti-routes";
import { availabilityLabel, isOpenToWork } from "@/lib/domain/availability";
import { DEMO_DESCRIPTION, DEMO_LABEL, isDemoRecordId } from "@/lib/domain/demo";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { professionalTitleLabel } from "@/lib/domain/professional-titles";
import { credentialValidity, formatMonths, formatRoleRange, roleSpan, sortExperiencesForTimeline, spanMonths, totalExperienceMonths } from "@/lib/domain/profile-durations";
import { SKILL_LEVEL_LABEL } from "@/lib/domain/verification";
import { humanList } from "@/features/profile/section-load";
import type { Experience, ProfileCertification, ProfileEducation, ProfileSkill, PublicProfile } from "@/lib/types/identity";

type PrintProject = { id: string; name: string; city?: string | null; type?: string | null; verified?: boolean };

const SKILL_ORDER = ["tatva_verified", "employer_verified", "certification_verified", "community_endorsed", "self_declared"] as const;

function sentenceCase(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function PrintHeading({ children }: { children: string }) {
  return (
    <h3 className="mb-1.5 border-b border-[#d7dbe3] pb-1 text-[8pt] font-semibold uppercase tracking-[0.14em] text-[#4b5563]">{children}</h3>
  );
}

/**
 * Feature: profile-print-one-pager.
 * A print-only A4 summary of the profile as the current viewer is allowed to see it
 * (privacy already applied by the route): identity, real avatar, QR to the live page,
 * work history with computed durations, skills with evidence labels, credentials and education.
 * Pair with <ProfilePrintButton />; Ctrl+P also prints this sheet while it is mounted.
 */
export async function ProfilePrintSheet({
  profile,
  experiences = [],
  skills = [],
  certifications = [],
  education = [],
  projects = [],
  organisationName = null,
  organisationConfirmed = false,
  incompleteSections = [],
  now = new Date(),
}: {
  profile: PublicProfile;
  experiences?: Experience[];
  skills?: ProfileSkill[];
  certifications?: ProfileCertification[];
  education?: ProfileEducation[];
  projects?: PrintProject[];
  organisationName?: string | null;
  /**
   * The named organisation confirmed the person's current role. When false (the default) the
   * organisation is printed on its own line as listed by the profile, apart from the checks,
   * so "Employment verified" is never read as employment at that organisation.
   */
  organisationConfirmed?: boolean;
  /**
   * Human names of sections whose read failed ("work history", "skills"). The sheet then
   * says so at the top and in the footer: a summary missing a section must never read as complete.
   */
  incompleteSections?: readonly string[];
  now?: Date;
}) {
  if (!(await isFeatureEnabled("profile-print-one-pager"))) return null;

  const url = `${appOrigin()}${personPublicHref(profile.handle, profile.occupationMode)}`;
  const qr = await QRCode.toString(url, {
    type: "svg",
    margin: 0,
    width: 96,
    color: { dark: "#111827", light: "#ffffff" },
    errorCorrectionLevel: "M",
  }).catch(() => null);
  const role = profile.specialisation ?? professionalTitleLabel(profile.professionalTitle);
  const place = [profile.locality, profile.city, profile.state].filter(Boolean).join(", ");
  const totalMonths = totalExperienceMonths(experiences, now);
  // Computed tenure and the self-declared figure are different claims: never label one as the other.
  const computedTenure = formatMonths(totalMonths);
  const tenure = computedTenure
    ? `${computedTenure} in listed roles`
    : profile.yearsExperience
      ? `${profile.yearsExperience} ${profile.yearsExperience === 1 ? "yr" : "yrs"} experience (self declared)`
      : null;
  const about = visibleAbout(profile.about);
  const availability = isOpenToWork(profile.availabilityStatus) ? availabilityLabel(profile.availabilityStatus) : null;
  const checks = [
    profile.identityVerified ? "Identity verified" : null,
    profile.employmentVerified ? "Employment verified" : null,
    profile.tradeVerified ? "Trade verified" : null,
  ].filter(Boolean);
  const roles = sortExperiencesForTimeline(experiences, now).slice(0, 6);
  const skillsByLevel = SKILL_ORDER.map((level) => ({
    level,
    names: skills.filter((skill) => skill.verificationLevel === level).map((skill) => skill.skillName),
  })).filter((group) => group.names.length > 0);
  const incomplete = incompleteSections.length > 0;
  // The page's Demo badge and banner are not printed (only this sheet is), and the PDF can be
  // forwarded anywhere, so a demonstration profile says what it is on the sheet itself.
  const demo = isDemoRecordId(profile.id);
  // India time, like the rest of the product: the server's own clock is UTC.
  const generated = now.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

  return (
    <ProfilePrintPortal>
      <article
        data-print-demo={demo ? "" : undefined}
        className="mx-auto max-w-[182mm] bg-white font-sans text-[9.5pt] leading-[1.45] text-[#111827] [print-color-adjust:exact] [-webkit-print-color-adjust:exact]"
      >
        {demo ? (
          <p className="mb-3 break-inside-avoid border border-[#b45309] bg-[#fffbeb] px-3 py-2 text-[8.5pt] font-medium leading-snug text-[#7c2d12]">
            {DEMO_DESCRIPTION}
          </p>
        ) : null}
        {incomplete ? (
          <p
            data-print-incomplete
            className="mb-3 break-inside-avoid border border-[#b45309] bg-[#fffbeb] px-3 py-2 text-[8.5pt] leading-snug text-[#7c2d12]"
          >
            <span className="font-semibold">Incomplete summary.</span> {sentenceCase(humanList(incompleteSections))} could not be
            loaded when this was generated, so {incompleteSections.length === 1 ? "that section is" : "those sections are"} missing
            from this page, not empty. Open the live profile for the full record.
          </p>
        ) : null}
        <header className="flex items-start gap-4 border-b-2 border-[#111827] pb-3">
          <InitialsAvatar
            initials={initialsFromName(profile.fullName)}
            hue={hueFromId(profile.id)}
            size={64}
            src={profile.avatarPath}
            className="ring-0"
          />
          <div className="min-w-0 flex-1">
            <h2 className="type-display text-[20pt] leading-tight">
              {profile.fullName}
              {demo ? (
                <span className="ml-2 inline-block border border-[#b45309] bg-[#fffbeb] px-1.5 align-middle font-sans text-[8pt] font-semibold uppercase leading-[1.5] tracking-[0.08em] text-[#92400e]">
                  {DEMO_LABEL}
                </span>
              ) : null}
            </h2>
            {profile.headline ? <p className="mt-0.5 text-[10.5pt] text-[#374151]">{profile.headline}</p> : null}
            <p className="mt-1 text-[8.5pt] text-[#4b5563]">
              {[role, place || null, tenure, organisationConfirmed ? organisationName : null, availability].filter(Boolean).join("  ·  ")}
            </p>
            {checks.length > 0 ? <p className="mt-1 text-[8.5pt] font-semibold text-[#0f7a56]">{checks.join("  ·  ")}</p> : null}
            {organisationName && !organisationConfirmed ? (
              <p className="mt-1 text-[8.5pt] text-[#4b5563]">
                Listed organisation: {organisationName} (listed by the profile
                {profile.employmentVerified ? "; the employment check does not name an organisation" : ", not confirmed by the organisation"})
              </p>
            ) : null}
          </div>
          {qr ? (
            <figure className="w-[26mm] shrink-0 text-center">
              <div className="size-[24mm] [&_svg]:h-full [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qr.replace("<svg", '<svg aria-hidden="true"') }} />
              <figcaption className="mt-1 text-[6.5pt] leading-tight text-[#4b5563]">
                {demo ? "Scan for the demonstration profile" : "Scan for the live profile"}
              </figcaption>
            </figure>
          ) : null}
        </header>

        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_58mm] gap-6">
          <div className="min-w-0 space-y-4">
            {about ? (
              <section>
                <PrintHeading>Summary</PrintHeading>
                <p className="line-clamp-8 whitespace-pre-line text-[#374151]">{about}</p>
              </section>
            ) : null}

            {roles.length > 0 ? (
              <section>
                <PrintHeading>Work history</PrintHeading>
                <ol className="space-y-2.5">
                  {roles.map((item) => {
                    const range = formatRoleRange(item, now);
                    const duration = formatMonths(spanMonths(roleSpan(item, now)));
                    return (
                      <li key={item.id} className="break-inside-avoid">
                        <div className="flex items-baseline justify-between gap-3">
                          <p className="font-semibold">{item.title}</p>
                          <p className="shrink-0 text-[8pt] tabular-nums text-[#4b5563]">
                            {[range, duration].filter(Boolean).join("  ·  ")}
                          </p>
                        </div>
                        <p className="text-[8.5pt] text-[#4b5563]">
                          {[item.organisationNameText, item.locationLabel].filter(Boolean).join(", ")}
                          {"  ·  "}
                          {item.source === "organisation_verified" ? "Employer confirmed" : "Self declared"}
                        </p>
                        {item.responsibilities.length > 0 ? (
                          <ul className="mt-0.5 list-disc pl-4 text-[8.5pt] text-[#374151]">
                            {item.responsibilities.slice(0, 3).map((duty, index) => (
                              <li key={`${item.id}-${index}`}>{duty}</li>
                            ))}
                          </ul>
                        ) : null}
                      </li>
                    );
                  })}
                </ol>
                {experiences.length > roles.length ? (
                  <p className="mt-1.5 text-[8pt] text-[#4b5563]">{experiences.length - roles.length} earlier roles on the live profile.</p>
                ) : null}
              </section>
            ) : null}

            {projects.length > 0 ? (
              <section>
                <PrintHeading>Projects</PrintHeading>
                <ul className="space-y-1">
                  {projects.slice(0, 6).map((project) => (
                    <li key={project.id} className="break-inside-avoid">
                      <span className="font-semibold">{project.name}</span>
                      <span className="text-[8.5pt] text-[#4b5563]">
                        {[project.type, project.city].filter(Boolean).length > 0 ? `  ·  ${[project.type, project.city].filter(Boolean).join(", ")}` : ""}
                        {project.verified ? "  ·  Verified project" : ""}
                        {!demo && isDemoRecordId(project.id) ? `  ·  ${DEMO_LABEL}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>

          <aside className="min-w-0 space-y-4">
            {skillsByLevel.length > 0 ? (
              <section>
                <PrintHeading>Skills</PrintHeading>
                <dl className="space-y-1.5">
                  {skillsByLevel.map((group) => (
                    <div key={group.level}>
                      <dt className="text-[7.5pt] font-semibold uppercase tracking-[0.08em] text-[#4b5563]">{SKILL_LEVEL_LABEL[group.level]}</dt>
                      <dd className="text-[8.5pt]">{group.names.join(", ")}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ) : null}

            {certifications.length > 0 ? (
              <section>
                <PrintHeading>Credentials</PrintHeading>
                <ul className="space-y-1">
                  {certifications.slice(0, 8).map((item) => {
                    const validity = credentialValidity(item.expiryDate, now);
                    return (
                      <li key={item.id} className="text-[8.5pt]">
                        <span className="font-semibold">{item.name}</span>
                        {item.issuer ? <span className="text-[#4b5563]">, {item.issuer}</span> : null}
                        {validity ? <span className="text-[#4b5563]"> ({validity.label})</span> : null}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : null}

            {education.length > 0 ? (
              <section>
                <PrintHeading>Education</PrintHeading>
                <ul className="space-y-1">
                  {education.slice(0, 5).map((item) => (
                    <li key={item.id} className="text-[8.5pt]">
                      <span className="font-semibold">{item.institution}</span>
                      {item.qualification || item.course ? (
                        <span className="block text-[#4b5563]">{[item.qualification, item.course].filter(Boolean).join(", ")}</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {profile.languages.length > 0 ? (
              <section>
                <PrintHeading>Languages</PrintHeading>
                <p className="text-[8.5pt]">{profile.languages.join(", ")}</p>
              </section>
            ) : null}
          </aside>
        </div>

        <footer className="mt-5 border-t border-[#d7dbe3] pt-2 text-[7pt] leading-snug text-[#4b5563]">
          Generated {generated} from IDENTITI{incomplete ? " (incomplete: some sections could not be loaded)" : ""}.{" "}
          {demo ? `${DEMO_DESCRIPTION} ` : null}Each item carries the label of how it was evidenced; self-declared items are the
          person&apos;s own claim. Live profile: <span className="font-medium text-[#111827]">{url}</span>
        </footer>
      </article>
    </ProfilePrintPortal>
  );
}
