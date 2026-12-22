import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { calculatePassportStrength } from "./passport-strength";
import {
  buildPassportSteps,
  buildWaitingRows,
  countLabel,
  greetingName,
  shortDay,
  sortTodayNotices,
  todayPassport,
  WAITING_CAPS,
  type TodayNotice,
  type WaitingInput,
} from "./member-today";

const EMPTY_COUNTS = { skillCount: 0, projectCount: 0, experienceCount: 0, credentialCount: 0, educationCount: 0 };
const NEW_PROFILE = {
  fullName: "Asha Rao",
  avatarPath: null,
  headline: null,
  city: null,
  identityVerified: false,
  employmentVerified: false,
};

function waiting(overrides: Partial<WaitingInput> = {}): WaitingInput {
  return {
    connectionRequests: [],
    recommendationRequests: [],
    unread: null,
    mentions: [],
    invites: [],
    notices: [],
    checks: [],
    ...overrides,
  };
}

function notice(overrides: Partial<TodayNotice> & Pick<TodayNotice, "id">): TodayNotice {
  return {
    kind: "application",
    title: "Job application updated",
    body: "Site engineer is now Shortlisted.",
    href: "/applications",
    createdAt: "2026-12-20T10:00:00.000Z",
    ...overrides,
  };
}

describe("greeting name", () => {
  it("uses the first word of a real name", () => {
    assert.equal(greetingName("Asha Rao"), "Asha");
    assert.equal(greetingName("  Ravi   Kumar "), "Ravi");
  });

  it("skips titles and lone initials", () => {
    assert.equal(greetingName("Dr. Asha Rao"), "Asha");
    assert.equal(greetingName("K. Srinivas"), "Srinivas");
    assert.equal(greetingName("Shri Ram Lal"), "Ram");
  });

  it("keeps a single initial when that is the whole name", () => {
    assert.equal(greetingName("K."), "K.");
  });

  it("has no name for an account that has not entered one", () => {
    assert.equal(greetingName("New professional"), null);
    assert.equal(greetingName(""), null);
    assert.equal(greetingName(null), null);
  });

  it("counts letters of other scripts whole", () => {
    assert.equal(greetingName("रवि कुमार"), "रवि");
  });
});

describe("build your passport", () => {
  it("links each step to its edit window and marks what is done", () => {
    const steps = buildPassportSteps({ hasPhoto: true, experienceCount: 0, skillCount: 2 });
    assert.deepEqual(
      steps.map((step) => [step.id, step.done, step.href]),
      [
        ["photo", true, "/passport?section=identity&edit=photo"],
        ["role", false, "/passport?section=employment&edit=experience"],
        ["skill", true, "/passport?section=skills&edit=skill"],
      ],
    );
  });

  it("shows the three steps, not next actions, on an empty passport", () => {
    const passport = todayPassport({ profile: NEW_PROFILE, counts: EMPTY_COUNTS });
    assert.equal(passport.brandNew, true);
    assert.equal(passport.steps?.length, 3);
    assert.ok(passport.steps?.every((step) => !step.done));
    assert.deepEqual(passport.next, []);
  });

  it("keeps the steps until photo, role and skill are all there", () => {
    const passport = todayPassport({
      profile: { ...NEW_PROFILE, avatarPath: "avatars/asha.jpg" },
      counts: { ...EMPTY_COUNTS, experienceCount: 1 },
    });
    assert.equal(passport.brandNew, false);
    assert.deepEqual(
      passport.steps?.map((step) => step.done),
      [true, true, false],
    );
    assert.deepEqual(passport.next, []);
  });

  it("is not brand new once a project or credential is on the passport", () => {
    const passport = todayPassport({ profile: NEW_PROFILE, counts: { ...EMPTY_COUNTS, credentialCount: 1 } });
    assert.equal(passport.brandNew, false);
    assert.ok(passport.steps);
  });
});

