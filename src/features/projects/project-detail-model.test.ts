import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  asProjectOrgRole,
  formatRecordDate,
  galleryMosaic,
  joinRoleLabels,
  orderMilestones,
  parseContributorFacts,
  parseOrganisationLinks,
  projectOrganisationCredits,
  projectPeopleCredits,
  projectRecordFacts,
  projectSectionLinks,
  recordDateAttribute,
  splitForPreview,
} from "./project-detail-model";

const aurum = { id: "org-aurum", name: "Aurum Habitat" };
const nandi = { id: "org-nandi", name: "Nandi Surfaces" };
const lumen = { id: "org-lumen", name: "Lumen Atelier" };
const volt = { id: "org-volt", name: "Volt Electricals" };

describe("role labels", () => {
  it("names an organisation that holds two roles once", () => {
    assert.equal(joinRoleLabels(["main_contractor", "client"]), "Client and main contractor");
  });

  it("joins three roles as a sentence", () => {
    assert.equal(joinRoleLabels(["vendor", "client", "main_contractor"]), "Client, main contractor and vendor");
  });

  it("has no label without a role", () => {
    assert.equal(joinRoleLabels([]), null);
  });

  it("never passes a raw key through", () => {
    assert.equal(asProjectOrgRole("main_contractor"), "main_contractor");
    assert.equal(asProjectOrgRole("site_owner"), null);
    assert.equal(asProjectOrgRole(7), null);
  });
});

describe("organisation credits", () => {
  it("merges client and main contractor when one organisation holds both", () => {
    const { lead, partners } = projectOrganisationCredits({
      clientId: aurum.id,
      mainContractorId: aurum.id,
      companies: [aurum],
    });
    assert.equal(lead.length, 1);
    assert.equal(lead[0]!.org.name, "Aurum Habitat");
    assert.equal(lead[0]!.roleLabel, "Client and main contractor");
    assert.deepEqual(partners, []);
  });

  it("lists the client before the main contractor when they differ", () => {
    const { lead } = projectOrganisationCredits({
      clientId: nandi.id,
      mainContractorId: aurum.id,
      companies: [aurum, nandi],
    });
    assert.deepEqual(
      lead.map((entry) => [entry.org.name, entry.roleLabel]),
      [
        ["Nandi Surfaces", "Client"],
        ["Aurum Habitat", "Main contractor"],
      ],
    );
  });

  it("takes roles and scope from confirmed links, and puts partners after the lead", () => {
    const links = parseOrganisationLinks([
      { organisation_id: nandi.id, role: "client", scope: "Developer", status: "confirmed" },
      { organisation_id: volt.id, role: "vendor", scope: "Electrical operations", status: "confirmed" },
      { organisation_id: lumen.id, role: "consultant", scope: " ", status: "confirmed" },
    ]);
    const { lead, partners } = projectOrganisationCredits({
      clientId: null,
      mainContractorId: aurum.id,
      companies: [volt, aurum, lumen, nandi],
      links,
    });
    assert.deepEqual(
      lead.map((entry) => [entry.org.name, entry.roleLabel, entry.scope]),
      [
        ["Nandi Surfaces", "Client", "Developer"],
        ["Aurum Habitat", "Main contractor", null],
      ],
    );
    assert.deepEqual(
      partners.map((entry) => [entry.org.name, entry.roleLabel, entry.scope]),
      [
        ["Lumen Atelier", "Consultant", null],
        ["Volt Electricals", "Vendor", "Electrical operations"],
      ],
    );
  });

  it("marks a link waiting for confirmation, but never the project's own client or contractor", () => {
    const links = parseOrganisationLinks([
      { organisation_id: volt.id, role: "subcontractor", status: "pending" },
      { organisation_id: aurum.id, role: "main_contractor", status: "pending" },
    ]);
    const { lead, partners } = projectOrganisationCredits({
      clientId: null,
      mainContractorId: aurum.id,
      companies: [aurum, volt],
      links,
    });
    assert.equal(lead[0]!.pending, false);
    assert.equal(partners[0]!.pending, true);
  });

  it("keeps organisations without a known role as partners with no label", () => {
    const { lead, partners } = projectOrganisationCredits({
      clientId: null,
      mainContractorId: null,
      companies: [volt],
      links: null,
    });
    assert.deepEqual(lead, []);
    assert.equal(partners[0]!.roleLabel, null);
  });

  it("lists each organisation once", () => {
    const { lead } = projectOrganisationCredits({
      clientId: aurum.id,
      mainContractorId: aurum.id,
      companies: [aurum, aurum],
    });
    assert.equal(lead.length, 1);
  });

  it("ignores link rows without an organisation and unknown roles", () => {
    assert.deepEqual(
      parseOrganisationLinks([null, { role: "client" }, { organisation_id: volt.id, role: "landlord" }]),
      [{ organisationId: volt.id, role: null, scope: null, pending: false }],
    );
    assert.deepEqual(parseOrganisationLinks("not rows"), []);
  });
});

