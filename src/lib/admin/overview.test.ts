import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildAdminHealth, buildAdminQueues, emptyDirectoryHref } from "./overview";
import type { AdminStats } from "@/lib/admin/data";

function baseStats(overrides: Partial<AdminStats> = {}): AdminStats {
  return {
    people: 10,
    professionals: 8,
    gigWorkers: 2,
    organisations: 3,
    projects: 4,
    openJobs: 1,
    openGigs: 0,
    posts: 5,
    conversations: 2,
    pendingVerifications: 0,
    openReports: 0,
    operators: 1,
    seedEnabled: true,
    hiddenPeople: 0,
    hiddenOrganisations: 0,
    vendorContacts: 0,
    jobApplications: 0,
    gigApplications: 0,
    pendingSiteJournals: 0,
    forumMappings: 2,
    missingMedia: 0,
    ...overrides,
  };
}

describe("buildAdminQueues", () => {
  it("prioritises verification and moderation work", () => {
    const queues = buildAdminQueues(
      baseStats({ pendingVerifications: 2, openReports: 1, pendingSiteJournals: 3 }),
    );
    assert.deepEqual(
      queues.map((q) => q.id),
      ["verifications", "journals", "reports"],
    );
    assert.equal(queues[0]?.tone, "urgent");
  });

  it("includes contacts when inbound volume exists", () => {
    const queues = buildAdminQueues(baseStats({ vendorContacts: 1, jobApplications: 2 }));
    assert.ok(queues.some((q) => q.id === "contacts"));
    assert.equal(queues.find((q) => q.id === "contacts")?.count, 3);
    assert.equal(queues.find((q) => q.id === "contacts")?.href, "/admin/contacts");
  });

  it("deep-links contacts into the single inbox that has volume", () => {
    const jobsOnly = buildAdminQueues(baseStats({ jobApplications: 4 }));
    assert.equal(jobsOnly.find((q) => q.id === "contacts")?.href, "/admin/contacts?section=jobs#jobs");
    const vendorsOnly = buildAdminQueues(baseStats({ vendorContacts: 2 }));
    assert.equal(vendorsOnly.find((q) => q.id === "contacts")?.href, "/admin/contacts?section=vendors#vendors");
  });

  it("nudges operators when demo data is hidden", () => {
    const queues = buildAdminQueues(baseStats({ seedEnabled: false }));
    assert.deepEqual(queues.map((q) => q.id), ["demo-hidden"]);
    assert.equal(queues[0]?.href, "/admin/settings#demo-data");
  });

  it("flags empty directories and missing media", () => {
    const queues = buildAdminQueues(
      baseStats({
        people: 0,
        organisations: 0,
        projects: 0,
        openJobs: 0,
        openGigs: 0,
        missingMedia: 5,
      }),
    );
    assert.ok(queues.some((q) => q.id === "empty-dirs"));
    assert.equal(queues.find((q) => q.id === "empty-dirs")?.count, 4);
    assert.equal(emptyDirectoryHref(baseStats({ people: 0 })), "/admin/people?create=1#admin-create");
    assert.ok(queues.some((q) => q.id === "missing-media" && q.count === 5));
  });

  it("sends missing media to the media coverage report", () => {
    const media = buildAdminQueues(baseStats({ missingMedia: 5 })).find((q) => q.id === "missing-media");
    assert.equal(media?.href, "/admin/media-coverage");
    assert.equal(media?.cta, "Open media coverage");
  });

  it("surfaces forum configuration and mapping gaps", () => {
    const unconfigured = buildAdminQueues(baseStats({ forumMappings: 0 }), { mappings: 0, configured: false });
    assert.ok(unconfigured.some((q) => q.id === "forums-env"));
    const unmapped = buildAdminQueues(baseStats({ forumMappings: 0 }), { mappings: 0, configured: true });
    assert.ok(unmapped.some((q) => q.id === "forums-map"));
  });
});

describe("buildAdminHealth", () => {
  it("reports seed, forums, media and operators", () => {
    const chips = buildAdminHealth(baseStats({ missingMedia: 3, forumMappings: 0 }), {
      mappings: 0,
      configured: true,
    });
    assert.equal(chips.find((c) => c.id === "seed")?.value, "Visible");
    assert.equal(chips.find((c) => c.id === "forums")?.ok, false);
    assert.equal(chips.find((c) => c.id === "media")?.value, "3 records");
  });

  it("links the media chip to the coverage report and counts one record in the singular", () => {
    for (const missingMedia of [0, 3]) {
      const media = buildAdminHealth(baseStats({ missingMedia })).find((c) => c.id === "media");
      assert.equal(media?.href, "/admin/media-coverage");
    }
    assert.equal(buildAdminHealth(baseStats({ missingMedia: 1 })).find((c) => c.id === "media")?.value, "1 record");
  });
});
