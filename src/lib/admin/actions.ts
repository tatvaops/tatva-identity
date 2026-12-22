"use server";

import { limitAction, notify } from "@/lib/actions/notify";
import { fail, type ActionResult } from "@/lib/actions/shared";
import { requirePlatformAdminResult } from "@/lib/admin/access";
import { isValidThreadSlug, isVantageThreadUrl } from "@/lib/domain/forum";
import { isReportResolution, reportResolutionRefusal } from "@/lib/domain/reports";
import { publicMediaUrl } from "@/lib/media/public-url";
import { isSafeStoragePath } from "@/lib/media/upload-rules";
import {
  consoleRefusalMessage,
  isOrganisationCheck,
  isProfileCheck,
  isUuid,
  parseBoundedNumber,
  parseEvidenceNote,
  parseGstin,
  parseOptionalText,
  parseOptionalWebsite,
  PROFILE_CHECK_FLAGS,
  type OrganisationCheck,
  type ProfileCheck,
} from "@/features/admin/admin-trust";
import { revalidatePath, updateTag } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";

function revalidateAdmin() {
  revalidatePath("/admin", "layout");
  revalidatePath("/");
  revalidatePath("/people");
  revalidatePath("/professionals");
  revalidatePath("/gig-workers");
  revalidatePath("/companies");
  revalidatePath("/service-brands");
  revalidatePath("/product-brands");
  revalidatePath("/feed");
  revalidatePath("/jobs");
  revalidatePath("/gigs");
  revalidatePath("/projects");
  revalidatePath("/forums");
  revalidatePath("/search");
  updateTag("identiti-brands-service_brand");
  updateTag("identiti-brands-product_brand");
}

function optionalMediaRef(value: string): { ok: true; value: string | null } | { ok: false; error: string } {
  const trimmed = value.trim();
  if (!trimmed) return { ok: true, value: null };
  if (trimmed.startsWith("https://")) {
    try {
      return { ok: true, value: new URL(trimmed).toString() };
    } catch {
      return { ok: false, error: "Enter a valid https URL." };
    }
  }
  if (isSafeStoragePath(trimmed)) return { ok: true, value: trimmed };
  return { ok: false, error: "Use an https URL or a storage path." };
}

/**
 * The website column for a media save. The media forms always submit the
 * website, pre-filled from the stored value, and members enter theirs as free
 * text ("www.acme.in", an http:// link). So a value the operator did not touch
 * is left exactly as stored (`skip`) and never blocks a photo save; a changed
 * value must be a public https website (a bare domain gets https://).
 */
async function websiteChange(
  admin: SupabaseClient,
  table: "organisations" | "profiles",
  id: string,
  submitted: string,
): Promise<{ ok: true; skip: true } | { ok: true; skip: false; value: string | null } | { ok: false; error: string }> {
  const { data, error } = await admin.from(table).select("website").eq("id", id).maybeSingle();
  if (error || !data) return { ok: false, error: NOT_AVAILABLE };
  const stored = typeof data.website === "string" ? data.website.trim() : "";
  if (submitted.trim() === stored) return { ok: true, skip: true };
  const parsed = parseOptionalWebsite(submitted);
  return parsed.ok ? { ok: true, skip: false, value: parsed.value } : parsed;
}

/**
 * A product video is shown publicly as a plain https link. An uploaded file
 * arrives as a storage path, so it is saved as its public storage URL;
 * otherwise the upload would be stored and never shown.
 */
function productVideoLink(value: string): { ok: true; value: string | null } | { ok: false; error: string } {
  const ref = optionalMediaRef(value);
  if (!ref.ok || !ref.value || ref.value.startsWith("https://")) return ref;
  const url = publicMediaUrl(ref.value);
  return url?.startsWith("https://") ? { ok: true, value: url } : { ok: false, error: "Could not link the uploaded video. Paste an https link instead." };
}

const AUDIT_FAILED = "Saved, but the audit entry could not be written. Tell the platform team before making more changes.";
const NOT_AVAILABLE = "That record is no longer available.";

type AuditExtra = { evidenceNote?: string | null; detail?: Record<string, unknown> };

/**
 * Write one audit row. Evidence-bearing decisions pass the operator's evidence
 * note and a small detail object (what changed). Returns false when the row
 * could not be written so the caller can say so instead of claiming success.
 */
async function operatorAudit(
  admin: SupabaseClient,
  actorId: string,
  action: string,
  entityKind: string,
  entityId: string | null,
  extra: AuditExtra = {},
): Promise<boolean> {
  const row: Record<string, unknown> = {
    actor_id: actorId,
    action,
    entity_kind: entityKind,
    entity_id: entityId,
  };
  if (extra.evidenceNote) row.evidence_note = extra.evidenceNote;
  if (extra.detail) row.detail = extra.detail;
  const { error } = await admin.from("audit_logs").insert(row);
  return !error;
}

async function gated() {
  // Operator check first, then a per-operator budget: a shared bucket charged before
  // authentication let anyone lock every operator out of writes.
  const gate = await requirePlatformAdminResult();
  if (!gate.ok) return gate;
  const limited = await limitAction(`admin-write:${gate.auth.ctx.userId}`, 120, 60_000);
  if (limited) return { ok: false as const, result: limited };
  if (!gate.auth.ctx.userId) return { ok: false as const, result: fail("This console is only for platform operators.") };
  return { ok: true as const, auth: gate.auth, actorId: gate.auth.ctx.userId };
}

/** True when PostgREST reports a missing column (a migration has not been applied yet). */
function isMissingColumn(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42703" || error.code === "PGRST204" || /admin_hidden/.test(error.message ?? "");
}

const CHECK_LABELS: Record<ProfileCheck, string> = { identity: "Identity", employment: "Employment", trade: "Trade" };

/**
 * Set or clear one passport verification flag directly (person page). Both
 * directions need an evidence note: what was checked, or why the mark is removed.
 */
