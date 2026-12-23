import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  actorIdsToLoad,
  buildInboxNotifications,
  composeHeadline,
  isConnectionRequest,
  notificationActor,
  notificationBody,
  isAlertKind,
  notificationBucket,
  notificationGroup,
  notificationMatches,
  notificationShowsActor,
  notificationTarget,
  parseNotificationFilter,
  planNotificationAction,
  projectSlugFromHref,
  REQUEST_CLOSED_TITLE,
  safeInternalHref,
  type InboxContext,
  type NotificationActor,
  type NotificationActorProfile,
  type NotificationRecord,
} from "./notification-inbox";

describe("notification inbox", () => {
  it("keeps unknown filters on the full list", () => {
    assert.equal(parseNotificationFilter("nope"), "all");
    assert.equal(parseNotificationFilter("unread"), "unread");
  });

  it("matches unread and opportunity kinds separately", () => {
    const unread = { kind: "job_application", readAt: null };
    const read = { kind: "follow", readAt: "2026-01-01T00:00:00.000Z" };
    assert.equal(notificationMatches(unread, "unread"), true);
    assert.equal(notificationMatches(read, "unread"), false);
    assert.equal(notificationMatches(unread, "opportunity"), true);
    assert.equal(notificationMatches(read, "network"), true);
  });

  it("names the filter group of a kind", () => {
    assert.equal(notificationBucket("message"), "message");
    assert.equal(notificationBucket("connection"), "network");
    assert.equal(notificationBucket("application"), "opportunity");
    assert.equal(notificationBucket("verification"), "verification");
    assert.equal(notificationBucket("mention"), "update");
  });

  it("keeps job alerts in their own filter, never under Applications", () => {
    const alert = { kind: "opening_alert", readAt: null };
    assert.equal(isAlertKind("opening_alert"), true);
    assert.equal(isAlertKind("application"), false);
    assert.equal(notificationGroup("opening_alert"), "alert");
    assert.equal(notificationGroup("application"), "opportunity");
    assert.equal(notificationMatches(alert, "alert"), true);
    assert.equal(notificationMatches(alert, "opportunity"), false);
    assert.equal(notificationMatches(alert, "unread"), true);
    assert.equal(notificationMatches({ kind: "job_application", readAt: null }, "alert"), false);
    assert.equal(parseNotificationFilter("alert"), "alert");
    // The bell's icon still reads it as an opening.
    assert.equal(notificationBucket("opening_alert"), "opportunity");
  });
});

/* ------------------------------------------------------------------ fixtures */

const VIEWER = "11111111-2222-4333-8444-555555555555";
const ROHAN = "3f2b6c1e-8d4a-4b7e-9c2d-1a2b3c4d5e6f";
const PRIYA = "7a1d2e3f-4b5c-4d6e-8f70-8192a3b4c5d6";
const DEMO = "a0000000-0000-4000-8000-000000000001";

const profiles: NotificationActorProfile[] = [
  { id: ROHAN, handle: "rohan-mehta", fullName: "Rohan Mehta", avatarPath: "avatars/rohan.jpg", occupationMode: "white_collar" },
  { id: PRIYA, handle: "priya-k", fullName: "  Priya   Kulkarni ", avatarPath: null, occupationMode: "blue_collar" },
  { id: DEMO, handle: "demo-aditi", fullName: "Aditi Rao", avatarPath: null, occupationMode: "freelancer" },
];

function context(overrides: Partial<InboxContext> = {}): InboxContext {
  return {
    viewerId: VIEWER,
    actors: new Map(profiles.map((profile) => [profile.id, profile])),
    incomingRequests: new Map([[ROHAN, "c0ffee00-0000-4000-8000-00000000c0de"]]),
    connected: new Set([PRIYA]),
    following: new Set([PRIYA]),
    pendingMentionSlugs: new Set(["baner-office-fit-out"]),
    ...overrides,
  };
}

function record(overrides: Partial<NotificationRecord>): NotificationRecord {
  return {
    id: "n-1",
    kind: "connection",
    title: "Connection request",
    body: "Someone asked to connect.",
    href: "/network?tab=pending",
    readAt: null,
    createdAt: "2026-12-22T06:00:00.000Z",
    actorId: ROHAN,
    ...overrides,
  };
}

const rohan: NotificationActor = notificationActor(profiles[0]!);
const priya: NotificationActor = notificationActor(profiles[1]!);

/* ------------------------------------------------------------------ links */