describe("today passport", () => {
  const filledProfile = {
    ...NEW_PROFILE,
    avatarPath: "avatars/asha.jpg",
    headline: "Site engineer",
  };

  it("gives at most three next actions once the basics are in, each opening an editor", () => {
    const passport = todayPassport({
      profile: filledProfile,
      counts: { ...EMPTY_COUNTS, experienceCount: 2, skillCount: 3 },
    });
    assert.equal(passport.steps, null);
    assert.deepEqual(
      passport.next.map((action) => action.href),
      [
        "/passport?section=availability&edit=availability",
        "/passport?section=projects&edit=project",
        "/passport?section=credentials&edit=certification",
      ],
    );
  });

  it("matches the passport's own percentage and counts the scored sections", () => {
    const counts = { ...EMPTY_COUNTS, experienceCount: 2, skillCount: 3 };
    const passport = todayPassport({ profile: filledProfile, counts });
    for (const recommendationCount of [0, 4]) {
      const strength = calculatePassportStrength({
        identityVerified: false,
        employmentVerified: false,
        skillCount: counts.skillCount,
        publicCredentialCount: counts.credentialCount,
        projectCount: counts.projectCount,
        recommendationCount,
        hasName: true,
        hasPhoto: true,
        hasHeadline: true,
        hasLocation: false,
        experienceCount: counts.experienceCount,
        educationCount: counts.educationCount,
      });
      assert.equal(passport.completeness, strength.completeness);
    }
    assert.equal(passport.scored, 7);
    assert.equal(passport.filled, 4);
    assert.equal(passport.completeness, Math.round((4 / 7) * 100));
  });

  it("reaches 100 with nothing left but optional training", () => {
    const passport = todayPassport({
      profile: { ...filledProfile, city: "Pune" },
      counts: { skillCount: 1, projectCount: 1, experienceCount: 1, credentialCount: 1, educationCount: 0 },
    });
    assert.equal(passport.completeness, 100);
    assert.equal(passport.filled, passport.scored);
    assert.deepEqual(
      passport.next.map((action) => action.id),
      ["education"],
    );
  });
});

