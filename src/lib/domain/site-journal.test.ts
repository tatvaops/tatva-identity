import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canAddEntry,
  canSubmitJournal,
  createSiteJournalSchema,
  ENTRY_TYPES,
  entryTypeLabel,
  fieldNoteThreads,
  generateSiteJournalAiInsight,
  generateSiteJournalAiSummary,
  JOURNAL_STRIP_WEEKS,
  journalActivityAt,
  journalAgo,
  journalDateLabel,
  journalPhotoAlt,
  journalPhotos,
  journalPulseLine,
  journalWeekAt,
  journalWeekStrip,
  journalWeekStripCaption,
  journalWeekStripSummary,
  liveJournalPulse,
  mapHealthToUi,
  orderJournalsByActivity,
  progressPercent,
  sanitizeJournalSearchTerm,
  startJournalHref,
  toSiteJournalProject,
  timelineStage,
  type FieldNoteRow,
  type RiskLevel,
  type SiteJournalEntryRow,
  type SiteJournalProject,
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

describe("entryTypeLabel", () => {
  it("prints every stored type in sentence case and Indian English", () => {
    assert.equal(entryTypeLabel("Labor Update"), "Labour update");
    assert.equal(entryTypeLabel("AI Observation"), "AI observation");
    for (const type of ENTRY_TYPES) {
      assert.equal(entryTypeLabel(type).toLowerCase(), type.toLowerCase().replace("labor", "labour"), type);
    }
  });

  it("humanises a type it does not know, so a raw key never reaches the screen", () => {
    assert.equal(entryTypeLabel("procurement_update"), "Procurement update");
    assert.equal(entryTypeLabel("Site Walk"), "Site walk");
    assert.equal(entryTypeLabel("constructor"), "Constructor");
    assert.equal(entryTypeLabel("mep_coordination"), "MEP coordination");
  });

  it("knows a stored type whatever its case or separators", () => {
    assert.equal(entryTypeLabel("milestone"), "Milestone");
    assert.equal(entryTypeLabel("labor_update"), "Labour update");
    assert.equal(entryTypeLabel("ai-observation"), "AI observation");
    assert.equal(entryTypeLabel("executionUpdate"), "Execution update");
  });

  it("names an entry that has no type", () => {
    assert.equal(entryTypeLabel(""), "Weekly entry");
    assert.equal(entryTypeLabel("   "), "Weekly entry");
    assert.equal(entryTypeLabel(null), "Weekly entry");
    assert.equal(entryTypeLabel(undefined), "Weekly entry");
  });
});

describe("fieldNoteThreads", () => {
  const note = (id: string, overrides: Partial<FieldNoteRow> = {}): FieldNoteRow => ({
    id,
    entry_id: "e1",
    parent_id: null,
    author_id: "member-1",
    content: `Note ${id}`,
    deleted_at: null,
    created_at: "2026-04-02T00:00:00.000Z",
    ...overrides,
  });
  const people = { "member-1": { name: "Asha Rao", avatarPath: "avatars/asha.jpg" } };

  it("nests replies under their note and carries the author's name and photo", () => {
    const [thread, ...rest] = fieldNoteThreads([note("n1"), note("n2", { parent_id: "n1", author_id: "member-2" })], people);
    assert.equal(rest.length, 0);
    assert.deepEqual([thread.author_name, thread.avatar_path], ["Asha Rao", "avatars/asha.jpg"]);
    assert.deepEqual(thread.replies.map((reply) => [reply.id, reply.author_name, reply.avatar_path]), [["n2", "Member", null]]);
  });

  it("says nothing about who wrote a removed note, and keeps its replies", () => {
    const [thread] = fieldNoteThreads(
      [note("n1", { deleted_at: "2026-04-03T00:00:00.000Z" }), note("n2", { parent_id: "n1" })],
      people,
    );
    assert.equal(thread.deleted, true);
    assert.doesNotMatch(JSON.stringify({ ...thread, replies: [] }), /member-1|Asha|asha|Note n1/);
    assert.equal(thread.replies[0].content, "Note n2");
  });
});

