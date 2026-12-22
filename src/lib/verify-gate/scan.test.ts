import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { extractPassportHandle, gateResultPath, isGateHandle, parseOwnHosts, scanRejectionMessage } from "./scan";

const ORIGINS = ["https://identiti.example", "http://localhost:3100"];
const scan = (raw: string | null | undefined) => extractPassportHandle(raw, ORIGINS);

describe("gate scan handle extraction", () => {
  it("accepts the passport URL a QR code encodes", () => {
    assert.deepEqual(scan("https://identiti.example/passport/ravi-kumar"), { ok: true, handle: "ravi-kumar" });
    assert.deepEqual(scan("http://localhost:3100/passport/ravi-kumar/"), { ok: true, handle: "ravi-kumar" });
    assert.deepEqual(scan("  https://IDENTITI.example/passport/ravi-kumar?utm=x#top \n"), { ok: true, handle: "ravi-kumar" });
  });

  it("accepts profile, gate and embed links on this site", () => {
    for (const path of ["professionals", "gig-workers", "people", "verify"]) {
      assert.deepEqual(scan(`https://identiti.example/${path}/asha`), { ok: true, handle: "asha" });
    }
    assert.deepEqual(scan("https://identiti.example/embed/person/asha"), { ok: true, handle: "asha" });
    assert.deepEqual(scan("identiti.example/passport/asha"), { ok: true, handle: "asha" });
  });

  it("matches on host only, so a QR printed over http still works", () => {
    assert.deepEqual(scan("http://identiti.example/passport/asha"), { ok: true, handle: "asha" });
    assert.deepEqual(extractPassportHandle("https://identiti.example/passport/asha", ["identiti.example"]), {
      ok: true,
      handle: "asha",
    });
  });

  it("reads a typed own host with a port as a host, not a URI scheme", () => {
    assert.deepEqual(scan("localhost:3100/passport/seed-arjun"), { ok: true, handle: "seed-arjun" });
    assert.deepEqual(extractPassportHandle("identiti.example:8443/passport/asha", ["identiti.example:8443"]), {
      ok: true,
      handle: "asha",
    });
    assert.deepEqual(scan("localhost:3100"), { ok: false, reason: "not_a_passport" });
    assert.deepEqual(scan("evil.example:3100/companies/acme"), { ok: false, reason: "other_site" });
  });

  it("treats www and the bare domain as the same site", () => {
    assert.deepEqual(scan("https://www.identiti.example/passport/asha"), { ok: true, handle: "asha" });
    assert.deepEqual(extractPassportHandle("https://identiti.example/passport/asha", ["https://www.identiti.example"]), {
      ok: true,
      handle: "asha",
    });
    assert.equal(scan("https://www2.identiti.example/passport/asha").ok, false);
    assert.equal(scan("https://wwwidentiti.example/passport/asha").ok, false);
  });

  it("accepts extra own hosts from configuration", () => {
    assert.deepEqual(parseOwnHosts(" old.example, https://alias.example ,,\n"), ["old.example", "https://alias.example"]);
    assert.deepEqual(parseOwnHosts("javascript:alert(1), old.example"), ["old.example"]);
    assert.deepEqual(parseOwnHosts(undefined), []);
    assert.deepEqual(extractPassportHandle("https://old.example/passport/asha", [...ORIGINS, ...parseOwnHosts("old.example")]), {
      ok: true,
      handle: "asha",
    });
  });

  it("never opens a passport-shaped link on an unknown host, and says to type the handle", () => {
    for (const raw of [
      "https://evil.example/passport/ravi-kumar",
      "https://identiti.example.evil.example/passport/ravi-kumar",
      "https://identiti.example:8443/passport/ravi-kumar",
      "//evil.example/passport/ravi-kumar",
    ]) {
      assert.deepEqual(scan(raw), { ok: false, reason: "passport_on_unknown_host" }, raw);
    }
    assert.match(scanRejectionMessage("passport_on_unknown_host", "scan"), /was not opened\. Type the handle printed under the code/);
    assert.match(scanRejectionMessage("passport_on_unknown_host", "typed"), /was not opened/);
  });

  it("refuses links to any other site", () => {
    for (const raw of [
      "https://evil.example/professionals/ravi-kumar",
      "https://evil.example/passport/ravi/extra",
      "https://identiti.example@evil.example/passport/ravi-kumar",
      "https://user:pass@identiti.example/passport/ravi-kumar",
      "javascript:alert(1)",
      "upi://pay?pa=someone@bank",
      "WIFI:S:site;T:WPA;P:secret;;",
      "tel:+911234567890",
    ]) {
      const result = scan(raw);
      assert.equal(result.ok, false, raw);
      if (!result.ok) assert.equal(result.reason, "other_site", raw);
    }
  });

  it("refuses links on this site that are not a person's passport", () => {
    for (const raw of [
      "https://identiti.example/",
      "https://identiti.example/passport",
      "https://identiti.example/passport/documents",
      "https://identiti.example/companies/acme",
      "https://identiti.example/passport/ravi/extra",
      "https://identiti.example/auth/sign-in?next=/passport/ravi",
      "https://identiti.example/passport/..%2Fadmin",
      "https://identiti.example/passport/%E0%A4%A",
    ]) {
      const result = scan(raw);
      assert.equal(result.ok, false, raw);
      if (!result.ok) assert.equal(result.reason, "not_a_passport", raw);
    }
  });

  it("accepts a typed bare handle, with @ or phone capitalisation", () => {
    assert.deepEqual(scan("ravi-kumar"), { ok: true, handle: "ravi-kumar" });
    assert.deepEqual(scan("@Ravi-Kumar "), { ok: true, handle: "ravi-kumar" });
  });

  it("accepts the tail of a passport link typed without a host", () => {
    for (const raw of ["/passport/ravi-kumar", "passport/ravi-kumar", "/passport/Ravi-Kumar/", "/professionals/ravi-kumar", "verify/ravi-kumar"]) {
      assert.deepEqual(scan(raw), { ok: true, handle: "ravi-kumar" }, raw);
    }
    // With no allowed origin at all: nothing depends on a host.
    assert.deepEqual(extractPassportHandle("/passport/ravi", []), { ok: true, handle: "ravi" });
  });

  it("does not read a host or any other path as a typed link tail", () => {
    assert.deepEqual(scan("/passport/documents"), { ok: false, reason: "not_a_passport" });
    assert.deepEqual(scan("/passport/%2e%2e"), { ok: false, reason: "not_a_passport" });
    assert.deepEqual(scan("/passport/%E0%A4%A"), { ok: false, reason: "not_a_passport" });
    for (const raw of ["evil.example/ravi", "/companies/acme", "/passport/ravi/edit", "//evil.example/passport/ravi", "passport.evil.example/ravi", "/passport/ravi?next=https://evil.example"]) {
      const result = scan(raw);
      assert.equal(result.ok, false, raw);
    }
  });

  it("refuses empty input and free text", () => {
    assert.deepEqual(scan(""), { ok: false, reason: "empty" });
    assert.deepEqual(scan(null), { ok: false, reason: "empty" });
    assert.deepEqual(scan("   "), { ok: false, reason: "empty" });
    assert.deepEqual(scan("ravi kumar"), { ok: false, reason: "not_a_handle" });
    assert.deepEqual(scan("<script>"), { ok: false, reason: "not_a_handle" });
    assert.deepEqual(scan("documents"), { ok: false, reason: "not_a_handle" });
    assert.deepEqual(scan("a".repeat(65)), { ok: false, reason: "not_a_handle" });
    assert.deepEqual(scan("x".repeat(3000)), { ok: false, reason: "not_a_handle" });
  });

  it("validates handles and always builds an on-site path", () => {
    assert.equal(isGateHandle("ravi-kumar"), true);
    assert.equal(isGateHandle("-ravi"), false);
    assert.equal(isGateHandle("ravi/kumar"), false);
    assert.equal(isGateHandle("Documents"), false);
    assert.equal(gateResultPath("ravi-kumar"), "/verify/ravi-kumar");
    assert.equal(gateResultPath("a.b"), "/verify/a.b");
  });

  it("says a refused scan was not opened", () => {
    assert.match(scanRejectionMessage("other_site", "scan"), /not an IDENTITI passport code/);
    assert.match(scanRejectionMessage("not_a_handle", "scan"), /was not opened/);
    assert.match(scanRejectionMessage("not_a_handle", "typed"), /handle/);
    // A typed link that is refused says what to type instead.
    assert.match(scanRejectionMessage("other_site", "typed"), /was not opened\. Type only the handle/);
  });
});
