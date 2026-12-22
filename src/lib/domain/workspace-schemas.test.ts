import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { organisationIssueMessage, organisationSchema, WEBSITE_FIELD_MESSAGE } from "./workspace-schemas";

const base = {
  name: "Acme Interiors",
  tagline: "",
  about: "",
  type: "service_provider",
  industry: "",
  city: "",
  locality: "",
  foundedYear: "",
  website: "",
};

describe("organisationSchema website", () => {
  it("accepts an empty website and web addresses, with or without a scheme", () => {
    for (const website of ["", "   ", "acme.in", "www.acme.in/contact", "https://acme.in", "http://acme.in", " https://acme.in "]) {
      const parsed = organisationSchema.safeParse({ ...base, website });
      assert.equal(parsed.success, true, website);
    }
    const trimmed = organisationSchema.parse({ ...base, website: " acme.in " });
    assert.equal(trimmed.website, "acme.in");
  });

  it("refuses script and data links, other schemes, bare words and relative paths", () => {
    for (const website of [
      "javascript:alert(1)",
      "JAVASCRIPT:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "ftp://acme.in",
      "mailto:hello@acme.in",
      "acme",
      "/admin",
      "../x",
      "https://localhost",
      "not a site",
    ]) {
      const parsed = organisationSchema.safeParse({ ...base, website });
      assert.equal(parsed.success, false, website);
      if (!parsed.success) {
        assert.deepEqual(parsed.error.issues.map((issue) => issue.path[0]), ["website"], website);
        assert.equal(parsed.error.issues[0].message, WEBSITE_FIELD_MESSAGE);
      }
    }
  });

  it("still caps the length", () => {
    assert.equal(organisationSchema.safeParse({ ...base, website: `https://acme.in/${"a".repeat(200)}` }).success, false);
  });
});

describe("organisationIssueMessage", () => {
  it("names the website when it is the only field at fault", () => {
    const parsed = organisationSchema.safeParse({ ...base, website: "javascript:alert(1)" });
    assert.equal(parsed.success, false);
    if (!parsed.success) assert.equal(organisationIssueMessage(parsed.error, "fallback"), WEBSITE_FIELD_MESSAGE);
  });

  it("keeps the caller's message when another field is wrong", () => {
    const parsed = organisationSchema.safeParse({ ...base, name: "", website: "javascript:alert(1)" });
    assert.equal(parsed.success, false);
    if (!parsed.success) assert.equal(organisationIssueMessage(parsed.error, "fallback"), "fallback");
  });
});