describe("generated journal text", () => {
  it("leaves a seeded filler budget out of the summary and keeps a real one", () => {
    assert.match(generateSiteJournalAiSummary(journal, [entry]), /₹1Cr – ₹5Cr/);
    const seeded = { ...journal, budget_range: "Demonstration range" };
    assert.doesNotMatch(generateSiteJournalAiSummary(seeded, [entry]), /demonstration/i);
  });

  it("names the kind of entry once", () => {
    const labour = { ...entry, entry_type: "Labor Update" };
    assert.equal(
      generateSiteJournalAiInsight(labour),
      "AI-assisted, evidence-only insight: medium risk recorded under “Labour update”.",
    );
  });
});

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

describe("journal cards: owner, last edit and related journals", () => {
  it("carries the journal's own last edit, the owner's photo and related journals by name", () => {
    const project = toSiteJournalProject({
      journal: { ...journal, updated_at: "2026-04-02T00:00:00.000Z" },
      entries: [],
      noteCounts: {},
      people: { "owner-1": { name: "Tejas", avatarPath: "avatars/t.jpg", href: "/professionals/tejas" } },
      similar: [
        { slug: "villa-whitefield", title: "Villa fit-out, Whitefield" },
        { slug: "demo-net-journal-3", title: null },
        { slug: "villa-whitefield", title: "Listed twice" },
      ],
    });
    assert.equal(project.updatedAt, "2026-04-02T00:00:00.000Z");
    assert.equal(project.leadContributor.avatarPath, "avatars/t.jpg");
    assert.equal(project.leadContributor.href, "/professionals/tejas");
    assert.deepEqual(project.relatedJournals, [
      { slug: "villa-whitefield", title: "Villa fit-out, Whitefield" },
      { slug: "demo-net-journal-3", title: "Demo net journal 3" },
    ]);
  });

  it("falls back to the creation date, and turns bare slugs into words", () => {
    const project = toSiteJournalProject({ journal, entries: [], noteCounts: {}, people: {}, similarSlugs: ["g-2-miyapur-2"] });
    assert.equal(project.updatedAt, journal.created_at);
    assert.equal(project.leadContributor.avatarPath, null);
    assert.deepEqual(project.similarProjects, ["g-2-miyapur-2"]);
    assert.deepEqual(project.relatedJournals, [{ slug: "g-2-miyapur-2", title: "G 2 miyapur 2" }]);
  });

  it("starts a journal straight away when signed in, through sign-in otherwise", () => {
    assert.equal(startJournalHref(true), "/journals/new");
    assert.equal(startJournalHref(false), "/auth/sign-in?next=%2Fjournals%2Fnew");
  });
});

describe("journal dates", () => {
  it("writes dates in India time, the same in every runtime", () => {
    assert.equal(journalDateLabel("2026-09-09T10:00:00Z"), "9 Sep 2026");
    assert.equal(journalDateLabel("2026-12-31T20:00:00Z"), "1 Jan 2027");
    assert.equal(journalDateLabel("2026-01-15"), "15 Jan 2026");
    assert.equal(journalDateLabel("not a date"), null);
    assert.equal(journalDateLabel(""), null);
    assert.equal(journalDateLabel(undefined), null);
  });

  it("says how long ago in lower case, to sit inside a line", () => {
    const now = Date.parse("2026-12-22T12:00:00Z");
    assert.equal(journalAgo("2026-12-22T11:59:50Z", now), "just now");
    assert.equal(journalAgo("2026-12-22T09:00:00Z", now), "3 hours ago");
    assert.equal(journalAgo("2026-12-19T12:00:00Z", now), "3 days ago");
    assert.equal(journalAgo("garbage", now), null);
    assert.equal(journalAgo(null, now), null);
  });

  it("works out the site week a new entry is about, in India time", () => {
    // 23 Dec 2026, 10:00 India time.
    const now = Date.parse("2026-12-23T10:00:00+05:30");
    assert.equal(journalWeekAt("2026-12-01", now), 4);
    assert.equal(journalWeekAt("2026-12-23", now), 1);
    assert.equal(journalWeekAt("2027-01-15", now), 1);
    assert.equal(journalWeekAt("not a date", now), null);
    assert.equal(journalWeekAt("  ", now), null);
    assert.equal(journalWeekAt(null, now), null);
    assert.equal(journalWeekAt("1990-01-01", now), null);
  });
});