describe("safeInternalHref", () => {
  it("keeps same-site paths", () => {
    assert.equal(safeInternalHref("/network?tab=pending"), "/network?tab=pending");
    assert.equal(safeInternalHref(" /messages?c=1 "), "/messages?c=1");
  });

  it("drops anything that could leave the site or is malformed", () => {
    for (const bad of ["//evil.example", "https://evil.example", "/\\evil", "network", "/a b", "", null, undefined, `/${"x".repeat(300)}`]) {
      assert.equal(safeInternalHref(bad), null, String(bad));
    }
  });

  it("reads the project slug of a mention link", () => {
    assert.equal(projectSlugFromHref("/projects/baner-office-fit-out"), "baner-office-fit-out");
    assert.equal(projectSlugFromHref("/projects/baner-office-fit-out#updates"), "baner-office-fit-out");
    assert.equal(projectSlugFromHref("/projects"), null);
    assert.equal(projectSlugFromHref("/journals/x"), null);
    assert.equal(projectSlugFromHref(null), null);
  });
});

/* ------------------------------------------------------------------ actors */

describe("who a row may show", () => {
  it("shows the member on person-to-person kinds", () => {
    for (const kind of ["connection", "follow", "message", "comment", "recommendation_request", "mention", "endorsement", "journal"]) {
      assert.equal(notificationShowsActor(kind, "/x"), true, kind);
    }
  });

  it("never puts an operator's face on operations messages or unknown kinds", () => {
    for (const kind of ["verification", "admin", "operator", "organisation", "something_new"]) {
      assert.equal(notificationShowsActor(kind, "/passport"), false, kind);
    }
  });

  it("shows the applicant to the hiring side, not the recruiter to the applicant", () => {
    assert.equal(notificationShowsActor("application", "/jobs/123/applications"), true);
    assert.equal(notificationShowsActor("application", "/gigs/abc/applications"), true);
    assert.equal(notificationShowsActor("application", "/applications"), false);
    assert.equal(notificationShowsActor("application", null), false);
  });

  it("builds the actor from public profile columns", () => {
    assert.deepEqual(rohan, {
      id: ROHAN,
      name: "Rohan Mehta",
      named: true,
      avatarPath: "avatars/rohan.jpg",
      href: "/professionals/rohan-mehta",
      demo: false,
    });
    assert.equal(priya.name, "Priya Kulkarni");
    assert.equal(priya.href, "/gig-workers/priya-k");
    assert.equal(notificationActor(profiles[2]!).demo, true);
  });

  it("does not print the sign-up placeholder as a name", () => {
    const unnamed = notificationActor({ id: ROHAN, handle: "u-1111", fullName: "New professional", avatarPath: null, occupationMode: null });
    assert.equal(unnamed.name, "A new member");
    assert.equal(unnamed.named, false);
    assert.equal(notificationActor({ ...profiles[0]!, fullName: null }).name, "A new member");
  });
});

/* ------------------------------------------------------------------ headline and body */

describe("composeHeadline", () => {
  it("says what the person did for titles the app writes", () => {
    assert.deepEqual(composeHeadline("connection", "Connection request", rohan), {
      parts: [{ text: "Rohan Mehta", strong: true }, { text: " wants to connect" }],
      carriesName: true,
    });
    assert.equal(
      composeHeadline("application", "New job application", rohan).parts.map((p) => p.text).join(""),
      "Rohan Mehta applied to your job",
    );
    assert.equal(
      composeHeadline("reaction", "Someone reacted to your post", rohan).parts.map((p) => p.text).join(""),
      "Rohan Mehta reacted to your post",
    );
  });

  it("bolds the name where the stored title already carries it", () => {
    assert.deepEqual(composeHeadline("endorsement", "rohan mehta confirmed your work", rohan), {
      parts: [{ text: "rohan mehta", strong: true }, { text: " confirmed your work" }],
      carriesName: true,
    });
    assert.deepEqual(composeHeadline("journal", "Site journal: Rohan Mehta joined", rohan).parts, [
      { text: "Site journal: " },
      { text: "Rohan Mehta", strong: true },
      { text: " joined" },
    ]);
  });

  it("puts the name in place of a leading Someone", () => {
    assert.deepEqual(composeHeadline("comment", "Someone replied to you", rohan).parts, [
      { text: "Rohan Mehta", strong: true },
      { text: " replied to you" },
    ]);
  });

  it("keeps any other title as it is and leaves the name to the meta line", () => {
    assert.deepEqual(composeHeadline("journal", "Your site journal has a new entry", rohan), {
      parts: [{ text: "Your site journal has a new entry" }],
      carriesName: false,
    });
    assert.deepEqual(composeHeadline("verification", "Identity  check complete", null), {
      parts: [{ text: "Identity check complete" }],
      carriesName: false,
    });
  });

  it("never matches the placeholder name of an unnamed account inside a title", () => {
    const unnamed = { name: "A new member", named: false };
    assert.equal(composeHeadline("journal", "A new member joined", unnamed).carriesName, false);
    assert.equal(composeHeadline("follow", "New follower", unnamed).parts[0]?.text, "A new member");
  });
});

