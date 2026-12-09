import { tatvaApiKeyHeaders, tatvaFetch, tatvaVendorApiKey } from "@/lib/tatva-ops/http";
import {
  isSafeTatvaId,
  tatvaVendorAddressPath,
  tatvaVendorListPath,
  tatvaVendorPath,
  TATVA_VENDOR_LIST_LIMIT,
} from "@/lib/tatva-ops/paths";
import { resolveTatvaApiBaseUrl } from "@/lib/tatva-ops/stack";

export type TatvaVendorSummary = {
  id: string;
  name: string | null;
  phone: string | null;
  archived: boolean;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function pickString(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

/** Flatten common TatvaOps vendor list / detail shapes into a small summary. */
export function summarizeTatvaVendor(payload: unknown): TatvaVendorSummary | null {
  const root = asRecord(payload) ?? {};
  const vendor = asRecord(root.vendor) ?? asRecord(root.data) ?? root;
  const id = pickString(vendor._id, vendor.id, root._id, root.id);
  if (!id) return null;
  return {
    id,
    name: pickString(vendor.companyName, vendor.name, vendor.businessName, vendor.fullName),
    phone: pickString(vendor.phoneNumber, vendor.phone),
    archived: vendor.isArchived === true,
  };
}

function vendorItems(payload: unknown): unknown[] {
  const root = asRecord(payload);
  if (!root) return [];
  for (const key of ["data", "vendors", "items", "results"]) {
    const value = root[key];
    if (Array.isArray(value)) return value;
    const nested = asRecord(value);
    if (nested) {
      for (const inner of ["vendors", "items", "results", "data"]) {
        if (Array.isArray(nested[inner])) return nested[inner] as unknown[];
      }
    }
  }
  return Array.isArray(payload) ? payload : [];
}

export async function listTatvaVendors(page = 1, limit = TATVA_VENDOR_LIST_LIMIT) {
  const headers = tatvaApiKeyHeaders();
  if (!headers["x-api-key"]) return { ok: false as const, error: "vendor_key_missing" as const };
  const result = await tatvaFetch(tatvaVendorListPath(page, limit), { headers });
  if (!result.ok) return { ok: false as const, error: "upstream" as const, status: result.status };
  const items = vendorItems(result.json)
    .map(summarizeTatvaVendor)
    .filter((row): row is TatvaVendorSummary => Boolean(row));
  return { ok: true as const, items, raw: result.json };
}

export async function fetchTatvaVendor(vendorId: string) {
  if (!isSafeTatvaId(vendorId)) return null;
  const headers = tatvaApiKeyHeaders();
  if (!headers["x-api-key"]) return null;
  const result = await tatvaFetch(tatvaVendorPath(vendorId), { headers });
  return result.ok ? summarizeTatvaVendor(result.json) : null;
}

/**
 * Vendor address uses x-api-key (not the user Bearer). Drawn2 rule: never send
 * the WhatsApp user token to this route.
 */
export async function fetchTatvaVendorAddress(vendorId: string) {
  if (!isSafeTatvaId(vendorId)) return null;
  const headers = tatvaApiKeyHeaders();
  if (!headers["x-api-key"]) return null;
  const result = await tatvaFetch(tatvaVendorAddressPath(vendorId), { headers });
  return result.ok ? result.json : null;
}

/** Match a 10-digit Indian mobile against the first page of the vendor catalog. */
export async function findTatvaVendorByPhone(digits: string) {
  const target = digits.replace(/\D/g, "").slice(-10);
  if (target.length !== 10) return null;
  const listed = await listTatvaVendors(1, TATVA_VENDOR_LIST_LIMIT);
  if (!listed.ok) return null;
  return (
    listed.items.find((item) => {
      if (item.archived) return false;
      return (item.phone ?? "").replace(/\D/g, "").slice(-10) === target;
    }) ?? null
  );
}

export function tatvaVendorsEnvStatus(env: Record<string, string | undefined> = process.env) {
  return {
    baseUrl: resolveTatvaApiBaseUrl(env),
    vendorKeyConfigured: Boolean(tatvaVendorApiKey(env)),
  };
}
