"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { limitAction } from "@/lib/actions/notify";
import { fail, requireUser, type ActionResult } from "@/lib/actions/shared";
import {
  checkDocumentUpload,
  checkPublicUpload,
  documentObjectPath,
  isOrganisationKind,
  isOwnObjectPath,
  isPublicKind,
  PRIVATE_BUCKET,
  PUBLIC_BUCKET,
  publicObjectPath,
  storedObjectAcceptable,
} from "@/lib/media/upload-rules";
import { errorFields, logEvent } from "@/lib/observability/log";
import type { SupabaseClient } from "@supabase/supabase-js";

async function organisationIdIfStaff(supabase: SupabaseClient, slug: string, userId: string) {
  const org = await supabase.from("organisations").select("id, created_by").eq("slug", slug).maybeSingle();
  if (!org.data) return null;
  if (org.data.created_by === userId) return org.data.id as string;
  const staff = await supabase.rpc("is_org_staff", { org_id: org.data.id });
  return staff.data ? (org.data.id as string) : null;
}

// ---------------------------------------------------------------------------
// Direct-to-storage uploads.
//
// The browser asks for a signed upload URL (prepare*), sends the bytes straight
// to Supabase Storage, then asks the server to attach the file (finish*). The
// server checks the rules before issuing the URL and checks the stored object's
// real size and type again before using it; a rejected object is deleted.
// Storage policies still require every path to sit in the uploader's folder.
// ---------------------------------------------------------------------------

export type PreparedUpload = { ok: true; path: string; token: string } | { ok: false; error: string };

function uploadStamp() {
  return `${Date.now().toString(36)}${randomBytes(6).toString("hex")}`;
}

async function verifyStoredObject(
  supabase: SupabaseClient,
  bucket: string,
  path: string,
  expected: { contentType: string; size: number },
) {
  const info = await supabase.storage.from(bucket).info(path);
  if (info.error || !info.data) return false;
  return storedObjectAcceptable(expected, { contentType: info.data.contentType, size: info.data.size });
}

export async function prepareMediaUpload(input: {
  kind: string;
  contentType: string;
  size: number;
  organisationSlug?: string;
}): Promise<PreparedUpload> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return { ok: false, error: auth.error ?? "Unavailable" };
  if (!isPublicKind(input.kind)) return { ok: false, error: "That upload is not supported." };
  const limited = await limitAction(`upload:${auth.ctx.userId}`, 30, 60_000);
  if (limited && !limited.ok) return limited;
  const check = checkPublicUpload(input.kind, String(input.contentType ?? ""), Number(input.size));
  if (!check.ok) return check;
  if (isOrganisationKind(input.kind)) {
    const slug = String(input.organisationSlug ?? "").trim();
    if (!slug || !(await organisationIdIfStaff(auth.supabase, slug, auth.ctx.userId))) {
      return { ok: false, error: "You cannot update this organisation." };
    }
  }
  const path = publicObjectPath(auth.ctx.userId, input.kind, input.contentType, uploadStamp());
  const signed = await auth.supabase.storage.from(PUBLIC_BUCKET).createSignedUploadUrl(path);
  if (signed.error || !signed.data) {
    logEvent("warn", "storage.signed_upload_failed", { bucket: PUBLIC_BUCKET, ...errorFields(signed.error) });
    return { ok: false, error: "Uploads are unavailable right now. Try again in a moment." };
  }
  return { ok: true, path: signed.data.path ?? path, token: signed.data.token };
}

