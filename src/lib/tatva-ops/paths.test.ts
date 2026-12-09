import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  TATVA_AUTH_ME_PATH,
  TATVA_PROFILE_PATHS,
  TATVA_REFRESH_PATH,
  TATVA_SEND_OTP_PATH,
  TATVA_VERIFY_OTP_PATH,
  TATVA_VENDOR_LIST_PATH,
  isSafeTatvaId,
  tatvaProjectAddressPath,
  tatvaUserAddressPath,
  tatvaUserPath,
  tatvaUserProjectsFullPath,
  tatvaUserProjectsGridPath,
  tatvaVendorAddressPath,
  tatvaVendorListPath,
  tatvaVendorPath,
} from "@/lib/tatva-ops/paths";

describe("tatva-ops path builders", () => {
  it("keeps Drawn2 auth paths", () => {
    assert.equal(TATVA_SEND_OTP_PATH, "/users/api/auth/send-otp");
    assert.equal(TATVA_VERIFY_OTP_PATH, "/users/api/auth/verify-otp");
    assert.equal(TATVA_REFRESH_PATH, "/users/api/auth/refresh");
    assert.deepEqual(TATVA_PROFILE_PATHS, [
      "/users/api/auth/me",
      "/users/api/users/me",
      "/users/api/user/me",
    ]);
    assert.equal(TATVA_PROFILE_PATHS[0], TATVA_AUTH_ME_PATH);
  });

  it("builds project and address paths with encoded ids", () => {
    const id = "6aabc6b4807b2da6c9fb0cb9";
    assert.equal(tatvaUserPath(id), `/users/api/users/${id}`);
    assert.equal(
      tatvaUserProjectsGridPath(id, 2, 9),
      `/users/api/users/projects/user/${id}/grid?page=2&limit=9`,
    );
    assert.equal(tatvaUserProjectsFullPath(id), `/users/api/users/projects/user/${id}?view=full`);
    assert.equal(tatvaUserAddressPath(id), `/users/api/address/user/${id}`);
    assert.equal(tatvaProjectAddressPath(id), `/users/api/address/project/${id}`);
  });

  it("builds vendor paths and rejects unsafe ids", () => {
    assert.equal(TATVA_VENDOR_LIST_PATH, "/vendor/api/vendors");
    assert.equal(tatvaVendorListPath(1, 100), "/vendor/api/vendors?page=1&limit=100");
    assert.equal(tatvaVendorPath("abc123"), "/vendor/api/vendors/abc123");
    assert.equal(tatvaVendorAddressPath("abc123"), "/vendor/api/address/vendor/abc123");
    assert.equal(isSafeTatvaId("abc123"), true);
    assert.equal(isSafeTatvaId("../evil"), false);
    assert.equal(isSafeTatvaId(""), false);
  });
});