export async function adminSetProfileVerification(
  profileId: string,
  flag: ProfileCheck,
  value: boolean,
  evidenceNote?: string,
): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (!isUuid(profileId) || !isProfileCheck(flag) || typeof value !== "boolean") return fail(NOT_AVAILABLE);
  const note = parseEvidenceNote(evidenceNote);
  if (!note.ok) return fail(note.error);
  const column = PROFILE_CHECK_FLAGS[flag];
  const current = await gate.auth.admin.from("profiles").select(`id, ${column}`).eq("id", profileId).maybeSingle();
  if (current.error || !current.data) return fail(NOT_AVAILABLE);
  if (Boolean((current.data as unknown as Record<string, unknown>)[column]) === value) {
    return fail(consoleRefusalMessage("unchanged"));
  }
  const { error } = await gate.auth.admin.from("profiles").update({ [column]: value }).eq("id", profileId);
  if (error) return fail("Could not change that verification mark. Try again.");
  const audited = await operatorAudit(
    gate.auth.admin,
    gate.actorId,
    value ? `set_${flag}_verified` : `clear_${flag}_verified`,
    "profile",
    profileId,
    { evidenceNote: note.value, detail: { flag: column, value } },
  );
  const label = CHECK_LABELS[flag];
  await notify(
    gate.auth.supabase,
    profileId,
    "verification",
    value ? `${label} check recorded` : `${label} verified mark removed`,
    value
      ? `TatvaOps operations checked your ${label.toLowerCase()} details. The ${label} verified mark now shows on your passport.`
      : `TatvaOps operations removed the ${label} verified mark from your passport.`,
    "/passport",
  );
  revalidateAdmin();
  return audited ? { ok: true } : fail(AUDIT_FAILED);
}

export async function adminHideProfile(profileId: string, hidden: boolean): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (profileId === gate.actorId) return fail("You cannot hide your own operator profile.");
  const { error } = await gate.auth.admin.from("profiles").update({ admin_hidden: hidden }).eq("id", profileId);
  if (error) return fail(error.message);
  await operatorAudit(gate.auth.admin, gate.actorId, hidden ? "hide_profile" : "unhide_profile", "profile", profileId);
  revalidateAdmin();
  return { ok: true };
}

export async function adminHideOrganisation(organisationId: string, hidden: boolean): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  const { error } = await gate.auth.admin.from("organisations").update({ admin_hidden: hidden }).eq("id", organisationId);
  if (error) return fail(error.message);
  await operatorAudit(
    gate.auth.admin,
    gate.actorId,
    hidden ? "hide_organisation" : "unhide_organisation",
    "organisation",
    organisationId,
  );
  revalidateAdmin();
  return { ok: true };
}

export async function adminHidePost(postId: string, hidden: boolean): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  const { error } = await gate.auth.admin
    .from("posts")
    .update({ hidden_at: hidden ? new Date().toISOString() : null })
    .eq("id", postId);
  if (error) return fail(error.message);
  await operatorAudit(gate.auth.admin, gate.actorId, hidden ? "hide_post" : "unhide_post", "post", postId);
  revalidateAdmin();
  return { ok: true };
}

/**
 * Review one verification request (admin-console-security-09). The database
 * function does the whole decision in one transaction: only a pending request,
 * approval only for identity / employment / trade and only with a note, the
 * matching flag and nothing else, the reviewer note stored, an audit row with
 * the note, and a member notice that says what actually happened.
 */
export async function adminReviewVerification(input: {
  requestId: string;
  approve: boolean;
  note?: string;
}): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (!isUuid(input.requestId) || typeof input.approve !== "boolean") return fail(NOT_AVAILABLE);
  let note: string | null = null;
  if (input.approve) {
    const parsed = parseEvidenceNote(input.note);
    if (!parsed.ok) return fail(parsed.error);
    note = parsed.value;
  } else {
    const parsed = parseOptionalText(input.note, 1000, "The note");
    if (!parsed.ok) return fail(parsed.error);
    note = parsed.value;
  }
  const { data, error } = await gate.auth.admin.rpc("console_review_verification_request", {
    p_request_id: input.requestId,
    p_approve: input.approve,
    p_note: note,
    p_actor: gate.actorId,
  });
  if (error) return fail("Could not save that decision. Try again.");
  const result = (data ?? {}) as { ok?: boolean; reason?: string };
  if (!result.ok) return fail(consoleRefusalMessage(result.reason));
  revalidateAdmin();
  return { ok: true };
}

/**
 * Record or revoke an organisation's GST or KYC check with an evidence note
 * (admin-console-security-13, rls-organisations-16). The GSTIN, when given, is
 * kept only in the operator-only verification history; it is never written to
 * the organisation row or shown on a public page.
 */
export async function adminSetOrganisationCheck(
  organisationId: string,
  check: OrganisationCheck,
  verified: boolean,
  evidenceNote?: string,
  gstin?: string,
): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (!isUuid(organisationId) || !isOrganisationCheck(check) || typeof verified !== "boolean") return fail(NOT_AVAILABLE);
  const note = parseEvidenceNote(evidenceNote);
  if (!note.ok) return fail(note.error);
  const parsedGstin = parseGstin(gstin ?? "");
  if (!parsedGstin.ok) return fail(parsedGstin.error);
  if (parsedGstin.value && (check !== "gst" || !verified)) return fail(consoleRefusalMessage("invalid_gstin"));
  const { data, error } = await gate.auth.admin.rpc("console_record_organisation_check", {
    p_organisation_id: organisationId,
    p_check: check,
    p_verified: verified,
    p_evidence_note: note.value,
    p_gstin: parsedGstin.value,
    p_actor: gate.actorId,
  });
  if (error) return fail("Could not record that check. Try again.");
  const result = (data ?? {}) as { ok?: boolean; reason?: string };
  if (!result.ok) return fail(consoleRefusalMessage(result.reason));
  revalidateAdmin();
  return { ok: true };
}

const CERT_STATES = new Set(["verified", "pending", "expired", "revoked", "not_submitted", "self_declared"]);
const ORG_CRED_STATES = new Set(["verified", "pending", "expired", "not_submitted"]);

export async function adminSetCertificationState(id: string, state: string, evidenceNote?: string): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (!isUuid(id) || !CERT_STATES.has(state)) return fail("Choose a valid credential state.");
  const note = state === "verified" ? parseEvidenceNote(evidenceNote) : parseOptionalText(evidenceNote, 1000, "The note");
  if (!note.ok) return fail(note.error);
  const { data, error } = await gate.auth.admin
    .from("profile_certifications")
    .update({ verification_state: state })
    .eq("id", id)
    .select("id");
  if (error) return fail("Could not change that credential. Try again.");
  if (!data?.length) return fail(NOT_AVAILABLE);
  const audited = await operatorAudit(gate.auth.admin, gate.actorId, "set_certification_state", "profile_certification", id, {
    evidenceNote: note.value,
    detail: { state },
  });
  revalidateAdmin();
  return audited ? { ok: true } : fail(AUDIT_FAILED);
}

