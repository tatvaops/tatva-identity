import { fetchTatvaUserAddress } from "@/lib/tatva-ops/projects";
import { fetchTatvaVendorImages, listTatvaVendorDisputes, tatvaImageWritesAllowed } from "@/lib/tatva-ops/images";
import { listAllTatvaServices, type TatvaCatalogService } from "@/lib/tatva-ops/services";
import { loadTatvaCallerSession, type TatvaCallerSession } from "@/lib/tatva-ops/session";
import {
  fetchTatvaVendor,
  fetchTatvaVendorAddress,
  findTatvaVendorByPhone,
  listAllTatvaVendors,
  parseTatvaVendorAddressPayload,
  type TatvaVendorAddress,
  type TatvaVendorProfile,
} from "@/lib/tatva-ops/vendors";
import { asRecord, pickNumber } from "@/lib/tatva-ops/parse";
import type { TatvaVendorImageGroup } from "@/lib/tatva-ops/images";

export type LinkedTatvaVendorWorkspace = {
  vendor: TatvaVendorProfile;
  address: TatvaVendorAddress | null;
  images: TatvaVendorImageGroup[];
  catalog: TatvaCatalogService[];
  writesAllowed: boolean;
  openDisputes: number;
};

function preferredAddress(addresses: TatvaVendorAddress[]): TatvaVendorAddress | null {
  return addresses.find((row) => row.latitude != null && row.longitude != null) ?? addresses[0] ?? null;
}

export async function loadLinkedTatvaVendor(): Promise<LinkedTatvaVendorWorkspace | null> {
  const session = await loadTatvaCallerSession();
  if (!session?.phoneDigits) return null;

  const matched = await findTatvaVendorByPhone(session.phoneDigits);
  if (!matched) return null;

  const detail = (await fetchTatvaVendor(matched.id)) ?? matched;
  const addressPayload = await fetchTatvaVendorAddress(detail.id, { accessToken: session.accessToken });
  const address =
    preferredAddress(parseTatvaVendorAddressPayload(addressPayload)) ?? preferredAddress(detail.addresses);

  const images = await fetchTatvaVendorImages({ vendorId: detail.id });
  const catalog = await listAllTatvaServices();
  const disputes = await listTatvaVendorDisputes(session.accessToken);

  return {
    vendor: detail,
    address,
    images: images.ok ? images.items : [],
    catalog: catalog.ok ? catalog.items : [],
    writesAllowed: tatvaImageWritesAllowed(),
    openDisputes: disputes.ok ? disputes.items.length : 0,
  };
}

export type NearbyTatvaVendor = {
  id: string;
  name: string;
  services: string[];
  distanceKm: number;
  verified: boolean;
};

function haversineKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function coordsOf(address: TatvaVendorAddress | null): { latitude: number; longitude: number } | null {
  if (!address || address.latitude == null || address.longitude == null) return null;
  return { latitude: address.latitude, longitude: address.longitude };
}

function parseUserAddress(payload: unknown): TatvaVendorAddress | null {
  const fromVendor = parseTatvaVendorAddressPayload(payload);
  if (fromVendor[0]) return fromVendor[0];
  const root = asRecord(payload);
  const data = asRecord(root?.data) ?? root;
  if (!data) return null;
  const latitude = pickNumber(data.latitude, data.lat);
  const longitude = pickNumber(data.longitude, data.lng);
  if (latitude == null || longitude == null) return null;
  return {
    formattedAddress: null,
    locality: null,
    district: null,
    state: null,
    zip: null,
    latitude,
    longitude,
  };
}

/** What loadNearbyTatvaVendors reads, passed in so tests need no request or network. */
export type NearbyTatvaVendorDeps = {
  loadSession: () => Promise<TatvaCallerSession | null>;
  fetchAddress: typeof fetchTatvaUserAddress;
  listVendors: typeof listAllTatvaVendors;
};

/**
 * Nearby vendors for the signed-in customer. Uses that customer's address and
 * the vendor directory on this stack. Does not invent vendor ids.
 */
export async function loadNearbyTatvaVendors(
  limit = 8,
  deps: NearbyTatvaVendorDeps = {
    loadSession: loadTatvaCallerSession,
    fetchAddress: fetchTatvaUserAddress,
    listVendors: listAllTatvaVendors,
  },
): Promise<NearbyTatvaVendor[]> {
  const session = await deps.loadSession();
  // Only the TatvaOps user bound to the signed-in member is looked up. The users
  // API key can read anyone's address, so without a binding nothing is asked.
  if (!session?.profileId) return [];
  const payload = await deps.fetchAddress(session.userId, {
    accessToken: session.accessToken,
    useUsersKey: true,
  });
  const origin = coordsOf(parseUserAddress(payload));
  if (!origin) return [];

  const listed = await deps.listVendors();
  if (!listed.ok) return [];

  const nearby: NearbyTatvaVendor[] = [];
  for (const vendor of listed.items) {
    if (vendor.isArchived) continue;
    const point = coordsOf(preferredAddress(vendor.addresses));
    if (!point) continue;
    const distanceKm = haversineKm(origin, point);
    if (distanceKm > 50) continue;
    nearby.push({
      id: vendor.id,
      name: vendor.companyName || vendor.fullName || vendor.vendorCode || vendor.id,
      services: vendor.services.map((service) => service.name).filter((name): name is string => Boolean(name)),
      distanceKm: Math.round(distanceKm * 10) / 10,
      verified: vendor.isVerified,
    });
  }
  nearby.sort((a, b) => a.distanceKm - b.distanceKm);
  return nearby.slice(0, limit);
}
