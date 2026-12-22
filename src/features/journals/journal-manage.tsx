"use client";

import { useId, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil, Trash2, UserMinus, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { InitialsAvatar } from "@/components/identity/visuals";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { Textarea } from "@/components/ui/textarea";
import { uploadPublicMedia } from "@/lib/media/client-upload";
import {
  deleteSiteJournalAction,
  deleteSiteJournalEntryAction,
  inviteSiteJournalContributorAction,
  leaveSiteJournalAction,
  removeSiteJournalContributorAction,
  respondToSiteJournalInvitationAction,
  updateSiteJournalAction,
} from "@/lib/actions/site-journals";
import { JournalConfirmDialog } from "@/features/journals/journal-confirm";
import { SiteJournalEntryEditor, SubmitJournalButton, type EntryFormDefaults } from "@/features/journals/journal-forms";
import type { SiteJournalProject } from "@/lib/domain/site-journal";
import { SITE_JOURNALS_PATH, siteJournalPath } from "@/lib/domain/site-journal-routes";

const CONTROL = "h-11 sm:h-10";
const SELECT_CLASS =
  "h-11 w-full rounded-md border border-input bg-white px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10";
const TEXT_BUTTON =
  "inline-flex min-h-11 items-center gap-1 rounded px-1 text-xs font-medium underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 sm:min-h-7";

function formValue(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

function ErrorLine({ error }: Readonly<{ error: string | null }>) {
  if (!error) return null;
  return (
    <p className="text-sm text-destructive" role="alert">
      {error}
    </p>
  );
}

function LabeledInput({
  label,
  optional = false,
  hint,
  children,
  className,
}: Readonly<{
  label: string;
  optional?: boolean;
  hint?: string;
  className?: string;
  children: (ids: { id: string; describedBy: string | undefined }) => React.ReactNode;
}>) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className={className}>
      <label htmlFor={id} className="flex items-baseline justify-between gap-2 text-sm font-medium text-foreground">
        <span>{label}</span>
        {optional ? <span className="text-xs font-normal text-muted-foreground">Optional</span> : null}
      </label>
      <div className="mt-1.5">{children({ id, describedBy: hint ? hintId : undefined })}</div>
      {hint ? (
        <p id={hintId} className="mt-1.5 text-xs leading-5 text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

const STATUS_NOTE: Record<SiteJournalProject["status"], string> = {
  draft: "Draft: only you and accepted contributors can see it. Submit it for review when it is ready.",
  pending_review: "In review: the operations team checks it before it is published. You can still edit the details.",
  published:
    "Published. Details are fixed now; contact support to change them. Weekly entries can still be added, corrected or removed.",
  archived: "Archived by the operations team. Nothing can be changed.",
};

/** Owner tools above the journal: status, edit details, submit, delete draft. */
export function JournalOwnerToolbar({ journal }: Readonly<{ journal: SiteJournalProject }>) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <section aria-label="Manage your journal" className="rounded-lg border border-border bg-white p-4 sm:p-4">
      <p className="text-sm leading-6 text-text-secondary">{STATUS_NOTE[journal.status]}</p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-start">
        {journal.status === "draft" ? <SubmitJournalButton slug={journal.slug} /> : null}
        {journal.canEditDetails ? (
          <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={() => setEditing(true)}>
            <Pencil aria-hidden />
            Edit details
          </Button>
        ) : null}
        {journal.canDelete ? (
          <Button
            type="button"
            variant="outline"
            className="h-11 text-destructive sm:h-9"
            onClick={() => {
              setError(null);
              setConfirming(true);
            }}
          >
            <Trash2 aria-hidden />
            Delete draft
          </Button>
        ) : null}
      </div>
      {journal.canEditDetails ? (
        <Dialog open={editing} onOpenChange={setEditing}>
          <DialogContent className="w-[min(720px,calc(100%-1.5rem))]">
            <DialogTitle>Edit journal details</DialogTitle>
            <DialogDescription className="mt-1">
              You can change these while the journal is a draft or in review.
            </DialogDescription>
            <JournalDetailsForm journal={journal} onDone={() => setEditing(false)} />
          </DialogContent>
        </Dialog>
      ) : null}
      <JournalConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Delete this draft journal?"
        body="The journal, its weekly entries, field notes and contributor list are deleted for everyone. This cannot be undone."
        confirmLabel="Delete draft"
        pending={pending}
        error={error}
        onConfirm={() =>
          start(async () => {
            const result = await deleteSiteJournalAction(journal.slug);
            if (!result.ok) {
              setError(result.error);
              return;
            }
            setConfirming(false);
            router.push(SITE_JOURNALS_PATH);
            router.refresh();
          })
        }
      />
    </section>
  );
}

function JournalDetailsForm({ journal, onDone }: Readonly<{ journal: SiteJournalProject; onDone: () => void }>) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [cover, setCover] = useState(journal.coverMedia);
  const [uploading, setUploading] = useState(false);
  const [pending, start] = useTransition();
  return (
    <form
      className="mt-5 grid gap-4 md:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (uploading) return;
        const form = new FormData(event.currentTarget);
        start(async () => {
          const result = await updateSiteJournalAction(journal.slug, {
            title: formValue(form, "title"),
            description: formValue(form, "description"),
            cover_media: cover,
            project_type: formValue(form, "project_type"),
            city: formValue(form, "city"),
            region: formValue(form, "region"),
            budget_range: formValue(form, "budget_range"),
            timeline_start_date: formValue(form, "timeline_start_date"),
            tags: formValue(form, "tags")
              .split(",")
              .map((item) => item.trim())
              .filter(Boolean),
            visibility: formValue(form, "visibility"),
          });
          if (!result.ok) {
            setError(result.error);
            return;
          }
          onDone();
          router.refresh();
        });
      }}
    >
      <LabeledInput label="Journal title" className="md:col-span-2">
        {({ id }) => <Input id={id} name="title" required maxLength={300} defaultValue={journal.title} className={CONTROL} />}
      </LabeledInput>
      <LabeledInput label="Project type" optional>
        {({ id }) => <Input id={id} name="project_type" maxLength={120} defaultValue={journal.projectType} className={CONTROL} />}
      </LabeledInput>
      <LabeledInput label="Budget range" optional>
        {({ id }) => <Input id={id} name="budget_range" maxLength={80} defaultValue={journal.budgetRange} className={CONTROL} />}
      </LabeledInput>
      <LabeledInput label="City" optional>
        {({ id }) => <Input id={id} name="city" maxLength={80} defaultValue={journal.city} className={CONTROL} />}
      </LabeledInput>
      <LabeledInput label="Region / state" optional>
        {({ id }) => <Input id={id} name="region" maxLength={80} defaultValue={journal.region} className={CONTROL} />}
      </LabeledInput>
      <LabeledInput label="Start date">
        {({ id }) => (
          <Input
            id={id}
            name="timeline_start_date"
            type="date"
            required
            defaultValue={journal.timeline.started.slice(0, 10)}
            className={CONTROL}
          />
        )}
      </LabeledInput>
      <LabeledInput label="Visibility" hint="Unlisted: only people with the link. Private: you and contributors.">
        {({ id, describedBy }) => (
          <select id={id} name="visibility" defaultValue={journal.visibility} className={SELECT_CLASS} aria-describedby={describedBy}>
            <option value="public">Public</option>
            <option value="unlisted">Unlisted</option>
            <option value="private">Private</option>
          </select>
        )}
      </LabeledInput>
      <LabeledInput label="Tags" optional hint="Comma separated." className="md:col-span-2">
        {({ id, describedBy }) => (
          <Input id={id} name="tags" defaultValue={journal.tags.join(", ")} aria-describedby={describedBy} className={CONTROL} />
        )}
      </LabeledInput>
      <LabeledInput
        label="Cover photo"
        optional
        hint="An https image link, or upload a JPG, PNG, WebP or GIF. Clear the field to remove the cover."
        className="md:col-span-2"
      >
        {({ id, describedBy }) => (
          <div className="space-y-2">
            <Input
              id={id}
              value={cover}
              onChange={(event) => setCover(event.target.value)}
              placeholder="https://…"
              aria-describedby={describedBy}
              className={CONTROL}
            />
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              aria-label="Upload a new cover photo"
              disabled={uploading}
              className="block w-full min-w-0 text-sm text-text-secondary file:mr-3 file:h-11 file:cursor-pointer file:rounded-md file:border file:border-border file:bg-white file:px-3 file:text-sm file:font-medium file:text-foreground hover:file:bg-surface-muted sm:file:h-9"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                setUploading(true);
                const data = new FormData();
                data.set("file", file);
                data.set("kind", "journal");
                void uploadPublicMedia(data).then((uploaded) => {
                  setUploading(false);
                  if (!uploaded.ok) setError(uploaded.error);
                  else setCover(uploaded.id ?? "");
                });
              }}
            />
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {uploading ? "Uploading photo…" : ""}
            </p>
          </div>
        )}
      </LabeledInput>
      <LabeledInput label="What this diary tracks" optional className="md:col-span-2">
        {({ id }) => (
          <Textarea id={id} name="description" maxLength={10000} defaultValue={journal.description} className="min-h-28" />
        )}
      </LabeledInput>
      <div className="space-y-3 border-t border-border pt-4 md:col-span-2">
        <ErrorLine error={error} />
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="submit" disabled={pending || uploading} aria-busy={pending} className="h-11 sm:h-10 sm:px-5">
            {pending ? "Saving…" : "Save details"}
          </Button>
          <Button type="button" variant="outline" disabled={pending} onClick={onDone} className="h-11 sm:h-10">
            Cancel
          </Button>
        </div>
      </div>
    </form>
  );
}

