"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { updateNotificationPrefs, updatePrivacy, updateProfileHandle } from "@/lib/actions/profile";
import { toggleBlock } from "@/lib/actions/network";
import { signOut } from "@/lib/actions/network";
import { assessHandle } from "@/lib/domain/settings-ui-handle";
import type { PublicProfile, VisibilityAudience } from "@/lib/types/identity";
import { cn } from "@/lib/utils";
import { HandleField } from "@/features/settings/handle-field";
import { UnsavedChangesBar, useUnsavedForms } from "@/features/settings/unsaved-changes";

const AUDIENCES: { value: VisibilityAudience; label: string }[] = [
  { value: "public", label: "Anyone" },
  { value: "connections", label: "Connections" },
  { value: "recruiters", label: "Recruiters & connections" },
  { value: "private", label: "Only me" },
];

const SECTIONS = [
  ["account", "Account"],
  ["profile", "Profile"],
  ["privacy", "Privacy"],
  ["notifications", "Notifications"],
  ["security", "Security"],
  ["organisation", "Organisation"],
  ["preferences", "Language"],
] as const;

type SectionKey = "account" | "profile" | "privacy" | "notifications" | "security";
type FormKey = "profile" | "privacy" | "notifications";
type Status = { busy?: boolean; error?: string; saved?: boolean };

const FORM_LABELS: Record<FormKey, string> = {
  profile: "Handle",
  privacy: "Privacy",
  notifications: "Notifications",
};

const TAP = "h-11 sm:h-9";
const LINK_CLASS =
  "inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0";

/**
 * A native select (it suits low-cost Android phones) with one quiet chevron instead of the
 * browser's arrow. The wrapper sets the width; className adjusts it for a row's layout.
 * sm:w-64 fits the longest options ("Never show a personal inbox") in the 16px text that
 * globals.css keeps on selects below 768px.
 */
function Select({
  id,
  name,
  defaultValue,
  options,
  className,
}: {
  id: string;
  name: string;
  defaultValue: string;
  options: { value: string; label: string }[];
  className?: string;
}) {
  return (
    <div className={cn("relative w-full sm:w-64", className)}>
      <select
        id={id}
        name={name}
        defaultValue={defaultValue}
        className="h-11 w-full cursor-pointer appearance-none truncate rounded-md border border-input bg-white pl-3 pr-8 text-base text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10 sm:text-sm"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        aria-hidden
        className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  );
}

function SectionCard({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="scroll-mt-36 rounded-lg border border-border bg-white p-3.5 sm:p-5 lg:scroll-mt-24"
      aria-labelledby={`${id}-title`}
    >
      <h2 id={`${id}-title`} className="type-section outline-none">
        {title}
      </h2>
      {description ? <p className="mt-1 text-sm leading-6 text-pretty text-text-secondary">{description}</p> : null}
      <div className="mt-3 sm:mt-4">{children}</div>
    </section>
  );
}

function Feedback({ status }: { status: Status | undefined }) {
  if (status?.error) {
    return (
      <p className="text-sm text-destructive" role="alert">
        {status.error}
      </p>
    );
  }
  if (status?.saved) {
    return (
      <p className="text-sm text-success" role="status">
        Saved.
      </p>
    );
  }
  return null;
}

