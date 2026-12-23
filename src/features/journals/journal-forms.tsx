"use client";

import { useCallback, useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CornerDownRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { InitialsAvatar } from "@/components/identity/visuals";
import { uploadPublicMedia } from "@/lib/media/client-upload";
import {
  addFieldNoteAction,
  addSiteJournalEntryAction,
  createSiteJournalAction,
  deleteFieldNoteAction,
  submitSiteJournalAction,
  updateSiteJournalEntryAction,
} from "@/lib/actions/site-journals";
import { JournalCoverPicker, JournalMediaPicker } from "@/features/journals/journal-media-picker";
import { JournalTime } from "@/features/journals/journal-time";
import { EntryDraftStatus, EntryWordCount, useEntryDraft, useStoredEntryDraft } from "@/features/journals/journal-entry-draft";
import {
  EMPTY_JOURNAL_PREVIEW,
  JournalCreatePreview,
  previewValuesFromForm,
  type JournalPreviewValues,
} from "@/features/journals/journal-create-preview";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { PROJECT_FLAGS } from "@/lib/features/registry/projects";
import {
  MEMBER_ENTRY_TYPES,
  entryTypeLabel,
  type FieldNoteView,
  type JournalMedia,
  type RiskLevel,
} from "@/lib/domain/site-journal";
import { siteJournalPath } from "@/lib/domain/site-journal-routes";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { cn } from "@/lib/utils";

const CONTROL = "h-11 sm:h-10";
const SELECT_CLASS =
  "h-11 w-full rounded-md border border-input bg-white px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10";

function formValue(form: FormData, name: string, fallback = "") {
  const value = form.get(name);
  return typeof value === "string" ? value : fallback;
}

function FormError({ error, id }: Readonly<{ error: string | null; id?: string }>) {
  if (!error) return null;
  return (
    <p id={id} className="text-sm text-destructive" role="alert">
      {error}
    </p>
  );
}

/** Label above the control with optional helper text wired via aria-describedby. */
function Field({
  label,
  hint,
  optional = false,
  className,
  children,
}: Readonly<{
  label: string;
  hint?: string;
  optional?: boolean;
  className?: string;
  children: (ids: { id: string; describedBy: string | undefined }) => React.ReactNode;
}>) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className="flex items-baseline gap-1.5 text-sm font-medium text-foreground">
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

function SectionTitle({ title, description }: Readonly<{ title: string; description?: string }>) {
  return (
    <div className="md:col-span-2">
      <p className="type-card text-foreground">{title}</p>
      {description ? <p className="mt-1 text-sm leading-6 text-muted-foreground">{description}</p> : null}
    </div>
  );
}

export function SiteJournalCreateForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [cover, setCover] = useState("");
  /** The storage id of the last photo uploaded here, so the preview can tell it from half-typed text. */
  const [uploadedCover, setUploadedCover] = useState("");
  const [uploading, setUploading] = useState(false);
  const [pending, start] = useTransition();
  const showPreview = useFeature(PROJECT_FLAGS.journalCreatePreview);
  const [preview, setPreview] = useState<JournalPreviewValues>(EMPTY_JOURNAL_PREVIEW);
  const formCard = (
    <div className="w-full rounded-lg border border-border bg-white p-3.5 sm:p-4">
      <form
        className="grid gap-4 sm:gap-5 md:grid-cols-2"
        onInput={(event) => {
          if (showPreview) setPreview(previewValuesFromForm(event.currentTarget));
        }}
        onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          start(async () => {
            const result = await createSiteJournalAction({
              title: formValue(form, "title"),
              description: formValue(form, "description"),
              cover_media: cover || formValue(form, "cover_media"),
              project_type: formValue(form, "project_type"),
              city: formValue(form, "city"),
              region: formValue(form, "region"),
              budget_range: formValue(form, "budget_range"),
              timeline_start_date: formValue(form, "timeline_start_date"),
              tags: formValue(form, "tags")
                .split(",")
                .map((item) => item.trim())
                .filter(Boolean),
              visibility: formValue(form, "visibility", "public"),
            });
            if (!result.ok) setError(result.error);
            else router.push(siteJournalPath(result.id ?? ""));
          });
        }}
      >
        <SectionTitle title="The site" description="What this journal is about. You can edit details later." />
        <Field label="Journal title" className="md:col-span-2">
          {({ id }) => (
            <Input id={id} name="title" required placeholder="e.g. Villa fit-out, Whitefield" className={CONTROL} />
          )}
        </Field>
        <Field label="Project type" optional>
          {({ id }) => <Input id={id} name="project_type" placeholder="Residential construction" className={CONTROL} />}
        </Field>
        <Field label="Budget range" optional>
          {({ id }) => <Input id={id} name="budget_range" placeholder="e.g. ₹40–60 L" className={CONTROL} />}
        </Field>
        <Field label="City" optional>
          {({ id }) => <Input id={id} name="city" autoComplete="address-level2" className={CONTROL} />}
        </Field>
        <Field label="Region / state" optional>
          {({ id }) => <Input id={id} name="region" autoComplete="address-level1" className={CONTROL} />}
        </Field>

        <div className="border-t border-border pt-5 md:col-span-2">
          <p className="type-card text-foreground">Timeline and visibility</p>
        </div>
        <Field label="Start date" hint="When work on site began.">
          {({ id, describedBy }) => (
            <Input id={id} name="timeline_start_date" type="date" required aria-describedby={describedBy} className={CONTROL} />
          )}
        </Field>
        <Field label="Visibility" hint="Published only after the Tatva team reviews it.">
          {({ id, describedBy }) => (
            <select id={id} name="visibility" className={SELECT_CLASS} aria-describedby={describedBy}>
              <option value="public">Public</option>
              <option value="unlisted">Unlisted</option>
              <option value="private">Private</option>
            </select>
          )}
        </Field>
        <Field label="Tags" optional hint="Comma separated." className="md:col-span-2">
          {({ id, describedBy }) => <Input id={id} name="tags" aria-describedby={describedBy} className={CONTROL} />}
        </Field>

        <div className="border-t border-border pt-5 md:col-span-2">
          <p className="type-card text-foreground">Cover and description</p>
        </div>
        <Field
          label="Cover photo"
          optional
          hint="Upload a JPG, PNG, WebP or GIF from this device, or paste an image link."
          className="md:col-span-2"
        >
          {({ id, describedBy }) => (
            <JournalCoverPicker
              id={id}
              describedBy={describedBy}
              value={cover}
              onChange={setCover}
              uploading={uploading}
              status={uploading ? "Uploading photo…" : cover !== "" && cover === uploadedCover ? "Photo uploaded and attached." : ""}
              onFile={(file) => {
                setUploading(true);
                start(async () => {
                  const data = new FormData();
                  data.set("file", file);
                  data.set("kind", "journal");
                  const uploaded = await uploadPublicMedia(data);
                  setUploading(false);
                  if (!uploaded.ok) setError(uploaded.error);
                  else {
                    setCover(uploaded.id ?? "");
                    setUploadedCover(uploaded.id ?? "");
                  }
                });
              }}
            />
          )}
        </Field>
        <Field label="What this journal will track" optional className="md:col-span-2">
          {({ id }) => (
            <Textarea
              id={id}
              name="description"
              placeholder="Scope, phases, the decisions you expect to log each week"
              className="min-h-28"
            />
          )}
        </Field>

        <div className="space-y-3 border-t border-border pt-5 md:col-span-2">
          <FormError error={error} />
          <Button type="submit" disabled={pending} aria-busy={pending} className="h-11 w-full sm:h-10 sm:w-auto sm:px-5">
            {pending ? (uploading ? "Uploading…" : "Saving…") : "Create draft journal"}
          </Button>
        </div>
      </form>
    </div>
  );
  if (!showPreview) return formCard;
  return (
    <div className="grid w-full gap-5 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start lg:gap-8">
      {formCard}
      <div className="lg:sticky lg:top-20">
        <JournalCreatePreview values={preview} cover={cover} coverUploaded={cover !== "" && cover === uploadedCover} />
      </div>
    </div>
  );
}

