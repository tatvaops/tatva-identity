import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  appendPromptLine,
  companyCompleteness,
  companyShareLinks,
  lapsedCredentialCount,
  mailtoHref,
  mapsSearchHref,
  ORGANISATION_FIELD_LIMITS,
  organisationFieldMessage,
  splitOpenings,
  telHref,
  vendorNoteState,
  verifiedTrustBadges,
  websiteHref,
  websiteLabel,
  whatsappHref,
} from "@/lib/domain/company-ui-profile";
import type { GigPost, JobPost, OrgCredential } from "@/lib/types/identity";

const credential = (id: string, category: string, state: OrgCredential["verificationState"], name = category): OrgCredential => ({
  id,
  name,
  category,
  verificationState: state,
  expiryLabel: null,
});

describe("verifiedTrustBadges", () => {
  it("names verified categories, orders GST first and skips pending ones", () => {
    const badges = verifiedTrustBadges([
      credential("1", "pan", "verified"),
      credential("2", "GST", "verified"),
      credential("3", "registration", "pending"),
      credential("4", "ISO", "verified", "ISO 9001"),
    ]);
    assert.deepEqual(
      badges.map((b) => b.label),
      ["GST verified", "PAN verified", "ISO 9001"],
    );
  });

  it("gives aliased standard categories the standard badge, as the ledger counts them", () => {
    const badges = verifiedTrustBadges([
      credential("1", "GST registration", "verified", "GSTIN certificate"),
      credential("2", "gst", "verified"),
      credential("3", "Trade license", "verified", "Municipal licence"),
    ]);
    assert.deepEqual(
      badges.map((b) => b.label),
      ["GST verified", "Trade licence verified"],
    );
  });

  it("dedupes repeated categories", () => {
    assert.equal(verifiedTrustBadges([credential("1", "gst", "verified"), credential("2", "gst", "verified")]).length, 1);
  });

  it("counts lapsed credentials", () => {
    assert.equal(lapsedCredentialCount([credential("1", "gst", "expired"), credential("2", "pan", "revoked"), credential("3", "x", "verified")]), 2);
  });
});

describe("companyCompleteness", () => {
  const org = {
    slug: "acme",
    logoPath: null,
    tagline: "Builders",
    about: "",
    industry: "Construction",
    city: "Pune",
    foundedYear: 2001,
    teamSizeLabel: null,
    website: null,
    publicPhone: "98765 43210",
    publicEmail: null,
    serviceAreas: [],
  };
  it("counts done items and deep links into the edit page", () => {
    const result = companyCompleteness({ org, servicesCount: 1, credentialsCount: 0, projectsCount: 0, peopleCount: 0 });
    assert.equal(result.total, 13);
    assert.equal(result.done, 5);
    assert.equal(result.percent, 38);
    const logo = result.items.find((item) => item.id === "logo");
    assert.equal(logo?.href, "/companies/acme/edit#company-details");
    assert.equal(result.items.find((item) => item.id === "projects")?.href, "/companies/acme/edit#company-projects");
  });

  it("sends the people row to the Team page when crew invites are available", () => {
    const without = companyCompleteness({ org, servicesCount: 0, credentialsCount: 0, projectsCount: 0, peopleCount: 0 });
    const people = without.items.find((item) => item.id === "people");
    assert.equal(people?.label, "Show a public team member");
    assert.equal(people?.href, "/companies/acme/edit#company-members");

    const withTeam = companyCompleteness({
      org,
      servicesCount: 0,
      credentialsCount: 0,
      projectsCount: 0,
      peopleCount: 2,
      teamHref: "/companies/acme/team",
    });
    const invite = withTeam.items.find((item) => item.id === "people");
    assert.equal(invite?.label, "Invite your crew");
    assert.equal(invite?.href, "/companies/acme/team");
    assert.equal(invite?.done, true);
    assert.equal(withTeam.total, without.total);
  });

  it("calls a credential listed, not submitted, and never promises private documents", () => {
    const result = companyCompleteness({ org, servicesCount: 0, credentialsCount: 1, projectsCount: 0, peopleCount: 0 });
    const row = result.items.find((item) => item.id === "credentials");
    assert.equal(row?.label, "List a business credential");
    assert.match(row?.hint ?? "", /not verified until the Tatva team checks it/);
    assert.doesNotMatch(`${row?.label} ${row?.hint}`, /submit|document/i);
  });
});

describe("organisationFieldMessage", () => {
  it("names the first field a save refused, with its limit", () => {
    assert.equal(organisationFieldMessage({ path: ["tagline"], code: "too_big" }), "Tagline is too long: 180 characters at most.");
    assert.equal(organisationFieldMessage({ path: ["about"], code: "too_big" }), "About is too long: 4,000 characters at most.");
    assert.equal(organisationFieldMessage({ path: ["publicPhone"], code: "too_big" }), "Public phone is too long: 60 characters at most.");
    assert.equal(organisationFieldMessage({ path: ["name"], code: "too_small" }), "Add an organisation name of at least 2 characters.");
    assert.equal(organisationFieldMessage({ path: ["type"], code: "invalid_value" }), "Choose a type from the list.");
    assert.equal(organisationFieldMessage({ path: ["unknown"], code: "too_big" }), null);
    assert.equal(organisationFieldMessage(undefined), null);
  });

  it("allows two phone numbers in the public phone", () => {
    assert.ok("98765 43210 / 022 2345 6789".length <= ORGANISATION_FIELD_LIMITS.publicPhone);
  });
});