export function SettingsWorkspace({
  profile,
  notificationPrefs,
  blocked,
  organisations,
  showInlineNav = true,
  organisationsUnavailable = false,
  whereYouWork,
  jobAlertsHref,
}: {
  profile: PublicProfile;
  notificationPrefs: {
    notifyConnections: boolean;
    notifyMessages: boolean;
    notifyApplications: boolean;
    notifySocial: boolean;
    notifyOrganisation: boolean;
  };
  blocked: PublicProfile[];
  organisations: { id: string; slug: string; name: string }[];
  /** Off when the settings-section-rail feature renders its own navigation. */
  showInlineNav?: boolean;
  /** The organisations read failed: say so instead of "You have not created an organisation". */
  organisationsUnavailable?: boolean;
  /**
   * The "settings-where-you-work" switch: the teams you are on (rendered by the page). When
   * given, `organisations` lists only the ones you manage that are not already among them.
   */
  whereYouWork?: React.ReactNode;
  /** /jobs/alerts once job alerts are ready; unset hides the row. */
  jobAlertsHref?: string;
}) {
  const router = useRouter();
  const liveHandle = useFeature("settings-handle-live-check");
  const guard = useFeature("settings-unsaved-guard");
  const unsaved = useUnsavedForms<FormKey>(guard);
  const [status, setStatus] = useState<Partial<Record<SectionKey, Status>>>({});

  async function run(
    key: SectionKey,
    action: () => Promise<{ ok: boolean; error?: string } | void>,
    after?: () => void,
  ) {
    setStatus((previous) => ({ ...previous, [key]: { busy: true } }));
    let result: { ok: boolean; error?: string } | void;
    try {
      result = await action();
    } catch {
      result = { ok: false, error: "Something went wrong. Try again." };
    }
    if (result && !result.ok) {
      const message = result.error ?? "Something went wrong. Try again.";
      setStatus((previous) => ({ ...previous, [key]: { error: message } }));
      return;
    }
    setStatus((previous) => ({ ...previous, [key]: { saved: true } }));
    if (key === "profile" || key === "privacy" || key === "notifications") unsaved.markClean(key);
    if (after) after();
    else router.refresh();
  }

  const isBusy = (key: SectionKey) => Boolean(status[key]?.busy);
  const anyBusy = Object.values(status).some((item) => item?.busy);
  /** With the guard on, a form's save button waits for an actual edit. */
  const saveDisabled = (key: FormKey) => isBusy(key) || (guard && !unsaved.dirty.includes(key));

  return (
    <div className="space-y-4 sm:space-y-5">
      {showInlineNav ? (
        <nav
          aria-label="Settings sections"
          className="-mx-3 overflow-x-auto px-3 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden"
        >
          <ul className="flex gap-1.5">
            {SECTIONS.map(([id, label]) => (
              <li key={id} className="shrink-0">
                <a
                  href={`#${id}`}
                  className="inline-flex min-h-11 items-center rounded-md border border-border bg-white px-3.5 text-sm text-text-secondary hover:border-border-strong hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9"
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      <SectionCard id="account" title="Account" description="You sign in with your mobile number. There is no email or password on this product.">
        <div className="space-y-3">
          <Button
            variant="outline"
            className={TAP}
            disabled={anyBusy}
            aria-busy={isBusy("account")}
            onClick={() =>
              void run(
                "account",
                () => signOut(),
                () => {
                  router.push("/");
                  router.refresh();
                },
              )
            }
          >
            {isBusy("account") ? "Signing out…" : "Sign out"}
          </Button>
          <Feedback status={status.account?.error ? status.account : undefined} />
        </div>
      </SectionCard>

      <SectionCard id="profile" title="Profile" description="Your public handle is the address of your passport.">
        <form
          key={unsaved.formKey("profile")}
          {...unsaved.formProps("profile")}
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            const handle = String(new FormData(event.currentTarget).get("handle") ?? "");
            if (liveHandle) {
              const check = assessHandle(handle, profile.handle);
              if (!check.canSave) {
                const message = check.tone === "neutral" ? "That is already your handle." : check.message;
                setStatus((previous) => ({ ...previous, profile: { error: message } }));
                return;
              }
              void run("profile", () => updateProfileHandle(check.handle));
              return;
            }
            void run("profile", () => updateProfileHandle(handle));
          }}
        >
          {liveHandle ? (
            <HandleField current={profile.handle} occupationMode={profile.occupationMode} />
          ) : (
            <div>
              <label htmlFor="settings-handle" className="block text-sm font-medium text-foreground">
                Handle
              </label>
              <Input
                id="settings-handle"
                name="handle"
                defaultValue={profile.handle}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                aria-describedby="settings-handle-hint"
                className="mt-1.5 h-11 text-base sm:h-10 sm:text-sm"
              />
              <p id="settings-handle-hint" className="mt-1.5 text-xs text-muted-foreground">
                3–64 letters, numbers or hyphens. Changing it changes your public passport link.
              </p>
            </div>
          )}
          <Feedback status={status.profile} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button type="submit" className={TAP} disabled={saveDisabled("profile")} aria-busy={isBusy("profile")}>
              {isBusy("profile") ? "Saving…" : "Save handle"}
            </Button>
            <Link className={LINK_CLASS} href="/passport">
              Open passport workspace
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        </form>
      </SectionCard>

      <SectionCard
        id="privacy"
        title="Privacy"
        description="These controls are enforced when someone views your public passport."
      >
        <form
          key={unsaved.formKey("privacy")}
          {...unsaved.formProps("privacy")}
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void run("privacy", () =>
              updatePrivacy({
                aboutVisibleTo: String(form.get("aboutVisibleTo")),
                locationVisibleTo: String(form.get("locationVisibleTo")),
                emailVisibleTo: String(form.get("emailVisibleTo")),
                availabilityVisibleTo: String(form.get("availabilityVisibleTo")),
                connectionsVisibleTo: String(form.get("connectionsVisibleTo")),
                activityVisibleTo: String(form.get("activityVisibleTo")),
                projectsVisibleTo: String(form.get("projectsVisibleTo")),
                experienceVisibleTo: String(form.get("experienceVisibleTo")),
              }),
            );
          }}
        >
          <div className="divide-y divide-border border-y border-border">
            {(
              [
                ["aboutVisibleTo", "About", profile.aboutVisibleTo],
                ["locationVisibleTo", "Location", profile.locationVisibleTo],
                ["availabilityVisibleTo", "Availability", profile.availabilityVisibleTo],
                ["experienceVisibleTo", "Experience", profile.experienceVisibleTo],
                ["projectsVisibleTo", "Projects", profile.projectsVisibleTo],
                ["activityVisibleTo", "Activity", profile.activityVisibleTo],
                ["connectionsVisibleTo", "Connections", profile.connectionsVisibleTo],
              ] as const
            ).map(([name, label, value]) => (
              // One line at every width: the label column (a minimum width that fits "Connections") lines the
              // selects up. Below about 387px "Recruiters & connections" is wider than its select, so that one
              // value ends in an ellipsis when chosen; the open list still shows it in full.
              <div
                key={name}
                className="flex items-center justify-between gap-3 py-2.5 sm:gap-4 sm:py-3"
              >
                <label htmlFor={`privacy-${name}`} className="min-w-[5.25rem] shrink-0 text-sm font-medium text-foreground">
                  {label}
                </label>
                <Select
                  id={`privacy-${name}`}
                  name={name}
                  defaultValue={value}
                  options={AUDIENCES}
                  className="min-w-0 flex-1 sm:flex-none"
                />
              </div>
            ))}
            <div className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <label htmlFor="privacy-emailVisibleTo" className="text-sm font-medium text-foreground">
                Contact preference
              </label>
              <Select
                id="privacy-emailVisibleTo"
                name="emailVisibleTo"
                defaultValue={profile.emailVisibleTo}
                options={[
                  { value: "none", label: "Never show a personal inbox" },
                  { value: "connections", label: "Connections" },
                  { value: "recruiters", label: "Recruiters" },
                ]}
              />
            </div>
          </div>
          <div className="mt-4 space-y-3">
            <Feedback status={status.privacy} />
            <Button type="submit" className={TAP} disabled={saveDisabled("privacy")} aria-busy={isBusy("privacy")}>
              {isBusy("privacy") ? "Saving…" : "Save privacy"}
            </Button>
          </div>
        </form>
      </SectionCard>

      <SectionCard id="notifications" title="Notifications" description="Choose which events create a notification.">
        <form
          key={unsaved.formKey("notifications")}
          {...unsaved.formProps("notifications")}
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void run("notifications", () =>
              updateNotificationPrefs({
                notifyConnections: form.get("notifyConnections") === "on",
                notifyMessages: form.get("notifyMessages") === "on",
                notifyApplications: form.get("notifyApplications") === "on",
                notifySocial: form.get("notifySocial") === "on",
                notifyOrganisation: form.get("notifyOrganisation") === "on",
              }),
            );
          }}
        >
          <fieldset>
            <legend className="sr-only">Notify me about</legend>
            <div className="divide-y divide-border border-y border-border">
              {(
                [
                  ["notifyConnections", "Connections", notificationPrefs.notifyConnections],
                  ["notifyMessages", "Messages", notificationPrefs.notifyMessages],
                  ["notifyApplications", "Applications", notificationPrefs.notifyApplications],
                  ["notifySocial", "Comments and reactions", notificationPrefs.notifySocial],
                  ["notifyOrganisation", "Organisation activity", notificationPrefs.notifyOrganisation],
                ] as const
              ).map(([name, label, checked]) => (
                <label
                  key={name}
                  className="flex min-h-12 cursor-pointer items-center justify-between gap-3 py-2 text-sm text-foreground"
                >
                  <span>{label}</span>
                  <input type="checkbox" name={name} defaultChecked={checked} className="size-5 shrink-0 accent-brand" />
                </label>
              ))}
            </div>
          </fieldset>
          {jobAlertsHref ? (
            <Link href={jobAlertsHref} className="group flex min-h-12 items-center justify-between gap-3 border-b border-border py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="min-w-0">
                <span className="font-medium group-hover:text-brand">Job alerts</span>
                <span className="block text-[13px] leading-5 text-muted-foreground">Choose which new jobs and gigs notify you</span>
              </span>
              <ArrowUpRight className="size-4 shrink-0 text-muted-foreground group-hover:text-brand" aria-hidden />
            </Link>
          ) : null}
          <div className="mt-4 space-y-3">
            <Feedback status={status.notifications} />
            <Button
              type="submit"
              className={TAP}
              disabled={saveDisabled("notifications")}
              aria-busy={isBusy("notifications")}
            >
              {isBusy("notifications") ? "Saving…" : "Save notifications"}
            </Button>
          </div>
        </form>
      </SectionCard>

      <SectionCard
        id="security"
        title="Security"
        description="You stay signed in on this device until you sign out. Blocked people cannot message you. Reports go to the Tatva team."
      >
        <p className="type-micro mb-2">Blocked accounts</p>
        {blocked.length === 0 ? (
          <p className="text-sm text-muted-foreground">No blocked accounts.</p>
        ) : (
          <DirectoryList>
            {blocked.map((person) => (
              <DirectoryListItem key={person.id}>
                <div className="flex min-h-[3.5rem] items-center justify-between gap-3 px-3.5 py-2.5 sm:px-4">
                  <span className="min-w-0 truncate text-sm font-medium text-foreground">{person.fullName}</span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-11 shrink-0 sm:h-8"
                    disabled={isBusy("security")}
                    onClick={() => void run("security", () => toggleBlock(person.id, true))}
                  >
                    Unblock
                  </Button>
                </div>
              </DirectoryListItem>
            ))}
          </DirectoryList>
        )}
        {status.security?.error ? (
          <div className="mt-3">
            <Feedback status={status.security} />
          </div>
        ) : null}
        <p className="type-micro mb-2 mt-5">Reports</p>
        <Link
          href="/reports"
          className="group flex min-h-12 items-center justify-between gap-3 border-y border-border py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="min-w-0">
            <span className="font-medium group-hover:text-brand">Reports you filed</span>
            <span className="block text-[13px] leading-5 text-muted-foreground">What happened to each report you sent</span>
          </span>
          <ArrowUpRight className="size-4 shrink-0 text-muted-foreground group-hover:text-brand" aria-hidden />
        </Link>
      </SectionCard>

      {whereYouWork ? (
        <SectionCard id="organisation" title="Organisations" description="The teams you're on, and the organisations you run.">
          <div className="space-y-5">
            <div>
              <p className="type-micro mb-2">Where you work</p>
              {whereYouWork}
            </div>
            {organisations.length > 0 ? (
              <div>
                <p className="type-micro mb-2">You also manage</p>
                <DirectoryList>
                  {organisations.map((org) => (
                    <DirectoryListItem key={org.id}>
                      <Link
                        className="flex min-h-[3.5rem] items-center justify-between gap-3 px-3.5 py-2.5 text-sm font-medium text-foreground hover:bg-surface-muted/70 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-4"
                        href={`/companies/${org.slug}/edit`}
                      >
                        <span className="min-w-0 truncate">{org.name}</span>
                        <span className="shrink-0 text-xs font-normal text-muted-foreground">Edit</span>
                      </Link>
                    </DirectoryListItem>
                  ))}
                </DirectoryList>
              </div>
            ) : null}
            <Link className={LINK_CLASS} href="/companies/new">
              Create an organisation
            </Link>
          </div>
        </SectionCard>
      ) : (
        <SectionCard id="organisation" title="Organisation">
          {organisationsUnavailable ? (
            <p role="status" className="text-sm text-muted-foreground">
              Your organisations couldn&apos;t be loaded right now. Refresh the page to try again.
            </p>
          ) : organisations.length === 0 ? (
            <div className="space-y-1">
              <p className="text-sm text-muted-foreground">You have not created an organisation.</p>
              <Link className={LINK_CLASS} href="/companies/new">
                Create one
              </Link>
            </div>
          ) : (
            <DirectoryList>
              {organisations.map((org) => (
                <DirectoryListItem key={org.id}>
                  <Link
                    className="flex min-h-[3.5rem] items-center justify-between gap-3 px-3.5 py-2.5 text-sm font-medium text-foreground hover:bg-surface-muted/70 hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-4"
                    href={`/companies/${org.slug}/edit`}
                  >
                    <span className="min-w-0 truncate">{org.name}</span>
                    <span className="shrink-0 text-xs font-normal text-muted-foreground">Edit</span>
                  </Link>
                </DirectoryListItem>
              ))}
            </DirectoryList>
          )}
        </SectionCard>
      )}

      {guard ? (
        <UnsavedChangesBar
          labels={unsaved.dirty.map((key) => FORM_LABELS[key])}
          saving={unsaved.dirty.some((key) => isBusy(key))}
          onSave={unsaved.saveAll}
          onDiscard={() => {
            unsaved.discardAll();
            setStatus((previous) => ({ ...previous, profile: undefined, privacy: undefined, notifications: undefined }));
          }}
        />
      ) : null}
    </div>
  );
}
