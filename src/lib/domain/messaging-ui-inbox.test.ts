import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DRAFT_TTL_MS,
  applicationStageTone,
  buildThreadContext,
  composerLimit,
  draftKey,
  draftPreview,
  draftedConversationIds,
  draftedConversations,
  filterConversations,
  inboxContextChip,
  inboxFacets,
  inboxPreviewPrefix,
  inboxTimeLabel,
  isContextKind,
  kindFilterLabel,
  parseDraft,
  peerTrustLine,
  serialiseDraft,
  threadApplication,
  threadContextAction,
  threadKindLabel,
  type ContextFacts,
  type ConversationLink,
} from "./messaging-ui-inbox";

const convo = (id: string, kind: string, unreadCount = 0, title = id, preview: string | null = null) => ({
  id,
  kind,
  unreadCount,
  title,
  preview,
});

describe("inbox filter", () => {
  const list = [
    convo("1", "person", 2, "Asha Rao", "Can you share the site plan?"),
    convo("2", "job", 0, "Site supervisor", "Interview on Friday"),
    convo("3", "person", 0, "José Fernandes", null),
  ];

  it("filters by unread and by kind", () => {
    assert.deepEqual(filterConversations(list, { filter: "unread" }).map((c) => c.id), ["1"]);
    assert.deepEqual(filterConversations(list, { filter: "kind:job" }).map((c) => c.id), ["2"]);
  });

  it("matches names and previews, ignoring case and accents", () => {
    assert.deepEqual(filterConversations(list, { query: "jose" }).map((c) => c.id), ["3"]);
    assert.deepEqual(filterConversations(list, { query: "site" }).map((c) => c.id), ["1", "2"]);
    assert.deepEqual(filterConversations(list, { query: "friday interview" }).map((c) => c.id), ["2"]);
  });

  it("builds facets with real counts and kind chips only for mixed inboxes", () => {
    const facets = inboxFacets(list);
    assert.deepEqual(
      facets.map((f) => [f.filter, f.count]),
      [
        ["all", 3],
        ["unread", 1],
        ["kind:person", 2],
        ["kind:job", 1],
      ],
    );
    assert.equal(inboxFacets([convo("a", "person")]).length, 2);
  });
});

describe("composer limit", () => {
  it("allows up to the server limit and shows a counter near it", () => {
    assert.equal(composerLimit("   ").canSend, false);
    assert.equal(composerLimit("hi").showCounter, false);
    assert.equal(composerLimit("x".repeat(4000)).canSend, true);
    const over = composerLimit("x".repeat(4001));
    assert.equal(over.over, true);
    assert.equal(over.remaining, -1);
  });
});

describe("drafts", () => {
  it("round-trips and expires", () => {
    const now = 1_000_000;
    assert.equal(parseDraft(serialiseDraft("hello", now), now + 10), "hello");
    assert.equal(parseDraft(serialiseDraft("hello", now), now + DRAFT_TTL_MS + 1), "");
    assert.equal(parseDraft("{bad json", now), "");
    assert.equal(parseDraft(null, now), "");
  });

  it("lists drafted conversations for the signed-in profile only", () => {
    const now = 5_000;
    const entries: [string, string | null][] = [
      [draftKey("me", "c2"), serialiseDraft("hi", now)],
      [draftKey("me", "c1"), serialiseDraft("  ", now)],
      [draftKey("other", "c3"), serialiseDraft("theirs", now)],
      ["unrelated", "x"],
    ];
    assert.deepEqual(draftedConversationIds(entries, "me", now), ["c2"]);
    assert.deepEqual(draftedConversations(entries, "me", now), [["c2", "hi"]]);
  });

  it("previews the draft text itself on one line", () => {
    assert.equal(draftPreview("  No,\n\n not Monday  "), "No, not Monday");
    assert.equal(draftPreview("x".repeat(200), 20).length, 20);
  });
});