describe("notificationBody", () => {
  it("drops a body that only repeats the headline", () => {
    assert.equal(notificationBody("connection", "Someone asked to connect.", true), null);
    assert.equal(notificationBody("recommendation_request", "Rohan Mehta asked you to write a recommendation.", true), null);
  });

  it("keeps it when the headline does not name the person", () => {
    assert.equal(notificationBody("connection", "Someone asked to connect.", false), "Someone asked to connect.");
  });

  it("tidies whitespace and treats blank as no body", () => {
    assert.equal(notificationBody("message", "  Do you need\n the copy? ", true), "Do you need the copy?");
    assert.equal(notificationBody("message", "   ", true), null);
    assert.equal(notificationBody("message", null, true), null);
  });
});

/* ------------------------------------------------------------------ actions */

describe("planNotificationAction", () => {
  const plan = (kind: string, title: string, href: string | null, actor: NotificationActor | null, ctx = context()) =>
    planNotificationAction({ kind, title, href, actor, context: ctx });

  it("offers Accept / Ignore only for an open request from that person", () => {
    assert.deepEqual(plan("connection", "Connection request", "/network?tab=pending", rohan), {
      type: "respond-connection",
      connectionId: "c0ffee00-0000-4000-8000-00000000c0de",
      personId: ROHAN,
      personName: "Rohan Mehta",
    });
    assert.equal(plan("connection", "Connection accepted", "/network", rohan), null);
    assert.equal(plan("connection", "Connection request", "/network?tab=pending", null), null);
  });

  it("reports an answered request as connected, and says nothing when the read failed", () => {
    assert.deepEqual(plan("connection", "Connection request", "/network", priya), { type: "connected" });
    assert.equal(plan("connection", "Connection request", "/network", rohan, context({ incomingRequests: null, connected: new Set() })), null);
  });

  it("offers Follow back only when the viewer's follows are known", () => {
    assert.deepEqual(plan("follow", "New follower", "/network", rohan), {
      type: "follow",
      personId: ROHAN,
      personName: "Rohan Mehta",
      following: false,
    });
    assert.deepEqual(plan("follow", "New follower", "/network", priya), {
      type: "follow",
      personId: PRIYA,
      personName: "Priya Kulkarni",
      following: true,
    });
    assert.equal(plan("follow", "New follower", "/network", rohan, context({ following: null })), null);
    assert.equal(plan("follow", "New follower", "/network", null), null);
  });

  it("names the place to act for links", () => {
    assert.deepEqual(plan("message", "New message", "/messages?c=9", rohan), { type: "link", label: "Reply" });
    assert.deepEqual(plan("enquiry", "New contact", "/messages?c=9", rohan), { type: "link", label: "Reply" });
    assert.deepEqual(plan("enquiry", "New callback request · Aurum Habitat", "/messages?c=9", rohan), { type: "link", label: "Reply" });
    // A closed request has nothing left to answer: the row opens the conversation to read.
    assert.deepEqual(plan("enquiry", REQUEST_CLOSED_TITLE, "/messages?c=9", rohan), { type: "link", label: "View" });
    assert.deepEqual(plan("enquiry", "Request closed.", "/messages?c=9", null), { type: "link", label: "View" });
    assert.equal(plan("enquiry", REQUEST_CLOSED_TITLE, "/feed", rohan), null);
    assert.equal(plan("message", "New message", "/feed", rohan), null);
    assert.deepEqual(plan("application", "New job application", "/jobs/42/applications", rohan), { type: "link", label: "Review" });
    assert.deepEqual(plan("application", "Job application updated", "/applications", null), { type: "link", label: "View" });
    assert.deepEqual(plan("recommendation_request", "Recommendation requested", "/professionals/rohan-mehta", rohan), {
      type: "link",
      label: "Write",
    });
    assert.equal(plan("recommendation_request", "Recommendation requested", "/passport", rohan), null);
    assert.deepEqual(plan("verification", "Identity check recorded", "/passport", null), { type: "link", label: "View passport" });
    assert.equal(plan("comment", "New comment on your post", "/feed", rohan), null);
    assert.deepEqual(plan("opening_alert", "New gig: Shuttering carpenter", "/gigs/0b7c4c1e-8d4a-4b7e-9c2d-1a2b3c4d5e6f", null), {
      type: "link",
      label: "View",
    });
    assert.deepEqual(plan("opening_alert", "More new openings match your alerts", "/jobs/alerts", null), {
      type: "link",
      label: "See matches",
    });
    assert.equal(plan("opening_alert", "New job: Site engineer", "/jobs/create", null), null);
  });

  it("asks for an answer only while the project mention is open", () => {
    assert.deepEqual(plan("mention", "You were named on a project", "/projects/baner-office-fit-out", rohan), {
      type: "link",
      label: "Respond",
    });
    assert.deepEqual(plan("organisation", "You were named on a project", "/projects/other", null), { type: "link", label: "Open" });
    assert.deepEqual(
      plan("mention", "You were named on a project", "/projects/baner-office-fit-out", rohan, context({ pendingMentionSlugs: null })),
      { type: "link", label: "Open" },
    );
    assert.equal(plan("organisation", "Organisation updated", "/companies/acme", null), null);
  });
});