/** Values an entry form starts from (empty when composing a new entry). */
export type EntryFormDefaults = {
  weekNumber?: number;
  entryType?: string;
  title?: string;
  content?: string;
  riskLevel?: RiskLevel;
  tags?: string[];
  city?: string;
  region?: string;
  media?: JournalMedia[];
};

function isMemberEntryType(value: string | undefined): value is (typeof MEMBER_ENTRY_TYPES)[number] {
  return (MEMBER_ENTRY_TYPES as readonly string[]).includes(value ?? "");
}

/**
 * The weekly entry form, used to compose a new entry and to correct one.
 * `onSave` receives the payload the entry actions accept.
 */
function SiteJournalEntryForm({
  defaults,
  submitLabel,
  savedMessage,
  resetAfterSave,
  draftSlug,
  draftUserId,
  onSave,
  onCancel,
}: Readonly<{
  defaults?: EntryFormDefaults;
  submitLabel: string;
  savedMessage: string;
  resetAfterSave: boolean;
  /** Keep an unpublished draft on this device, scoped to this journal (new entries only). */
  draftSlug?: string;
  /** The signed-in member the draft belongs to. Without it no draft is kept. */
  draftUserId?: string | null;
  onSave: (payload: Record<string, unknown>) => Promise<{ ok: true } | { ok: false; error: string }>;
  onCancel?: () => void;
}>) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState(false);
  const [media, setMedia] = useState<JournalMedia[]>(defaults?.media ?? []);
  const [uploading, setUploading] = useState(false);
  const [detail, setDetail] = useState(defaults?.content ?? "");
  const writingAids = useFeature(PROJECT_FLAGS.journalEntryDraft);
  const formRef = useRef<HTMLFormElement>(null);
  const mediaRef = useRef<JournalMedia[]>(defaults?.media ?? []);
  const countId = useId();
  const updateMedia = useCallback((next: JournalMedia[]) => {
    mediaRef.current = next;
    setMedia(next);
  }, []);
  const onRestore = useCallback(
    (restored: { media: JournalMedia[]; content: string }) => {
      updateMedia(restored.media);
      setDetail(restored.content);
    },
    [updateMedia],
  );
  const draft = useEntryDraft({
    slug: writingAids ? draftSlug : undefined,
    userId: draftUserId,
    formRef,
    mediaRef,
    onRestore,
  });
  const busy = pending || uploading;
  let buttonLabel = submitLabel;
  if (pending) buttonLabel = "Saving…";
  else if (uploading) buttonLabel = "Uploading…";
  return (
    <form
      ref={formRef}
      className="grid gap-4 md:grid-cols-2"
      onInput={() => draft.schedule()}
      onKeyDown={(event) => {
        // Ctrl/Cmd + Enter publishes from any field, as in most editors.
        if (writingAids && event.key === "Enter" && (event.metaKey || event.ctrlKey) && !busy) {
          event.preventDefault();
          event.currentTarget.requestSubmit();
        }
      }}
      onSubmit={(event) => {
        event.preventDefault();
        if (uploading) return;
        const formElement = event.currentTarget;
        const form = new FormData(formElement);
        setSaved(false);
        start(async () => {
          const result = await onSave({
            week_number: formValue(form, "week_number"),
            entry_type: formValue(form, "entry_type"),
            title: formValue(form, "title"),
            content: formValue(form, "content"),
            risk_level: formValue(form, "risk_level", "low"),
            tags: formValue(form, "tags")
              .split(",")
              .map((item) => item.trim())
              .filter(Boolean),
            location_context: {
              city: formValue(form, "location_city"),
              region: formValue(form, "location_region"),
            },
            media: media.map((item) => ({ type: item.type, url: item.url, caption: item.caption?.trim() || undefined })),
          });
          if (!result.ok) setError(result.error);
          else {
            setError(null);
            setSaved(true);
            draft.clear();
            if (resetAfterSave) {
              formElement.reset();
              updateMedia([]);
              setDetail("");
            }
          }
        });
      }}
    >
      <Field label="Week number">
        {({ id }) => (
          <Input
            id={id}
            name="week_number"
            type="number"
            inputMode="numeric"
            min={1}
            max={500}
            required
            defaultValue={defaults?.weekNumber}
            className={CONTROL}
          />
        )}
      </Field>
      <Field label="Entry type">
        {({ id }) => (
          <select
            id={id}
            name="entry_type"
            className={SELECT_CLASS}
            defaultValue={isMemberEntryType(defaults?.entryType) ? defaults?.entryType : "Execution Update"}
          >
            {MEMBER_ENTRY_TYPES.map((type) => (
              <option key={type} value={type}>
                {entryTypeLabel(type)}
              </option>
            ))}
          </select>
        )}
      </Field>
      <Field label="What changed this week" className="md:col-span-2">
        {({ id }) => <Input id={id} name="title" required maxLength={300} defaultValue={defaults?.title} className={CONTROL} />}
      </Field>
      <Field label="Detail" className="md:col-span-2">
        {({ id }) => (
          <>
            <Textarea
              id={id}
              name="content"
              required
              maxLength={20000}
              defaultValue={defaults?.content}
              onChange={(event) => setDetail(event.target.value)}
              aria-describedby={writingAids ? countId : undefined}
              placeholder="Procurement, labour, milestone or risk detail"
              className="min-h-32"
            />
            {writingAids ? <EntryWordCount id={countId} text={detail} max={20000} /> : null}
          </>
        )}
      </Field>
      <Field label="Risk level">
        {({ id }) => (
          <select id={id} name="risk_level" className={SELECT_CLASS} defaultValue={defaults?.riskLevel ?? "low"}>
            <option value="low">Low risk</option>
            <option value="medium">Medium risk</option>
            <option value="high">High risk</option>
          </select>
        )}
      </Field>
      <Field label="Tags" optional hint="Comma separated.">
        {({ id, describedBy }) => (
          <Input id={id} name="tags" defaultValue={defaults?.tags?.join(", ")} aria-describedby={describedBy} className={CONTROL} />
        )}
      </Field>
      <Field label="Site city" optional>
        {({ id }) => <Input id={id} name="location_city" maxLength={80} defaultValue={defaults?.city} className={CONTROL} />}
      </Field>
      <Field label="Site region" optional>
        {({ id }) => <Input id={id} name="location_region" maxLength={80} defaultValue={defaults?.region} className={CONTROL} />}
      </Field>
      <div className="md:col-span-2">
        <JournalMediaPicker
          value={media}
          onChange={(next) => {
            updateMedia(next);
            draft.schedule();
          }}
          onBusyChange={setUploading}
        />
      </div>
      <div className="space-y-3 border-t border-border pt-4 md:col-span-2">
        {draft.enabled ? <EntryDraftStatus status={draft.status} onDiscard={draft.discard} /> : null}
        <FormError error={error} />
        {saved && !error ? (
          <p className="text-sm text-success" role="status">
            {savedMessage}
          </p>
        ) : null}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button type="submit" disabled={busy} aria-busy={busy} className="h-11 w-full sm:h-10 sm:w-auto sm:px-5">
            {buttonLabel}
          </Button>
          {onCancel ? (
            <Button type="button" variant="outline" disabled={pending} onClick={onCancel} className="h-11 w-full sm:h-10 sm:w-auto">
              Cancel
            </Button>
          ) : null}
          {writingAids ? (
            <p className="hidden self-center text-xs text-muted-foreground sm:ml-auto sm:block">
              <kbd className="rounded border border-border bg-surface-muted px-1 font-sans">Ctrl</kbd> +{" "}
              <kbd className="rounded border border-border bg-surface-muted px-1 font-sans">Enter</kbd> to {submitLabel.toLowerCase()}
            </p>
          ) : null}
        </div>
      </div>
    </form>
  );
}

