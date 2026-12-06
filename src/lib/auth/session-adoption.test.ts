import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  appMetadataMarker,
  assessExistingAuthUser,
  authConflict,
  randomUnusablePassword,
  samePhone,
} from "@/lib/auth/session-adoption";

const expected = {
  email: "phone_919876543210@tatvaops.local",
  phone: "+919876543210",
  identityKey: "phone:+919876543210",
};
const id = "6f1c1f4e-6f63-4a59-9d7a-2b8f8a1a9c11";

describe("assessExistingAuthUser", () => {
  it("adopts a row this flow marked for the same phone", () => {
    assert.equal(
      assessExistingAuthUser(
        { id, email: expected.email, app_metadata: { provider: "email", identiti_auth: "whatsapp-otp", identity_key: expected.identityKey } },
        expected,
      ),
      "adopt",
    );
  });

  it("refuses a row that only carries the synthetic email (pre-created account)", () => {
    assert.equal(assessExistingAuthUser({ id, email: expected.email, app_metadata: { provider: "email" } }, expected), "refuse");
    assert.equal(assessExistingAuthUser({ id, email: expected.email }, expected), "refuse");
  });

  it("refuses a marker or confirmed phone that belongs to another number", () => {
    assert.equal(
      assessExistingAuthUser(
        { id, email: expected.email, app_metadata: { identiti_auth: "whatsapp-otp", identity_key: "phone:+919000000000" } },
        expected,
      ),
      "refuse",
    );
    assert.equal(
      assessExistingAuthUser(
        { id, email: expected.email, phone: "919000000000", phone_confirmed_at: "2026-01-01T00:00:00Z", user_metadata: { identity_key: expected.identityKey } },
        expected,
      ),
      "refuse",
    );
  });

  it("adopts a row whose confirmed phone is the verified number, and marks it", () => {
    assert.equal(
      assessExistingAuthUser({ id, email: expected.email, phone: "919876543210", phone_confirmed_at: "2026-01-01T00:00:00Z" }, expected),
      "adopt_and_mark",
    );
  });

  it("an unconfirmed phone is not proof", () => {
    assert.equal(assessExistingAuthUser({ id, email: expected.email, phone: "919876543210", phone_confirmed_at: null }, expected), "refuse");
  });

  it("repairs legacy rows tied only by user-editable metadata before adopting them", () => {
    assert.equal(
      assessExistingAuthUser({ id, email: expected.email, user_metadata: { identity_key: expected.identityKey } }, expected),
      "repair",
    );
    assert.equal(assessExistingAuthUser({ id, email: expected.email, user_metadata: { phone: "+91 98765 43210" } }, expected), "repair");
    assert.equal(
      assessExistingAuthUser({ id, email: expected.email, user_metadata: { identity_key: "phone:+919000000000" } }, expected),
      "refuse",
    );
  });

  it("refuses a user whose email is not the expected sign-in email", () => {
    assert.equal(
      assessExistingAuthUser(
        { id, email: "someone@example.com", app_metadata: { identiti_auth: "whatsapp-otp", identity_key: expected.identityKey } },
        expected,
      ),
      "refuse",
    );
    assert.equal(assessExistingAuthUser(null, expected), "refuse");
  });
});

describe("session adoption helpers", () => {
  it("compares phones by digits", () => {
    assert.equal(samePhone("+919876543210", "919876543210"), true);
    assert.equal(samePhone("+919876543210", "+919876543211"), false);
    assert.equal(samePhone("", ""), false);
  });

  it("classifies Auth conflicts by code first, message second", () => {
    assert.equal(authConflict({ code: "email_exists" }), "email");
    assert.equal(authConflict({ code: "user_already_exists" }), "email");
    assert.equal(authConflict({ code: "phone_exists" }), "phone");
    assert.equal(authConflict({ message: "Phone number already registered by another user" }), "phone");
    assert.equal(authConflict({ message: "A user with this email address has already been registered" }), "email");
    assert.equal(authConflict({ code: "unexpected_failure", message: "Database error creating new user" }), null);
    assert.equal(authConflict(null), null);
  });

  it("keeps other app_metadata when marking", () => {
    assert.deepEqual(appMetadataMarker(expected.identityKey, { provider: "email", providers: ["email"] }), {
      provider: "email",
      providers: ["email"],
      identiti_auth: "whatsapp-otp",
      identity_key: expected.identityKey,
    });
  });

  it("generates long random passwords", () => {
    const a = randomUnusablePassword();
    assert.match(a, /^[0-9a-f]{64}$/);
    assert.notEqual(a, randomUnusablePassword());
  });
});
