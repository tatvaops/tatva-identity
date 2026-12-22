import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCrewRoster,
  confirmedChipLabel,
  CREW_LIMITS,
  CREW_STATUSES,
  crewAcceptSchema,
  crewConfirmNotification,
  crewInviteFootnote,
  crewInviteMessage,
  crewInviteProgressLabel,
  crewInviteSchema,
  crewInviteState,
  crewInviteStateLabel,
  crewJoinCopy,
  crewJoinNotification,
  crewJoinPromises,
  crewRefusalMessage,
  crewShareLinks,
  currentIstMonth,
  filterCrewMembers,
  isCrewToken,
  isFutureMonth,
  istDateKey,
  istDayMonth,
  istMonthYear,
  istMonthYearLong,
  joinedLabel,
  memberKindLabel,
  monthYearOfDate,
  possessive,
  startMonthDate,
  startYearChoices,
  type CrewAction,
  type CrewMemberRow,
  type CrewRoleRow,
} from "@/lib/domain/crew-invites";

const ORG = "11111111-1111-4111-8111-111111111111";
const TOKEN = "Ab3_-Zx9Ab3_-Zx9Ab3_-Zx9Ab3_-Zx9";

describe("isCrewToken", () => {
  it("accepts exactly 32 base64url characters", () => {
    assert.equal(TOKEN.length, 32);
    assert.equal(isCrewToken(TOKEN), true);
    assert.equal(isCrewToken("A".repeat(32)), true);
  });

  it("rejects padding, standard base64, wrong lengths and whitespace", () => {
    for (const value of [
      `${"A".repeat(31)}=`,
      `${"A".repeat(31)}/`,
      `${"A".repeat(31)}+`,
      "A".repeat(31),
      "A".repeat(33),
      ` ${"A".repeat(32)}`,
      `${"A".repeat(16)} ${"A".repeat(15)}`,
      "",
      null,
      undefined,
      42,
    ]) {
      assert.equal(isCrewToken(value), false, String(value));
    }
  });
});

describe("crewInviteSchema", () => {
  const base = { organisationId: ORG, roleTitle: "Electrician", memberKind: "employee" } as const;

  it("makes a one-person invite single use for 14 days, whatever was sent", () => {
    const parsed = crewInviteSchema.parse({ ...base, mode: "person", maxUses: 50, validDays: 30, label: "  Ramesh  " });
    assert.equal(parsed.maxUses, 1);
    assert.equal(parsed.validDays, 14);
    assert.equal(parsed.label, "Ramesh");
  });

  it("allows only 5, 10, 25 or 50 joins and 1, 7, 14 or 30 days for a crew link", () => {
    for (const maxUses of [5, 10, 25, 50]) {
      for (const validDays of [1, 7, 14, 30]) {
        const parsed = crewInviteSchema.parse({ ...base, mode: "crew", maxUses, validDays });
        assert.equal(parsed.maxUses, maxUses);
        assert.equal(parsed.validDays, validDays);
      }
    }
    for (const maxUses of [0, 1, 2, 26, 51, undefined]) {
      assert.equal(crewInviteSchema.safeParse({ ...base, mode: "crew", maxUses, validDays: 7 }).success, false, String(maxUses));
    }
    for (const validDays of [0, 2, 15, 31, undefined]) {
      assert.equal(crewInviteSchema.safeParse({ ...base, mode: "crew", maxUses: 5, validDays }).success, false, String(validDays));
    }
  });

  it("trims the role and keeps it between 2 and 80 characters", () => {
    assert.equal(crewInviteSchema.parse({ ...base, mode: "person", roleTitle: "  Tile helper " }).roleTitle, "Tile helper");
    assert.equal(crewInviteSchema.safeParse({ ...base, mode: "person", roleTitle: " A " }).success, false);
    assert.equal(crewInviteSchema.safeParse({ ...base, mode: "person", roleTitle: "x".repeat(81) }).success, false);
    assert.equal(crewInviteSchema.safeParse({ ...base, mode: "person", roleTitle: "x".repeat(80) }).success, true);
  });

  it("keeps the label to 80 characters and drops a blank one", () => {
    assert.equal(crewInviteSchema.safeParse({ ...base, mode: "person", label: "l".repeat(81) }).success, false);
    assert.equal(crewInviteSchema.parse({ ...base, mode: "person", label: "   " }).label, null);
    assert.equal(crewInviteSchema.parse({ ...base, mode: "person" }).label, null);
  });

  it("accepts only the three member kinds", () => {
    for (const memberKind of ["employee", "contract_professional", "associated_skilled_worker"]) {
      assert.equal(crewInviteSchema.safeParse({ ...base, mode: "person", memberKind }).success, true, memberKind);
    }
    for (const memberKind of ["leadership", "owner", ""]) {
      assert.equal(crewInviteSchema.safeParse({ ...base, mode: "person", memberKind }).success, false, memberKind);
    }
  });

  it("needs an organisation id", () => {
    assert.equal(crewInviteSchema.safeParse({ ...base, organisationId: "not-a-uuid", mode: "person" }).success, false);
  });
});