describe("thread kinds", () => {
  it("labels kinds in words and never prints a stored key", () => {
    assert.equal(threadKindLabel("enquiry"), "Enquiry");
    assert.equal(threadKindLabel("job"), "Job");
    assert.equal(threadKindLabel("site_visit"), "Site visit");
    assert.equal(threadKindLabel(""), "Conversation");
    assert.equal(threadKindLabel(null), "Conversation");
    assert.equal(kindFilterLabel("enquiry"), "Enquiries");
    assert.equal(kindFilterLabel("site_visit"), "Site visit");
  });

  it("gives person threads no preview prefix", () => {
    assert.equal(inboxPreviewPrefix("person"), null);
    assert.equal(inboxPreviewPrefix("gig"), "Gig");
    assert.equal(inboxPreviewPrefix("procurement_update"), "Procurement update");
  });

  it("knows which threads are about something", () => {
    assert.equal(isContextKind("job"), true);
    assert.equal(isContextKind("enquiry"), true);
    assert.equal(isContextKind("person"), false);
    assert.equal(isContextKind("quote"), false);
  });
});

describe("thread context", () => {
  const facts: ContextFacts = {
    jobs: new Map([
      ["job-1", { id: "job-1", title: "Junior  site engineer", organisationId: "org-1", closedAt: null }],
      ["job-2", { id: "job-2", title: "Foreman", organisationId: "org-hidden", closedAt: "2026-12-01T00:00:00Z" }],
    ]),
    gigs: new Map([["gig-1", { id: "gig-1", title: "Shuttering crew", organisationId: "org-1", closedAt: null, seats: 0 }]]),
    organisations: new Map([["org-1", { id: "org-1", name: "Kumar Interiors", href: "/service-brands/kumar", logoPath: "logos/k.png" }]]),
  };
  const link = (over: Partial<ConversationLink>): ConversationLink => ({
    id: "c1",
    kind: "person",
    title: null,
    jobId: null,
    gigId: null,
    organisationId: null,
    ...over,
  });

  it("names the job, its organisation and whether it is open", () => {
    const context = buildThreadContext(link({ kind: "job", jobId: "job-1", title: "Old title" }), facts);
    assert.deepEqual(context, {
      kind: "job",
      label: "Job",
      title: "Junior site engineer",
      href: "/jobs/job-1",
      recordId: "job-1",
      organisationName: "Kumar Interiors",
      logoPath: "logos/k.png",
      listing: "open",
    });
  });

  it("marks closed jobs and gigs with no seats left, and leaves out organisations the viewer cannot see", () => {
    const closed = buildThreadContext(link({ kind: "job", jobId: "job-2" }), facts);
    assert.equal(closed?.listing, "closed");
    assert.equal(closed?.organisationName, null);
    assert.equal(buildThreadContext(link({ kind: "gig", gigId: "gig-1" }), facts)?.listing, "filled");
  });

  it("keeps the stored title without a link when the listing is not readable", () => {
    const context = buildThreadContext(link({ kind: "job", jobId: "job-gone", title: "Site supervisor" }), facts);
    assert.equal(context?.title, "Site supervisor");
    assert.equal(context?.href, null);
    assert.equal(context?.recordId, null);
    assert.equal(context?.listing, null);
    assert.equal(buildThreadContext(link({ kind: "job", jobId: null, title: "  " }), facts), null);
  });

  it("names the organisation for enquiries and organisation threads", () => {
    const enquiry = buildThreadContext(link({ kind: "enquiry", organisationId: "org-1", title: "Stale name" }), facts);
    assert.equal(enquiry?.label, "Enquiry");
    assert.equal(enquiry?.title, "Kumar Interiors");
    assert.equal(enquiry?.href, "/service-brands/kumar");
    const hidden = buildThreadContext(link({ kind: "organisation", organisationId: "org-hidden", title: "Acme" }), facts);
    assert.equal(hidden?.title, "Acme");
    assert.equal(hidden?.href, null);
  });

  it("gives person threads and unknown kinds no context", () => {
    assert.equal(buildThreadContext(link({ kind: "person", title: "Whitefield look-ahead" }), facts), null);
    assert.equal(buildThreadContext(link({ kind: "quote", title: "Quote 12" }), facts), null);
  });

  it("builds the inbox chip unless the row already shows that title", () => {
    assert.equal(inboxContextChip("Asha Rao", { label: "Job", title: "Junior site engineer" }), "Job · Junior site engineer");
    assert.equal(inboxContextChip("Junior site engineer", { label: "Job", title: "junior site engineer" }), null);
    assert.equal(inboxContextChip("Asha Rao", null), null);
  });

  it("lets the inbox search find a thread by its context", () => {
    const list = [convo("a", "job", 0, "Asha Rao", "See you Monday"), convo("b", "person", 0, "Ravi", "Hello")];
    assert.deepEqual(
      filterConversations(list, { query: "engineer", context: { a: "Junior site engineer" } }).map((c) => c.id),
      ["a"],
    );
    assert.deepEqual(filterConversations(list, { query: "engineer" }).map((c) => c.id), []);
  });
});

