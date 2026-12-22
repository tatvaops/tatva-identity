"use server";

import { revalidatePath } from "next/cache";
import { limitAction } from "@/lib/actions/notify";
import { fail, requireUser, type ActionResult } from "@/lib/actions/shared";
import { IMAGE_MAX_BYTES, IMAGE_TYPES } from "@/lib/media/upload-rules";
import {
  deleteTatvaVendorImage,
  fetchTatvaVendorImages,
  resolveTatvaVendorDispute,
  tatvaImageWritesAllowed,
  uploadTatvaVendorImages,
} from "@/lib/tatva-ops/images";
import { isTatvaObjectId } from "@/lib/tatva-ops/paths";
import { loadTatvaCallerSession } from "@/lib/tatva-ops/session";
import { findTatvaVendorByPhone, vendorConnectedToService } from "@/lib/tatva-ops/vendors";

const IMAGE_TYPES_SET = new Set<string>(IMAGE_TYPES);

async function signedInVendor() {
  const auth = await requireUser();
  if (auth.error || !auth.ctx.userId) return { error: auth.error ?? "Sign in to continue." };
  const session = await loadTatvaCallerSession();
  if (!session?.phoneDigits) return { error: "Sign in with WhatsApp to manage TatvaOps vendor images." };
  const vendor = await findTatvaVendorByPhone(session.phoneDigits);
  if (!vendor) return { error: "This WhatsApp number is not a TatvaOps vendor on this stack." };
  return { error: null, session, vendor };
}

export async function uploadLinkedVendorImages(formData: FormData): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error) return fail(auth.error);
  const limited = await limitAction(`tatva-vendor-images:${auth.ctx.userId}`, 12, 60_000);
  if (limited) return limited;
  if (!tatvaImageWritesAllowed()) {
    return fail("Production TatvaOps image writes stay off until the production image contract is confirmed.");
  }

  const ctx = await signedInVendor();
  if (ctx.error || !ctx.session || !ctx.vendor) return fail(ctx.error ?? "Could not resolve this vendor.");

  const serviceId = String(formData.get("serviceId") ?? "").trim();
  const projectIdRaw = String(formData.get("projectId") ?? "").trim();
  if (!isTatvaObjectId(serviceId) || !vendorConnectedToService(ctx.vendor, serviceId)) {
    return fail("Choose a service that is on this vendor's TatvaOps profile.");
  }
  const projectId = projectIdRaw ? projectIdRaw : null;
  if (projectId && !isTatvaObjectId(projectId)) return fail("Project id must be a real TatvaOps project.");

  const files = formData.getAll("images").filter((item): item is File => item instanceof File && item.size > 0);
  if (files.length === 0) return fail("Choose at least one image.");
  for (const file of files) {
    if (!IMAGE_TYPES_SET.has(file.type)) return fail("Use a JPEG, PNG, WebP or GIF image.");
    if (file.size > IMAGE_MAX_BYTES) return fail("Each image must be 5 MB or smaller.");
  }

  const uploaded = await uploadTatvaVendorImages({
    accessToken: ctx.session.accessToken,
    vendorId: ctx.vendor.id,
    serviceId,
    projectId,
    files,
  });
  if (!uploaded.ok) return fail("TatvaOps refused the image upload.");
  revalidatePath("/passport");
  return { ok: true };
}

export async function deleteLinkedVendorImage(key: string): Promise<ActionResult> {
  const auth = await requireUser();
  if (auth.error) return fail(auth.error);
  const limited = await limitAction(`tatva-vendor-image-delete:${auth.ctx.userId}`, 20, 60_000);
  if (limited) return limited;

  const ctx = await signedInVendor();
  if (ctx.error || !ctx.vendor) return fail(ctx.error ?? "Could not resolve this vendor.");

  const saved = key.trim();
  if (!saved.startsWith(`tatvavendor/${ctx.vendor.id}/`)) {
    return fail("That image does not belong to this vendor.");
  }

  const listed = await fetchTatvaVendorImages({ vendorId: ctx.vendor.id });
  const owns = listed.ok && listed.items.some((group) => group.images.some((image) => image.key === saved));
  if (!owns) return fail("That image is not on this vendor profile.");

  const deleted = await deleteTatvaVendorImage(saved);
  if (!deleted.ok) return fail("Could not delete that image.");
  revalidatePath("/passport");
  return { ok: true };
}

export async function resolveLinkedVendorDispute(disputeId: string): Promise<ActionResult> {
  const ctx = await signedInVendor();
  if (ctx.error || !ctx.session) return fail(ctx.error ?? "Could not resolve this vendor.");
  const resolved = await resolveTatvaVendorDispute(ctx.session.accessToken, disputeId);
  if (!resolved.ok) return fail("Could not resolve that dispute.");
  revalidatePath("/passport");
  return { ok: true };
}
