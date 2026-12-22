import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { getAuthContext, type ListResult } from "@/lib/data/query";
import { LanguageForm } from "@/features/settings/language-form";
import { SettingsWorkspace } from "@/features/settings/settings-workspace";
import { SettingsIdentityHeader } from "@/features/settings/settings-identity-header";
import { SettingsSectionRail, type RailSection } from "@/features/settings/settings-section-rail";
import { WhereYouWork, type WorkplaceView } from "@/features/settings/where-you-work";
import { Feature } from "@/components/feature-gate";
import { PageHeader } from "@/components/ui/section";
import { handleIsGenerated, personPublicHref } from "@/lib/domain/onboarding";
import { isFeatureEnabled } from "@/lib/features/flags";
import {
  listBlockedPeople,
  listMyWorkplaces,
  listStaffOrganisations,
  loadNotificationPrefs,
  type Workplace,
} from "@/lib/data/workspace";
import { crewInvitesAvailable, crewSchemaInstalled } from "@/lib/data/crew";
import { openingAlertsReady } from "@/lib/data/opening-alerts";
import { OPENING_ALERTS_PATH } from "@/lib/domain/opening-alerts";
import { confirmedChipLabel, memberKindLabel, monthYearOfDate, startYearChoices } from "@/lib/domain/crew-invites";
import { isDemoRecordId } from "@/lib/domain/demo";
import { brandPublicHref } from "@/lib/domain/identiti-routes";
import { organisationTypeLabel } from "@/lib/domain/org-config";
import { asOrgRole, canManageMembers, canPostListings, orgRoleLabel } from "@/lib/domain/org-permissions";
import { LOCALE_COOKIE, parseLocale } from "@/lib/i18n";

const PANEL = "scroll-mt-36 rounded-lg border border-border bg-white p-3.5 text-sm sm:p-5 lg:scroll-mt-24";
const LINK_CLASS =
  "inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0";

/** Plain data for one team in "Where you work". */
function workplaceView(
  workplace: Workplace,
  context: { currentOrganisationId: string | null; crewInvites: boolean },
): WorkplaceView {
  const org = workplace.organisation;
  const role = asOrgRole(workplace.orgRole);
  const open = workplace.roles.find((item) => !item.endDate) ?? null;
  return {
    organisationId: org.id,
    name: org.name,
    href: brandPublicHref(org.passportKind, org.slug),
    logoPath: org.logoPath,
    meta: [organisationTypeLabel(org.type), org.city].filter(Boolean).join(" · ") || null,
    accessLabel: role ? orgRoleLabel(role) : "Member",
    kindLabel: workplace.memberKind ? memberKindLabel(workplace.memberKind) : null,
    isPublic: workplace.visibility === "public",
    isCurrent: context.currentOrganisationId === org.id,
    isDemo: isDemoRecordId(org.id),
    teamHref: context.crewInvites && canManageMembers(role) ? `/companies/${org.slug}/team` : null,
    editHref: canPostListings(role) ? `/companies/${org.slug}/edit` : null,
    role: open
      ? {
          title: open.title,
          startLabel: monthYearOfDate(open.startDate),
          confirmedLabel: open.source === "organisation_verified" ? confirmedChipLabel(open.confirmedAt) : null,
        }
      : null,
  };
}