export async function adminSetOrgCredentialState(id: string, state: string, evidenceNote?: string): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (!isUuid(id) || !ORG_CRED_STATES.has(state)) return fail("Choose a valid credential state.");
  const note = state === "verified" ? parseEvidenceNote(evidenceNote) : parseOptionalText(evidenceNote, 1000, "The note");
  if (!note.ok) return fail(note.error);
  const { data, error } = await gate.auth.admin
    .from("organisation_credentials")
    .update({ verification_state: state })
    .eq("id", id)
    .select("id");
  if (error) return fail("Could not change that credential. Try again.");
  if (!data?.length) return fail(NOT_AVAILABLE);
  const audited = await operatorAudit(gate.auth.admin, gate.actorId, "set_org_credential_state", "organisation_credential", id, {
    evidenceNote: note.value,
    detail: { state },
  });
  revalidateAdmin();
  return audited ? { ok: true } : fail(AUDIT_FAILED);
}

/** The public Verified project mark needs an evidence note either way. */
export async function adminSetProjectVerified(projectId: string, verified: boolean, evidenceNote?: string): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (!isUuid(projectId) || typeof verified !== "boolean") return fail(NOT_AVAILABLE);
  const note = parseEvidenceNote(evidenceNote);
  if (!note.ok) return fail(note.error);
  const { data, error } = await gate.auth.admin.from("network_projects").update({ verified }).eq("id", projectId).select("id");
  if (error) return fail("Could not change the verified mark. Try again.");
  if (!data?.length) return fail(NOT_AVAILABLE);
  const audited = await operatorAudit(
    gate.auth.admin,
    gate.actorId,
    verified ? "verify_project" : "unverify_project",
    "project",
    projectId,
    { evidenceNote: note.value, detail: { verified } },
  );
  revalidateAdmin();
  return audited ? { ok: true } : fail(AUDIT_FAILED);
}

type ListingKind = "job" | "gig";
const LISTING_TABLE: Record<ListingKind, "job_posts" | "gig_posts"> = { job: "job_posts", gig: "gig_posts" };

async function closeListing(kind: ListingKind, id: string, closed: boolean): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (!isUuid(id) || typeof closed !== "boolean") return fail(NOT_AVAILABLE);
  const table = LISTING_TABLE[kind];
  if (!closed) {
    // A listing taken down by an operator is restored first, then reopened.
    const current = await gate.auth.admin.from(table).select("admin_hidden").eq("id", id).maybeSingle();
    if (!current.error && (current.data as { admin_hidden?: boolean } | null)?.admin_hidden) {
      return fail("This listing was taken down. Restore it before reopening it.");
    }
  }
  const { data, error } = await gate.auth.admin
    .from(table)
    .update({ closed_at: closed ? new Date().toISOString() : null })
    .eq("id", id)
    .select("id");
  if (error) return fail("Could not change that listing. Try again.");
  if (!data?.length) return fail(NOT_AVAILABLE);
  await operatorAudit(gate.auth.admin, gate.actorId, `${closed ? "close" : "reopen"}_${kind}`, kind, id);
  revalidateAdmin();
  return { ok: true };
}

export async function adminCloseJob(jobId: string, closed: boolean): Promise<ActionResult> {
  return closeListing("job", jobId, closed);
}

export async function adminCloseGig(gigId: string, closed: boolean): Promise<ActionResult> {
  return closeListing("gig", gigId, closed);
}

const TAKEDOWN_NEEDS_MIGRATION =
  "Listing takedown needs the pending database update for jobs and gigs. Apply the migrations first.";

/**
 * Take a job or gig down (rls-opportunities-12): it leaves every public page and
 * stops taking applications. The organisation's staff cannot reopen it while it
 * is taken down (enforced in the database). Restore makes it visible again but
 * leaves it closed until someone reopens it.
 */
async function setListingTakedown(kind: ListingKind, id: string, hidden: boolean, reasonNote?: string): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (!isUuid(id) || typeof hidden !== "boolean") return fail(NOT_AVAILABLE);
  const note = parseEvidenceNote(reasonNote);
  if (!note.ok) return fail(note.error);
  const table = LISTING_TABLE[kind];
  const current = await gate.auth.admin.from(table).select("id, closed_at, admin_hidden").eq("id", id).maybeSingle();
  if (isMissingColumn(current.error)) return fail(TAKEDOWN_NEEDS_MIGRATION);
  if (current.error || !current.data) return fail(NOT_AVAILABLE);
  const row = current.data as { closed_at: string | null; admin_hidden: boolean | null };
  if (Boolean(row.admin_hidden) === hidden) return fail(consoleRefusalMessage("unchanged"));
  const patch: Record<string, unknown> = { admin_hidden: hidden };
  if (hidden && !row.closed_at) patch.closed_at = new Date().toISOString();
  const { error } = await gate.auth.admin.from(table).update(patch).eq("id", id);
  if (isMissingColumn(error)) return fail(TAKEDOWN_NEEDS_MIGRATION);
  if (error) return fail("Could not change that listing. Try again.");
  const audited = await operatorAudit(gate.auth.admin, gate.actorId, `${hidden ? "takedown" : "restore"}_${kind}`, kind, id, {
    evidenceNote: note.value,
    detail: { admin_hidden: hidden, closed: hidden ? true : Boolean(row.closed_at) },
  });
  revalidateAdmin();
  return audited ? { ok: true } : fail(AUDIT_FAILED);
}

export async function adminSetJobTakedown(jobId: string, hidden: boolean, reasonNote?: string): Promise<ActionResult> {
  return setListingTakedown("job", jobId, hidden, reasonNote);
}

export async function adminSetGigTakedown(gigId: string, hidden: boolean, reasonNote?: string): Promise<ActionResult> {
  return setListingTakedown("gig", gigId, hidden, reasonNote);
}

export async function adminSetSeedEnabled(enabled: boolean): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  const { error } = await gate.auth.admin
    .from("platform_settings")
    .update({ seed_data_enabled: enabled, updated_at: new Date().toISOString() })
    .eq("id", 1);
  if (error) return fail(error.message);
  await operatorAudit(
    gate.auth.admin,
    gate.actorId,
    enabled ? "show_demo_data" : "hide_demo_data",
    "platform_settings",
    "00000000-0000-0000-0000-000000000001",
  );
  revalidateAdmin();
  return { ok: true };
}