describe("journal week strip", () => {
  const week = (weekNumber: number, riskLevel: RiskLevel = "low") => ({ weekNumber, riskLevel });

  it("shows every week up to the latest: gaps are empty cells, each week keeps its highest risk", () => {
    const strip = journalWeekStrip([week(4), week(2, "medium"), week(1), week(2, "high")]);
    assert.ok(strip);
    assert.deepEqual(
      strip.cells.map((cell) => [cell.week, cell.entries, cell.risk]),
      [
        [1, 1, "low"],
        [2, 2, "high"],
        [3, 0, null],
        [4, 1, "low"],
      ],
    );
    assert.deepEqual(
      [strip.latestWeek, strip.loggedWeeks, strip.windowed, strip.highWeeks, strip.mediumWeeks],
      [4, 3, false, 1, 0],
    );
    assert.equal(journalWeekStripCaption(strip), "3 of 4 weeks logged");
    assert.equal(journalWeekStripSummary(strip), "Week 4. 3 of 4 weeks logged. 1 high-risk week.");
  });

  it("keeps the last twelve weeks of a long journal and says so", () => {
    const strip = journalWeekStrip([week(1), week(20, "medium"), week(30, "medium"), week(29, "high")]);
    assert.ok(strip);
    assert.equal(strip.cells.length, JOURNAL_STRIP_WEEKS);
    assert.deepEqual([strip.cells[0]?.week, strip.cells.at(-1)?.week], [19, 30]);
    assert.equal(strip.windowed, true);
    assert.equal(journalWeekStripCaption(strip), "3 of the last 12 weeks logged");
    assert.equal(
      journalWeekStripSummary(strip),
      "Week 30. 3 of the last 12 weeks logged. 1 high-risk week, 2 medium-risk weeks.",
    );
    const steady = journalWeekStrip(Array.from({ length: 14 }, (_, index) => week(index + 1)));
    assert.equal(steady && journalWeekStripCaption(steady), "Each of the last 12 weeks logged");
  });

  it("says when every week was logged, and adds nothing to a single week", () => {
    const full = journalWeekStrip([week(1), week(2), week(3)]);
    assert.equal(full && journalWeekStripCaption(full), "Every week logged");
    const one = journalWeekStrip([week(1, "medium")]);
    assert.equal(one && journalWeekStripCaption(one), null);
    assert.equal(one && journalWeekStripSummary(one), "Week 1. 1 medium-risk week.");
  });

  it("has no strip without a usable week number", () => {
    assert.equal(journalWeekStrip([]), null);
    assert.equal(journalWeekStrip([week(0), week(Number.NaN), week(2.5), week(-3)]), null);
  });
});