/** Edit / remove controls on one weekly entry, for its author (and remove for the owner). */
export function EntryControls({
  slug,
  entryId,
  entryTitle,
  canEdit,
  canDelete,
  defaults,
}: Readonly<{
  slug: string;
  entryId: string;
  entryTitle: string;
  canEdit: boolean;
  canDelete: boolean;
  defaults: EntryFormDefaults;
}>) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!canEdit && !canDelete) return null;
  return (
    <div className="mt-4">
      <div className="flex flex-wrap gap-x-3">
        {canEdit ? (
          <button
            type="button"
            className={`${TEXT_BUTTON} text-brand`}
            aria-expanded={editing}
            onClick={() => setEditing((open) => !open)}
          >
            <Pencil className="size-3.5" aria-hidden />
            {editing ? "Close editor" : "Edit entry"}
          </button>
        ) : null}
        {canDelete ? (
          <button
            type="button"
            className={`${TEXT_BUTTON} text-destructive`}
            onClick={() => {
              setError(null);
              setConfirming(true);
            }}
          >
            <Trash2 className="size-3.5" aria-hidden />
            Remove entry
          </button>
        ) : null}
      </div>
      {editing ? (
        <div className="mt-3 rounded-md border border-border bg-surface-muted/50 p-3 sm:p-4">
          <SiteJournalEntryEditor slug={slug} entryId={entryId} defaults={defaults} onDone={() => setEditing(false)} />
        </div>
      ) : null}
      <JournalConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Remove this weekly entry?"
        body={`"${entryTitle}" and its field notes are removed from the journal for everyone. This cannot be undone.`}
        confirmLabel="Remove entry"
        pending={pending}
        error={error}
        onConfirm={() =>
          start(async () => {
            const result = await deleteSiteJournalEntryAction(slug, entryId);
            if (!result.ok) {
              setError(result.error);
              return;
            }
            setConfirming(false);
            router.refresh();
          })
        }
      />
    </div>
  );
}