export async function adminGrantOperator(handle: string): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  const cleaned = handle.replace(/^@/, "").trim().toLowerCase();
  if (!cleaned) return fail("Enter a profile handle.");
  const person = await gate.auth.admin.from("profiles").select("id, handle, full_name").eq("handle", cleaned).maybeSingle();
  if (!person.data) return fail("No profile uses that handle.");
  const { error } = await gate.auth.admin.from("platform_admins").insert({
    profile_id: person.data.id,
    granted_by: gate.actorId,
  });
  if (error) {
    if (error.code === "23505") return fail("That person is already an operator.");
    return fail(error.message);
  }
  await operatorAudit(gate.auth.admin, gate.actorId, "grant_operator", "profile", person.data.id);
  await notify(
    gate.auth.supabase,
    person.data.id,
    "admin",
    "Operations access",
    "You can open the platform operations console.",
    "/admin",
  );
  revalidateAdmin();
  return { ok: true };
}

export async function adminRevokeOperator(profileId: string): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (profileId === gate.actorId) return fail("You cannot revoke your own access.");
  const { count } = await gate.auth.admin.from("platform_admins").select("profile_id", { count: "exact", head: true });
  if ((count ?? 0) <= 1) return fail("Keep at least one platform operator.");
  const { error } = await gate.auth.admin.from("platform_admins").delete().eq("profile_id", profileId);
  if (error) return fail(error.message);
  await operatorAudit(gate.auth.admin, gate.actorId, "revoke_operator", "profile", profileId);
  revalidateAdmin();
  return { ok: true };
}

export async function adminSetAiReviewSource(
  organisationId: string,
  source: "google_reviews" | "vantage_forum",
  enabled: boolean,
): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (!isUuid(organisationId) || (source !== "google_reviews" && source !== "vantage_forum")) return fail(NOT_AVAILABLE);
  const { error } = await gate.auth.admin.from("organisation_ai_review_settings").upsert({
    organisation_id: organisationId,
    ai_review_source: source,
    ai_review_enabled: enabled,
  });
  if (error) return fail(error.message);
  await operatorAudit(gate.auth.admin, gate.actorId, "set_ai_review_source", "organisation", organisationId, {
    detail: { source, enabled },
  });
  revalidateAdmin();
  revalidatePath("/service-brands");
  revalidatePath("/product-brands");
  return { ok: true };
}

export async function adminSaveForumLink(input: {
  id?: string;
  entityType: string;
  entityId: string;
  threadSlug: string;
  canonicalUrl: string;
  status: "pending" | "active" | "failed";
}): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (!["service_brand", "product_brand", "product"].includes(input.entityType)) return fail("Choose a valid entity type.");
  if (!/^[0-9a-f-]{36}$/i.test(input.entityId)) return fail("Enter the entity UUID.");
  if (input.threadSlug && !isValidThreadSlug(input.threadSlug)) {
    return fail("Thread slugs use letters, numbers and hyphens only.");
  }
  if (input.canonicalUrl && !isVantageThreadUrl(input.canonicalUrl)) {
    return fail("The thread URL must be an https link on the Vantage Forums site.");
  }
  if (!["pending", "active", "failed"].includes(input.status)) return fail("Choose a valid status.");
  const patch = {
    entity_type: input.entityType,
    entity_id: input.entityId,
    thread_slug: input.threadSlug || null,
    canonical_url: input.canonicalUrl || null,
    status: input.status,
    updated_at: new Date().toISOString(),
  };
  const { error } = input.id
    ? await gate.auth.admin.from("forum_entity_links").update(patch).eq("id", input.id)
    : await gate.auth.admin.from("forum_entity_links").insert(patch);
  if (error) return fail(error.message);
  await operatorAudit(gate.auth.admin, gate.actorId, "save_forum_link", "forum_entity_link", input.entityId);
  revalidateAdmin();
  revalidatePath("/forums");
  return { ok: true };
}

export async function adminMintCredential(name: string, kind: "read" | "write"): Promise<ActionResult & { token?: string }> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  const { randomBytes } = await import("node:crypto");
  const { credentialScopes, hashCredential } = await import("@/lib/domain/forum-token");
  const token = randomBytes(32).toString("hex");
  const { error } = await gate.auth.admin.from("api_credentials").insert({
    name: name.trim() || "Vantage forum credential",
    token_hash: hashCredential(token),
    scopes: credentialScopes(kind),
    created_by: gate.actorId,
  });
  if (error) return fail(error.message);
  await operatorAudit(gate.auth.admin, gate.actorId, "mint_api_credential", "api_credential", gate.actorId);
  revalidateAdmin();
  return { ok: true, token };
}

export async function adminRevokeCredential(id: string): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  const { error } = await gate.auth.admin
    .from("api_credentials")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return fail(error.message);
  await operatorAudit(gate.auth.admin, gate.actorId, "revoke_api_credential", "api_credential", id);
  revalidateAdmin();
  return { ok: true };
}

export async function adminSetOrganisationMedia(
  organisationId: string,
  input: { coverPath: string; logoPath: string; website: string; categoryLabel: string; servingRegions: string },
): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  const cover = optionalMediaRef(input.coverPath);
  if (!cover.ok) return fail(cover.error);
  const logo = optionalMediaRef(input.logoPath);
  if (!logo.ok) return fail(logo.error);
  const website = await websiteChange(gate.auth.admin, "organisations", organisationId, input.website);
  if (!website.ok) return fail(website.error);
  const { error } = await gate.auth.admin
    .from("organisations")
    .update({
      cover_path: cover.value,
      logo_path: logo.value,
      ...(website.skip ? {} : { website: website.value }),
      category_label: input.categoryLabel.trim() || null,
      serving_regions: input.servingRegions.trim() || null,
    })
    .eq("id", organisationId);
  if (error) return fail(error.message);
  await operatorAudit(gate.auth.admin, gate.actorId, "set_organisation_media", "organisation", organisationId);
  revalidateAdmin();
  return { ok: true };
}

export async function adminSetProfileMedia(
  profileId: string,
  input: { avatarPath: string; coverPath: string; website: string },
): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  const avatar = optionalMediaRef(input.avatarPath);
  if (!avatar.ok) return fail(avatar.error);
  const cover = optionalMediaRef(input.coverPath);
  if (!cover.ok) return fail(cover.error);
  const website = await websiteChange(gate.auth.admin, "profiles", profileId, input.website);
  if (!website.ok) return fail(website.error);
  const { error } = await gate.auth.admin
    .from("profiles")
    .update({ avatar_path: avatar.value, cover_path: cover.value, ...(website.skip ? {} : { website: website.value }) })
    .eq("id", profileId);
  if (error) return fail(error.message);
  await operatorAudit(gate.auth.admin, gate.actorId, "set_profile_media", "profile", profileId);
  revalidateAdmin();
  return { ok: true };
}