describe("crewAcceptSchema", () => {
  const base = { token: TOKEN, showOnPage: true, makeCurrent: false };

  it("takes an optional YYYY-MM start month", () => {
    assert.equal(crewAcceptSchema.parse(base).startMonth, null);
    assert.equal(crewAcceptSchema.parse({ ...base, startMonth: "" }).startMonth, null);
    assert.equal(crewAcceptSchema.parse({ ...base, startMonth: "2024-03" }).startMonth, "2024-03");
    for (const startMonth of ["2024-3", "2024-13", "2024-00", "March 2024", "2024-03-01", "1900-01"]) {
      assert.equal(crewAcceptSchema.safeParse({ ...base, startMonth }).success, false, startMonth);
    }
  });

  it("refuses a start month in the future", () => {
    assert.equal(crewAcceptSchema.safeParse({ ...base, startMonth: "2999-01" }).success, false);
    assert.equal(crewAcceptSchema.safeParse({ ...base, startMonth: currentIstMonth() }).success, true);
  });

  it("refuses a malformed token", () => {
    assert.equal(crewAcceptSchema.safeParse({ ...base, token: "short" }).success, false);
  });

  it("compares months in India", () => {
    // 31 Dec 2026, 20:00 UTC is already 1 Jan 2027 in India.
    const now = Date.parse("2026-12-31T20:00:00Z");
    assert.equal(currentIstMonth(now), "2027-01");
    assert.equal(isFutureMonth("2027-01", now), false);
    assert.equal(isFutureMonth("2027-02", now), true);
    assert.equal(isFutureMonth("bad", now), false);
    assert.equal(startMonthDate("2024-03"), "2024-03-01");
    assert.equal(startMonthDate(null), null);
    assert.equal(startMonthDate("2024-3"), null);
  });

  it("offers start years from this year back to 1960", () => {
    const years = startYearChoices(Date.parse("2026-06-01T00:00:00Z"));
    assert.equal(years[0], 2026);
    assert.equal(years.at(-1), 1960);
  });
});

describe("crewInviteState", () => {
  const now = Date.parse("2026-12-22T10:00:00Z");
  const invite = { revokedAt: null, useCount: 0, maxUses: 5, expiresAt: "2026-12-29T10:00:00Z" };

  it("reads open, full, expired and turned off in the database's order", () => {
    assert.equal(crewInviteState(invite, now), "open");
    assert.equal(crewInviteState({ ...invite, useCount: 5 }, now), "full");
    assert.equal(crewInviteState({ ...invite, expiresAt: "2026-12-21T10:00:00Z" }, now), "expired");
    assert.equal(crewInviteState({ ...invite, revokedAt: "2026-12-22T09:00:00Z", useCount: 5 }, now), "revoked");
    assert.equal(crewInviteState({ ...invite, useCount: 5, expiresAt: "2026-12-21T10:00:00Z" }, now), "full");
  });

  it("treats expiry exactly now as expired", () => {
    assert.equal(crewInviteState({ ...invite, expiresAt: "2026-12-22T10:00:00Z" }, now), "expired");
    assert.equal(crewInviteState({ ...invite, expiresAt: "2026-12-22T10:00:01Z" }, now), "open");
  });

  it("labels each state and the progress from real counts", () => {
    assert.equal(crewInviteStateLabel("open", { maxUses: 5, expiresAt: "2026-12-29T10:00:00Z" }), "Expires 29 Dec");
    assert.equal(crewInviteStateLabel("expired", invite), "Expired");
    assert.equal(crewInviteStateLabel("full", invite), "Full");
    assert.equal(crewInviteStateLabel("full", { ...invite, maxUses: 1 }), "Used");
    assert.equal(crewInviteStateLabel("revoked", invite), "Turned off");
    assert.equal(crewInviteProgressLabel(3, 25), "3 of 25 joined");
    assert.equal(crewInviteProgressLabel(0, 1), "Not used yet");
    assert.equal(crewInviteProgressLabel(1, 1), "Joined");
  });
});

