/** Drawn2-aligned TatvaOps path builders. Hosts differ; paths stay identical. */

export const TATVA_SEND_OTP_PATH = "/users/api/auth/send-otp";
export const TATVA_VERIFY_OTP_PATH = "/users/api/auth/verify-otp";
export const TATVA_REFRESH_PATH = "/users/api/auth/refresh";
export const TATVA_AUTH_ME_PATH = "/users/api/auth/me";
export const TATVA_USERS_ME_PATH = "/users/api/users/me";
export const TATVA_USER_ME_PATH = "/users/api/user/me";

/** Prefer auth/me, then the two Users API fallbacks (Drawn2 order). */
export const TATVA_PROFILE_PATHS = [TATVA_AUTH_ME_PATH, TATVA_USERS_ME_PATH, TATVA_USER_ME_PATH] as const;

export const TATVA_VENDOR_LIST_PATH = "/vendor/api/vendors";
export const TATVA_VENDOR_LIST_LIMIT = 100;
export const TATVA_SERVICE_LIST_PATH = "/admin/api/services";
export const TATVA_SERVICE_LIST_LIMIT = 100;
export const TATVA_VENDOR_IMAGES_PATH = "/vendor/api/vendor-service-images";
export const TATVA_PROJECTS_GRID_LIMIT = 9;
export const TATVA_MAX_LIST_PAGES = 50;

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/**
 * TatvaOps ids (users, vendors, services, projects, image records, disputes) are 24-character hex Mongo ObjectIds.
 * Read them from TatvaOps; never make one up or take one from anywhere else.
 */
export function isTatvaObjectId(id: unknown): id is string {
  return typeof id === "string" && OBJECT_ID.test(id.trim());
}

/** Path-safe TatvaOps id. Rejects anything that is not a 24-hex ObjectId. */
export function isSafeTatvaId(id: string): boolean {
  return isTatvaObjectId(id);
}

export function tatvaUserPath(userId: string): string {
  return `/users/api/users/${encodeURIComponent(userId.trim())}`;
}

export function tatvaUserProjectsGridPath(userId: string, page = 1, limit = TATVA_PROJECTS_GRID_LIMIT): string {
  const safe = encodeURIComponent(userId.trim());
  return `/users/api/users/projects/user/${safe}/grid?page=${Math.max(1, page)}&limit=${Math.max(1, limit)}`;
}

export function tatvaUserProjectsFullPath(userId: string): string {
  return `/users/api/users/projects/user/${encodeURIComponent(userId.trim())}?view=full`;
}

export function tatvaUserAddressPath(userId: string): string {
  return `/users/api/address/user/${encodeURIComponent(userId.trim())}`;
}

export function tatvaProjectAddressPath(projectId: string): string {
  return `/users/api/address/project/${encodeURIComponent(projectId.trim())}`;
}

export function tatvaVendorListPath(page = 1, limit = TATVA_VENDOR_LIST_LIMIT): string {
  return `${TATVA_VENDOR_LIST_PATH}?page=${Math.max(1, page)}&limit=${Math.max(1, limit)}`;
}

export function tatvaVendorPath(vendorId: string): string {
  return `${TATVA_VENDOR_LIST_PATH}/${encodeURIComponent(vendorId.trim())}`;
}

export function tatvaVendorAddressPath(vendorId: string): string {
  return `/vendor/api/address/vendor/${encodeURIComponent(vendorId.trim())}`;
}

export function tatvaServiceListPath(page = 1, limit = TATVA_SERVICE_LIST_LIMIT): string {
  return `${TATVA_SERVICE_LIST_PATH}?page=${Math.max(1, page)}&limit=${Math.max(1, limit)}`;
}

export function tatvaVendorImagesPath(query: { vendorId: string; serviceId?: string; projectId?: string }): string {
  const params = new URLSearchParams();
  params.set("vendorId", query.vendorId.trim());
  if (query.serviceId?.trim()) params.set("serviceId", query.serviceId.trim());
  if (query.projectId?.trim()) params.set("projectId", query.projectId.trim());
  return `${TATVA_VENDOR_IMAGES_PATH}?${params.toString()}`;
}

export function tatvaVendorImageDeletePath(key: string): string {
  return `${TATVA_VENDOR_IMAGES_PATH}?key=${encodeURIComponent(key.trim())}`;
}

export function tatvaVendorDisputesPath(status = "open"): string {
  return `${TATVA_VENDOR_IMAGES_PATH}/disputes?status=${encodeURIComponent(status)}`;
}

export function tatvaVendorDisputeResolvePath(disputeId: string): string {
  return `${TATVA_VENDOR_IMAGES_PATH}/disputes/${encodeURIComponent(disputeId.trim())}/resolve`;
}
