import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { auditEntityHref } from "./audit-links";

describe("auditEntityHref", () => {
  it("deep-links people and organisations into detail pages", () => {
    assert.equal(auditEntityHref("profile", "abc-123"), "/admin/people/abc-123");
    assert.equal(auditEntityHref("organisation", "org-9"), "/admin/organisations/org-9");
  });

  it("routes listing and queue entities into the right console sections", () => {
    assert.equal(auditEntityHref("job", "job-abcdef12"), "/admin/opportunities?q=job-abcd");
    assert.equal(auditEntityHref("verification_request", "vr-1"), "/admin/verifications");
    assert.equal(auditEntityHref("site_journal", "sj-1"), "/admin/site-journals");
    assert.equal(auditEntityHref("platform_admin", "op-1"), "/admin/settings#operators");
    assert.equal(auditEntityHref("forum_link", "fl-1"), "/admin/forums");
  });

  it("stays quiet for unknown or incomplete entities", () => {
    assert.equal(auditEntityHref("mystery", "x"), null);
    assert.equal(auditEntityHref("profile", null), null);
    assert.equal(auditEntityHref(null, "x"), null);
  });
});