/**
 * Project media. The client note and QC notes are trust evidence on public
 * pages, so changing either needs an evidence note; an operator-typed client
 * note is marked operator-entered so it is never presented as a customer quote.
 */
export async function adminSetProjectMedia(
  projectId: string,
  input: { coverImageUrl: string; youtubeUrl: string; qcNotes: string; testimonial: string; valueLabel: string; evidenceNote?: string },
): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (!isUuid(projectId)) return fail(NOT_AVAILABLE);
  const cover = optionalMediaRef(input.coverImageUrl);
  if (!cover.ok) return fail(cover.error);
  const youtube = optionalMediaRef(input.youtubeUrl);
  if (!youtube.ok) return fail(youtube.error);
  const qcNotes = parseOptionalText(input.qcNotes, 2000, "QC notes");
  if (!qcNotes.ok) return fail(qcNotes.error);
  const testimonial = parseOptionalText(input.testimonial, 1000, "The client note");
  if (!testimonial.ok) return fail(testimonial.error);
  const valueLabel = parseOptionalText(input.valueLabel, 80, "The value label");
  if (!valueLabel.ok) return fail(valueLabel.error);
  const current = await gate.auth.admin.from("network_projects").select("id, qc_notes, testimonial").eq("id", projectId).maybeSingle();
  if (current.error || !current.data) return fail(NOT_AVAILABLE);
  const testimonialChanged = (current.data.testimonial ?? null) !== testimonial.value;
  const qcChanged = (current.data.qc_notes ?? null) !== qcNotes.value;
  let evidence: string | null = null;
  if ((testimonialChanged && testimonial.value) || (qcChanged && qcNotes.value)) {
    const note = parseEvidenceNote(input.evidenceNote);
    if (!note.ok) return fail("Changing the client note or QC notes needs an evidence note (at least 10 characters).");
    evidence = note.value;
  }
  const patch: Record<string, unknown> = {
    cover_image_url: cover.value,
    youtube_url: youtube.value,
    qc_notes: qcNotes.value,
    testimonial: testimonial.value,
    value_label: valueLabel.value,
  };
  if (testimonialChanged) patch.testimonial_operator_entered = Boolean(testimonial.value);
  const { error } = await gate.auth.admin.from("network_projects").update(patch).eq("id", projectId);
  if (error) return fail("Could not save the project media. Try again.");
  const audited = await operatorAudit(gate.auth.admin, gate.actorId, "set_project_media", "project", projectId, {
    evidenceNote: evidence,
    detail: { testimonial_changed: testimonialChanged, qc_notes_changed: qcChanged },
  });
  revalidateAdmin();
  return audited ? { ok: true } : fail(AUDIT_FAILED);
}

export async function adminSaveBrandProduct(input: {
  id?: string;
  organisationId: string;
  slug: string;
  name: string;
  applicationFamily: string;
  category: string;
  description: string;
  photoUrl: string;
  youtubeUrl?: string;
  priceLabel: string;
}): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  const slug = input.slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, "-");
  if (!slug || !input.name.trim()) return fail("Product name and slug are required.");
  const photo = optionalMediaRef(input.photoUrl);
  if (!photo.ok) return fail(photo.error);
  const youtube = productVideoLink(input.youtubeUrl ?? "");
  if (!youtube.ok) return fail(youtube.error);
  const row = {
    organisation_id: input.organisationId,
    slug,
    name: input.name.trim(),
    application_family: input.applicationFamily.trim() || "General",
    category: input.category.trim() || null,
    description: input.description.trim() || null,
    photo_url: photo.value,
    youtube_url: youtube.value,
    indicative_price_label: input.priceLabel.trim() || null,
  };
  const { error } = input.id
    ? await gate.auth.admin.from("brand_products").update(row).eq("id", input.id)
    : await gate.auth.admin.from("brand_products").insert(row);
  if (error) {
    // unique (organisation_id, slug): say what to change instead of the generic failure.
    return fail(error.code === "23505" ? "A product with this slug already exists for this brand. Choose another slug." : error.message);
  }
  await operatorAudit(gate.auth.admin, gate.actorId, "save_brand_product", "product", input.organisationId);
  revalidateAdmin();
  return { ok: true };
}

/**
 * Operator note on a brand page (admin-console-security-07, rls-organisations-17).
 * Operators can no longer type an "AI review" or a source count: what they write
 * is stored as an operator row and shown publicly as "Operator note, written by
 * TatvaOps operations, not AI-generated". Only a model-generated row with linked
 * source records is ever shown as AI, and the console never writes one.
 */
export async function adminSaveOperatorNote(organisationId: string, summary: string, evidenceNote?: string): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (!isUuid(organisationId)) return fail(NOT_AVAILABLE);
  const text = parseOptionalText(summary, 1200, "The operator note");
  if (!text.ok) return fail(text.error);
  if (!text.value || text.value.length < 20) return fail("Write the operator note (at least 20 characters).");
  const note = parseEvidenceNote(evidenceNote);
  if (!note.ok) return fail(note.error);
  const [existing, settings] = await Promise.all([
    gate.auth.admin.from("organisation_ai_reviews").select("*").eq("organisation_id", organisationId).maybeSingle(),
    gate.auth.admin.from("organisation_ai_review_settings").select("ai_review_source").eq("organisation_id", organisationId).maybeSingle(),
  ]);
  if (existing.error) return fail("Could not load the current note. Try again.");
  if ((existing.data as { origin?: string } | null)?.origin === "model") {
    return fail("A model-generated summary is live for this brand. Operator notes cannot replace it.");
  }
  const source = settings.data?.ai_review_source === "google_reviews" ? "google_reviews" : "vantage_forum";
  const { error } = await gate.auth.admin.from("organisation_ai_reviews").upsert({
    organisation_id: organisationId,
    origin: "operator",
    source_kind: source,
    source_label: "Operator note",
    summary: text.value,
    source_refs: [],
    source_count: 0,
    source_href: null,
    overall_sentiment_pct: null,
    brand_response_rate: null,
    strengths: [],
    concerns: [],
    themes: [],
    date_range_label: null,
    confidence_label: "low",
    generated_at: new Date().toISOString(),
  });
  if (error) return fail("Could not save the operator note. Try again.");
  const audited = await operatorAudit(gate.auth.admin, gate.actorId, "save_operator_note", "organisation", organisationId, {
    evidenceNote: note.value,
    detail: { replaced: Boolean(existing.data) },
  });
  revalidateAdmin();
  return audited ? { ok: true } : fail(AUDIT_FAILED);
}

