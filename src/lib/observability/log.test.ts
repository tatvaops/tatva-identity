import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { errorFields, formatLogLine, redactFields, redactText } from "./log";

describe("redactText", () => {
  it("masks phone numbers but keeps the last two digits for correlation", () => {
    assert.equal(redactText("code sent to 9876543210"), "code sent to [phone ••10]");
    assert.equal(redactText("+91 98765 43210 failed"), "[phone ••10] failed");
    assert.equal(redactText("phone_919876543210@tatvaops.local"), "[email]");
  });

  it("masks e-mail addresses, JWTs and long secrets", () => {
    assert.equal(redactText("user a.b+c@example.co.in signed in"), "user [email] signed in");
    assert.equal(
      redactText("bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U"),
      "bearer [jwt]",
    );
    assert.equal(redactText(`hash ${"a1".repeat(32)}`), "hash [secret]");
  });

  it("leaves short numbers, uuids and ordinary text alone", () => {
    assert.equal(redactText("status 502 after 8000 ms"), "status 502 after 8000 ms");
    assert.equal(redactText("profile 3f0c7c1e-6a4b-4b53-9a0e-2f5c1d7e8a90"), "profile 3f0c7c1e-6a4b-4b53-9a0e-2f5c1d7e8a90");
    assert.equal(redactText("permission denied for table organisations"), "permission denied for table organisations");
  });

  it("truncates very long values", () => {
    const long = "x ".repeat(400);
    const out = redactText(long);
    assert.ok(out.length <= 301);
    assert.ok(out.endsWith("…"));
  });
});

describe("redactFields", () => {
  it("replaces values under sensitive keys whatever they contain", () => {
    assert.deepEqual(
      redactFields({ otp: "123456", code: "654321", access_token: "abc", apiKey: "k", password: "p", status: 401 }),
      { otp: "[redacted]", code: "[redacted]", access_token: "[redacted]", apiKey: "[redacted]", password: "[redacted]", status: 401 },
    );
  });

  it("keeps booleans, numbers and nulls, and drops undefined", () => {
    assert.deepEqual(redactFields({ ok: false, count: 3, reason: null, skipped: undefined }), { ok: false, count: 3, reason: null });
  });

  it("does not treat innocent keys as sensitive", () => {
    assert.deepEqual(redactFields({ error_code: "42501", provider: "tatva-vision", route: "/api/auth/whatsapp/send-otp" }), {
      error_code: "42501",
      provider: "tatva-vision",
      route: "/api/auth/whatsapp/send-otp",
    });
  });
});

describe("errorFields", () => {
  it("describes Error instances and Postgres-style error objects", () => {
    assert.deepEqual(errorFields(new TypeError("fetch failed")), {
      error_name: "TypeError",
      error_code: undefined,
      error_status: undefined,
      error_message: "fetch failed",
    });
    assert.deepEqual(errorFields({ code: "42501", message: "permission denied for table organisations" }), {
      error_name: undefined,
      error_code: "42501",
      error_status: undefined,
      error_message: "permission denied for table organisations",
    });
  });

  it("copes with strings, null and odd values", () => {
    assert.deepEqual(errorFields("boom"), { error_message: "boom" });
    assert.deepEqual(errorFields(null), {});
    assert.deepEqual(errorFields(42), { error_message: "42" });
  });
});

describe("formatLogLine", () => {
  it("emits one JSON object with timestamp, level, event and redacted fields", () => {
    const line = formatLogLine(
      "warn",
      "otp.verify_failed",
      { provider: "tatva-vision", otp: "123456", detail: "for 9876543210", ...errorFields({ code: "ETIMEDOUT", message: "timeout" }) },
      new Date("2026-12-01T00:00:00.000Z"),
    );
    assert.equal(line.includes("\n"), false);
    assert.deepEqual(JSON.parse(line), {
      ts: "2026-12-01T00:00:00.000Z",
      level: "warn",
      event: "otp.verify_failed",
      provider: "tatva-vision",
      otp: "[redacted]",
      detail: "for [phone ••10]",
      error_code: "ETIMEDOUT",
      error_message: "timeout",
    });
  });
});
