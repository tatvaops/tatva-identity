import { tatvaApiKeyHeaders, tatvaBearerHeaders, tatvaFetch, tatvaServiceToken, tatvaServiceTokenHeaders, tatvaVendorApiKey } from "@/lib/tatva-ops/http";
import {
  asRecord,
  lastTenDigits,
  objectIdOf,
  parseTatvaPagination,
  pickNumber,
  pickString,
  publicTatvaImageUrl,
  tatvaPageWalkDone,
} from "@/lib/tatva-ops/parse";
import {
  isSafeTatvaId,
  TATVA_MAX_LIST_PAGES,
  TATVA_VENDOR_LIST_LIMIT,
  tatvaVendorAddressPath,
  tatvaVendorListPath,
  tatvaVendorPath,
} from "@/lib/tatva-ops/paths";
import { assertSameStackToken } from "@/lib/tatva-ops/projects";
import { resolveTatvaApiBaseUrl } from "@/lib/tatva-ops/stack";

export type TatvaVendorService = {
  id: string;
  name: string | null;
  serviceCode: string | null;
  description: string | null;
  bannerImage: string | null;
};

export type TatvaVendorAddress = {
  formattedAddress: string | null;
  locality: string | null;
  district: string | null;
  state: string | null;
  zip: string | null;
  latitude: number | null;
  longitude: number | null;
};

export type TatvaVendorProfile = {
  id: string;
  fullName: string | null;
  companyName: string | null;
  phoneNumber: string | null;
  email: string | null;
  companyType: string | null;
  description: string | null;
  industryVertical: string | null;
  isVerified: boolean;
  isArchived: boolean;
  vendorCode: string | null;
  businessAddress: string | null;
  googleMapLocation: string | null;
  vendorLogo: string | null;
  bannerImage: string | null;
  profileImage: string | null;
  workCoverage: string | null;
  minimumProjectBudget: number | null;
  yearsInBusiness: number | null;
  teamSize: string | null;
  services: TatvaVendorService[];
  addresses: TatvaVendorAddress[];
};

export type TatvaVendorSummary = {
  id: string;
  name: string | null;
  phone: string | null;
  archived: boolean;
};

function mediaUrl(value: unknown): string | null {
  if (typeof value === "string") return publicTatvaImageUrl(value);
  const row = asRecord(value);
  return publicTatvaImageUrl(row?.url);
}

function parseAddress(value: unknown): TatvaVendorAddress | null {
  const row = asRecord(value);
  if (!row) return null;
  const location = asRecord(row.location);
  const coords = Array.isArray(location?.coordinates) ? location.coordinates : [];
  const latitude = pickNumber(row.latitude, row.lat, coords[1]);
  const longitude = pickNumber(row.longitude, row.lng, row.lon, coords[0]);
  const formattedAddress = pickString(row.formattedAddress, row.address, row.businessAddress);
  if (!formattedAddress && latitude == null && longitude == null) return null;
  return {
    formattedAddress,
    locality: pickString(row.locality, row.city),
    district: pickString(row.district),
    state: pickString(row.state),
    zip: pickString(row.zip, row.pincode, row.postalCode),
    latitude,
    longitude,
  };
}

function parseService(value: unknown): TatvaVendorService | null {
  const row = asRecord(value) ?? {};
  const nested = asRecord(row.serviceId) ?? asRecord(row.service);
  const id = objectIdOf(row.serviceId) ?? objectIdOf(nested) ?? objectIdOf(row);
  if (!id) return null;
  const source = nested ?? row;
  return {
    id,
    name: pickString(source.name, row.name),
    serviceCode: pickString(source.serviceCode, row.serviceCode),
    description: pickString(source.description, row.description),
    bannerImage: mediaUrl(source.bannerImage) ?? mediaUrl(row.bannerImage),
  };
}

function vendorRecord(payload: unknown): { vendor: Record<string, unknown>; envelope: Record<string, unknown> } | null {
  const root = asRecord(payload) ?? {};
  const data = asRecord(root.data) ?? root;
  const vendor = asRecord(data.vendor) ?? asRecord(root.vendor) ?? data;
  const id = objectIdOf(vendor._id) ?? objectIdOf(vendor.id) ?? objectIdOf(root._id);
  if (!id) return null;
  return { vendor, envelope: data };
}

/**
 * Flatten a vendor list entry (`{ vendor, services, ... }`) or detail body (`{ success, data: { vendor, ... } }`) into
 * a public-safe profile. Null unless TatvaOps gave the vendor a real ObjectId. Bank, GST and PAN stay out.
 */
