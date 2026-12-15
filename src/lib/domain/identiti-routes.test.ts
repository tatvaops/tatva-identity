import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { canonicalBrandPath, isGigOccupation, personMessageHref, personPublicHref } from "./identiti-routes";

describe("identiti person routes", () => {
  it("sends gig occupations to gig-worker pages", () => {
    assert.equal(isGigOccupation("blue_collar"), true);
    assert.equal(personPublicHref("ravi", "contractor"), "/gig-workers/ravi");
    assert.equal(personPublicHref("priya", "white_collar"), "/professionals/priya");
  });

  it("sends a company opened on a brand URL to its company page", () => {
    assert.equal(canonicalBrandPath("service_brand", "service_brand", "studio"), null);
    assert.equal(canonicalBrandPath("service_brand", "other", "demo-net-company-47"), "/companies/demo-net-company-47");
    assert.equal(canonicalBrandPath("service_brand", "product_brand", "materials"), "/product-brands/materials");
    assert.equal(canonicalBrandPath("product_brand", "service_brand", "studio"), "/service-brands/studio");
  });

  it("starts messaging with a person id, not a handle query", () => {
    assert.equal(personMessageHref("abc-id", true, "/professionals/priya"), "/messages?person=abc-id");
    assert.equal(
      personMessageHref("abc-id", false, "/professionals/priya"),
      "/auth/sign-in?next=%2Fprofessionals%2Fpriya",
    );
  });
});
