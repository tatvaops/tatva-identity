"use server";

import { revalidatePath } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { fail, requireUser, type ActionResult } from "@/lib/actions/shared";
import { limitAction, notify } from "@/lib/actions/notify";
import { slugify } from "@/lib/domain/slug";
import {
  canAddEntry,
  canChangeEntries,
  canDeleteJournal,
  canEditJournalDetails,
  canSubmitJournal,
  coverMediaAcceptable,
  createFieldNoteSchema,
  createSiteJournalEntrySchema,
  createSiteJournalSchema,
  inviteContributorSchema,
  isIsoDate,
  normalizeInviteHandle,
  prepareEntryMedia,
  updateSiteJournalEntrySchema,
  updateSiteJournalSchema,
  journalMediaSchema,
  type JournalMedia,
  type JournalStatus,
} from "@/lib/domain/site-journal";
import { SITE_JOURNALS_PATH, siteJournalPath } from "@/lib/domain/site-journal-routes";
import { isUuid } from "@/lib/domain/messaging-rules";
import { OPERATOR_NAME } from "@/lib/trust/content";

/**
 * Site journal writes. Row level security, column grants and triggers in
 * supabase/migrations/20261207091000_social_and_journals.sql are the security
 * boundary; the checks here give people a clear message before the database
 * refuses, and every write confirms that a row was actually changed.
 */

const SLUG_PATTERN = /^[a-z0-9][a-z0-9_-]{0,160}$/i;

type JournalRef = { id: string; slug: string; title: string; status: JournalStatus; owner_id: string };

function revalidateJournals(slug?: string) {
  revalidatePath(SITE_JOURNALS_PATH);
  revalidatePath("/admin/site-journals");
  if (slug) revalidatePath(siteJournalPath(slug));
}

function cleanText(value: string | undefined) {
  const trimmed = value?.trim() ?? "";
  return trimmed ? trimmed : null;
}

function cleanTags(tags: string[] | undefined) {
  return [...new Set((tags ?? []).map((tag) => tag.trim()).filter(Boolean))].slice(0, 20);
}

/** A journal the caller can read through the tables (owner, accepted contributor, or public). */
async function loadJournal(supabase: SupabaseClient, slug: string): Promise<JournalRef | null> {
  if (!SLUG_PATTERN.test(slug)) return null;
  const { data } = await supabase.from("site_journals").select("id, slug, title, status, owner_id").eq("slug", slug).maybeSingle();
  return (data as JournalRef | null) ?? null;
}

async function isAcceptedContributor(supabase: SupabaseClient, journalId: string, userId: string) {
  const { data } = await supabase
    .from("site_journal_contributors")
    .select("status")
    .eq("journal_id", journalId)
    .eq("profile_id", userId)
    .maybeSingle();
  return data?.status === "accepted";
}

function storedMedia(value: unknown): JournalMedia[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const parsed = journalMediaSchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

// ---------------------------------------------------------------------------
// Journals
// ---------------------------------------------------------------------------

export async function createSiteJournalAction(input: unknown): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId || !auth.ctx.profile) return fail(auth.error ?? "Unavailable");
  const limited = await limitAction(`site-journal-create:${auth.ctx.userId}`, 8, 60_000);
  if (limited) return limited;
  const parsed = createSiteJournalSchema.safeParse(input);
  if (!parsed.success) return fail("Enter a title, start date and the project facts you have.");
  const start = parsed.data.timeline_start_date.slice(0, 10);
  if (!isIsoDate(start)) return fail("Enter a valid start date.");
  if (!coverMediaAcceptable(parsed.data.cover_media ?? "", { userId: auth.ctx.userId })) {
    return fail("Use an https image link or upload a cover photo from this device.");
  }
  const slug = slugify(parsed.data.title, "journal");
  // The database adds the owner's contributor row and starts every journal as a clean draft.
  const inserted = await auth.supabase
    .from("site_journals")
    .insert({
      slug,
      title: parsed.data.title,
      description: cleanText(parsed.data.description),
      cover_media: cleanText(parsed.data.cover_media),
      project_type: cleanText(parsed.data.project_type),
      city: cleanText(parsed.data.city),
      region: cleanText(parsed.data.region),
      budget_range: cleanText(parsed.data.budget_range),
      timeline_start_date: start,
      visibility: parsed.data.visibility ?? "public",
      owner_id: auth.ctx.userId,
      tags: cleanTags(parsed.data.tags),
      status: "draft",
    })
    .select("id, slug")
    .single();
  if (inserted.error || !inserted.data) return fail("Could not create that journal.");
  revalidateJournals(inserted.data.slug);
  return { ok: true, id: inserted.data.slug };
}