export async function finishMediaUpload(input: {
  kind: string;
  path: string;
  contentType: string;
  size: number;
  organisationSlug?: string;
}): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  if (!isPublicKind(input.kind) || !isOwnObjectPath(auth.ctx.userId, input.path, "public")) {
    return fail("That upload is not available.");
  }
  const storage = auth.supabase.storage.from(PUBLIC_BUCKET);
  const check = checkPublicUpload(input.kind, input.contentType, Number(input.size));
  if (!check.ok || !(await verifyStoredObject(auth.supabase, PUBLIC_BUCKET, input.path, input))) {
    await storage.remove([input.path]);
    return fail(check.ok ? "The upload did not match the file you chose. Try again." : check.error);
  }

  let organisationId: string | null = null;
  if (isOrganisationKind(input.kind)) {
    organisationId = await organisationIdIfStaff(auth.supabase, String(input.organisationSlug ?? "").trim(), auth.ctx.userId);
    if (!organisationId) {
      await storage.remove([input.path]);
      return fail("You cannot update this organisation.");
    }
  }

  // Avatars, covers and organisation images are attached here; other kinds
  // (post, journal, portfolio, video) return the path for the caller's own save.
  let attach: PromiseLike<{ error: unknown }> | null = null;
  if (input.kind === "avatar") {
    attach = auth.supabase.from("profiles").update({ avatar_path: input.path }).eq("id", auth.ctx.userId);
  } else if (input.kind === "cover") {
    attach = auth.supabase.from("profiles").update({ cover_path: input.path }).eq("id", auth.ctx.userId);
  } else if (organisationId) {
    const patch = input.kind === "org-logo" ? { logo_path: input.path } : { cover_path: input.path };
    attach = auth.supabase.from("organisations").update(patch).eq("id", organisationId);
  }
  if (attach) {
    const updated = await attach;
    if (updated.error) {
      await storage.remove([input.path]);
      return fail("The file uploaded, but it could not be saved. Try again.");
    }
    revalidatePath("/people");
    revalidatePath("/professionals");
    revalidatePath("/gig-workers");
    revalidatePath("/passport");
    revalidatePath("/companies");
    revalidatePath("/service-brands");
    revalidatePath("/product-brands");
    if (input.organisationSlug) {
      revalidatePath(`/companies/${input.organisationSlug}`);
      revalidatePath(`/service-brands/${input.organisationSlug}`);
      revalidatePath(`/product-brands/${input.organisationSlug}`);
    }
  }
  return { ok: true, id: input.path };
}

export async function prepareDocumentUpload(input: { contentType: string; size: number }): Promise<PreparedUpload> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return { ok: false, error: auth.error ?? "Unavailable" };
  const limited = await limitAction(`upload:${auth.ctx.userId}`, 30, 60_000);
  if (limited && !limited.ok) return limited;
  const check = checkDocumentUpload(String(input.contentType ?? ""), Number(input.size));
  if (!check.ok) return check;
  const path = documentObjectPath(auth.ctx.userId, input.contentType, uploadStamp());
  const signed = await auth.supabase.storage.from(PRIVATE_BUCKET).createSignedUploadUrl(path);
  if (signed.error || !signed.data) {
    logEvent("warn", "storage.signed_upload_failed", { bucket: PRIVATE_BUCKET, ...errorFields(signed.error) });
    return { ok: false, error: "Uploads are unavailable right now. Try again in a moment." };
  }
  return { ok: true, path: signed.data.path ?? path, token: signed.data.token };
}

export async function finishDocumentUpload(input: {
  path: string;
  label: string;
  contentType: string;
  size: number;
}): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  if (!isOwnObjectPath(auth.ctx.userId, input.path, "document")) return fail("That upload is not available.");
  const storage = auth.supabase.storage.from(PRIVATE_BUCKET);
  const check = checkDocumentUpload(input.contentType, Number(input.size));
  if (!check.ok || !(await verifyStoredObject(auth.supabase, PRIVATE_BUCKET, input.path, input))) {
    await storage.remove([input.path]);
    return fail(check.ok ? "The upload did not match the file you chose. Try again." : check.error);
  }
  const label = String(input.label ?? "").trim().slice(0, 120) || "Document";
  const { error } = await auth.supabase.from("profile_documents").insert({
    profile_id: auth.ctx.userId,
    label,
    storage_path: input.path,
  });
  if (error) {
    await storage.remove([input.path]);
    return fail("The document uploaded, but it could not be registered.");
  }
  revalidatePath("/passport");
  revalidatePath("/passport/documents");
  return { ok: true };
}

export async function createPrivateDocumentUrl(documentId: string): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const document = await auth.supabase
    .from("profile_documents")
    .select("id, storage_path, profile_id")
    .eq("id", documentId)
    .maybeSingle();
  if (!document.data || document.data.profile_id !== auth.ctx.userId) return fail("Document not found.");
  const signed = await auth.supabase.storage.from("identity-private").createSignedUrl(document.data.storage_path, 60);
  if (signed.error || !signed.data?.signedUrl) return fail("Could not open that document.");
  return { ok: true, id: signed.data.signedUrl };
}

export async function deletePrivateDocument(documentId: string): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error || !auth.supabase || !auth.ctx.userId) return fail(auth.error ?? "Unavailable");
  const document = await auth.supabase
    .from("profile_documents")
    .select("id, storage_path, profile_id")
    .eq("id", documentId)
    .maybeSingle();
  if (!document.data || document.data.profile_id !== auth.ctx.userId) return fail("Document not found.");
  const removed = await auth.supabase.storage.from("identity-private").remove([document.data.storage_path]);
  if (removed.error) return fail("Could not remove that document.");
  const { error } = await auth.supabase.from("profile_documents").delete().eq("id", documentId).eq("profile_id", auth.ctx.userId);
  if (error) return fail(error.message);
  revalidatePath("/passport");
  revalidatePath("/passport/documents");
  return { ok: true };
}