export async function adminRemoveOperatorNote(organisationId: string): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (!isUuid(organisationId)) return fail(NOT_AVAILABLE);
  const { data, error } = await gate.auth.admin
    .from("organisation_ai_reviews")
    .delete()
    .eq("organisation_id", organisationId)
    .neq("origin", "model")
    .select("organisation_id");
  if (error) return fail("Could not remove the operator note. Try again.");
  if (!data?.length) return fail("There is no operator note to remove.");
  await operatorAudit(gate.auth.admin, gate.actorId, "remove_operator_note", "organisation", organisationId);
  revalidateAdmin();
  return { ok: true };
}

export async function adminSetPassportKind(
  organisationId: string,
  kind: "service_brand" | "product_brand" | "other",
): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  const { error } = await gate.auth.admin.from("organisations").update({ passport_kind: kind }).eq("id", organisationId);
  if (error) return fail(error.message);
  await operatorAudit(gate.auth.admin, gate.actorId, "set_passport_kind", "organisation", organisationId);
  revalidateAdmin();
  return { ok: true };
}

/**
 * Delivery figures typed in the console are stored as operator-entered (not
 * self-declared, which the brand never did, and not verified). Public pages show
 * that label and leave them out of the trust evidence checks.
 */
export async function adminSavePerformance(
  organisationId: string,
  input: { onTimePct: string; qualityRating: string; completedProjects: string; ongoingProjects: string; evidenceNote?: string },
): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (!isUuid(organisationId)) return fail(NOT_AVAILABLE);
  const onTime = parseBoundedNumber(input.onTimePct, { min: 0, max: 100, label: "On-time %" });
  if (!onTime.ok) return fail(onTime.error);
  const quality = parseBoundedNumber(input.qualityRating, { min: 0, max: 5, label: "Quality rating" });
  if (!quality.ok) return fail(quality.error);
  const completed = parseBoundedNumber(input.completedProjects, { min: 0, max: 100_000, integer: true, label: "Completed projects" });
  if (!completed.ok) return fail(completed.error);
  const ongoing = parseBoundedNumber(input.ongoingProjects, { min: 0, max: 100_000, integer: true, label: "Ongoing projects" });
  if (!ongoing.ok) return fail(ongoing.error);
  const note = parseEvidenceNote(input.evidenceNote);
  if (!note.ok) return fail(note.error);
  const { error } = await gate.auth.admin.from("organisation_performance").upsert({
    organisation_id: organisationId,
    on_time_pct: onTime.value,
    quality_rating: quality.value,
    completed_projects: completed.value,
    ongoing_projects: ongoing.value,
    verification_state: "operator_entered",
  });
  if (error) return fail("Could not save the performance figures. Try again.");
  const audited = await operatorAudit(gate.auth.admin, gate.actorId, "save_performance", "organisation", organisationId, {
    evidenceNote: note.value,
    detail: { on_time_pct: onTime.value, quality_rating: quality.value, completed_projects: completed.value, ongoing_projects: ongoing.value },
  });
  revalidateAdmin();
  return audited ? { ok: true } : fail(AUDIT_FAILED);
}

export async function adminSaveStrength(
  organisationId: string,
  title: string,
  metricLabel: string,
  body: string,
  evidenceNote?: string,
): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (!isUuid(organisationId)) return fail(NOT_AVAILABLE);
  const parsedTitle = parseOptionalText(title, 120, "The title");
  if (!parsedTitle.ok) return fail(parsedTitle.error);
  if (!parsedTitle.value) return fail("Give the strength a title.");
  const metric = parseOptionalText(metricLabel, 80, "The metric label");
  if (!metric.ok) return fail(metric.error);
  const text = parseOptionalText(body, 600, "The description");
  if (!text.ok) return fail(text.error);
  const note = parseEvidenceNote(evidenceNote);
  if (!note.ok) return fail(note.error);
  const { data, error } = await gate.auth.admin
    .from("organisation_strengths")
    .insert({
      organisation_id: organisationId,
      title: parsedTitle.value,
      metric_label: metric.value,
      body: text.value,
      operator_entered: true,
    })
    .select("id")
    .single();
  if (error || !data) return fail("Could not add that strength. Try again.");
  const audited = await operatorAudit(gate.auth.admin, gate.actorId, "save_strength", "organisation", organisationId, {
    evidenceNote: note.value,
    detail: { strength_id: data.id, metric_label: metric.value },
  });
  revalidateAdmin();
  return audited ? { ok: true } : fail(AUDIT_FAILED);
}

export async function adminSaveVideo(organisationId: string, title: string, youtubeUrl: string, durationLabel: string): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  const url = optionalMediaRef(youtubeUrl);
  if (!url.ok) return fail(url.error);
  if (!url.value || !title.trim()) return fail("Title and YouTube URL are required.");
  const { error } = await gate.auth.admin.from("organisation_videos").insert({
    organisation_id: organisationId,
    kind: "walkthrough",
    title: title.trim(),
    youtube_url: url.value,
    duration_label: durationLabel.trim() || null,
  });
  if (error) return fail(error.message);
  await operatorAudit(gate.auth.admin, gate.actorId, "save_video", "organisation", organisationId);
  revalidateAdmin();
  return { ok: true };
}

export async function adminSavePortfolioItem(
  profileId: string,
  input: { imageUrl: string; caption: string; workCategory: string; location: string; projectId: string },
): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  const image = optionalMediaRef(input.imageUrl);
  if (!image.ok) return fail(image.error);
  if (!image.value) return fail("Add a work photo URL.");
  const { error } = await gate.auth.admin.from("work_portfolio_items").insert({
    profile_id: profileId,
    kind: "photo",
    image_url: image.value,
    caption: input.caption.trim() || null,
    work_category: input.workCategory.trim() || null,
    location: input.location.trim() || null,
    project_id: input.projectId.trim() || null,
  });
  if (error) return fail(error.message);
  await operatorAudit(gate.auth.admin, gate.actorId, "save_portfolio_item", "profile", profileId);
  revalidateAdmin();
  return { ok: true };
}

/**
 * A supervisor review typed by an operator is marked operator-entered (shown as
 * "Recorded by TatvaOps operations", never as a quote the reviewer wrote here).
 * "Verified relationship" is set only when the operator confirms it, and the
 * evidence note says how.
 */