/** Owner: change the descriptive fields while the journal is a draft or in review. */
export async function updateSiteJournalAction(slug: string, input: unknown): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const limited = await limitAction(`site-journal-edit:${auth.ctx.userId}`, 20, 60_000);
  if (limited) return limited;
  const parsed = updateSiteJournalSchema.safeParse(input);
  if (!parsed.success) return fail("Enter a title, a start date and a visibility.");
  if (!isIsoDate(parsed.data.timeline_start_date)) return fail("Enter a valid start date.");
  const journal = await loadJournal(auth.supabase, slug);
  if (!journal) return fail("That journal is not available.");
  if (journal.owner_id !== auth.ctx.userId) return fail("Only the owner can edit this journal.");
  if (!canEditJournalDetails(journal.status)) {
    return fail(`Only ${OPERATOR_NAME} can change a published or archived journal.`);
  }
  const current = await auth.supabase.from("site_journals").select("cover_media").eq("id", journal.id).maybeSingle();
  if (!coverMediaAcceptable(parsed.data.cover_media ?? "", { userId: auth.ctx.userId, current: current.data?.cover_media ?? null })) {
    return fail("Use an https image link or upload a cover photo from this device.");
  }
  const updated = await auth.supabase
    .from("site_journals")
    .update({
      title: parsed.data.title,
      description: cleanText(parsed.data.description),
      cover_media: cleanText(parsed.data.cover_media),
      project_type: cleanText(parsed.data.project_type),
      city: cleanText(parsed.data.city),
      region: cleanText(parsed.data.region),
      budget_range: cleanText(parsed.data.budget_range),
      timeline_start_date: parsed.data.timeline_start_date,
      tags: cleanTags(parsed.data.tags),
      visibility: parsed.data.visibility,
    })
    .eq("id", journal.id)
    .eq("owner_id", auth.ctx.userId)
    .in("status", ["draft", "pending_review"])
    .select("id");
  if (updated.error || (updated.data ?? []).length !== 1) return fail("Could not save those changes.");
  revalidateJournals(journal.slug);
  return { ok: true, id: journal.slug };
}

/** Owner: delete a draft journal with its entries, contributors and notes. */
export async function deleteSiteJournalAction(slug: string): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const limited = await limitAction(`site-journal-delete:${auth.ctx.userId}`, 10, 60_000);
  if (limited) return limited;
  const journal = await loadJournal(auth.supabase, slug);
  if (!journal) return fail("That journal is not available.");
  if (journal.owner_id !== auth.ctx.userId) return fail("Only the owner can delete this journal.");
  if (!canDeleteJournal(journal.status)) return fail("Only draft journals can be deleted.");
  const deleted = await auth.supabase
    .from("site_journals")
    .delete()
    .eq("id", journal.id)
    .eq("owner_id", auth.ctx.userId)
    .eq("status", "draft")
    .select("id");
  if (deleted.error || (deleted.data ?? []).length !== 1) return fail("Could not delete that journal.");
  revalidateJournals(journal.slug);
  return { ok: true };
}

export async function submitSiteJournalAction(slug: string): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const limited = await limitAction(`site-journal-submit:${auth.ctx.userId}`, 10, 60_000);
  if (limited) return limited;
  const journal = await loadJournal(auth.supabase, slug);
  if (!journal) return fail("That journal is not available.");
  if (journal.owner_id !== auth.ctx.userId) return fail("Only the owner can submit this journal for review.");
  if (!canSubmitJournal(journal.status)) return fail("This journal is already in review or published.");
  const updated = await auth.supabase
    .from("site_journals")
    .update({ status: "pending_review" })
    .eq("id", journal.id)
    .eq("owner_id", auth.ctx.userId)
    .eq("status", "draft")
    .select("id");
  if (updated.error || (updated.data ?? []).length !== 1) return fail("Could not submit that journal.");
  revalidateJournals(journal.slug);
  return { ok: true, id: journal.slug };
}

// ---------------------------------------------------------------------------
// Entries
// ---------------------------------------------------------------------------

function entryPayload(data: ReturnType<typeof createSiteJournalEntrySchema.parse>, media: JournalMedia[]) {
  const loc = data.location_context;
  return {
    week_number: data.week_number,
    entry_type: data.entry_type,
    title: data.title,
    content: data.content,
    media,
    location_city: cleanText(loc?.city),
    location_region: cleanText(loc?.region),
    location_area: cleanText(loc?.area),
    risk_level: data.risk_level ?? "low",
    tags: cleanTags(data.tags),
  };
}

