import { tatvaApiKeyHeaders, tatvaBearerHeaders, tatvaFetch, tatvaVendorApiKey } from "@/lib/tatva-ops/http";
import { asRecord, objectIdOf, pickString, publicTatvaImageUrl } from "@/lib/tatva-ops/parse";
import {
  isSafeTatvaId,
  tatvaVendorDisputeResolvePath,
  tatvaVendorDisputesPath,
  tatvaVendorImageDeletePath,
  tatvaVendorImagesPath,
  TATVA_VENDOR_IMAGES_PATH,
} from "@/lib/tatva-ops/paths";
import { resolveTatvaStack } from "@/lib/tatva-ops/stack";

export type TatvaVendorImageFile = {
  key: string;
  url: string;
  caption: string | null;
};

export type TatvaVendorImageGroup = {
  id: string;
  vendorId: string;
  serviceId: string;
  projectId: string | null;
  images: TatvaVendorImageFile[];
  createdAt: string | null;
  updatedAt: string | null;
};

export type TatvaVendorDispute = {
  id: string;
  status: string | null;
  vendorId: string | null;
  imageKey: string | null;
};

function parseImageFile(value: unknown): TatvaVendorImageFile | null {
  const row = asRecord(value);
  if (!row) return null;
  const key = pickString(row.key);
  const url = publicTatvaImageUrl(row.url);
  if (!key || !url) return null;
  return { key, url, caption: pickString(row.caption) };
}

export function parseTatvaVendorImageGroup(payload: unknown): TatvaVendorImageGroup | null {
  const row = asRecord(payload);
  if (!row) return null;
  const id = objectIdOf(row._id) ?? objectIdOf(row.id);
  const vendorId = objectIdOf(row.vendorId);
  const serviceId = objectIdOf(row.serviceId);
  if (!id || !vendorId || !serviceId) return null;
  const images = Array.isArray(row.images)
    ? row.images.map(parseImageFile).filter((item): item is TatvaVendorImageFile => Boolean(item))
    : [];
  return {
    id,
    vendorId,
    serviceId,
    projectId: objectIdOf(row.projectId),
    images,
    createdAt: pickString(row.createdAt),
    updatedAt: pickString(row.updatedAt),
  };
}

function imageGroups(payload: unknown): TatvaVendorImageGroup[] {
  const root = asRecord(payload) ?? {};
  const list = Array.isArray(root.data) ? root.data : Array.isArray(payload) ? payload : [];
  return list.map(parseTatvaVendorImageGroup).filter((row): row is TatvaVendorImageGroup => Boolean(row));
}

/** Public read. 400 when vendorId is missing. No pagination. */
export async function fetchTatvaVendorImages(query: { vendorId: string; serviceId?: string; projectId?: string }) {
  if (!isSafeTatvaId(query.vendorId)) return { ok: false as const, error: "vendor_id_required" as const };
  if (query.serviceId && !isSafeTatvaId(query.serviceId)) return { ok: false as const, error: "bad_service_id" as const };
  if (query.projectId && !isSafeTatvaId(query.projectId)) return { ok: false as const, error: "bad_project_id" as const };
  const result = await tatvaFetch(tatvaVendorImagesPath(query));
  if (!result.ok) return { ok: false as const, error: "upstream" as const, status: result.status };
  return { ok: true as const, items: imageGroups(result.json) };
}

/**
 * Production image writes stay off until the production CloudFront host and
 * upload contract are confirmed on opsapi. Dev writes are allowed.
 */
export function tatvaImageWritesAllowed(env: Record<string, string | undefined> = process.env) {
  return resolveTatvaStack(env) === "dev";
}

export async function uploadTatvaVendorImages(input: {
  accessToken: string;
  vendorId: string;
  serviceId: string;
  projectId?: string | null;
  files: File[];
}) {
  if (!tatvaImageWritesAllowed()) return { ok: false as const, error: "prod_images_unconfirmed" as const };
  if (!isSafeTatvaId(input.vendorId) || !isSafeTatvaId(input.serviceId)) {
    return { ok: false as const, error: "bad_id" as const };
  }
  if (input.projectId && !isSafeTatvaId(input.projectId)) return { ok: false as const, error: "bad_project_id" as const };
  if (input.accessToken.trim().length < 20) return { ok: false as const, error: "no_session" as const };
  if (input.files.length === 0) return { ok: false as const, error: "no_files" as const };

  const form = new FormData();
  form.set("vendorId", input.vendorId);
  form.set("serviceId", input.serviceId);
  if (input.projectId) form.set("projectId", input.projectId);
  for (const file of input.files) form.append("images", file);

  const result = await tatvaFetch(TATVA_VENDOR_IMAGES_PATH, {
    method: "POST",
    headers: tatvaBearerHeaders(input.accessToken),
    formData: form,
  });
  if (!result.ok) return { ok: false as const, error: "upstream" as const, status: result.status };
  return { ok: true as const, json: result.json };
}

export async function deleteTatvaVendorImage(key: string) {
  const saved = key.trim();
  if (!saved) return { ok: false as const, error: "key_required" as const };
  if (!tatvaVendorApiKey()) return { ok: false as const, error: "vendor_key_missing" as const };
  if (!tatvaImageWritesAllowed()) return { ok: false as const, error: "prod_images_unconfirmed" as const };
  const result = await tatvaFetch(tatvaVendorImageDeletePath(saved), {
    method: "DELETE",
    headers: tatvaApiKeyHeaders(),
  });
  if (result.status === 404 || result.status === 410) return { ok: true as const, alreadyDeleted: true };
  if (!result.ok) return { ok: false as const, error: "upstream" as const, status: result.status };
  return { ok: true as const, alreadyDeleted: false };
}

function parseDispute(payload: unknown): TatvaVendorDispute | null {
  const row = asRecord(payload);
  if (!row) return null;
  const id = objectIdOf(row._id) ?? objectIdOf(row.id) ?? objectIdOf(row.disputeId);
  if (!id) return null;
  return {
    id,
    status: pickString(row.status),
    vendorId: objectIdOf(row.vendorId),
    imageKey: pickString(row.key, row.imageKey),
  };
}

export async function listTatvaVendorDisputes(accessToken: string, status = "open") {
  if (accessToken.trim().length < 20) return { ok: false as const, error: "no_session" as const };
  const result = await tatvaFetch(tatvaVendorDisputesPath(status), { headers: tatvaBearerHeaders(accessToken) });
  if (!result.ok) return { ok: false as const, error: "upstream" as const, status: result.status };
  const root = asRecord(result.json) ?? {};
  const list = Array.isArray(root.data) ? root.data : Array.isArray(result.json) ? result.json : [];
  return {
    ok: true as const,
    items: list.map(parseDispute).filter((row): row is TatvaVendorDispute => Boolean(row)),
  };
}

export async function resolveTatvaVendorDispute(accessToken: string, disputeId: string) {
  if (!isSafeTatvaId(disputeId)) return { ok: false as const, error: "bad_id" as const };
  if (accessToken.trim().length < 20) return { ok: false as const, error: "no_session" as const };
  const result = await tatvaFetch(tatvaVendorDisputeResolvePath(disputeId), {
    method: "POST",
    headers: tatvaBearerHeaders(accessToken),
  });
  if (result.status < 200 || result.status >= 300) {
    return { ok: false as const, error: "upstream" as const, status: result.status };
  }
  return { ok: true as const };
}