describe("contact helpers", () => {
  it("builds tel links from formatted numbers", () => {
    assert.equal(telHref("+91 98765-43210"), "tel:+919876543210");
    assert.equal(telHref("12"), null);
  });
  it("dials the first number when several are listed", () => {
    assert.equal(telHref("98765 43210 / 98765 43211"), "tel:9876543210");
    assert.equal(telHref("+91 98765 43210, +91 98765 43211"), "tel:+919876543210");
    assert.equal(telHref("1234567890123456"), null);
    assert.equal(whatsappHref("98765 43210 / 98765 43211", "India"), "https://wa.me/919876543210");
  });
  it("offers WhatsApp only when the country code is known", () => {
    assert.equal(whatsappHref("022 1234 5678", "India"), null);
    assert.equal(whatsappHref("050 123 4567", "UAE"), null);
    assert.equal(whatsappHref("+971 50 123 4567", "UAE"), "https://wa.me/971501234567");
    assert.equal(whatsappHref("0044 7911 123456", "UK"), "https://wa.me/447911123456");
    assert.equal(whatsappHref("91 98765 43210", null), "https://wa.me/919876543210");
  });
  it("adds the India country code for WhatsApp only when needed", () => {
    assert.equal(whatsappHref("98765 43210", "India"), "https://wa.me/919876543210");
    assert.equal(whatsappHref("098765 43210", "India"), "https://wa.me/919876543210");
    assert.equal(whatsappHref("+1 415 555 0100", "USA"), "https://wa.me/14155550100");
    assert.equal(whatsappHref("12345", "India"), null);
    assert.equal(whatsappHref("98765 43210", "India", "Hi there"), "https://wa.me/919876543210?text=Hi%20there");
  });
  it("validates email", () => {
    assert.equal(mailtoHref("hello@acme.in"), "mailto:hello@acme.in");
    assert.equal(mailtoHref("not-an-email"), null);
  });
  it("builds a maps search without duplicates", () => {
    assert.equal(mapsSearchHref(["Baner", "Pune", "pune", null]), "https://www.google.com/maps/search/?api=1&query=Baner%2C%20Pune");
    assert.equal(mapsSearchHref([null, ""]), null);
  });
  it("normalises websites and refuses unsafe schemes", () => {
    assert.equal(websiteHref("acme.in"), "https://acme.in/");
    assert.equal(websiteHref("javascript:alert(1)"), null);
    assert.equal(websiteHref("localhost"), null);
    for (const value of ["../x", "https://..", "https://acme.", "https://.in", "https://-acme.in", "192.168.1.10", "https://acme.in@.."]) {
      assert.equal(websiteHref(value), null, value);
    }
    assert.equal(websiteHref("https://shop.acme-interiors.co.in/range"), "https://shop.acme-interiors.co.in/range");
    assert.equal(websiteLabel("https://www.acme.in/about/"), "acme.in/about");
  });
});

describe("splitOpenings", () => {
  const job = (id: string, createdAt: string, closedAt: string | null) => ({ id, createdAt, closedAt }) as JobPost;
  const gig = (id: string, createdAt: string, closedAt: string | null) => ({ id, createdAt, closedAt }) as GigPost;
  it("separates open from closed, newest first", () => {
    const { open, closed } = splitOpenings(
      [job("j1", "2026-01-01", null), job("j2", "2026-03-01", "2026-04-01")],
      [gig("g1", "2026-02-01", null)],
    );
    assert.deepEqual(open.map((o) => o.item.id), ["g1", "j1"]);
    assert.deepEqual(closed.map((o) => o.item.id), ["j2"]);
  });
  it("does not count gigs with no seats left as open", () => {
    const seated = (id: string, seats: number | null, closedAt: string | null) =>
      ({ id, createdAt: "2026-02-01", closedAt, seats }) as GigPost;
    const { open, full, closed } = splitOpenings([], [seated("g0", 0, null), seated("g3", 3, null), seated("gn", null, null), seated("gc", 0, "2026-03-01")]);
    assert.deepEqual(open.map((o) => o.item.id).sort(), ["g3", "gn"]);
    assert.deepEqual(full.map((o) => o.item.id), ["g0"]);
    assert.deepEqual(closed.map((o) => o.item.id), ["gc"]);
  });
});

describe("share and vendor note", () => {
  it("encodes share links", () => {
    const links = companyShareLinks("https://x.test/companies/a b", "Acme");
    assert.ok(links.linkedin.includes(encodeURIComponent("https://x.test/companies/a b")));
    assert.ok(links.whatsapp.startsWith("https://wa.me/?text="));
  });
  it("mirrors server note limits", () => {
    assert.equal(vendorNoteState("  short ").valid, false);
    assert.equal(vendorNoteState("long enough note").valid, true);
    assert.equal(vendorNoteState("x".repeat(2001)).tooLong, true);
  });
  it("appends prompt lines once", () => {
    assert.equal(appendPromptLine("", "Timeline: "), "Timeline: ");
    assert.equal(appendPromptLine("Hello", "Timeline: "), "Hello\nTimeline: ");
    assert.equal(appendPromptLine("Timeline: May", "Timeline: "), "Timeline: May");
  });
});
