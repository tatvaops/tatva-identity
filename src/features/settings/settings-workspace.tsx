"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { updateNotificationPrefs, updatePrivacy, updateProfileHandle } from "@/lib/actions/profile";
import { toggleBlock } from "@/lib/actions/network";
import { signOut } from "@/lib/actions/network";
import type { PublicProfile, VisibilityAudience } from "@/lib/types/identity";

const AUDIENCES: { value: VisibilityAudience; label: string }[] = [
  { value: "public", label: "Anyone" },
  { value: "connections", label: "Connections" },
  { value: "recruiters", label: "Recruiters and connections" },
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

const TAP = "h-11 sm:h-9";
const LINK_CLASS =
  "inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0";

function Select({
  id,
  name,
  defaultValue,
  options,
}: {
  id: string;
  name: string;
  defaultValue: string;
  options: { value: string; label: string }[];
}) {
  return (
    <select
      id={id}
      name={name}
      defaultValue={defaultValue}
      className="h-11 w-full rounded-md border border-input bg-white px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10 sm:w-56"
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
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
      className="scroll-mt-24 rounded-lg border border-border bg-white p-3.5 sm:p-4"
      aria-labelledby={`${id}-title`}
    >
      <h2 id={`${id}-title`} className="type-section">
        {title}
      </h2>
      {description ? <p className="mt-1 text-sm leading-6 text-text-secondary">{description}</p> : null}
      <div className="mt-3 sm:mt-4">{children}</div>
    </section>
  );
}

function Feedback({ error, saved }: { error: string | null; saved: boolean }) {
  if (error) {
    return (
      <p className="text-sm text-destructive" role="alert">
        {error}
      </p>
    );
  }
  if (saved) {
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
}) {
  const router = useRouter();
  const [error, setError] = useState<{ key: SectionKey; message: string } | null>(null);
  const [saved, setSaved] = useState<SectionKey | null>(null);
  const [busy, setBusy] = useState<SectionKey | null>(null);
  const [pending, start] = useTransition();

  function run(key: SectionKey, action: () => Promise<{ ok: boolean; error?: string } | void>, after?: () => void) {
    setBusy(key);
    setSaved(null);
    setError(null);
    start(async () => {
      const result = await action();
      setBusy(null);
      if (result && !result.ok) {
        setError({ key, message: result.error ?? "Something went wrong. Try again." });
        return;
      }
      setSaved(key);
      if (after) after();
      else router.refresh();
    });
  }

  const isBusy = (key: SectionKey) => pending && busy === key;
  const errorFor = (key: SectionKey) => (error?.key === key ? error.message : null);

  return (
    <div className="space-y-4 sm:space-y-5">
      <nav aria-label="Settings sections" className="-mx-3 overflow-x-auto px-3 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden">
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

      <SectionCard
        id="account"
        title="Account"
        description="WhatsApp OTP only — no email/password on this product."
      >
        <div className="space-y-3">
          <Button
            variant="outline"
            className={TAP}
            disabled={pending}
            aria-busy={isBusy("account")}
            onClick={() =>
              run(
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
          <Feedback error={errorFor("account")} saved={false} />
        </div>
      </SectionCard>

      <SectionCard id="profile" title="Profile" description="Your public handle is the address of your passport.">
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            const handle = String(new FormData(event.currentTarget).get("handle") ?? "");
            run("profile", () => updateProfileHandle(handle));
          }}
        >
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
              className="mt-1.5 h-11 sm:h-10"
            />
            <p id="settings-handle-hint" className="mt-1.5 text-xs text-muted-foreground">
              3–64 letters, numbers or hyphens. Changing it changes your public passport link.
            </p>
          </div>
          <Feedback error={errorFor("profile")} saved={saved === "profile"} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button type="submit" className={TAP} disabled={pending} aria-busy={isBusy("profile")}>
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
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            run("privacy", () =>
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
              <div key={name} className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <label htmlFor={`privacy-${name}`} className="text-sm font-medium text-foreground">
                  {label}
                </label>
                <Select id={`privacy-${name}`} name={name} defaultValue={value} options={AUDIENCES} />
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
            <Feedback error={errorFor("privacy")} saved={saved === "privacy"} />
            <Button type="submit" className={TAP} disabled={pending} aria-busy={isBusy("privacy")}>
              {isBusy("privacy") ? "Saving…" : "Save privacy"}
            </Button>
          </div>
        </form>
      </SectionCard>

      <SectionCard id="notifications" title="Notifications" description="Choose which events create a notification.">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            run("notifications", () =>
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
          <div className="mt-4 space-y-3">
            <Feedback error={errorFor("notifications")} saved={saved === "notifications"} />
            <Button type="submit" className={TAP} disabled={pending} aria-busy={isBusy("notifications")}>
              {isBusy("notifications") ? "Saving…" : "Save notifications"}
            </Button>
          </div>
        </form>
      </SectionCard>

      <SectionCard
        id="security"
        title="Security"
        description="Session is a Supabase cookie after WhatsApp OTP. Sign out from Account to clear this device. Blocked people cannot message you; reports go to operators."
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
                    disabled={pending}
                    onClick={() =>
                      run("security", async () => {
                        await toggleBlock(person.id, true);
                      })
                    }
                  >
                    Unblock
                  </Button>
                </div>
              </DirectoryListItem>
            ))}
          </DirectoryList>
        )}
      </SectionCard>

      <SectionCard id="organisation" title="Organisation">
        {organisations.length === 0 ? (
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
    </div>
  );
}
