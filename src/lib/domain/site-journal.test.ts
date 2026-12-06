import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canAddEntry,
  canSubmitJournal,
  createSiteJournalSchema,
  generateSiteJournalAiInsight,
  generateSiteJournalAiSummary,
  mapHealthToUi,
  progressPercent,
  sanitizeJournalSearchTerm,
  toSiteJournalProject,
  timelineStage,
  type SiteJournalEntryRow,
  type SiteJournalRow,
} from "./site-journal";

const journal: SiteJournalRow = {
  id: "j1",
  slug: "g-2-miyapur",
  title: "G+2 Residential Build",
  description: "Tracking procurement.",
  cover_media: "https://example.com/cover.jpg",
  project_type: "Residential Construction",
  city: "Hyderabad",
  region: "Telangana",
  budget_range: "₹1Cr – ₹5Cr",
  timeline_start_date: "2026-01-15",
  status: "published",
  health_status: "watch_procurement",
  owner_id: "owner-1",
  tags: ["steel"],
  visibility: "public",
  ai_summary: null,
  featured: false,
  moderation_status: "clean",
  created_at: "2026-02-01T00:00:00.000Z",
};

const entry: SiteJournalEntryRow = {
  id: "e1",
  journal_id: "j1",
  week_number: 14,
  entry_type: "Procurement Insight",
  title: "Steel supplier changed",
  content: "Primary vendor could not guarantee rolling dispatch.",
  media: [{ type: "image", url: "https://example.com/rebar.jpg", caption: "Rebar" }],
  location_city: "Hyderabad",
  location_region: "Telangana",
  location_area: null,
  risk_level: "medium",
  tags: ["steel"],
  ai_insight: "Supplier concentration reduced.",
  related_discussion_ids: ["forum-1"],
  created_by: "owner-1",
  moderation_status: "clean",
  created_at: "2026-04-01T00:00:00.000Z",
};

describe("site journal mapping", () => {
  it("maps health and derived progress from week number", () => {
    assert.equal(mapHealthToUi("watch_procurement"), "watch");
    assert.equal(mapHealthToUi("delay_risk"), "risk");
    assert.equal(progressPercent(14), 56);
    assert.equal(progressPercent(40), 100);
    assert.equal(timelineStage(14, "watch"), "Procurement watch");
  });

  it("builds the public project shape from live rows", () => {
    const project = toSiteJournalProject({
      journal,
      entries: [entry],
      noteCounts: { e1: 2 },
      people: { "owner-1": { name: "Tejas", badge: "Owner" } },
      viewerId: "owner-1",
    });
    assert.equal(project.health, "watch");
    assert.equal(project.timeline.week, 14);
    assert.equal(project.timeline.progressPercent, 56);
    assert.equal(project.activeDiscussionCount, 2);
    assert.equal(project.canEdit, true);
    assert.equal(project.procurementSignal, "Steel supplier changed");
    assert.equal(project.timelineEntries[0]?.media[0]?.url, "https://example.com/rebar.jpg");
  });

  it("rejects a short create payload and allows a valid one", () => {
    assert.equal(createSiteJournalSchema.safeParse({ title: "ab", timeline_start_date: "2026-01-15" }).success, false);
    assert.equal(
      createSiteJournalSchema.safeParse({
        title: "G+2 Residential Build - Miyapur",
        timeline_start_date: "2026-01-15",
        city: "Hyderabad",
      }).success,
      true,
    );
  });

  it("sanitizes journal search input for PostgREST filters", () => {
    assert.equal(sanitizeJournalSearchTerm("steel%,(delay). Hyderabad"), "steel delay Hyderabad");
    assert.equal(sanitizeJournalSearchTerm("x".repeat(100)).length, 80);
  });

  it("creates evidence-only AI publication copy from journal facts", () => {
    const summary = generateSiteJournalAiSummary(journal, [entry]);
    assert.match(summary, /AI-assisted, evidence-only summary/);
    assert.match(summary, /Steel supplier changed/);
    assert.match(generateSiteJournalAiInsight(entry), /medium risk/);
  });

  it("gates submit and entries by status", () => {
    assert.equal(canSubmitJournal("draft"), true);
    assert.equal(canSubmitJournal("published"), false);
    assert.equal(canAddEntry("archived"), false);
    assert.equal(canAddEntry("published"), true);
  });
});

