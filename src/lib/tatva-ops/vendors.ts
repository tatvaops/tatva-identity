import { tatvaApiKeyHeaders, tatvaFetch, tatvaServiceHeaders, tatvaServiceToken, tatvaVendorApiKey } from "@/lib/tatva-ops/http";
import {
  isTatvaObjectId,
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

/** Pages walked at most when matching a phone number, at 100 vendors a page. A longer catalog is reported, never cut short quietly. */
export const TATVA_VENDOR_MAX_PAGES = 200;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function pickString(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

function wholeNumber(value: unknown): number | null {
  const number = typeof value === "string" && value.trim() ? Number(value) : value;
  return typeof number === "number" && Number.isInteger(number) && number >= 0 ? number : null;
}

function lastTenDigits(value: string | null) {
  return (value ?? "").replace(/\D/g, "").slice(-10);
}

/**
 * One vendor, from a list entry (`{ vendor, services, ... }`) or a detail body (`{ success, data: { vendor, ... } }`).
 * Null unless TatvaOps gave it a real ObjectId.
 */
export function summarizeTatvaVendor(payload: unknown): TatvaVendorSummary | null {
  const root = asRecord(payload) ?? {};
  const data = asRecord(root.data);
  const vendor = asRecord(root.vendor) ?? asRecord(data?.vendor) ?? data ?? root;
  const id = pickString(vendor._id, vendor.id);
  if (!isTatvaObjectId(id)) return null;
  return {
    id,
    name: pickString(vendor.companyName, vendor.name, vendor.businessName, vendor.fullName),
    phone: pickString(vendor.phoneNumber, vendor.phone),
    archived: vendor.isArchived === true,
  };
}

function vendorItems(payload: unknown): unknown[] {
  const root = asRecord(payload);
  if (!root) return Array.isArray(payload) ? payload : [];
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
  return [];
}

function paginationOf(payload: unknown) {
  const root = asRecord(payload) ?? {};
  const pagination = asRecord(asRecord(root.data)?.pagination) ?? asRecord(root.pagination) ?? {};
  return { pages: wholeNumber(pagination.pages), total: wholeNumber(pagination.total) };
}

/** One page of the vendor catalog, with the service token as Bearer. */
export async function listTatvaVendors(page = 1, limit = TATVA_VENDOR_LIST_LIMIT) {
  const headers = tatvaServiceHeaders();
  if (!headers) return { ok: false as const, error: "service_token_missing" as const };
  const result = await tatvaFetch(tatvaVendorListPath(page, limit), { headers });
  if (!result.ok) return { ok: false as const, error: "upstream" as const, status: result.status };
  const entries = vendorItems(result.json);
  const items = entries.map(summarizeTatvaVendor).filter((row): row is TatvaVendorSummary => Boolean(row));
  return { ok: true as const, items, received: entries.length, page, limit, ...paginationOf(result.json) };
}

/** One vendor's detail, with the service token as Bearer. */
export async function fetchTatvaVendor(vendorId: string) {
  if (!isTatvaObjectId(vendorId)) return null;
  const headers = tatvaServiceHeaders();
  if (!headers) return null;
  const result = await tatvaFetch(tatvaVendorPath(vendorId), { headers });
  return result.ok ? summarizeTatvaVendor(result.json) : null;
}

/** A vendor's address, with the vendor-service key as x-api-key: never the service token, never a member's sign-in token. */
export async function fetchTatvaVendorAddress(vendorId: string) {
  if (!isTatvaObjectId(vendorId)) return null;
  const headers = tatvaApiKeyHeaders();
  if (!headers["x-api-key"]) return null;
  const result = await tatvaFetch(tatvaVendorAddressPath(vendorId), { headers });
  return result.ok ? result.json : null;
}

export type TatvaVendorMatch =
  | { ok: true; vendor: TatvaVendorSummary | null }
  | { ok: false; error: "invalid_phone" | "service_token_missing" | "upstream" | "too_many_pages" };

/**
 * The active vendor whose phone number ends in these 10 digits, after walking every page of the catalog.
 * `vendor: null` means no active vendor has the number; `ok: false` means the catalog could not be read to the end.
 */
export async function findTatvaVendorByPhone(digits: string): Promise<TatvaVendorMatch> {
  const target = lastTenDigits(digits);
  if (target.length !== 10) return { ok: false, error: "invalid_phone" };
  for (let page = 1; page <= TATVA_VENDOR_MAX_PAGES; page += 1) {
    const listed = await listTatvaVendors(page);
    if (!listed.ok) return { ok: false, error: listed.error };
    const vendor = listed.items.find((item) => !item.archived && lastTenDigits(item.phone) === target);
    if (vendor) return { ok: true, vendor };
    const lastPage = listed.pages !== null ? page >= listed.pages : listed.received < listed.limit;
    if (lastPage) return { ok: true, vendor: null };
  }
  return { ok: false, error: "too_many_pages" };
}

export function tatvaVendorsEnvStatus(env: Record<string, string | undefined> = process.env) {
  return {
    baseUrl: resolveTatvaApiBaseUrl(env),
    serviceTokenConfigured: Boolean(tatvaServiceToken(env)),
    vendorKeyConfigured: Boolean(tatvaVendorApiKey(env)),
  };
}