describe("isConnectionRequest", () => {
  it("tells a request from a report that one was accepted", () => {
    assert.equal(isConnectionRequest("connection", "Connection request"), true);
    assert.equal(isConnectionRequest("connection", "Rohan Mehta wants to connect"), true);
    assert.equal(isConnectionRequest("connection", "Connection accepted"), false);
    assert.equal(isConnectionRequest("follow", "New follower"), false);
  });
});

describe("notificationTarget", () => {
  it("opens the person for request and follower rows", () => {
    assert.equal(notificationTarget("connection", "/network?tab=pending", rohan, null), "/professionals/rohan-mehta");
    assert.equal(notificationTarget("follow", "/network", null, null), "/network");
  });

  it("opens the recommendation form for a request to write one", () => {
    assert.equal(
      notificationTarget("recommendation_request", "/professionals/rohan-mehta", rohan, { type: "link", label: "Write" }),
      "/professionals/rohan-mehta#recommendations",
    );
    assert.equal(notificationTarget("recommendation_request", "/passport", rohan, null), "/passport");
  });

  it("never links off the site", () => {
    assert.equal(notificationTarget("message", "https://evil.example", null, null), null);
  });
});

/* ------------------------------------------------------------------ whole rows */

describe("buildInboxNotifications", () => {
  it("turns stored rows into rows ready to draw", () => {
    const [request, message, check, hidden, self] = buildInboxNotifications(
      [
        record({ id: "a" }),
        record({ id: "b", kind: "message", title: "New message", body: "Do you need the 6G certificate copy?", href: "/messages?c=7", actorId: PRIYA }),
        record({ id: "c", kind: "verification", title: "Identity check recorded", body: null, href: "/passport", actorId: ROHAN }),
        record({ id: "d", kind: "follow", title: "New follower", body: null, href: "/network", actorId: "9e9e9e9e-0000-4000-8000-9e9e9e9e9e9e" }),
        record({ id: "e", kind: "follow", title: "New follower", body: null, href: "/network", actorId: VIEWER }),
      ],
      context(),
    );

    assert.equal(request?.headlineText, "Rohan Mehta wants to connect");
    assert.equal(request?.body, null);
    assert.equal(request?.target, "/professionals/rohan-mehta");
    assert.equal(request?.action?.type, "respond-connection");
    assert.equal(request?.metaName, null);
    assert.equal(request?.isRequest, true);
    assert.equal(message?.isRequest, false);

    assert.equal(message?.actor?.name, "Priya Kulkarni");
    assert.equal(message?.quoted, true);
    assert.equal(message?.body, "Do you need the 6G certificate copy?");
    assert.deepEqual(message?.action, { type: "link", label: "Reply" });
    assert.equal(message?.target, "/messages?c=7");

    // An operator sent this one: no face on it, whoever pressed the button.
    assert.equal(check?.actor, null);
    assert.equal(check?.headlineText, "Identity check recorded");
    assert.deepEqual(check?.action, { type: "link", label: "View passport" });

    // A person public_profiles did not return (hidden, removed, blocked) stays a plain row.
    assert.equal(hidden?.actor, null);
    assert.equal(hidden?.headlineText, "New follower");
    assert.equal(hidden?.action, null);
    assert.equal(hidden?.target, "/network");

    // The viewer's own id is never shown as the actor.
    assert.equal(self?.actor, null);
  });

  it("puts the name on the meta line when the headline cannot carry it", () => {
    const [row] = buildInboxNotifications(
      [record({ kind: "journal", title: "Your site journal has a new entry", body: null, href: "/journals/x", actorId: ROHAN })],
      context(),
    );
    assert.equal(row?.metaName, "Rohan Mehta");
    assert.equal(row?.headlineText, "Your site journal has a new entry");
  });

  it("looks up each shown actor once", () => {
    const ids = actorIdsToLoad(
      [
        record({ id: "a", actorId: ROHAN }),
        record({ id: "b", actorId: ROHAN, kind: "follow" }),
        record({ id: "c", actorId: PRIYA, kind: "verification" }),
        record({ id: "d", actorId: VIEWER }),
        record({ id: "e", actorId: null }),
      ],
      VIEWER,
    );
    assert.deepEqual(ids, [ROHAN]);
  });
});
