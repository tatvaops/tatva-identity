import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getAuthContext } from "@/lib/data/query";
import { LanguageForm } from "@/features/settings/language-form";
import { SettingsWorkspace } from "@/features/settings/settings-workspace";
import { PageHeader } from "@/components/ui/section";
import { listBlockedPeople, listStaffOrganisations, loadNotificationPrefs } from "@/lib/data/workspace";
import { LOCALE_COOKIE, parseLocale } from "@/lib/i18n";

export default async function SettingsPage() {
  const session = await getAuthContext();
  if (!session.userId) redirect("/auth/sign-in?next=/settings");
  if (!session.profile) redirect("/onboarding");
  const locale = parseLocale((await cookies()).get(LOCALE_COOKIE)?.value);
  const [blocked, orgs, prefs] = await Promise.all([
    listBlockedPeople(session.userId),
    listStaffOrganisations(session.userId),
    loadNotificationPrefs(session.userId),
  ]);
  return (
    <div className="mx-auto max-w-2xl space-y-4 sm:space-y-5">
      <PageHeader
        eyebrow="IDENTITI"
        title="Settings"
        body="Account, privacy, and notification controls for your passport."
      />
      <SettingsWorkspace
        profile={session.profile}
        notificationPrefs={prefs}
        blocked={blocked.data}
        organisations={orgs.data}
      />
      <section id="preferences" className="scroll-mt-24 rounded-lg border border-border bg-white p-3.5 text-sm sm:p-5">
        <h2 className="type-section">Language</h2>
        <p className="mt-1 text-text-secondary">
          Navigation, sign-in, and common buttons follow your language. Other copy stays English until reviewed.
        </p>
        <LanguageForm current={locale} />
      </section>
      <section className="rounded-lg border border-border bg-white p-3.5 text-sm sm:p-5">
        <h2 className="type-section">Never public</h2>
        <p className="mt-1 text-text-secondary">
          Aadhaar, bank, salary, PF, ESI, home address, medical details, emergency nominee, raw attendance, and payouts
          are not stored on profiles.
        </p>
      </section>
      {session.isPlatformAdmin ? (
        <section className="rounded-lg border border-border bg-white p-3.5 text-sm sm:p-5">
          <h2 className="type-section">Platform operations</h2>
          <Link
            className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0"
            href="/admin"
          >
            Open operations console
          </Link>
        </section>
      ) : null}
    </div>
  );
}