export async function addSiteJournalEntryAction(slug: string, input: unknown): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const limited = await limitAction(`site-journal-entry:${auth.ctx.userId}`, 20, 60_000);
  if (limited) return limited;
  const parsed = createSiteJournalEntrySchema.safeParse(input);
  if (!parsed.success) return fail("Enter the week, type, title and what happened on site.");
  const journal = await loadJournal(auth.supabase, slug);
  if (!journal) return fail("That journal is not available.");
  if (!canAddEntry(journal.status)) return fail("This journal is archived.");
  const member =
    journal.owner_id === auth.ctx.userId || (await isAcceptedContributor(auth.supabase, journal.id, auth.ctx.userId));
  if (!member) return fail("Only the owner or a contributor can add a weekly entry.");
  const media = prepareEntryMedia(parsed.data.media ?? [], { userId: auth.ctx.userId });
  if (!media.ok) return fail(media.error);
  // AI-labelled text and discussion references are operator-only (Admin → Site journals).
  const inserted = await auth.supabase
    .from("site_journal_entries")
    .insert({ journal_id: journal.id, created_by: auth.ctx.userId, ...entryPayload(parsed.data, media.media) })
    .select("id")
    .single();
  if (inserted.error || !inserted.data) return fail("Could not save that weekly entry.");
  revalidateJournals(journal.slug);
  return { ok: true, id: journal.slug };
}

/** Author: correct an entry while the journal is not archived. */
export async function updateSiteJournalEntryAction(slug: string, entryId: string, input: unknown): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  if (!isUuid(entryId)) return fail("That entry is not available.");
  const limited = await limitAction(`site-journal-entry-edit:${auth.ctx.userId}`, 30, 60_000);
  if (limited) return limited;
  const parsed = updateSiteJournalEntrySchema.safeParse(input);
  if (!parsed.success) return fail("Enter the week, type, title and what happened on site.");
  const journal = await loadJournal(auth.supabase, slug);
  if (!journal) return fail("That journal is not available.");
  if (!canChangeEntries(journal.status)) return fail("This journal is archived.");
  const entry = await auth.supabase
    .from("site_journal_entries")
    .select("id, created_by, media")
    .eq("id", entryId)
    .eq("journal_id", journal.id)
    .maybeSingle();
  if (!entry.data) return fail("That entry is not available.");
  if (entry.data.created_by !== auth.ctx.userId) return fail("Only the person who wrote this entry can edit it.");
  const media = prepareEntryMedia(parsed.data.media ?? [], { userId: auth.ctx.userId, existing: storedMedia(entry.data.media) });
  if (!media.ok) return fail(media.error);
  const updated = await auth.supabase
    .from("site_journal_entries")
    .update(entryPayload(parsed.data, media.media))
    .eq("id", entryId)
    .eq("journal_id", journal.id)
    .eq("created_by", auth.ctx.userId)
    .select("id");
  if (updated.error || (updated.data ?? []).length !== 1) return fail("Could not save that entry.");
  revalidateJournals(journal.slug);
  return { ok: true, id: entryId };
}

/** Author or journal owner: remove an entry (and its field notes) while the journal is not archived. */
export async function deleteSiteJournalEntryAction(slug: string, entryId: string): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  if (!isUuid(entryId)) return fail("That entry is not available.");
  const limited = await limitAction(`site-journal-entry-delete:${auth.ctx.userId}`, 20, 60_000);
  if (limited) return limited;
  const journal = await loadJournal(auth.supabase, slug);
  if (!journal) return fail("That journal is not available.");
  if (!canChangeEntries(journal.status)) return fail("This journal is archived.");
  const entry = await auth.supabase
    .from("site_journal_entries")
    .select("id, created_by")
    .eq("id", entryId)
    .eq("journal_id", journal.id)
    .maybeSingle();
  if (!entry.data) return fail("That entry is not available.");
  if (entry.data.created_by !== auth.ctx.userId && journal.owner_id !== auth.ctx.userId) {
    return fail("Only the author or the journal owner can remove this entry.");
  }
  const deleted = await auth.supabase
    .from("site_journal_entries")
    .delete()
    .eq("id", entryId)
    .eq("journal_id", journal.id)
    .select("id");
  if (deleted.error || (deleted.data ?? []).length !== 1) return fail("Could not remove that entry.");
  revalidateJournals(journal.slug);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Contributors