describe("crewInviteMessage", () => {
  const input = {
    organisationName: "Sharma Constructions",
    roleTitle: "Electrician",
    url: `https://identiti.example/join/${TOKEN}`,
    expiresAt: "2027-01-05T06:00:00Z",
  };

  it("names the organisation, the role, the link and how long it works", () => {
    const message = crewInviteMessage(input);
    assert.match(message, /Sharma Constructions/);
    assert.match(message, /as Electrician/);
    assert.ok(message.includes(input.url));
    assert.match(message, /valid till 5 Jan/);
    assert.ok(!message.startsWith("Hi"));
  });

  it("greets the person when a name is given", () => {
    assert.ok(crewInviteMessage({ ...input, name: " Ramesh " }).startsWith("Hi Ramesh, Sharma Constructions"));
  });

  it("never prints undefined or null", () => {
    for (const message of [
      crewInviteMessage({ ...input, name: undefined }),
      crewInviteMessage({ ...input, name: null }),
      crewInviteMessage({ ...input, expiresAt: null }),
      crewInviteMessage({ ...input, expiresAt: "not a date" }),
    ]) {
      assert.ok(!/undefined|null|NaN/.test(message), message);
    }
  });

  it("writes the footnote for one person and for a crew", () => {
    assert.match(crewInviteFootnote({ maxUses: 1, expiresAt: input.expiresAt }), /works once until 5 Jan/);
    assert.match(crewInviteFootnote({ maxUses: 25, expiresAt: input.expiresAt }), /for up to 25 people until 5 Jan/);
  });
});

describe("crewShareLinks", () => {
  it("shares to a group, or chats with a valid Indian mobile", () => {
    const links = crewShareLinks("Join us", "98765 43210");
    assert.equal(links.group, "https://wa.me/?text=Join%20us");
    assert.equal(links.direct, "https://wa.me/919876543210?text=Join%20us");
    assert.equal(crewShareLinks("Join us", "+91 98765 43210").direct, "https://wa.me/919876543210?text=Join%20us");
  });

  it("gives no direct chat for a landline or no number", () => {
    assert.equal(crewShareLinks("Join us", "022 2345 6789").direct, null);
    assert.equal(crewShareLinks("Join us").direct, null);
    assert.equal(crewShareLinks("Join us", "").direct, null);
  });
});

describe("dates in India", () => {
  it("prints the calendar day and month in India whatever the server's time zone", () => {
    // 22 Dec 2026, 20:00 UTC is 23 Dec 01:30 in India.
    const late = "2026-12-22T20:00:00Z";
    assert.equal(istDateKey(late), "2026-12-23");
    assert.equal(istDayMonth(late), "23 Dec");
    assert.equal(istMonthYear("2026-12-31T19:00:00Z"), "Jan 2027");
    assert.equal(istMonthYearLong("2026-12-01T00:00:00Z"), "December 2026");
    assert.equal(istDayMonth(null), null);
    assert.equal(istDayMonth("nonsense"), null);
  });

  it("prints a role's start month without a time zone", () => {
    assert.equal(monthYearOfDate("2024-03-01"), "Mar 2024");
    assert.equal(monthYearOfDate("2024-09-30"), "Sep 2024");
    assert.equal(monthYearOfDate(null), null);
    assert.equal(monthYearOfDate("2024-13-01"), null);
  });

  it("says when someone joined", () => {
    const now = Date.parse("2026-12-22T10:00:00Z");
    assert.equal(joinedLabel("2026-12-22T01:00:00Z", now), "Joined today");
    assert.equal(joinedLabel("2026-12-21T08:00:00Z", now), "Joined yesterday");
    assert.equal(joinedLabel("2026-12-05T08:00:00Z", now), "Joined 5 Dec");
    assert.equal(joinedLabel("2025-12-05T08:00:00Z", now), "Joined 5 Dec 2025");
    assert.equal(joinedLabel(null, now), null);
  });

  it("labels a confirmation with its month", () => {
    assert.equal(confirmedChipLabel("2026-12-22T10:00:00Z"), "Employer confirmed · Dec 2026");
    assert.equal(confirmedChipLabel(null), "Employer confirmed");
  });
});

