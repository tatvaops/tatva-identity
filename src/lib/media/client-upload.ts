"use client";

import { finishDocumentUpload, finishMediaUpload, prepareDocumentUpload, prepareMediaUpload } from "@/lib/actions/media";
import type { ActionResult } from "@/lib/actions/shared";
import { createBrowserSupabase } from "@/lib/supabase/browser";
import {
  checkDocumentUpload,
  checkPublicUpload,
  isPublicKind,
  PRIVATE_BUCKET,
  PUBLIC_BUCKET,
} from "@/lib/media/upload-rules";

/**
 * Browser side of direct-to-storage uploads. Accepts the same FormData the
 * forms build ("file", "kind", optional "slug" / "label") and returns the same
 * ActionResult the old server actions did, so callers only swap the function.
 * The bytes go straight to Supabase Storage; see prepareMediaUpload in
 * src/lib/actions/media.ts for the server checks.
 */

const UNAVAILABLE = "Uploads are unavailable right now. Try again in a moment.";

function fileFrom(formData: FormData): File | null {
  const file = formData.get("file");
  return file instanceof File && file.size > 0 ? file : null;
}

async function sendToSignedUrl(bucket: string, path: string, token: string, file: File) {
  const supabase = createBrowserSupabase();
  if (!supabase) return false;
  const sent = await supabase.storage.from(bucket).uploadToSignedUrl(path, token, file, { contentType: file.type });
  return !sent.error;
}

/** Public photo or video upload (avatar, cover, organisation logo / cover, post, journal, portfolio, video). */
export async function uploadPublicMedia(formData: FormData): Promise<ActionResult> {
  const file = fileFrom(formData);
  const kind = String(formData.get("kind") ?? "avatar");
  const organisationSlug = String(formData.get("slug") ?? "") || undefined;
  if (!file) return { ok: false, error: "Choose a file first." };
  if (!isPublicKind(kind)) return { ok: false, error: "That upload is not supported." };
  const early = checkPublicUpload(kind, file.type, file.size);
  if (!early.ok) return early;

  try {
    const prepared = await prepareMediaUpload({ kind, contentType: file.type, size: file.size, organisationSlug });
    if (!prepared.ok) return prepared;
    if (!(await sendToSignedUrl(PUBLIC_BUCKET, prepared.path, prepared.token, file))) {
      return { ok: false, error: "The upload did not finish. Check your connection and try again." };
    }
    return await finishMediaUpload({ kind, path: prepared.path, contentType: file.type, size: file.size, organisationSlug });
  } catch {
    return { ok: false, error: UNAVAILABLE };
  }
}

/** Private document for the owner's vault (JPEG, PNG, WebP or PDF up to 10 MB). */
export async function uploadPrivateDocumentFile(formData: FormData): Promise<ActionResult> {
  const file = fileFrom(formData);
  const label = String(formData.get("label") ?? "");
  if (!file) return { ok: false, error: "Choose a file first." };
  const early = checkDocumentUpload(file.type, file.size);
  if (!early.ok) return early;

  try {
    const prepared = await prepareDocumentUpload({ contentType: file.type, size: file.size });
    if (!prepared.ok) return prepared;
    if (!(await sendToSignedUrl(PRIVATE_BUCKET, prepared.path, prepared.token, file))) {
      return { ok: false, error: "The upload did not finish. Check your connection and try again." };
    }
    return await finishDocumentUpload({ path: prepared.path, label, contentType: file.type, size: file.size });
  } catch {
    return { ok: false, error: UNAVAILABLE };
  }
}