export async function adminSaveSupervisorReview(
  profileId: string,
  input: {
    reviewerName: string;
    designation: string;
    companyName: string;
    body: string;
    rating: string;
    relationshipConfirmed?: boolean;
    evidenceNote?: string;
  },
): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (!isUuid(profileId)) return fail(NOT_AVAILABLE);
  const name = parseOptionalText(input.reviewerName, 120, "The reviewer name");
  if (!name.ok) return fail(name.error);
  const body = parseOptionalText(input.body, 1000, "The review");
  if (!body.ok) return fail(body.error);
  if (!name.value || !body.value) return fail("Reviewer name and note are required.");
  const designation = parseOptionalText(input.designation, 120, "The designation");
  if (!designation.ok) return fail(designation.error);
  const company = parseOptionalText(input.companyName, 160, "The company");
  if (!company.ok) return fail(company.error);
  const rating = parseBoundedNumber(input.rating, { min: 0, max: 5, label: "Rating" });
  if (!rating.ok) return fail(rating.error);
  const note = parseEvidenceNote(input.evidenceNote);
  if (!note.ok) return fail(note.error);
  const confirmed = input.relationshipConfirmed === true;
  const { data, error } = await gate.auth.admin
    .from("supervisor_reviews")
    .insert({
      profile_id: profileId,
      reviewer_name: name.value,
      reviewer_designation: designation.value,
      company_name: company.value,
      body: body.value,
      quality_rating: rating.value,
      verified_relationship: confirmed,
      operator_entered: true,
    })
    .select("id")
    .single();
  if (error || !data) return fail("Could not add that review. Try again.");
  const audited = await operatorAudit(gate.auth.admin, gate.actorId, "save_supervisor_review", "profile", profileId, {
    evidenceNote: note.value,
    detail: { review_id: data.id, verified_relationship: confirmed },
  });
  revalidateAdmin();
  return audited ? { ok: true } : fail(AUDIT_FAILED);
}

export async function adminSaveSkillFact(
  profileId: string,
  input: { skillName: string; years: string; verifiedProjects: string; tools: string; evidenceNote?: string },
): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (!isUuid(profileId)) return fail(NOT_AVAILABLE);
  const skill = parseOptionalText(input.skillName, 80, "The skill name");
  if (!skill.ok) return fail(skill.error);
  if (!skill.value) return fail("Name the skill.");
  const years = parseBoundedNumber(input.years, { min: 0, max: 80, label: "Years" });
  if (!years.ok) return fail(years.error);
  const projects = parseBoundedNumber(input.verifiedProjects, { min: 0, max: 10_000, integer: true, label: "Verified projects" });
  if (!projects.ok) return fail(projects.error);
  const note = parseEvidenceNote(input.evidenceNote);
  if (!note.ok) return fail(note.error);
  const tools = input.tools
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 20)
    .map((item) => item.slice(0, 60));
  const { data, error } = await gate.auth.admin
    .from("skill_passport_facts")
    .insert({
      profile_id: profileId,
      skill_name: skill.value,
      years_experience: years.value,
      verified_projects: projects.value ?? 0,
      tools_owned: tools,
      operator_entered: true,
    })
    .select("id")
    .single();
  if (error || !data) return fail("Could not add that skill fact. Try again.");
  const audited = await operatorAudit(gate.auth.admin, gate.actorId, "save_skill_fact", "profile", profileId, {
    evidenceNote: note.value,
    detail: { fact_id: data.id, verified_projects: projects.value ?? 0 },
  });
  revalidateAdmin();
  return audited ? { ok: true } : fail(AUDIT_FAILED);
}

/**
 * Name a person on a project (rls-organisations-15). The row starts with
 * opted_in = false, so nothing appears on the project, the brand page or their
 * passport until the person accepts; they are told so in a notification.
 */
export async function adminAddProjectContributor(projectId: string, profileId: string, roleTitle: string): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (!isUuid(projectId) || !isUuid(profileId)) return fail("Choose a project and a person.");
  const role = parseOptionalText(roleTitle, 80, "The role");
  if (!role.ok) return fail(role.error);
  const project = await gate.auth.admin.from("network_projects").select("id, name, slug").eq("id", projectId).maybeSingle();
  if (project.error || !project.data) return fail(NOT_AVAILABLE);
  const { data, error } = await gate.auth.admin
    .from("project_contributors")
    .insert({
      project_id: projectId,
      profile_id: profileId,
      role_title: role.value ?? "Contributor",
      opted_in: false,
    })
    .select("id")
    .single();
  if (error?.code === "23505") return fail("That person is already named on this project.");
  if (error || !data) return fail("Could not name that person. Try again.");
  const audited = await operatorAudit(gate.auth.admin, gate.actorId, "name_project_contributor", "project", projectId, {
    detail: { contributor_id: data.id, profile_id: profileId, opted_in: false },
  });
  await notify(
    gate.auth.supabase,
    profileId,
    "organisation",
    "You were named on a project",
    `TatvaOps operations named you as ${role.value ?? "a contributor"} on ${project.data.name}. It stays off your passport and the project page unless you accept.`,
    `/projects/${project.data.slug}`,
  );
  revalidateAdmin();
  return audited ? { ok: true } : fail(AUDIT_FAILED);
}

/** Withdraw a naming (pending or accepted). The person's own consent is not needed to remove them. */
export async function adminRemoveProjectContributor(contributorId: string): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (!isUuid(contributorId)) return fail(NOT_AVAILABLE);
  const { data, error } = await gate.auth.admin
    .from("project_contributors")
    .delete()
    .eq("id", contributorId)
    .select("id, project_id, profile_id, opted_in");
  if (error) return fail("Could not remove that person. Try again.");
  const row = data?.[0];
  if (!row) return fail(NOT_AVAILABLE);
  await operatorAudit(gate.auth.admin, gate.actorId, "remove_project_contributor", "project", row.project_id, {
    detail: { contributor_id: row.id, profile_id: row.profile_id, was_opted_in: row.opted_in },
  });
  revalidateAdmin();
  return { ok: true };
}

/**
 * Remove one work confirmation by link (asked, answered or declined), with an
 * evidence note saying why. Operators can remove a confirmation but never
 * write one: only the person who opened the link can answer it.
 */