describe("people credits", () => {
  const people = [{ id: "p1" }, { id: "p2" }, { id: "p3" }];
  const facts = parseContributorFacts([
    { profile_id: "p1", organisation_id: aurum.id, role_title: "Site engineer", contribution: "Deck package" },
    { profile_id: "p2", organisation_id: "org-hidden", role_title: "Welder", contribution: "welder" },
  ]);

  it("adds the role, the work and the organisation the person worked with", () => {
    const credited = projectPeopleCredits(people, facts, [aurum]);
    assert.deepEqual(
      credited.map((entry) => [entry.person.id, entry.roleTitle, entry.contribution, entry.organisationName]),
      [
        ["p1", "Site engineer", "Deck package", "Aurum Habitat"],
        ["p2", "Welder", null, null],
        ["p3", null, null, null],
      ],
    );
  });

  it("keeps everyone when the role read failed", () => {
    assert.equal(projectPeopleCredits(people, null).length, 3);
  });

  it("never adds people the people list left out", () => {
    const extra = parseContributorFacts([{ profile_id: "p9", role_title: "Foreman" }]);
    assert.deepEqual(
      projectPeopleCredits([{ id: "p1" }], extra).map((entry) => entry.person.id),
      ["p1"],
    );
  });
});

describe("record facts", () => {
  it("heads an amount as project value and other text as scope", () => {
    const money = projectRecordFacts({ valueLabel: "₹1.1Cr interiors", durationLabel: "13 months" });
    assert.deepEqual(
      money.map((fact) => [fact.label, fact.value]),
      [
        ["Project value", "₹1.1Cr interiors"],
        ["Duration", "13 months"],
      ],
    );
    assert.equal(projectRecordFacts({ valueLabel: "Line commissioning", durationLabel: null })[0]!.label, "Scope");
  });

  it("leaves out failed reads and zero counts, and links counts to their section", () => {
    const facts = projectRecordFacts({
      valueLabel: null,
      durationLabel: "  ",
      people: { count: 3, href: "#team" },
      companies: { count: null, href: "#team" },
      photos: { count: 0 },
    });
    assert.deepEqual(facts, [{ key: "people", label: "People on record", value: "3", href: "#team" }]);
  });

  it("has no link without a section", () => {
    const [photos] = projectRecordFacts({ valueLabel: null, durationLabel: null, photos: { count: 6, href: null } });
    assert.deepEqual(photos, { key: "photos", label: "Photos", value: "6" });
  });
});

describe("section links", () => {
  it("lists only sections that render, in page order", () => {
    assert.deepEqual(
      projectSectionLinks({ timeline: true, team: true, materials: false, evidence: true }),
      [
        { id: "team", label: "Team" },
        { id: "evidence", label: "Evidence" },
        { id: "timeline", label: "Timeline" },
      ],
    );
    assert.deepEqual(projectSectionLinks({}), []);
  });
});

describe("photo mosaic", () => {
  it("shows the cover alone when there is one photo", () => {
    assert.deepEqual(galleryMosaic(1), { side: 0, sideLarge: 0, phone: 0, phoneMore: 0 });
    assert.deepEqual(galleryMosaic(0), { side: 0, sideLarge: 0, phone: 0, phoneMore: 0 });
  });

  it("fills the side column with what there is", () => {
    assert.deepEqual(galleryMosaic(2), { side: 1, sideLarge: 1, phone: 1, phoneMore: 0 });
    assert.deepEqual(galleryMosaic(4), { side: 2, sideLarge: 2, phone: 3, phoneMore: 0 });
  });

  it("opens a 2x2 side grid on large screens from five photos and counts the rest on phones", () => {
    assert.deepEqual(galleryMosaic(5), { side: 2, sideLarge: 4, phone: 3, phoneMore: 1 });
    assert.deepEqual(galleryMosaic(12), { side: 2, sideLarge: 4, phone: 3, phoneMore: 8 });
  });

  it("treats nonsense as no photos", () => {
    assert.deepEqual(galleryMosaic(Number.NaN), { side: 0, sideLarge: 0, phone: 0, phoneMore: 0 });
  });
});

describe("preview split", () => {
  it("never hides a single item behind a button", () => {
    assert.deepEqual(splitForPreview([1, 2, 3, 4], 3), { shown: [1, 2, 3, 4], rest: [] });
  });

  it("splits a longer list", () => {
    assert.deepEqual(splitForPreview([1, 2, 3, 4, 5], 3), { shown: [1, 2, 3], rest: [4, 5] });
  });
});

describe("record dates", () => {
  it("prints a calendar date without shifting it", () => {
    assert.equal(formatRecordDate("2026-03-14"), "14 Mar 2026");
    assert.equal(formatRecordDate("2026-01-01T00:00:00+05:30"), "1 Jan 2026");
    assert.equal(recordDateAttribute("2026-12-31"), "2026-12-31");
  });

  it("refuses dates that do not exist", () => {
    assert.equal(formatRecordDate("2026-02-30"), null);
    assert.equal(formatRecordDate("14/03/2026"), null);
    assert.equal(formatRecordDate(null), null);
    assert.equal(recordDateAttribute("soon"), null);
  });

  it("orders milestones newest first and keeps undated ones last", () => {
    const ordered = orderMilestones([
      { id: "a", occurredOn: "2026-01-05" },
      { id: "b", occurredOn: null },
      { id: "c", occurredOn: "2026-06-01" },
      { id: "d", occurredOn: "not a date" },
      { id: "e", occurredOn: "2026-01-05" },
    ]);
    assert.deepEqual(
      ordered.map((item) => item.id),
      ["c", "a", "e", "b", "d"],
    );
  });
});