describe("thread header trust line", () => {
  const facts = { headline: null, identityVerified: false, employmentVerified: false, tradeVerified: false };

  it("names the headline and one completed check", () => {
    assert.deepEqual(peerTrustLine({ ...facts, headline: " Structural   welder ", tradeVerified: true, identityVerified: true }), {
      role: "Structural welder",
      verified: "Trade verified",
    });
    assert.deepEqual(peerTrustLine({ ...facts, identityVerified: true, employmentVerified: true }), {
      role: null,
      verified: "Identity verified",
    });
    assert.deepEqual(peerTrustLine({ ...facts, employmentVerified: true }), { role: null, verified: "Employment verified" });
  });

  it("says nothing when there is nothing on record", () => {
    assert.equal(peerTrustLine(facts), null);
    assert.equal(peerTrustLine(null), null);
  });
});

describe("thread application", () => {
  it("shows the hiring team the other person's stage", () => {
    const rows = [{ profileId: "peer", status: "shortlisted" }];
    assert.deepEqual(threadApplication(rows, "me", "peer"), {
      viewer: "employer",
      status: "shortlisted",
      label: "Shortlisted",
      tone: "brand",
    });
  });

  it("shows the applicant their own stage in their own words", () => {
    const rejected = threadApplication([{ profileId: "me", status: "rejected" }], "me", "peer");
    assert.equal(rejected?.viewer, "applicant");
    assert.equal(rejected?.label, "Not taken forward");
    assert.equal(rejected?.tone, "neutral");
    assert.equal(threadApplication([{ profileId: "me", status: "hired" }], "me", "peer")?.label, "Selected");
  });

  it("guesses nothing when no application is readable", () => {
    assert.equal(threadApplication([], "me", "peer"), null);
    assert.equal(threadApplication([{ profileId: "someone-else", status: "submitted" }], "me", null), null);
  });

  it("colours stages by meaning", () => {
    assert.equal(applicationStageTone("accepted"), "success");
    assert.equal(applicationStageTone("interview"), "brand");
    assert.equal(applicationStageTone("withdrawn"), "neutral");
    assert.equal(applicationStageTone("submitted"), "neutral");
  });

  it("links the hiring team to applicants and everyone else to the page", () => {
    const job = { kind: "job" as const, href: "/jobs/j1" };
    assert.deepEqual(threadContextAction(job, { viewer: "employer" }), { href: "/jobs/j1/applications", label: "Applicants" });
    assert.deepEqual(threadContextAction(job, { viewer: "applicant" }), { href: "/jobs/j1", label: "View job" });
    assert.deepEqual(threadContextAction({ kind: "gig", href: "/gigs/g1" }, null), { href: "/gigs/g1", label: "View gig" });
    assert.deepEqual(threadContextAction({ kind: "enquiry", href: "/service-brands/k" }, null), {
      href: "/service-brands/k",
      label: "View page",
    });
    assert.equal(threadContextAction({ kind: "job", href: null }, { viewer: "employer" }), null);
  });
});

describe("inbox time", () => {
  const now = new Date(2026, 11, 22, 10, 30);
  const at = (month: number, day: number, hour: number, minute = 0, year = 2026) =>
    new Date(year, month, day, hour, minute).toISOString();

  it("shows the time today and Yesterday for the day before", () => {
    assert.equal(inboxTimeLabel(at(11, 22, 9, 5), now), "9:05 am");
    assert.equal(inboxTimeLabel(at(11, 22, 0, 25), now), "12:25 am");
    assert.equal(inboxTimeLabel(at(11, 21, 23, 50), now), "Yesterday");
  });

  it("shows a weekday within the week and a date before that", () => {
    assert.equal(inboxTimeLabel(at(11, 18, 12), now), new Date(2026, 11, 18).toLocaleDateString("en-GB", { weekday: "short" }));
    assert.equal(inboxTimeLabel(at(11, 15, 12), now), "15 Dec");
    assert.equal(inboxTimeLabel(at(10, 3, 12, 0, 2025), now), "3 Nov 25");
  });

  it("gives nothing for a value that is not a date", () => {
    assert.equal(inboxTimeLabel("not a date", now), "");
  });
});