// ---------------------------------------------------------------------------

/** Owner: invite a member by handle. They become a contributor only after accepting. */
export async function inviteSiteJournalContributorAction(slug: string, input: unknown): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const limited = await limitAction(`site-journal-invite:${auth.ctx.userId}`, 20, 10 * 60_000);
  if (limited) return limited;
  const parsed = inviteContributorSchema.safeParse(input);
  if (!parsed.success) return fail("Enter the person's IDENTITI handle.");
  const handle = normalizeInviteHandle(parsed.data.handle);
  if (!handle) return fail("Enter an IDENTITI handle, for example ravi-kumar, or paste their profile link.");
  const journal = await loadJournal(auth.supabase, slug);
  if (!journal) return fail("That journal is not available.");
  if (journal.owner_id !== auth.ctx.userId) return fail("Only the owner can invite contributors.");
  if (journal.status === "archived") return fail("This journal is archived.");

  const resolved = await auth.supabase.rpc("identity_resolve_handle", { p_handle: handle });
  const personId = typeof resolved.data === "string" ? resolved.data : null;
  if (resolved.error || !personId || !isUuid(personId)) return fail("No member has that handle.");
  if (personId === auth.ctx.userId) return fail("You already own this journal.");

  const existing = await auth.supabase
    .from("site_journal_contributors")
    .select("status")
    .eq("journal_id", journal.id)
    .eq("profile_id", personId)
    .maybeSingle();
  if (existing.data) return fail(existing.data.status === "accepted" ? "That person already contributes." : "That person is already invited.");

  const inserted = await auth.supabase
    .from("site_journal_contributors")
    .insert({ journal_id: journal.id, profile_id: personId, role: cleanText(parsed.data.role) })
    .select("profile_id")
    .single();
  if (inserted.error?.code === "23505") return fail("That person is already invited.");
  // Blocks, hidden profiles and restricted journals are refused by the database.
  if (inserted.error || !inserted.data) return fail("You cannot invite this person.");

  const ownerName = auth.ctx.profile?.fullName?.trim() || "A member";
  await notify(
    auth.supabase,
    personId,
    "journal",
    `${ownerName} invited you to contribute to a site journal`,
    `"${journal.title.slice(0, 120)}". Accept or decline under Site journals.`,
    `${SITE_JOURNALS_PATH}#invitations`,
  );
  revalidateJournals(journal.slug);
  return { ok: true, id: personId };
}

/** Invitee: accept or decline an open invitation. */
export async function respondToSiteJournalInvitationAction(journalId: string, accept: boolean): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  if (!isUuid(journalId)) return fail("That invitation is no longer open.");
  const limited = await limitAction(`site-journal-respond:${auth.ctx.userId}`, 30, 60_000);
  if (limited) return limited;
  const invitations = await auth.supabase.rpc("journal_my_invitations");
  const invitation = (Array.isArray(invitations.data) ? (invitations.data as { journal_id: string; slug: string }[]) : []).find(
    (row) => row.journal_id === journalId,
  );
  if (invitations.error || !invitation) return fail("That invitation is no longer open.");

  if (accept) {
    const updated = await auth.supabase
      .from("site_journal_contributors")
      .update({ status: "accepted" })
      .eq("journal_id", journalId)
      .eq("profile_id", auth.ctx.userId)
      .eq("status", "invited")
      .select("journal_id");
    if (updated.error || (updated.data ?? []).length !== 1) return fail("Could not accept that invitation.");
    const journal = await auth.supabase.from("site_journals").select("owner_id, title").eq("id", journalId).maybeSingle();
    const name = auth.ctx.profile?.fullName?.trim() || "A member";
    if (journal.data?.owner_id) {
      await notify(
        auth.supabase,
        journal.data.owner_id as string,
        "journal",
        `${name} joined your site journal`,
        `"${String(journal.data.title ?? "").slice(0, 120)}" now has a new contributor.`,
        siteJournalPath(invitation.slug),
      );
    }
  } else {
    const deleted = await auth.supabase
      .from("site_journal_contributors")
      .delete()
      .eq("journal_id", journalId)
      .eq("profile_id", auth.ctx.userId)
      .eq("status", "invited")
      .select("journal_id");
    if (deleted.error || (deleted.data ?? []).length !== 1) return fail("Could not decline that invitation.");
  }
  revalidateJournals(invitation.slug);
  return { ok: true, id: invitation.slug };
}