export function parseTatvaVendorProfile(payload: unknown): TatvaVendorProfile | null {
  const parsed = vendorRecord(payload);
  if (!parsed) return null;
  const { vendor, envelope } = parsed;
  const id = objectIdOf(vendor._id) ?? objectIdOf(vendor.id);
  if (!id) return null;
  const servicesRaw = Array.isArray(envelope.services)
    ? envelope.services
    : Array.isArray(vendor.services)
      ? vendor.services
      : [];
  const addressesRaw = Array.isArray(vendor.addresses)
    ? vendor.addresses
    : Array.isArray(envelope.addresses)
      ? envelope.addresses
      : [];
  const google = asRecord(vendor.googleMapLocation);
  return {
    id,
    fullName: pickString(vendor.fullName, vendor.name),
    companyName: pickString(vendor.companyName, vendor.businessName),
    phoneNumber: pickString(vendor.phoneNumber, vendor.phone),
    email: pickString(vendor.email),
    companyType: pickString(vendor.companyType),
    description: pickString(vendor.description),
    industryVertical: pickString(vendor.industryVertical),
    isVerified: vendor.isVerified === true,
    isArchived: vendor.isArchived === true,
    vendorCode: pickString(vendor.vendorCode),
    businessAddress: pickString(vendor.businessAddress),
    googleMapLocation: pickString(vendor.googleMapLocation, google?.url, google?.formattedAddress),
    vendorLogo: mediaUrl(vendor.vendorLogo),
    bannerImage: mediaUrl(vendor.bannerImage),
    profileImage: mediaUrl(vendor.profileImage),
    workCoverage: pickString(vendor.workCoverage),
    minimumProjectBudget: pickNumber(vendor.minimumProjectBudget),
    yearsInBusiness: pickNumber(vendor.yearsInBusiness),
    teamSize: pickString(vendor.teamSize) ?? (pickNumber(vendor.teamSize) != null ? String(pickNumber(vendor.teamSize)) : null),
    services: servicesRaw.map(parseService).filter((row): row is TatvaVendorService => Boolean(row)),
    addresses: addressesRaw.map(parseAddress).filter((row): row is TatvaVendorAddress => Boolean(row)),
  };
}

/** Flatten common TatvaOps vendor list / detail shapes into a small summary. */
export function summarizeTatvaVendor(payload: unknown): TatvaVendorSummary | null {
  const profile = parseTatvaVendorProfile(payload);
  if (!profile) return null;
  return {
    id: profile.id,
    name: profile.companyName ?? profile.fullName,
    phone: profile.phoneNumber,
    archived: profile.isArchived,
  };
}

