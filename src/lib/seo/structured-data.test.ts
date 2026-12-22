import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  jobPostingJsonLd,
  organizationJsonLd,
  personJsonLd,
  serializeJsonLd,
  type JsonLdOrganisation,
} from "@/lib/seo/structured-data";

const ORIGIN = "https://identiti.example";
const DEMO = "a0000000-0000-4000-8000-000000000001";
const LIVE = "3f2b8c1e-7d4a-4f6b-9a1c-2e5d8f0b7c3a";
const ORG_ID = "9c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f";

const org: JsonLdOrganisation = {
  id: ORG_ID,
  slug: "acme-build",
  name: "Acme Build",
  tagline: "Turnkey interiors",
  about: "Long about text",
  passportKind: "service_brand",
  logoPath: "https://images.unsplash.com/photo-1?w=200",
  website: "acme.in/studio",
};

const job = {
  id: LIVE,
  title: "Site engineer",
  description: "Run the site.",
  city: "Pune",
  employmentType: "permanent" as const,
  experienceLabel: "3-5 years",
  skills: ["AutoCAD", "  ", "BBS"],
  closedAt: null,
  createdAt: "2026-11-20T08:30:00Z",
};

describe("serializeJsonLd", () => {
  it("escapes characters that could close the script tag", () => {
    const out = serializeJsonLd({ name: "</script><script>alert(1)</script> & \u2028" });
    assert.ok(!out.includes("<"));
    assert.ok(!out.includes(">"));
    assert.ok(!out.includes("&"));
    assert.ok(out.includes("\\u003c/script\\u003e"));
    assert.ok(!out.includes("\u2028"));
    assert.deepEqual(JSON.parse(out), { name: "</script><script>alert(1)</script> & \u2028" });
  });
});

describe("jobPostingJsonLd", () => {
  it("emits only the fields the job has", () => {
    const data = jobPostingJsonLd(job, org, ORIGIN);
    assert.ok(data);
    assert.equal(data["@type"], "JobPosting");
    assert.equal(data.title, "Site engineer");
    assert.equal(data.datePosted, "2026-11-20");
    assert.equal(data.employmentType, "FULL_TIME");
    assert.equal(data.url, `${ORIGIN}/jobs/${LIVE}`);
    assert.equal(data.skills, "AutoCAD, BBS");
    assert.deepEqual(data.hiringOrganization, {
      "@type": "Organization",
      name: "Acme Build",
      sameAs: `${ORIGIN}/service-brands/acme-build`,
      logo: "https://images.unsplash.com/photo-1?w=200",
    });
    assert.deepEqual(data.jobLocation, { "@type": "Place", address: { "@type": "PostalAddress", addressLocality: "Pune" } });
    assert.equal("baseSalary" in data, false);
  });
  it("leaves out missing fields instead of inventing them", () => {
    const data = jobPostingJsonLd({ ...job, description: null, city: null, experienceLabel: null, skills: [] }, org, ORIGIN);
    assert.ok(data);
    for (const key of ["description", "jobLocation", "experienceRequirements", "skills"]) {
      assert.equal(key in data, false, key);
    }
  });
  it("returns null for closed jobs, demo jobs, demo employers and unknown employers", () => {
    assert.equal(jobPostingJsonLd({ ...job, closedAt: "2026-11-30T00:00:00Z" }, org, ORIGIN), null);
    assert.equal(jobPostingJsonLd({ ...job, id: DEMO }, org, ORIGIN), null);
    assert.equal(jobPostingJsonLd(job, { ...org, id: DEMO }, ORIGIN), null);
    assert.equal(jobPostingJsonLd(job, null, ORIGIN), null);
  });
});

describe("organizationJsonLd", () => {
  it("uses public fields and the canonical brand URL", () => {
    assert.deepEqual(organizationJsonLd({ ...org, passportKind: "product_brand", logoPath: null }, ORIGIN), {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "Acme Build",
      url: `${ORIGIN}/product-brands/acme-build`,
      description: "Turnkey interiors",
      sameAs: ["https://acme.in/studio"],
    });
  });
  it("leaves sameAs out for a missing, unsafe or placeholder website", () => {
    for (const website of [null, "", "   ", "not a url", "javascript:alert(1)", "ftp://acme.in", "https://example.invalid", "https://acme.example", "www.example.com", "http://localhost:3000"]) {
      const data = organizationJsonLd({ ...org, website }, ORIGIN);
      assert.ok(data);
      assert.equal("sameAs" in data, false, String(website));
    }
  });
  it("returns null for demo organisations", () => {
    assert.equal(organizationJsonLd({ ...org, id: DEMO }, ORIGIN), null);
  });
});

describe("personJsonLd", () => {
  it("emits name, job title and canonical URL only", () => {
    assert.deepEqual(
      personJsonLd({ id: LIVE, handle: "ravi", fullName: "Ravi K", headline: "Mason", occupationMode: "blue_collar" }, ORIGIN),
      { "@context": "https://schema.org", "@type": "Person", name: "Ravi K", jobTitle: "Mason", url: `${ORIGIN}/gig-workers/ravi` },
    );
  });
  it("drops an empty headline and skips demo people", () => {
    const data = personJsonLd({ id: LIVE, handle: "asha", fullName: "Asha", headline: " ", occupationMode: "white_collar" }, ORIGIN);
    assert.ok(data);
    assert.equal("jobTitle" in data, false);
    assert.equal(personJsonLd({ id: DEMO, handle: "d", fullName: "D", headline: null, occupationMode: "white_collar" }, ORIGIN), null);
  });
});