/** Owner: remove a contributor or withdraw an invitation. The owner's own row stays. */
export async function removeSiteJournalContributorAction(slug: string, profileId: string): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  if (!isUuid(profileId)) return fail("That person is not on this journal.");
  const limited = await limitAction(`site-journal-remove:${auth.ctx.userId}`, 30, 60_000);
  if (limited) return limited;
  const journal = await loadJournal(auth.supabase, slug);
  if (!journal) return fail("That journal is not available.");
  if (journal.owner_id !== auth.ctx.userId) return fail("Only the owner can remove contributors.");
  if (profileId === journal.owner_id) return fail("The owner cannot be removed.");
  const deleted = await auth.supabase
    .from("site_journal_contributors")
    .delete()
    .eq("journal_id", journal.id)
    .eq("profile_id", profileId)
    .select("profile_id");
  if (deleted.error || (deleted.data ?? []).length !== 1) return fail("That person is not on this journal.");
  revalidateJournals(journal.slug);
  return { ok: true };
}

/** Contributor: leave a journal. Entries already written stay with the journal. */
export async function leaveSiteJournalAction(slug: string): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const limited = await limitAction(`site-journal-leave:${auth.ctx.userId}`, 10, 60_000);
  if (limited) return limited;
  const journal = await loadJournal(auth.supabase, slug);
  if (!journal) return fail("That journal is not available.");
  if (journal.owner_id === auth.ctx.userId) return fail("Owners cannot leave their own journal.");
  const deleted = await auth.supabase
    .from("site_journal_contributors")
    .delete()
    .eq("journal_id", journal.id)
    .eq("profile_id", auth.ctx.userId)
    .select("profile_id");
  if (deleted.error || (deleted.data ?? []).length !== 1) return fail("You are not a contributor on this journal.");
  revalidateJournals(journal.slug);
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Field notes
// ---------------------------------------------------------------------------

export async function addFieldNoteAction(slug: string, entryId: string, input: unknown): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const limited = await limitAction(`site-journal-note:${auth.ctx.userId}`, 30, 60_000);
  if (limited) return limited;
  if (!isUuid(entryId)) return fail("That entry is not available.");
  const parsed = createFieldNoteSchema.safeParse(input);
  if (!parsed.success) return fail("Write a field note before posting.");
  // Read through the by-slug functions so readers of an unlisted (link-only)
  // journal can take part; the table policies only list public journals.
  const journalRows = await auth.supabase.rpc("journal_get_by_slug", { p_slug: slug });
  const journal = (journalRows.data as { id: string }[] | null)?.[0];
  if (journalRows.error || !journal) return fail("That journal is not available.");
  const entries = await auth.supabase.rpc("journal_entries_for", { p_journal_id: journal.id });
  const entry = (entries.data as { id: string }[] | null)?.find((row) => row.id === entryId);
  if (entries.error || !entry) return fail("That entry is not available.");
  const parentId: string | null = parsed.data.parent_comment_id ?? null;
  if (parentId) {
    if (!isUuid(parentId)) return fail("That reply target is not available.");
    const notes = await auth.supabase.rpc("journal_field_notes_for", { p_entry_ids: [entryId] });
    const parent = (notes.data as { id: string; parent_id: string | null; entry_id: string }[] | null)?.find(
      (row) => row.id === parentId && row.entry_id === entryId,
    );
    if (!parent || parent.parent_id) return fail("Replies are one level only.");
  }
  // The database enforces the one-level rule too (journal_field_note_guard).
  const inserted = await auth.supabase.from("site_journal_field_notes").insert({
    entry_id: entryId,
    parent_id: parentId,
    author_id: auth.ctx.userId,
    content: parsed.data.content,
  });
  if (inserted.error) return fail("Could not post that field note.");
  revalidateJournals(slug);
  return { ok: true, id: entryId };
}

export async function deleteFieldNoteAction(slug: string, entryId: string, commentId: string): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  if (!isUuid(entryId) || !isUuid(commentId)) return fail("That field note is not available.");
  const limited = await limitAction(`site-journal-note-delete:${auth.ctx.userId}`, 30, 60_000);
  if (limited) return limited;
  // The database scrubs the text and stamps the removal time.
  const updated = await auth.supabase
    .from("site_journal_field_notes")
    .update({ deleted_at: new Date().toISOString(), content: "Removed" })
    .eq("id", commentId)
    .eq("entry_id", entryId)
    .eq("author_id", auth.ctx.userId)
    .is("deleted_at", null);
  if (updated.error) return fail("Could not remove that field note.");
  revalidateJournals(slug);
  return { ok: true };
}