/** Accept / decline buttons for an open invitation. */
export function InvitationResponse({
  journalId,
  slug,
  title,
  openAfterAccept = true,
}: Readonly<{ journalId: string; slug: string; title: string; openAfterAccept?: boolean }>) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const respond = (accept: boolean) =>
    start(async () => {
      const result = await respondToSiteJournalInvitationAction(journalId, accept);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (accept && openAfterAccept) router.push(siteJournalPath(slug));
      router.refresh();
    });
  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          type="button"
          className="h-11 sm:h-9"
          disabled={pending}
          aria-busy={pending}
          aria-label={`Accept invitation to ${title}`}
          onClick={() => respond(true)}
        >
          Accept
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-11 sm:h-9"
          disabled={pending}
          aria-label={`Decline invitation to ${title}`}
          onClick={() => respond(false)}
        >
          Decline
        </Button>
      </div>
      <ErrorLine error={error} />
    </div>
  );
}

type PeopleTarget = { kind: "remove" | "withdraw" | "leave"; id: string; name: string } | null;

function peopleConfirmCopy(target: PeopleTarget) {
  if (target?.kind === "leave") {
    return {
      title: "Leave this journal?",
      body: "You will no longer be able to add weekly entries. Entries you already wrote stay on the journal.",
      label: "Leave journal",
    };
  }
  if (target?.kind === "withdraw") {
    return {
      title: `Withdraw the invitation to ${target.name}?`,
      body: "They will no longer be able to accept it. You can invite them again later.",
      label: "Withdraw invitation",
    };
  }
  return {
    title: `Remove ${target?.name ?? "this contributor"}?`,
    body: "They can no longer add weekly entries. Entries they already wrote stay on the journal.",
    label: "Remove contributor",
  };
}