describe("waiting for you", () => {
  it("leaves out every group that has nothing", () => {
    assert.deepEqual(buildWaitingRows(waiting()), []);
    assert.deepEqual(
      buildWaitingRows(
        waiting({ unread: { conversations: 0, messages: 0, people: [], conversationId: null }, checks: [] }),
      ),
      [],
    );
  });

  it("orders people waiting on an answer before updates and checks in review", () => {
    const rows = buildWaitingRows(
      waiting({
        checks: [{ id: "c1", kind: "identity", status: "pending", createdAt: "2026-12-12T08:00:00.000Z" }],
        notices: [notice({ id: "n1" })],
        connectionRequests: [{ id: "p1", name: "Ravi Kumar" }],
        recommendationRequests: [{ id: "p2", name: "Priya N" }],
        unread: { conversations: 1, messages: 2, people: [{ id: "p3", name: "Sunita" }], conversationId: "conv-1" },
        mentions: [{ projectId: "pr1", projectName: "Skyline Towers", organisationName: "L&T Interiors" }],
        invites: [{ organisationId: "o1", name: "Acme Interiors" }],
      }),
    );
    assert.deepEqual(
      rows.map((row) => row.kind),
      ["connections", "messages", "recommendations", "mentions", "invites", "applications", "checks"],
    );
    assert.deepEqual(
      rows.map((row) => row.href),
      [
        "/network?tab=pending",
        "/messages?c=conv-1",
        "/passport?section=references",
        "/passport?section=projects",
        "/network?tab=invites",
        "/applications",
        "/passport?section=identity",
      ],
    );
  });

  it("names the first two people and counts the rest", () => {
    const [row] = buildWaitingRows(
      waiting({
        connectionRequests: [
          { id: "p1", name: "Ravi Kumar" },
          { id: "p2", name: "Anil Sharma" },
          { id: "p3", name: "Priya N" },
        ],
      }),
    );
    assert.equal(row?.title, "3 connection requests");
    assert.deepEqual(
      row?.items.map((item) => item.label),
      ["Ravi Kumar", "Anil Sharma"],
    );
    assert.equal(row?.more, 1);
  });

  it("never puts a blocked person in front of the member", () => {
    const rows = buildWaitingRows(
      waiting({
        connectionRequests: [{ id: "blocked", name: "Blocked Person" }],
        recommendationRequests: [
          { id: "blocked", name: "Blocked Person" },
          { id: "p2", name: "Priya N" },
        ],
        blockedIds: ["blocked"],
      }),
    );
    assert.deepEqual(
      rows.map((row) => [row.kind, row.title]),
      [["recommendations", "1 recommendation request"]],
    );
  });

  it("opens the inbox when several conversations are unread, and says how many messages when no sender is known", () => {
    const [row] = buildWaitingRows(
      waiting({ unread: { conversations: 2, messages: 5, people: [], conversationId: null } }),
    );
    assert.equal(row?.title, "2 unread conversations");
    assert.equal(row?.href, "/messages");
    assert.deepEqual(row?.items, [{ id: null, label: "5 unread messages" }]);
  });

  it("shows a capped count as a floor, never as an exact number", () => {
    const many = Array.from({ length: WAITING_CAPS.recommendationRequests }, (_, index) => ({
      id: `p${index}`,
      name: `Person ${index}`,
    }));
    const [row] = buildWaitingRows(waiting({ recommendationRequests: many }));
    assert.equal(row?.title, `${WAITING_CAPS.recommendationRequests}+ recommendation requests`);
    assert.equal(countLabel(3, 20), "3");
    assert.equal(countLabel(20, 20), "20+");
    assert.equal(countLabel(7), "7");
  });

  it("marks only the notifications a row answers", () => {
    const rows = buildWaitingRows(
      waiting({
        notices: [
          notice({ id: "a1", title: "New job application", body: "Site engineer", href: "/jobs/j1/applications" }),
          notice({ id: "a2", title: "New gig application", body: "Tile fixer", href: "/gigs/g1/applications" }),
          notice({ id: "a3", title: "New job application", body: "Site engineer", href: "/jobs/j1/applications" }),
          notice({ id: "u1" }),
          notice({ id: "v1", kind: "verification", title: "Identity check approved", body: "Long text", href: "/passport" }),
        ],
      }),
    );
    const applicants = rows.find((row) => row.kind === "applicants");
    assert.equal(applicants?.title, "3 new applicants");
    assert.equal(applicants?.href, "/jobs/j1/applications");
    assert.deepEqual(applicants?.markRead, ["a1", "a3"]);
    assert.deepEqual(
      applicants?.items.map((item) => item.label),
      ["Site engineer", "Tile fixer"],
    );
    const updates = rows.find((row) => row.kind === "applications");
    assert.deepEqual(updates?.markRead, ["u1"]);
    assert.deepEqual(
      updates?.items.map((item) => item.label),
      ["Site engineer is now Shortlisted"],
    );
    const results = rows.find((row) => row.kind === "check-results");
    assert.equal(results?.title, "1 check result");
    assert.deepEqual(results?.items, [{ id: null, label: "Identity check approved" }]);
    assert.deepEqual(results?.markRead, ["v1"]);
  });

  it("leaves other notifications to the notifications page", () => {
    const sorted = sortTodayNotices([
      notice({ id: "x1", kind: "comment", href: "/applications" }),
      notice({ id: "x2", kind: "application", href: "/jobs/j1" }),
      notice({ id: "x3", kind: "application", href: "/jobs/j1/applications/extra" }),
    ]);
    assert.deepEqual(sorted, { applicationUpdates: [], applicants: [], checkResults: [] });
  });

  it("describes one check in review by its kind and the day it was asked", () => {
    const [row] = buildWaitingRows(
      waiting({
        checks: [
          { id: "c1", kind: "identity", status: "pending", createdAt: "2026-12-12T20:00:00.000Z" },
          { id: "c2", kind: "employment", status: "approved", createdAt: "2026-12-01T08:00:00.000Z" },
        ],
      }),
    );
    assert.equal(row?.title, "Identity check in review");
    // 20:00 UTC on the 12th is already the 13th in India.
    assert.deepEqual(row?.items, [{ id: null, label: "Asked 13 Dec" }]);
  });

  it("counts several checks in review", () => {
    const [row] = buildWaitingRows(
      waiting({
        checks: [
          { id: "c1", kind: "identity", status: "pending", createdAt: "2026-12-12T08:00:00.000Z" },
          { id: "c2", kind: "mystery", status: "pending", createdAt: "not a date" },
        ],
      }),
    );
    assert.equal(row?.title, "2 checks in review");
    assert.deepEqual(
      row?.items.map((item) => item.label),
      ["Identity check, asked 12 Dec", "Check"],
    );
  });

  it("reads no date from a broken value", () => {
    assert.equal(shortDay("nope"), null);
  });
});