describe("journal photos", () => {
  it("lists entry images newest week first, then the cover; once each and never a video", () => {
    const project = toSiteJournalProject({
      journal: { ...journal, cover_media: "covers/site.jpg" },
      entries: [
        { ...entry, id: "e-old", week_number: 2, media: [{ type: "image", url: "photos/old.jpg" }] },
        {
          ...entry,
          id: "e-new",
          week_number: 5,
          media: [
            { type: "video", url: "photos/clip.mp4" },
            { type: "image", url: "photos/new.jpg", caption: " Slab poured " },
            { type: "image", url: "photos/old.jpg" },
          ],
        },
      ],
      noteCounts: {},
      people: {},
    });
    assert.deepEqual(journalPhotos(project), [
      { url: "photos/new.jpg", caption: "Slab poured", week: 5 },
      { url: "photos/old.jpg", caption: null, week: 5 },
      { url: "covers/site.jpg", caption: null, week: null },
    ]);
    assert.equal(journalPhotos(project, 1).length, 1);
    assert.deepEqual(journalPhotos({ timelineEntries: [], coverMedia: "" }), []);
  });

  it("names a photo by its caption, else its week, else as the cover", () => {
    assert.equal(journalPhotoAlt({ url: "a.jpg", caption: "Rebar cage", week: 3 }, "Villa"), "Rebar cage");
    assert.equal(journalPhotoAlt({ url: "a.jpg", caption: null, week: 3 }, "Villa"), "Week 3 site photo, Villa");
    assert.equal(journalPhotoAlt({ url: "a.jpg", caption: null, week: null }, "Villa"), "Villa cover photo");
  });
});

describe("journal activity", () => {
  const at = (updatedAt: string, ...created: string[]) => ({
    updatedAt,
    timelineEntries: created.map((createdAt) => ({ createdAt })),
  });

  it("is the later of the journal's own edit and its newest entry", () => {
    assert.equal(
      journalActivityAt(at("2026-03-01T00:00:00Z", "2026-04-01T00:00:00Z", "2026-02-01T00:00:00Z")),
      "2026-04-01T00:00:00Z",
    );
    assert.equal(journalActivityAt(at("2026-05-01T00:00:00Z", "2026-04-01T00:00:00Z")), "2026-05-01T00:00:00Z");
    assert.equal(journalActivityAt(at("bad", "also bad")), null);
  });

  it("orders journals by last activity, keeping ties and unreadable dates in place", () => {
    const rows = [
      { id: "d", ...at("bad") },
      { id: "b", ...at("2026-05-01T00:00:00Z") },
      { id: "a", ...at("2026-01-01T00:00:00Z", "2026-06-01T00:00:00Z") },
      { id: "c", ...at("2026-05-01T00:00:00Z") },
      { id: "e", ...at("bad") },
    ];
    assert.deepEqual(
      orderJournalsByActivity(rows).map((row) => row.id),
      ["a", "b", "c", "d", "e"],
    );
  });
});

describe("journal directory counts", () => {
  const rows: Array<Pick<SiteJournalProject, "id" | "health" | "city">> = [
    { id: ME, health: "watch", city: "Pune" },
    { id: OTHER, health: "risk", city: " pune" },
    { id: "6f1c1b7e-3333-4a2b-9c3d-000000000003", health: "stable", city: "" },
    // Bulk sample and curated demonstration journals never count.
    { id: "d2100000-0000-4000-8000-000000000001", health: "risk", city: "Delhi" },
    { id: "d0000000-0000-4000-8000-000000000001", health: "watch", city: "Chennai" },
  ];

  it("count live journals only", () => {
    assert.deepEqual(liveJournalPulse(rows), { published: 3, watch: 1, risk: 1, cities: 1 });
    assert.deepEqual(liveJournalPulse(rows.slice(3)), { published: 0, watch: 0, risk: 0, cities: 0 });
  });

  it("print only the parts worth saying, and nothing at all without a live journal", () => {
    assert.equal(
      journalPulseLine({ published: 3, watch: 1, risk: 0, cities: 2 }),
      "3 live journals across 2 cities · 1 on procurement watch",
    );
    assert.equal(journalPulseLine({ published: 1, watch: 0, risk: 1, cities: 1 }), "1 live journal · 1 flagged for delay risk");
    assert.equal(journalPulseLine({ published: 0, watch: 0, risk: 0, cities: 0 }), null);
    assert.equal(journalPulseLine(null), null);
  });
});
