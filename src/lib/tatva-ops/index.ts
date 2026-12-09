export {
  explainTatvaStack,
  resolveTatvaApiBaseUrl,
  resolveTatvaStack,
  tatvaApiOrigin,
  tatvaAppOrigin,
  tatvaIdentityIssuer,
  TATVA_DEV_API_ORIGIN,
  TATVA_PROD_API_ORIGIN,
  TATVA_DEV_APP_ORIGIN,
  TATVA_PROD_APP_ORIGIN,
  PRODUCTION_SUPABASE_REF,
  type TatvaStack,
} from "@/lib/tatva-ops/stack";

export {
  TATVA_SEND_OTP_PATH,
  TATVA_VERIFY_OTP_PATH,
  TATVA_REFRESH_PATH,
  TATVA_PROFILE_PATHS,
  TATVA_VENDOR_LIST_PATH,
  tatvaUserPath,
  tatvaUserProjectsGridPath,
  tatvaUserProjectsFullPath,
  tatvaUserAddressPath,
  tatvaProjectAddressPath,
  tatvaVendorListPath,
  tatvaVendorPath,
  tatvaVendorAddressPath,
} from "@/lib/tatva-ops/paths";

export {
  fetchTatvaUser,
  fetchTatvaUserProjectsGrid,
  fetchTatvaUserProjectsFull,
  fetchTatvaUserAddress,
  fetchTatvaProjectAddress,
  tatvaProjectsEnvStatus,
} from "@/lib/tatva-ops/projects";

export {
  listTatvaVendors,
  fetchTatvaVendor,
  fetchTatvaVendorAddress,
  findTatvaVendorByPhone,
  summarizeTatvaVendor,
  tatvaVendorsEnvStatus,
  type TatvaVendorSummary,
} from "@/lib/tatva-ops/vendors";

export { readTatvaOpsSession, attachTatvaOpsSessionCookies } from "@/lib/tatva-ops/session-cookies";