export default async function SettingsPage() {
  const session = await getAuthContext();
  if (!session.userId) redirect("/auth/sign-in?next=/settings");
  if (!session.profile) redirect("/onboarding");
  const profile = session.profile;
  const locale = parseLocale((await cookies()).get(LOCALE_COOKIE)?.value);
  const [blocked, orgs, prefs, rail, whereYouWorkOn, jobAlertsReady] = await Promise.all([
    listBlockedPeople(session.userId),
    listStaffOrganisations(session.userId),
    loadNotificationPrefs(session.userId),
    isFeatureEnabled("settings-section-rail"),
    isFeatureEnabled("settings-where-you-work"),
    // Switch on and the alerts table there (fails closed): otherwise no Job alerts row.
    openingAlertsReady(),
  ]);
  let workplaces: ListResult<Workplace> | null = null;
  let crewInvites = false;
  let rolesEndOnLeave = false;
  if (whereYouWorkOn) {
    [workplaces, crewInvites, rolesEndOnLeave] = await Promise.all([
      listMyWorkplaces(session.userId),
      crewInvitesAvailable(),
      crewSchemaInstalled(),
    ]);
  }
  const workplacesFailed = Boolean(workplaces && (workplaces.meta.error || !workplaces.meta.configured));
  const workplaceViews =
    workplaces && !workplacesFailed
      ? workplaces.data.map((item) => workplaceView(item, { currentOrganisationId: profile.currentOrganisationId, crewInvites }))
      : null;
  const workplaceIds = new Set((workplaces?.data ?? []).map((item) => item.organisation.id));
  // With "Where you work" on, the managed list only adds organisations that are not already a team you're on.
  const managedOrganisations = whereYouWorkOn ? orgs.data.filter((org) => !workplaceIds.has(org.id)) : orgs.data;
  const sections: RailSection[] = [
    { id: "account", label: "Account" },
    { id: "profile", label: "Public handle" },
    { id: "privacy", label: "Privacy" },
    { id: "notifications", label: "Notifications" },
    { id: "security", label: "Security" },
    { id: "organisation", label: "Organisation" },
    { id: "preferences", label: "Language" },
    { id: "never-public", label: "Data & privacy" },
    ...(session.isPlatformAdmin ? [{ id: "operations", label: "Operations" }] : []),
  ];
  const publicHref = handleIsGenerated(profile.handle) ? null : personPublicHref(profile.handle, profile.occupationMode);

  return (
    <div className={rail ? "mx-auto max-w-5xl" : "mx-auto max-w-2xl"}>
      <PageHeader
        eyebrow="IDENTITI"
        title="Settings"
        body="Account, privacy, and notification controls for your passport."
      />
      <div className={rail ? "lg:grid lg:grid-cols-[12.5rem_minmax(0,1fr)] lg:items-start lg:gap-10" : undefined}>
        {rail ? <SettingsSectionRail sections={sections} /> : null}
        <div className="min-w-0 max-w-3xl space-y-4 sm:space-y-5">
          <Feature flag="settings-identity-header">
            <SettingsIdentityHeader
              profile={{
                id: profile.id,
                fullName: profile.fullName,
                handle: profile.handle,
                headline: profile.headline,
                avatarPath: profile.avatarPath,
                coverPath: profile.coverPath,
                occupationMode: profile.occupationMode,
              }}
            />
          </Feature>
          <SettingsWorkspace
            profile={profile}
            notificationPrefs={prefs}
            blocked={blocked.data}
            organisations={managedOrganisations}
            organisationsUnavailable={Boolean(orgs.meta.error)}
            showInlineNav={!rail}
            jobAlertsHref={jobAlertsReady ? OPENING_ALERTS_PATH : undefined}
            whereYouWork={
              whereYouWorkOn ? (
                <WhereYouWork workplaces={workplaceViews} years={startYearChoices()} rolesEndOnLeave={rolesEndOnLeave} />
              ) : undefined
            }
          />
          <section id="preferences" aria-labelledby="preferences-title" className={PANEL}>
            <h2 id="preferences-title" className="type-section outline-none">
              Language
            </h2>
            <p className="mt-1 text-text-secondary">
              Navigation, sign-in, and common buttons follow your language. Other copy stays English until reviewed.
            </p>
            <LanguageForm current={locale} />
          </section>
          <section id="never-public" aria-labelledby="never-public-title" className={PANEL}>
            <h2 id="never-public-title" className="type-section outline-none">
              Data &amp; privacy
            </h2>
            <p className="mt-1 leading-6 text-text-secondary">
              Your public passport shows your name, handle, headline and the sections you allow under{" "}
              <a className="font-medium text-brand underline-offset-4 hover:underline" href="#privacy">
                Privacy
              </a>
              . Evidence stays marked as claimed until it is confirmed.
            </p>
            <div className="mt-3 rounded-md border border-border bg-surface-muted/60 px-3 py-2.5">
              <p className="type-micro text-muted-foreground">Never public</p>
              <p className="mt-1 leading-6 text-text-secondary">
                Aadhaar, bank, salary, PF, ESI, home address, medical details, emergency nominee, raw attendance, and
                payouts are not stored on profiles.
              </p>
            </div>
            {publicHref ? (
              <Link className={`${LINK_CLASS} mt-2`} href={publicHref}>
                See your passport as others do
                <ArrowUpRight className="size-3.5" aria-hidden />
              </Link>
            ) : null}
          </section>
          {session.isPlatformAdmin ? (
            <section id="operations" aria-labelledby="operations-title" className={PANEL}>
              <h2 id="operations-title" className="type-section outline-none">
                Platform operations
              </h2>
              <Link className={`${LINK_CLASS} mt-2`} href="/admin">
                Open operations console
              </Link>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
