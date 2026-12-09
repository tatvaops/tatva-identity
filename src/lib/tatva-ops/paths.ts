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
export const TATVA_PROJECTS_GRID_LIMIT = 9;

const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{2,80}$/;

export function isSafeTatvaId(id: string): boolean {
  return ID_PATTERN.test(id.trim());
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