export function SiteJournalEntryComposer({
  slug,
  viewerId,
  defaults,
  startCollapsed = false,
}: Readonly<{
  slug: string;
  viewerId?: string | null;
  /** What a new entry starts from: the site's current week and the journal's own city and region. */
  defaults?: EntryFormDefaults;
  /** Start as one button, so the timeline is not pushed below an empty form (a journal with entries). */
  startCollapsed?: boolean;
}>) {
  const router = useRouter();
  const writingAids = useFeature(PROJECT_FLAGS.journalEntryDraft);
  const [open, setOpen] = useState(!startCollapsed);
  // An unpublished entry kept on this device opens the form for good, so it is never folded out of sight.
  const draftKept = useStoredEntryDraft(writingAids ? slug : undefined, viewerId);
  if (draftKept && !open) setOpen(true);
  const formWrap = useRef<HTMLDivElement>(null);
  const focusOnOpen = useRef(false);
  useEffect(() => {
    // The button that opened the form is gone: keyboard and screen reader users continue in its first field.
    if (!open || !focusOnOpen.current) return;
    focusOnOpen.current = false;
    formWrap.current?.querySelector<HTMLElement>("input, select, textarea")?.focus();
  }, [open]);
  if (!open) {
    return (
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <div className="min-w-0">
          <h2 className="type-section">Add a weekly entry</h2>
          <p className="mt-0.5 text-sm leading-6 text-muted-foreground">One entry per update: what changed on site that week.</p>
        </div>
        <Button
          type="button"
          onClick={() => {
            focusOnOpen.current = true;
            setOpen(true);
          }}
          className="h-11 w-full shrink-0 sm:h-10 sm:w-auto sm:px-5"
        >
          Add this week&apos;s entry
        </Button>
      </div>
    );
  }
  return (
    <div ref={formWrap} className="rounded-lg border border-border bg-white p-3.5 sm:p-4">
      <h2 className="type-section">Add a weekly entry</h2>
      <p className="mt-1 mb-5 text-sm leading-6 text-muted-foreground">
        One entry per update. Be specific about what changed on site this week. You can correct or remove your entry
        later.
      </p>
      <SiteJournalEntryForm
        defaults={defaults}
        submitLabel="Publish week"
        savedMessage="Week added to the timeline."
        resetAfterSave
        draftSlug={slug}
        draftUserId={viewerId}
        onSave={async (payload) => {
          const result = await addSiteJournalEntryAction(slug, payload);
          if (result.ok) router.refresh();
          return result;
        }}
      />
    </div>
  );
}