/** Who writes this journal; the owner invites and removes, a contributor can leave. */
export function JournalPeoplePanel({ journal }: Readonly<{ journal: SiteJournalProject }>) {
  const router = useRouter();
  const owner = journal.viewerRole === "owner";
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [target, setTarget] = useState<PeopleTarget>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const handleId = useId();
  const roleId = useId();
  const hintId = `${handleId}-hint`;

  const confirmCopy = peopleConfirmCopy(target);

  return (
    <section
      aria-labelledby="journal-people"
      className="rounded-2xl border border-border bg-white px-4 py-3 shadow-[var(--shadow-card)] sm:px-5 sm:py-3.5"
    >
      <h2 id="journal-people" className="type-micro">
        People on this journal
      </h2>
      <ul className="mt-2 flex flex-wrap gap-x-6 gap-y-1">
        {journal.contributors.map((person) => (
          <li key={person.identityKey} className="flex min-h-11 min-w-0 items-center gap-2.5">
            <InitialsAvatar
              initials={initialsFromName(person.name)}
              hue={hueFromId(person.identityKey)}
              size={32}
              src={person.avatarPath}
            />
            <div className="min-w-0">
              {person.href ? (
                <Link
                  href={person.href}
                  className="block break-words rounded-sm text-sm font-medium leading-5 text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {person.name}
                </Link>
              ) : (
                <span className="block break-words text-sm font-medium leading-5 text-foreground">{person.name}</span>
              )}
              <p className="text-xs leading-4 text-muted-foreground">
                {person.badge}
                {person.role ? ` · ${person.role}` : ""}
              </p>
            </div>
            {owner && journal.canManageContributors && person.badge !== "Owner" ? (
              <button
                type="button"
                className={`${TEXT_BUTTON} text-destructive`}
                onClick={() => {
                  setConfirmError(null);
                  setTarget({ kind: "remove", id: person.identityKey, name: person.name });
                }}
              >
                <UserMinus className="size-3.5" aria-hidden />
                Remove
              </button>
            ) : null}
          </li>
        ))}
      </ul>

      {owner && journal.invitations.length > 0 ? (
        <div className="mt-4">
          <h3 className="type-micro">Waiting to accept</h3>
          <ul className="mt-2 divide-y divide-border">
            {journal.invitations.map((invite) => (
              <li key={invite.identityKey} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <span className="text-sm text-foreground">{invite.name}</span>
                  <p className="text-xs text-muted-foreground">Invited{invite.role ? ` as ${invite.role}` : ""}</p>
                </div>
                {journal.canManageContributors ? (
                  <button
                    type="button"
                    className={`${TEXT_BUTTON} text-destructive`}
                    onClick={() => {
                      setConfirmError(null);
                      setTarget({ kind: "withdraw", id: invite.identityKey, name: invite.name });
                    }}
                  >
                    Withdraw
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {owner && journal.canManageContributors ? (
        <form
          className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            const formElement = event.currentTarget;
            const form = new FormData(formElement);
            setNotice(null);
            start(async () => {
              const result = await inviteSiteJournalContributorAction(journal.slug, {
                handle: formValue(form, "handle"),
                role: formValue(form, "role"),
              });
              if (!result.ok) {
                setError(result.error);
                return;
              }
              setError(null);
              setNotice("Invitation sent. They can add entries after they accept.");
              formElement.reset();
              router.refresh();
            });
          }}
        >
          <div className="min-w-0">
            <label htmlFor={handleId} className="text-sm font-medium text-foreground">
              Invite by handle
            </label>
            <Input
              id={handleId}
              name="handle"
              required
              maxLength={200}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="ravi-kumar or profile link"
              aria-describedby={hintId}
              className={`mt-1.5 ${CONTROL}`}
            />
          </div>
          <div className="min-w-0">
            <label htmlFor={roleId} className="flex items-baseline justify-between gap-2 text-sm font-medium text-foreground">
              <span>Role on site</span>
              <span className="text-xs font-normal text-muted-foreground">Optional</span>
            </label>
            <Input id={roleId} name="role" maxLength={80} placeholder="Site engineer" className={`mt-1.5 ${CONTROL}`} />
          </div>
          <Button type="submit" disabled={pending} aria-busy={pending} className="h-11 sm:h-10">
            <UserPlus aria-hidden />
            {pending ? "Sending…" : "Invite"}
          </Button>
          <p id={hintId} className="text-xs leading-5 text-muted-foreground sm:col-span-3">
            The handle is the last part of their profile link. They are notified, and become a contributor only when they
            accept. You can remove anyone later.
          </p>
          <div className="sm:col-span-3" aria-live="polite">
            {notice && !error ? <p className="text-sm text-success">{notice}</p> : null}
          </div>
        </form>
      ) : null}

      {journal.viewerRole === "contributor" ? (
        <div className="mt-4 border-t border-border pt-4">
          <Button
            type="button"
            variant="outline"
            className="h-11 sm:h-9"
            onClick={() => {
              setConfirmError(null);
              setTarget({ kind: "leave", id: "", name: "" });
            }}
          >
            Leave this journal
          </Button>
        </div>
      ) : null}

      {error ? (
        <div className="mt-3">
          <ErrorLine error={error} />
        </div>
      ) : null}

      <JournalConfirmDialog
        open={target !== null}
        onOpenChange={(open) => {
          if (!open) setTarget(null);
        }}
        title={confirmCopy.title}
        body={confirmCopy.body}
        confirmLabel={confirmCopy.label}
        pending={pending}
        error={confirmError}
        onConfirm={() => {
          const current = target;
          if (!current) return;
          start(async () => {
            const result =
              current.kind === "leave"
                ? await leaveSiteJournalAction(journal.slug)
                : await removeSiteJournalContributorAction(journal.slug, current.id);
            if (!result.ok) {
              setConfirmError(result.error);
              return;
            }
            setTarget(null);
            if (current.kind === "leave") router.push(SITE_JOURNALS_PATH);
            router.refresh();
          });
        }}
      />
    </section>
  );
}

/** Shown to an invited member who can open the journal page (for example a published journal). */
export function InvitationBanner({ journal }: Readonly<{ journal: SiteJournalProject }>) {
  return (
    <div className="rounded-lg border border-brand/30 bg-secondary/50 p-4 sm:p-4">
      <p className="text-sm font-medium text-foreground">You are invited to contribute to this journal.</p>
      <p className="mt-1 text-sm leading-6 text-text-secondary">
        Contributors add weekly entries alongside the owner. Accept to start, or decline to remove the invitation.
      </p>
      <div className="mt-3">
        <InvitationResponse journalId={journal.id} slug={journal.slug} title={journal.title} openAfterAccept={false} />
      </div>
    </div>
  );
}