describe("member journal entries", () => {
  it("cannot be typed as AI observations", async () => {
    const { createSiteJournalEntrySchema, MEMBER_ENTRY_TYPES } = await import("./site-journal");
    const base = { week_number: 3, title: "Slab poured", content: "Level 2 slab poured today." };
    assert.equal(createSiteJournalEntrySchema.safeParse({ ...base, entry_type: "AI Observation" }).success, false);
    assert.equal(createSiteJournalEntrySchema.safeParse({ ...base, entry_type: "Execution Update" }).success, true);
    assert.equal(MEMBER_ENTRY_TYPES.includes("AI Observation" as never), false);
  });

  it("drop AI-labelled text and discussion references sent by a member", async () => {
    const { createSiteJournalEntrySchema } = await import("./site-journal");
    const parsed = createSiteJournalEntrySchema.parse({
      week_number: 3,
      entry_type: "Execution Update",
      title: "Slab poured",
      content: "Level 2 slab poured today.",
      ai_insight: "Forged AI text",
      related_discussion_ids: ["thread-1"],
    });
    assert.equal("ai_insight" in parsed, false);
    assert.equal("related_discussion_ids" in parsed, false);
  });
});

const ME = "6f1c1b7e-1111-4a2b-9c3d-000000000001";
const OTHER = "6f1c1b7e-2222-4a2b-9c3d-000000000002";

describe("entry media", () => {
  it("accepts the author's own journal uploads and derives the type from the file", async () => {
    const { prepareEntryMedia } = await import("./site-journal");
    const result = prepareEntryMedia(
      [
        { url: `${ME}/journal-abc123def.jpg`, caption: " Rebar cage " },
        { url: `${ME}/journal-abc123xyz.mp4`, type: "image" },
        { url: `${ME}/journal-abc123def.jpg` },
      ],
      { userId: ME },
    );
    assert.deepEqual(result, {
      ok: true,
      media: [
        { type: "image", url: `${ME}/journal-abc123def.jpg`, caption: "Rebar cage" },
        { type: "video", url: `${ME}/journal-abc123xyz.mp4` },
      ],
    });
  });

  it("refuses someone else's files, other upload kinds, traversal and outside links", async () => {
    const { prepareEntryMedia } = await import("./site-journal");
    for (const url of [
      `${OTHER}/journal-abc123def.jpg`,
      `${ME}/avatar-abc123def.jpg`,
      `${ME}/../${OTHER}/journal-abc123def.jpg`,
      "https://example.com/photo.jpg",
      "javascript:alert(1)",
    ]) {
      assert.equal(prepareEntryMedia([{ url }], { userId: ME }).ok, false, url);
    }
  });

  it("keeps media already on the entry when editing, and caps the list at 12", async () => {
    const { prepareEntryMedia } = await import("./site-journal");
    const existing = [{ type: "image" as const, url: "https://images.example.com/old.jpg" }];
    assert.deepEqual(prepareEntryMedia([{ url: "https://images.example.com/old.jpg", caption: "Before" }], { userId: ME, existing }), {
      ok: true,
      media: [{ type: "image", url: "https://images.example.com/old.jpg", caption: "Before" }],
    });
    const many = Array.from({ length: 13 }, (_, i) => ({ url: `${ME}/journal-abcdef${i}0.jpg` }));
    assert.equal(prepareEntryMedia(many, { userId: ME }).ok, false);
  });

  it("covers are empty, unchanged, https or the owner's own upload", async () => {
    const { coverMediaAcceptable } = await import("./site-journal");
    assert.equal(coverMediaAcceptable("", { userId: ME }), true);
    assert.equal(coverMediaAcceptable("https://images.example.com/a.jpg", { userId: ME }), true);
    assert.equal(coverMediaAcceptable(`${ME}/journal-abc123def.webp`, { userId: ME }), true);
    assert.equal(coverMediaAcceptable("legacy/path.jpg", { userId: ME, current: "legacy/path.jpg" }), true);
    assert.equal(coverMediaAcceptable("http://insecure.example.com/a.jpg", { userId: ME }), false);
    assert.equal(coverMediaAcceptable(`${OTHER}/journal-abc123def.webp`, { userId: ME }), false);
    assert.equal(coverMediaAcceptable("javascript:alert(1)", { userId: ME }), false);
  });
});

describe("journal inputs", () => {
  it("normalises an invite handle typed with @ or pasted as a profile link", async () => {
    const { normalizeInviteHandle } = await import("./site-journal");
    assert.equal(normalizeInviteHandle("@Ravi-Kumar"), "ravi-kumar");
    assert.equal(normalizeInviteHandle("https://identiti.example/professionals/asha-verma?x=1"), "asha-verma");
    assert.equal(normalizeInviteHandle("/gig-workers/mason-raju"), "mason-raju");
    assert.equal(normalizeInviteHandle("a"), null);
    assert.equal(normalizeInviteHandle("bad handle!"), null);
    assert.equal(normalizeInviteHandle("https://identiti.example/professionals/%E0%A4"), null);
  });

  it("accepts only real calendar dates", async () => {
    const { isIsoDate } = await import("./site-journal");
    assert.equal(isIsoDate("2026-02-28"), true);
    assert.equal(isIsoDate("2026-02-30"), false);
    assert.equal(isIsoDate("28/02/2026"), false);
  });

  it("edits need a title, a start date and a known visibility", async () => {
    const { updateSiteJournalSchema } = await import("./site-journal");
    const base = { title: "Villa fit-out", timeline_start_date: "2026-01-15", visibility: "unlisted" };
    assert.equal(updateSiteJournalSchema.safeParse(base).success, true);
    assert.equal(updateSiteJournalSchema.safeParse({ ...base, visibility: "everyone" }).success, false);
    assert.equal(updateSiteJournalSchema.safeParse({ ...base, title: "" }).success, false);
  });
});