/** Inline editor for an entry the viewer wrote. */
export function SiteJournalEntryEditor({
  slug,
  entryId,
  defaults,
  onDone,
}: Readonly<{ slug: string; entryId: string; defaults: EntryFormDefaults; onDone: () => void }>) {
  const router = useRouter();
  return (
    <SiteJournalEntryForm
      defaults={defaults}
      submitLabel="Save entry"
      savedMessage="Entry updated."
      resetAfterSave={false}
      onCancel={onDone}
      onSave={async (payload) => {
        const result = await updateSiteJournalEntryAction(slug, entryId, payload);
        if (result.ok) {
          router.refresh();
          onDone();
        }
        return result;
      }}
    />
  );
}

export function SubmitJournalButton({ slug }: Readonly<{ slug: string }>) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-2">
      {/* Full width on phones, as the owner toolbar's other buttons are. */}
      <Button
        type="button"
        className="h-11 w-full sm:h-9 sm:w-auto"
        disabled={pending}
        aria-busy={pending}
        onClick={() =>
          start(async () => {
            const result = await submitSiteJournalAction(slug);
            if (!result.ok) setError(result.error);
            else router.refresh();
          })
        }
      >
        {pending ? "Submitting…" : "Submit for review"}
      </Button>
      <FormError error={error} />
    </div>
  );
}