export async function adminRemoveWorkConfirmation(confirmationId: string, evidenceNote?: string): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (!isUuid(confirmationId)) return fail(NOT_AVAILABLE);
  const note = parseEvidenceNote(evidenceNote);
  if (!note.ok) return fail(note.error);
  const { data, error } = await gate.auth.admin
    .from("work_confirmations")
    .delete()
    .eq("id", confirmationId)
    .select("id, requester_id, confirmer_id, status, experience_id, portfolio_item_id");
  if (error) return fail("Could not remove that confirmation. Try again.");
  const row = data?.[0];
  if (!row) return fail(NOT_AVAILABLE);
  const audited = await operatorAudit(gate.auth.admin, gate.actorId, "remove_work_confirmation", "work_confirmation", row.id, {
    evidenceNote: note.value,
    detail: {
      requester_id: row.requester_id,
      confirmer_id: row.confirmer_id,
      status: row.status,
      experience_id: row.experience_id,
      portfolio_item_id: row.portfolio_item_id,
    },
  });
  revalidateAdmin();
  revalidatePath("/passport", "layout");
  return audited ? { ok: true } : fail(AUDIT_FAILED);
}

/**
 * Application proof: a product used on a project. "Verified use" is set only
 * when the operator confirms it with evidence; otherwise the link is listed as
 * operator-entered and unverified.
 */
export async function adminLinkProductProject(input: {
  productId: string;
  projectId: string;
  application: string;
  location: string;
  useConfirmed?: boolean;
  evidenceNote?: string;
}): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (!isUuid(input.productId) || !isUuid(input.projectId)) return fail("Choose a product and a project.");
  const application = parseOptionalText(input.application, 120, "The application");
  if (!application.ok) return fail(application.error);
  const location = parseOptionalText(input.location, 120, "The location");
  if (!location.ok) return fail(location.error);
  const note = parseEvidenceNote(input.evidenceNote);
  if (!note.ok) return fail(note.error);
  const confirmed = input.useConfirmed === true;
  const { data, error } = await gate.auth.admin
    .from("product_project_uses")
    .insert({
      product_id: input.productId,
      project_id: input.projectId,
      application: application.value,
      location: location.value,
      verified: confirmed,
      operator_entered: true,
    })
    .select("id")
    .single();
  if (error || !data) return fail("Could not link that product. Try again.");
  const audited = await operatorAudit(gate.auth.admin, gate.actorId, "link_product_project", "product", input.productId, {
    evidenceNote: note.value,
    detail: { use_id: data.id, project_id: input.projectId, verified: confirmed },
  });
  revalidateAdmin();
  return audited ? { ok: true } : fail(AUDIT_FAILED);
}

/**
 * Act on what a report points at, then close the report as actioned. Posts are
 * hidden, people and organisations are hidden by an operator, jobs and gigs are
 * taken down (hidden from public pages and closed to applications). Every step
 * is audited.
 */
export async function adminTakeDownReported(reportId: string): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (!isUuid(reportId)) return fail("That report is no longer available.");
  const report = await gate.auth.admin
    .from("content_reports")
    .select("id, entity_kind, entity_id, status")
    .eq("id", reportId)
    .maybeSingle();
  if (!report.data) return fail("That report is no longer available.");
  if (report.data.status !== "open") return fail("This report is already closed.");
  const { entity_kind: kind, entity_id: entityId } = report.data as { entity_kind: string; entity_id: string };
  const now = new Date().toISOString();
  let result: { error: { code?: string; message?: string } | null } | null = null;
  if (kind === "post") {
    result = await gate.auth.admin.from("posts").update({ hidden_at: now }).eq("id", entityId);
  } else if (kind === "profile") {
    if (entityId === gate.actorId) return fail("You cannot hide your own profile.");
    result = await gate.auth.admin.from("profiles").update({ admin_hidden: true }).eq("id", entityId);
  } else if (kind === "organisation") {
    result = await gate.auth.admin.from("organisations").update({ admin_hidden: true }).eq("id", entityId);
  } else if (kind === "job" || kind === "gig") {
    const table = LISTING_TABLE[kind];
    const current = await gate.auth.admin.from(table).select("closed_at").eq("id", entityId).maybeSingle();
    if (current.error || !current.data) return fail("The reported listing is no longer available. Dismiss the report.");
    const patch: Record<string, unknown> = { admin_hidden: true };
    if (!current.data.closed_at) patch.closed_at = now;
    result = await gate.auth.admin.from(table).update(patch).eq("id", entityId);
    if (isMissingColumn(result.error)) return fail(TAKEDOWN_NEEDS_MIGRATION);
  } else {
    return fail("This kind of report has no automatic takedown. Act on it manually, then mark it actioned.");
  }
  if (result?.error) return fail("Could not take that down. Try again.");
  await operatorAudit(gate.auth.admin, gate.actorId, `takedown_${kind}`, kind, entityId, { detail: { report_id: reportId } });
  const closed = await resolveOpenReport(gate.auth.admin, reportId, "actioned", gate.actorId);
  if (!closed.ok) return fail(closed.error ?? "Taken down, but the report could not be closed. Mark it actioned.");
  revalidateAdmin();
  return { ok: true };
}

export async function adminResolveReport(reportId: string, status: "actioned" | "dismissed"): Promise<ActionResult> {
  const gate = await gated();
  if (!gate.ok) return gate.result;
  if (!isUuid(reportId) || !isReportResolution(status)) return fail("That report is no longer available.");
  const closed = await resolveOpenReport(gate.auth.admin, reportId, status, gate.actorId);
  if (!closed.ok) return fail(closed.error ?? "Could not close that report. Try again.");
  revalidateAdmin();
  return { ok: true };
}

/** Closes open reports on the same target via console_resolve_content_report (stamps reviewer, notifies reporters, audits). */
async function resolveOpenReport(
  admin: SupabaseClient,
  reportId: string,
  status: "actioned" | "dismissed",
  actorId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data, error } = await admin.rpc("console_resolve_content_report", {
    p_report_id: reportId,
    p_status: status,
    p_actor: actorId,
  });
  if (error) {
    // Migration not applied yet: fall back to a plain close so operators are not stuck.
    if (/function .*console_resolve_content_report/i.test(error.message) || error.code === "PGRST202") {
      const legacy = await admin.from("content_reports").update({ status }).eq("id", reportId).eq("status", "open");
      if (legacy.error) return { ok: false, error: legacy.error.message };
      await operatorAudit(admin, actorId, `report_${status}`, "content_report", reportId);
      return { ok: true };
    }
    return { ok: false, error: error.message };
  }
  const result = (data ?? {}) as { ok?: boolean; reason?: string };
  if (!result.ok) return { ok: false, error: reportResolutionRefusal(result.reason) };
  return { ok: true };
}