function vendorItems(payload: unknown): unknown[] {
  const root = asRecord(payload);
  if (!root) return Array.isArray(payload) ? payload : [];
  const data = asRecord(root.data);
  if (Array.isArray(data?.vendors)) return data.vendors;
  if (Array.isArray(root.vendors)) return root.vendors;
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

function directoryHeaders(env: Record<string, string | undefined> = process.env) {
  return tatvaServiceTokenHeaders(env);
}

/**
 * One page of the vendor catalog, with the service token as Bearer when it is set and never an API key in its place.
 * `received` counts the entries TatvaOps sent, before rows without a real ObjectId are dropped, so a page walk never
 * mistakes a page with a bad row for the last page.
 */
export async function listTatvaVendors(page = 1, limit = TATVA_VENDOR_LIST_LIMIT) {
  const result = await tatvaFetch(tatvaVendorListPath(page, limit), { headers: directoryHeaders() });
  if (!result.ok) return { ok: false as const, error: "upstream" as const, status: result.status };
  const entries = vendorItems(result.json);
  const items = entries.map(parseTatvaVendorProfile).filter((row): row is TatvaVendorProfile => Boolean(row));
  return {
    ok: true as const,
    items,
    received: entries.length,
    pagination: parseTatvaPagination(result.json),
  };
}

/**
 * Every page of the vendor catalog, walked until pagination says the last page is done. A failed page fails the walk,
 * and a catalog longer than TATVA_MAX_LIST_PAGES pages is reported, never cut short quietly.
 */
export async function listAllTatvaVendors() {
  const items: TatvaVendorProfile[] = [];
  for (let page = 1; page <= TATVA_MAX_LIST_PAGES; page += 1) {
    const listed = await listTatvaVendors(page, TATVA_VENDOR_LIST_LIMIT);
    if (!listed.ok) return listed;
    items.push(...listed.items);
    if (
      tatvaPageWalkDone({
        page,
        received: listed.received,
        limit: TATVA_VENDOR_LIST_LIMIT,
        pagination: listed.pagination,
      })
    ) {
      return { ok: true as const, items };
    }
  }
  return { ok: false as const, error: "too_many_pages" as const };
}

/** One vendor's detail, with the service token as Bearer. Null without the token or a real ObjectId. */
export async function fetchTatvaVendor(vendorId: string) {
  if (!isSafeTatvaId(vendorId)) return null;
  if (!tatvaServiceToken()) return null;
  const result = await tatvaFetch(tatvaVendorPath(vendorId), { headers: directoryHeaders() });
  return result.ok ? parseTatvaVendorProfile(result.json) : null;
}

/**
 * A vendor's address: first with the vendor-service key as x-api-key, then, when given, with the caller's own access
 * token as Bearer. Never the service token as Bearer (TatvaOps answers 401 INVALID_TOKEN), never the users key, and
 * never a token minted on the other stack.
 */
export async function fetchTatvaVendorAddress(
  vendorId: string,
  options: { accessToken?: string } = {},
) {
  if (!isSafeTatvaId(vendorId)) return null;
  const token = options.accessToken?.trim() ?? "";
  if (token && !assertSameStackToken(token)) return null;
  const attempts: Array<Record<string, string>> = [];
  const keyHeaders = tatvaApiKeyHeaders();
  if (keyHeaders["x-api-key"]) attempts.push(keyHeaders);
  if (token.length >= 20) attempts.push(tatvaBearerHeaders(token));
  for (const headers of attempts) {
    const result = await tatvaFetch(tatvaVendorAddressPath(vendorId), { headers });
    if (result.ok) return result.json;
  }
  return null;
}

export function parseTatvaVendorAddressPayload(payload: unknown): TatvaVendorAddress[] {
  const root = asRecord(payload) ?? {};
  const data = root.data;
  if (Array.isArray(data)) return data.map(parseAddress).filter((row): row is TatvaVendorAddress => Boolean(row));
  const nested = asRecord(data) ?? root;
  if (Array.isArray(nested.addresses)) {
    return nested.addresses.map(parseAddress).filter((row): row is TatvaVendorAddress => Boolean(row));
  }
  const one = parseAddress(nested.address) ?? parseAddress(nested);
  return one ? [one] : [];
}

export type TatvaVendorMatch =
  | { ok: true; vendor: TatvaVendorProfile | null }
  | { ok: false; error: "invalid_phone" | "upstream" | "too_many_pages" };

/**
 * The active vendor whose phone number ends in these 10 digits, walking the catalog page by page and stopping at the
 * first match. Archived vendors are skipped. `vendor: null` means no active vendor has the number after the last
 * page; `ok: false` means the catalog could not be read to the end, which is not a miss.
 */
export async function matchTatvaVendorByPhone(digits: string): Promise<TatvaVendorMatch> {
  const target = lastTenDigits(digits);
  if (!target) return { ok: false, error: "invalid_phone" };
  for (let page = 1; page <= TATVA_MAX_LIST_PAGES; page += 1) {
    const listed = await listTatvaVendors(page, TATVA_VENDOR_LIST_LIMIT);
    if (!listed.ok) return { ok: false, error: listed.error };
    const vendor = listed.items.find((item) => !item.isArchived && lastTenDigits(item.phoneNumber) === target);
    if (vendor) return { ok: true, vendor };
    if (
      tatvaPageWalkDone({
        page,
        received: listed.received,
        limit: TATVA_VENDOR_LIST_LIMIT,
        pagination: listed.pagination,
      })
    ) {
      return { ok: true, vendor: null };
    }
  }
  return { ok: false, error: "too_many_pages" };
}

/**
 * The active vendor with this phone number, or null. Null also covers a catalog that could not be read to the end:
 * use matchTatvaVendorByPhone to tell the two apart.
 */
export async function findTatvaVendorByPhone(digits: string): Promise<TatvaVendorProfile | null> {
  const match = await matchTatvaVendorByPhone(digits);
  return match.ok ? match.vendor : null;
}

export function vendorConnectedToService(vendor: TatvaVendorProfile, serviceId: string) {
  if (!isSafeTatvaId(serviceId)) return false;
  const target = serviceId.trim().toLowerCase();
  return vendor.services.some((service) => service.id === target);
}

export function tatvaVendorsEnvStatus(env: Record<string, string | undefined> = process.env) {
  return {
    baseUrl: resolveTatvaApiBaseUrl(env),
    serviceTokenConfigured: Boolean(tatvaServiceToken(env)),
    vendorKeyConfigured: Boolean(tatvaVendorApiKey(env)),
  };
}