describe("buildCrewRoster", () => {
  const viewer = "viewer";
  const member = (id: string, overrides: Partial<CrewMemberRow> = {}): CrewMemberRow => ({
    membershipId: `m-${id}`,
    profileId: id,
    fullName: id.toUpperCase(),
    handle: id,
    avatarPath: null,
    orgRole: "member",
    inviteStatus: "active",
    memberKind: "employee",
    roleTitle: null,
    visibility: "public",
    createdAt: "2026-12-01T00:00:00Z",
    ...overrides,
  });
  const role = (profileId: string, overrides: Partial<CrewRoleRow> = {}): CrewRoleRow => ({
    membershipId: `m-${profileId}`,
    profileId,
    experienceId: `e-${profileId}-${overrides.title ?? "role"}`,
    title: "Tile helper",
    startDate: "2024-01-01",
    endDate: null,
    confirmed: false,
    confirmedAt: null,
    ...overrides,
  });

  const roster = buildCrewRoster({
    viewerId: viewer,
    members: [
      member(viewer, { orgRole: "owner", createdAt: "2026-01-01T00:00:00Z" }),
      member("older", { createdAt: "2026-12-10T00:00:00Z" }),
      member("newer", { createdAt: "2026-12-20T00:00:00Z" }),
      member("confirmed", { createdAt: "2026-12-21T00:00:00Z" }),
      member("norole", { createdAt: "2026-12-21T00:00:00Z" }),
      member("ended", { createdAt: "2026-12-21T00:00:00Z" }),
      member("recruiter", { orgRole: "recruiter", createdAt: "2026-12-15T00:00:00Z" }),
      member("invited", { inviteStatus: "invited", createdAt: "2026-12-22T00:00:00Z" }),
    ],
    roles: [
      role(viewer),
      role("older"),
      role("newer"),
      role("confirmed", { confirmed: true, confirmedAt: "2026-12-21T10:00:00Z" }),
      role("ended", { endDate: "2026-06-30" }),
      role("recruiter", { title: "Site recruiter" }),
      role("invited"),
    ],
  });

  it("waits only on other active members with an open, unconfirmed role, newest join first", () => {
    assert.deepEqual(
      roster.waiting.map((entry) => entry.profileId),
      ["newer", "recruiter", "older"],
    );
  });

  it("counts from the rows", () => {
    assert.deepEqual(roster.counts, { members: 7, waiting: 3, confirmed: 1, notConfirmed: 6, staff: 2, pending: 1 });
    assert.deepEqual(
      roster.pending.map((entry) => entry.profileId),
      ["invited"],
    );
  });

  it("lists staff first, then by name, and marks the viewer", () => {
    assert.deepEqual(
      roster.members.map((entry) => entry.profileId),
      [viewer, "recruiter", "confirmed", "ended", "newer", "norole", "older"],
    );
    assert.equal(roster.members[0].isViewer, true);
    assert.equal(roster.members.filter((entry) => entry.isViewer).length, 1);
  });

  it("reads each member's role state", () => {
    const state = Object.fromEntries(roster.members.map((entry) => [entry.profileId, entry.roleState]));
    assert.equal(state.confirmed, "confirmed");
    assert.equal(state.norole, "none");
    assert.equal(state.ended, "ended");
    assert.equal(state.older, "self_declared");
  });

  it("prefers an open unconfirmed role when someone has several", () => {
    const several = buildCrewRoster({
      viewerId: viewer,
      members: [member("both")],
      roles: [
        role("both", { title: "Helper", confirmed: true, confirmedAt: "2026-11-01T00:00:00Z" }),
        role("both", { title: "Supervisor" }),
      ],
    });
    assert.equal(several.waiting[0]?.role?.title, "Supervisor");
  });

  it("filters by the chips", () => {
    assert.equal(filterCrewMembers(roster.members, "all").length, 7);
    assert.deepEqual(
      filterCrewMembers(roster.members, "confirmed").map((entry) => entry.profileId),
      ["confirmed"],
    );
    assert.equal(filterCrewMembers(roster.members, "not_confirmed").length, 6);
    assert.deepEqual(
      filterCrewMembers(roster.members, "staff").map((entry) => entry.profileId),
      [viewer, "recruiter"],
    );
  });

  it("is empty for an empty team", () => {
    const empty = buildCrewRoster({ viewerId: null, members: [], roles: [] });
    assert.deepEqual(empty.counts, { members: 0, waiting: 0, confirmed: 0, notConfirmed: 0, staff: 0, pending: 0 });
  });
});

