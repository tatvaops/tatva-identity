import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { publicWebsiteHref, publicWebsiteLabel } from "./public-website";

describe("publicWebsiteHref", () => {
  it("keeps real http(s) websites and adds https:// when missing", () => {
    assert.equal(publicWebsiteHref("https://acme.in/contact"), "https://acme.in/contact");
    assert.equal(publicWebsiteHref("acme.in"), "https://acme.in/");
    assert.equal(publicWebsiteHref("http://www.acme.co.in"), "http://www.acme.co.in/");
  });

  it("leaves out placeholder hosts on reserved domains", () => {
    for (const value of [
      "https://example.invalid/coastal-grid",
      "example.invalid/nandi-surfaces",
      "https://brand.example",
      "https://shop.test/x",
      "http://app.localhost",
      "https://example.com",
      "https://www.example.org/about",
      "HTTPS://EXAMPLE.INVALID",
    ]) {
      assert.equal(publicWebsiteHref(value), null, value);
    }
  });

  it("does not treat a real domain that merely contains a reserved word as a placeholder", () => {
    assert.equal(publicWebsiteHref("https://myexample.com"), "https://myexample.com/");
    assert.equal(publicWebsiteHref("https://test.acme.in"), "https://test.acme.in/");
    assert.equal(publicWebsiteHref("https://invalid.co"), "https://invalid.co/");
  });

  it("refuses non-http schemes, relative strings and empty values", () => {
    for (const value of ["javascript:alert(1)", " JaVaScRiPt:alert(1)", "data:text/html,x", "evil", "", "   ", null, undefined]) {
      assert.equal(publicWebsiteHref(value), null, String(value));
    }
  });
});

describe("publicWebsiteLabel", () => {
  it("labels a shown link and is null for a hidden one", () => {
    assert.equal(publicWebsiteLabel("https://www.acme.in/contact/"), "acme.in/contact");
    assert.equal(publicWebsiteLabel("https://example.invalid/coastal-grid"), null);
    assert.equal(publicWebsiteLabel("javascript:alert(1)"), null);
  });
});