describe("journal permissions", () => {
  it("owners edit details while draft or in review and delete drafts only", async () => {
    const { canDeleteJournal, canEditJournalDetails } = await import("./site-journal");
    assert.deepEqual(
      (["draft", "pending_review", "published", "archived"] as const).map((s) => [canEditJournalDetails(s), canDeleteJournal(s)]),
      [
        [true, true],
        [true, false],
        [false, false],
        [false, false],
      ],
    );
  });

  it("authors edit their entries, owners may remove any, nobody changes an archived journal", async () => {
    const { entryPermissions } = await import("./site-journal");
    const base = { authorId: OTHER, ownerId: ME, status: "published" as const };
    assert.deepEqual(entryPermissions({ ...base, viewerId: OTHER }), { canEdit: true, canDelete: true });
    assert.deepEqual(entryPermissions({ ...base, viewerId: ME }), { canEdit: false, canDelete: true });
    assert.deepEqual(entryPermissions({ ...base, viewerId: "someone-else" }), { canEdit: false, canDelete: false });
    assert.deepEqual(entryPermissions({ ...base, viewerId: null }), { canEdit: false, canDelete: false });
    assert.deepEqual(entryPermissions({ ...base, viewerId: OTHER, status: "archived" }), { canEdit: false, canDelete: false });
  });

  it("an invitation is not membership", () => {
    const contributorRows = [
      { profile_id: OTHER, role: "Site engineer", badge: "Contributor", status: "invited" as const, created_at: "2026-03-01T00:00:00Z" },
    ];
    const draft = { ...journal, owner_id: ME, status: "draft" as const };
    const asInvitee = toSiteJournalProject({ journal: draft, entries: [], noteCounts: {}, people: {}, viewerId: OTHER, contributorRows });
    assert.equal(asInvitee.viewerRole, "invited");
    assert.equal(asInvitee.canEdit, false);
    assert.deepEqual(asInvitee.invitations, [], "only the owner sees open invitations");
    assert.deepEqual(asInvitee.contributors.map((c) => c.identityKey), [ME]);

    const asOwner = toSiteJournalProject({
      journal: draft,
      entries: [],
      noteCounts: {},
      people: { [OTHER]: { name: "Ravi", href: "/professionals/ravi" } },
      viewerId: ME,
      contributorRows,
    });
    assert.equal(asOwner.viewerRole, "owner");
    assert.deepEqual(asOwner.invitations, [
      { name: "Ravi", identityKey: OTHER, role: "Site engineer", invitedAt: "2026-03-01T00:00:00Z", href: "/professionals/ravi" },
    ]);
    assert.equal(asOwner.canEditDetails, true);
    assert.equal(asOwner.canDelete, true);
    assert.equal(asOwner.canManageContributors, true);

    const accepted = contributorRows.map((row) => ({ ...row, status: "accepted" as const }));
    const asContributor = toSiteJournalProject({
      journal: draft,
      entries: [{ ...entry, created_by: OTHER }],
      noteCounts: {},
      people: {},
      viewerId: OTHER,
      contributorRows: accepted,
    });
    assert.equal(asContributor.viewerRole, "contributor");
    assert.equal(asContributor.canEdit, true);
    assert.equal(asContributor.canEditDetails, false);
    assert.equal(asContributor.timelineEntries[0]?.canEdit, true);
    assert.deepEqual(asContributor.contributors.map((c) => [c.identityKey, c.badge, c.role]), [
      [ME, "Owner", null],
      [OTHER, "Contributor", "Site engineer"],
    ]);
  });

  it("an archived journal offers no edits to anyone", () => {
    const archived = { ...journal, owner_id: ME, status: "archived" as const };
    const project = toSiteJournalProject({
      journal: archived,
      entries: [{ ...entry, created_by: ME }],
      noteCounts: {},
      people: {},
      viewerId: ME,
      contributorRows: [],
    });
    assert.deepEqual(
      [project.canEdit, project.canEditDetails, project.canDelete, project.canManageContributors, project.timelineEntries[0]?.canDelete],
      [false, false, false, false, false],
    );
  });
});