describe("crew copy", () => {
  it("has words for every refusal of every action", () => {
    const success: Record<CrewAction, string[]> = {
      invite: ["ok"],
      revoke: ["revoked", "unchanged"],
      join: ["joined"],
      confirm: ["confirmed", "withdrawn", "unchanged"],
    };
    for (const [action, statuses] of Object.entries(CREW_STATUSES)) {
      for (const status of statuses.filter((value) => !success[action as CrewAction].includes(value))) {
        const message = crewRefusalMessage(status, action as CrewAction, "Sharma Constructions");
        assert.ok(message.length > 10, `${action}/${status}`);
        assert.notEqual(message, crewRefusalMessage("something-else", action as CrewAction), `${action}/${status} has its own copy`);
      }
    }
  });

  it("never names the organisation for an invalid or unavailable link", () => {
    for (const status of ["invalid", "unavailable"]) {
      assert.ok(!crewRefusalMessage(status, "join", "Sharma Constructions").includes("Sharma"));
      const copy = crewJoinCopy(status, { organisationName: "Sharma Constructions", canConfirm: true });
      assert.ok(!`${copy.title} ${copy.body}`.includes("Sharma"), status);
    }
  });

  it("names the organisation for an expired, turned off or used link", () => {
    for (const status of ["expired", "revoked", "used_up"]) {
      const copy = crewJoinCopy(status, { organisationName: "Sharma Constructions" });
      assert.match(copy.body, /Sharma Constructions/, status);
    }
  });

  it("says different things for verified and unverified businesses", () => {
    const verified = crewJoinCopy("joined", { organisationName: "Sharma Constructions", canConfirm: true });
    const unverified = crewJoinCopy("joined", { organisationName: "Sharma Constructions", canConfirm: false });
    assert.notEqual(verified.body, unverified.body);
    assert.match(unverified.body, /verified the business/);
    assert.equal(verified.title, "You're on Sharma Constructions' team");
    const promises = crewJoinPromises({ organisationName: "Sharma Constructions", roleTitle: "Electrician", canConfirm: false });
    assert.equal(promises.length, 4);
    assert.match(promises[1], /"Electrician at Sharma Constructions" is added to your passport as self declared/);
    assert.match(promises[2], /once the Tatva team has verified the business/);
    assert.notEqual(
      crewJoinNotification({ memberName: "Ramesh Kumar", organisationName: "Sharma Constructions", canConfirm: true }).body,
      crewJoinNotification({ memberName: "Ramesh Kumar", organisationName: "Sharma Constructions", canConfirm: false }).body,
    );
  });

  it("writes the join and confirmation notifications", () => {
    assert.equal(
      crewJoinNotification({ memberName: "Ramesh Kumar", organisationName: "Sharma Constructions", canConfirm: true }).title,
      "Ramesh Kumar joined Sharma Constructions",
    );
    assert.equal(
      crewConfirmNotification({ organisationName: "Sharma Constructions", roleTitle: "Electrician", confirmed: true }).title,
      "Sharma Constructions confirmed your role",
    );
    assert.equal(
      crewConfirmNotification({ organisationName: "Sharma Constructions", roleTitle: "Electrician", confirmed: false }).title,
      "Sharma Constructions withdrew its confirmation",
    );
  });

  it("writes possessives", () => {
    assert.equal(possessive("Sharma Constructions"), "Sharma Constructions'");
    assert.equal(possessive("Ravi"), "Ravi's");
  });

  it("labels member kinds", () => {
    assert.equal(memberKindLabel("employee"), "Employee");
    assert.equal(memberKindLabel("contract_professional"), "Contract professional");
    assert.equal(memberKindLabel("associated_skilled_worker"), "Skilled worker on our sites");
    assert.equal(memberKindLabel(null), "Team member");
  });

  it("keeps the limits the plan promises", () => {
    assert.deepEqual(
      [CREW_LIMITS.invite.max, CREW_LIMITS.join.max, CREW_LIMITS.confirm.max, CREW_LIMITS.preview.max],
      [20, 10, 60, 60],
    );
  });
});