function NoteBody({ note }: Readonly<{ note: FieldNoteView }>) {
  return (
    <div className="min-w-0 flex-1">
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
        <span className="font-semibold text-foreground">{note.author_name}</span>
        {/* Relative words only after hydration: the server and the browser render at different moments. */}
        <JournalTime value={note.created_at} className="text-xs text-muted-foreground" />
      </p>
      <p
        className={cn(
          "mt-0.5 whitespace-pre-line break-words text-sm leading-6",
          note.deleted ? "italic text-muted-foreground" : "text-text-secondary",
        )}
      >
        {note.content}
      </p>
    </div>
  );
}

export function EntryFieldNotes({
  slug,
  entryId,
  notes,
  notesFailed = false,
  signedIn,
  viewerId,
}: Readonly<{
  slug: string;
  entryId: string;
  notes: FieldNoteView[];
  /** The notes could not be read, so an empty list does not mean there are none. */
  notesFailed?: boolean;
  signedIn: boolean;
  viewerId?: string | null;
}>) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const inputId = useId();
  const count = notes.length;
  return (
    <div className="space-y-3">
      <p className="type-micro">
        Field notes{count > 0 ? <span className="ml-1.5 normal-case tracking-normal">· {count}</span> : null}
      </p>
      {count === 0 ? (
        <p className="text-sm text-muted-foreground">
          {notesFailed
            ? "Field notes could not be loaded just now. Reload the page to try again."
            : "No field notes yet. Signed-in members can add short observations to this week’s entry."}
        </p>
      ) : (
        <ul className="space-y-4">
          {notes.map((note) => (
            <li key={note.id}>
              <div className="flex gap-3">
                <InitialsAvatar
                  initials={initialsFromName(note.author_name)}
                  hue={hueFromId(note.identity_key)}
                  size={32}
                  src={note.avatar_path}
                />
                <div className="min-w-0 flex-1">
                  <NoteBody note={note} />
                  {viewerId === note.identity_key && !note.deleted ? (
                    <button
                      type="button"
                      className="-ml-1 mt-0.5 inline-flex min-h-11 items-center rounded px-1 text-xs font-medium text-destructive underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 sm:min-h-7"
                      disabled={pending}
                      onClick={() =>
                        start(async () => {
                          const result = await deleteFieldNoteAction(slug, entryId, note.id);
                          if (!result.ok) setError(result.error);
                          else router.refresh();
                        })
                      }
                    >
                      Remove
                    </button>
                  ) : null}
                  {note.replies.length > 0 ? (
                    <ul className="mt-3 space-y-3 border-l-2 border-border pl-3">
                      {note.replies.map((reply) => (
                        <li key={reply.id} className="flex gap-2.5">
                          <CornerDownRight className="mt-1 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                          <NoteBody note={reply} />
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {signedIn ? (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            const formElement = event.currentTarget;
            const form = new FormData(formElement);
            start(async () => {
              const result = await addFieldNoteAction(slug, entryId, {
                content: formValue(form, "content"),
              });
              if (!result.ok) setError(result.error);
              else {
                setError(null);
                formElement.reset();
                router.refresh();
              }
            });
          }}
        >
          <label htmlFor={inputId} className="sr-only">
            Add a field note
          </label>
          <Textarea id={inputId} name="content" required placeholder="Add a field note" className="min-h-16" />
          <div className="flex justify-end">
            <Button type="submit" size="sm" variant="outline" disabled={pending} aria-busy={pending} className="h-11 sm:h-8">
              {pending ? "Posting…" : "Post note"}
            </Button>
          </div>
        </form>
      ) : (
        <p className="text-xs text-muted-foreground">
          <Link
            href={`/auth/sign-in?next=${encodeURIComponent(siteJournalPath(slug))}`}
            className="inline-flex min-h-11 items-center font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0"
          >
            Sign in to add a field note
          </Link>
        </p>
      )}
      <FormError error={error} />
    </div>
  );
}
