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
  isTatvaObjectId,
  tatvaProjectAddressPath,
  tatvaServiceListPath,
  tatvaUserAddressPath,
  tatvaUserPath,
  tatvaUserProjectsFullPath,
  tatvaUserProjectsGridPath,
  tatvaVendorAddressPath,
  tatvaVendorImagesPath,
  tatvaVendorListPath,
  tatvaVendorPath,
} from "@/lib/tatva-ops/paths";

const ID = "6aabc6b4807b2da6c9fb0cb9";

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
    assert.equal(tatvaUserPath(ID), `/users/api/users/${ID}`);
    assert.equal(
      tatvaUserProjectsGridPath(ID, 2, 9),
      `/users/api/users/projects/user/${ID}/grid?page=2&limit=9`,
    );
    assert.equal(tatvaUserProjectsFullPath(ID), `/users/api/users/projects/user/${ID}?view=full`);
    assert.equal(tatvaUserAddressPath(ID), `/users/api/address/user/${ID}`);
    assert.equal(tatvaProjectAddressPath(ID), `/users/api/address/project/${ID}`);
  });

  it("builds vendor, catalog, and image paths", () => {
    assert.equal(TATVA_VENDOR_LIST_PATH, "/vendor/api/vendors");
    assert.equal(tatvaVendorListPath(1, 100), "/vendor/api/vendors?page=1&limit=100");
    assert.equal(tatvaVendorPath(ID), `/vendor/api/vendors/${ID}`);
    assert.equal(tatvaVendorAddressPath(ID), `/vendor/api/address/vendor/${ID}`);
    assert.equal(tatvaServiceListPath(1, 100), "/admin/api/services?page=1&limit=100");
    assert.equal(tatvaVendorImagesPath({ vendorId: ID }), `/vendor/api/vendor-service-images?vendorId=${ID}`);
  });

  it("accepts only 24-character hex ObjectIds", () => {
    assert.equal(isTatvaObjectId(ID), true);
    assert.equal(isTatvaObjectId("6AABC6B4807B2DA6C9FB0CB9"), true);
    assert.equal(isTatvaObjectId("abc123"), false);
    assert.equal(isTatvaObjectId(`${ID}x`), false);
    assert.equal(isTatvaObjectId("../evil"), false);
    assert.equal(isTatvaObjectId(""), false);
    assert.equal(isTatvaObjectId(null), false);
    assert.equal(isSafeTatvaId(ID), true);
    assert.equal(isSafeTatvaId("abc123"), false);
    assert.equal(isSafeTatvaId("../evil"), false);
    assert.equal(isSafeTatvaId(""), false);
  });
});
