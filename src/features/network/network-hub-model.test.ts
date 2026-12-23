import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DISMISSED_LIMIT,
  addDismissed,
  colleagueInviteText,
  countOrNull,
  legacyDefaultTab,
  navOptionLabel,
  networkHref,
  networkNav,
  orderWorkedWith,
  parseDismissed,
  parseNetworkSection,
  publicCity,
  reasonLine,
  removeDismissed,
  sentRequestsLine,
  suggestionReasons,
  whatsappShareHref,
  withoutWorkedWith,
  workedWithReason,
  type SuggestionPerson,
} from "./network-hub-model";

const person = (overrides: Partial<SuggestionPerson> = {}): SuggestionPerson => ({
  city: null,
  locationVisibleTo: "public",
  currentOrganisationId: null,
  experienceVisibleTo: "public",
  industriesServed: [],
  ...overrides,
});

const ok = (n: number) => ({ data: Array.from({ length: n }, (_, i) => i), meta: { error: null } });
const failed = { data: [], meta: { error: "Couldn't load" } };

describe("network sections", () => {
  it("reads known tabs and friendly aliases", () => {
    assert.equal(parseNetworkSection("pending"), "pending");
    assert.equal(parseNetworkSection(" Connections "), "connections");
    assert.equal(parseNetworkSection("requests"), "pending");
    assert.equal(parseNetworkSection("suggestions"), "discover");
    assert.equal(parseNetworkSection(["followers", "following"]), "followers");
  });

  it("treats anything else as the overview", () => {
    assert.equal(parseNetworkSection(undefined), "overview");
    assert.equal(parseNetworkSection(""), "overview");
    assert.equal(parseNetworkSection("constructor"), "overview");
    assert.equal(parseNetworkSection("<script>"), "overview");
  });

  it("links the overview without a tab", () => {
    assert.equal(networkHref("overview"), "/network");
    assert.equal(networkHref("sent"), "/network?tab=sent");
  });
});

describe("older tabbed page", () => {
  it("opens on Requests while requests are waiting", () => {
    assert.equal(legacyDefaultTab(undefined, 2), "pending");
    assert.equal(legacyDefaultTab("", 1), "pending");
  });

  it("opens on Connections when nothing is waiting or the count is unknown", () => {
    assert.equal(legacyDefaultTab(undefined, 0), "connections");
    assert.equal(legacyDefaultTab(undefined, null), "connections");
  });

  it("keeps the tab a link asks for, including the ones the old page ignored", () => {
    assert.equal(legacyDefaultTab("connections", 3), "connections");
    assert.equal(legacyDefaultTab("followers", 3), "followers");
    assert.equal(legacyDefaultTab("colleagues", 0), "colleagues");
    assert.equal(legacyDefaultTab("discover", 0), "discover");
  });

  it("falls back for sections the old page does not have", () => {
    assert.equal(legacyDefaultTab("sent", 2), "pending");
    assert.equal(legacyDefaultTab("overview", 0), "connections");
  });
});

describe("counts", () => {
  it("counts rows only when the read succeeded", () => {
    assert.equal(countOrNull(ok(3)), 3);
    assert.equal(countOrNull(ok(0)), 0);
    assert.equal(countOrNull(failed), null);
    assert.equal(countOrNull(null), null);
  });

  it("labels select options without a number when the count is unknown", () => {
    assert.equal(navOptionLabel({ label: "Requests", count: 2 }), "Requests (2)");
    assert.equal(navOptionLabel({ label: "Followers", count: 0 }), "Followers (0)");
    assert.equal(navOptionLabel({ label: "Followers", count: null }), "Followers");
    assert.equal(navOptionLabel({ label: "Connections", count: 1200 }), "Connections (1,200)");
  });
});

describe("network navigation", () => {
  const sections = (groups: ReturnType<typeof networkNav>) => groups.flatMap((group) => group.items.map((item) => item.section));

  it("lists invitations and sent requests only while there are some", () => {
    const quiet = networkNav({ current: "overview", counts: { pending: 0, invites: 0, sent: 0 }, hasOrganisation: false });
    assert.deepEqual(sections(quiet), ["overview", "pending", "connections", "followers", "following", "worked", "discover"]);
    const busy = networkNav({ current: "overview", counts: { pending: 1, invites: 2, sent: 1 }, hasOrganisation: true });
    assert.deepEqual(sections(busy), ["overview", "pending", "invites", "sent", "connections", "followers", "following", "worked", "colleagues", "discover"]);
  });

  it("always lists the open section", () => {
    const groups = networkNav({ current: "invites", counts: { invites: 0 }, hasOrganisation: false });
    assert.ok(sections(groups).includes("invites"));
    const colleagues = networkNav({ current: "colleagues", counts: {}, hasOrganisation: false });
    assert.ok(sections(colleagues).includes("colleagues"));
  });

  it("hides a failed count instead of showing zero, and flags waiting requests", () => {
    const groups = networkNav({ current: "connections", counts: { pending: 2, followers: null, connections: 4 }, hasOrganisation: false });
    const items = groups.flatMap((group) => group.items);
    const byKey = new Map(items.map((item) => [item.section, item]));
    assert.equal(byKey.get("followers")?.count, null);
    assert.equal(byKey.get("connections")?.count, 4);
    assert.equal(byKey.get("connections")?.current, true);
    assert.equal(byKey.get("pending")?.attention, true);
    assert.equal(byKey.get("connections")?.attention, false);
    assert.equal(byKey.get("discover")?.count, null);
  });

  it("ignores counts that are not real numbers", () => {
    const groups = networkNav({ current: "overview", counts: { connections: Number.NaN, followers: -1 }, hasOrganisation: false });
    const items = new Map(groups.flatMap((group) => group.items).map((item) => [item.section, item]));
    assert.equal(items.get("connections")?.count, null);
    assert.equal(items.get("followers")?.count, null);
  });
});

describe("reason lines", () => {
  it("names the shared project", () => {
    assert.equal(workedWithReason(["Courtyard Villa"]), "Both on Courtyard Villa");
    assert.equal(workedWithReason(["Courtyard Villa", " courtyard villa "]), "Both on Courtyard Villa");
    assert.equal(workedWithReason(["Courtyard Villa", "Baner Office"]), "Both on Courtyard Villa and 1 more project");
    assert.equal(workedWithReason(["A", "B", "C"]), "Both on A and 2 more projects");
  });

  it("says nothing without a project name", () => {
    assert.equal(workedWithReason([]), null);
    assert.equal(workedWithReason([null, "  "]), null);
  });

  it("uses the city only when the other person shows it publicly", () => {
    assert.equal(publicCity({ city: " Pune ", locationVisibleTo: "public" }), "Pune");
    assert.equal(publicCity({ city: "Pune", locationVisibleTo: "connections" }), null);
    assert.equal(publicCity({ city: "Pune", locationVisibleTo: "private" }), null);
    const viewer = person({ city: "pune" });
    assert.deepEqual(suggestionReasons(viewer, person({ city: "Pune" }), { sharedSkills: [] }), ["Also in Pune"]);
    assert.deepEqual(suggestionReasons(viewer, person({ city: "Pune", locationVisibleTo: "connections" }), { sharedSkills: [] }), []);
  });

  it("names shared skills honestly", () => {
    const viewer = person();
    assert.deepEqual(suggestionReasons(viewer, person(), { sharedSkills: ["Tiling"] }), ["You both list Tiling"]);
    assert.deepEqual(suggestionReasons(viewer, person(), { sharedSkills: ["Tiling", "Grouting"] }), ["You both list Tiling and Grouting"]);
    assert.deepEqual(
      suggestionReasons(viewer, person(), { sharedSkills: ["Structural steel detailing", "Building information modelling"] }),
      ["2 shared skills"],
    );
    assert.deepEqual(suggestionReasons(viewer, person(), { sharedSkills: ["A", "B", "C"] }), ["3 shared skills"]);
    assert.deepEqual(suggestionReasons(viewer, person(), { sharedSkills: ["Tiling", "tiling", null] }), ["You both list Tiling"]);
  });

  it("mentions the organisation only when the other person shows their work history publicly", () => {
    const viewer = person({ currentOrganisationId: "org-1" });
    assert.deepEqual(
      suggestionReasons(viewer, person({ currentOrganisationId: "org-1" }), { sharedSkills: [], organisationName: "Local Test Interiors" }),
      ["Also at Local Test Interiors"],
    );
    assert.deepEqual(suggestionReasons(viewer, person({ currentOrganisationId: "org-1" }), { sharedSkills: [] }), ["Same organisation"]);
    assert.deepEqual(
      suggestionReasons(viewer, person({ currentOrganisationId: "org-1", experienceVisibleTo: "connections" }), { sharedSkills: [] }),
      [],
    );
    assert.deepEqual(suggestionReasons(person(), person(), { sharedSkills: [] }), []);
  });

  it("mentions a shared industry in sentence case and keeps acronyms", () => {
    const viewer = person({ industriesServed: ["Hospitality", "MEP services"] });
    assert.deepEqual(suggestionReasons(viewer, person({ industriesServed: ["hospitality"] }), { sharedSkills: [] }), [
      "Also works in hospitality",
    ]);
    assert.deepEqual(suggestionReasons(viewer, person({ industriesServed: ["MEP services"] }), { sharedSkills: [] }), [
      "Also works in MEP services",
    ]);
  });

  it("keeps the two strongest reasons", () => {
    const viewer = person({ city: "Pune", currentOrganisationId: "org-1", industriesServed: ["Retail"] });
    const candidate = person({ city: "Pune", currentOrganisationId: "org-1", industriesServed: ["Retail"] });
    const reasons = suggestionReasons(viewer, candidate, { sharedSkills: ["Tiling"], organisationName: "Acme" });
    assert.deepEqual(reasons, ["Also at Acme", "You both list Tiling"]);
    assert.equal(reasonLine(reasons), "Also at Acme · You both list Tiling");
    assert.equal(reasonLine([]), null);
  });
});

describe("worked-with order", () => {
  const row = (id: string, fullName: string, projects: number) => ({ person: { id, fullName }, projects: Array.from({ length: projects }) });

  it("puts people you can still connect with first", () => {
    const rows = [row("a", "Asha", 1), row("b", "Bala", 3), row("c", "Chitra", 1), row("d", "Dev", 2)];
    const ordered = orderWorkedWith(rows, { a: "connected", b: "pending", c: undefined, d: "incoming" });
    assert.deepEqual(
      ordered.map((r) => r.person.id),
      ["c", "d", "b", "a"],
    );
  });

  it("orders by shared projects, then name", () => {
    const rows = [row("1", "Zoya", 1), row("2", "anil", 1), row("3", "Mira", 2)];
    assert.deepEqual(
      orderWorkedWith(rows, {}).map((r) => r.person.id),
      ["3", "2", "1"],
    );
  });

  it("leaves people you have worked with out of the overview suggestions", () => {
    const suggestions = [
      { person: { id: "a" }, reason: null },
      { person: { id: "b" }, reason: "You both list Tiling" },
      { person: { id: "c" }, reason: null },
    ];
    assert.deepEqual(
      withoutWorkedWith(suggestions, [row("b", "Bala", 1), row("z", "Zoya", 2)]).map((item) => item.person.id),
      ["a", "c"],
    );
    assert.deepEqual(withoutWorkedWith(suggestions, []), suggestions);
    assert.deepEqual(withoutWorkedWith([], [row("b", "Bala", 1)]), []);
  });
});

describe("copy", () => {
  it("summarises sent requests", () => {
    assert.equal(sentRequestsLine(1), "1 request you sent is waiting for an answer.");
    assert.equal(sentRequestsLine(3), "3 requests you sent are waiting for an answer.");
    assert.equal(sentRequestsLine(0), null);
    assert.equal(sentRequestsLine(null), null);
  });

  it("builds the WhatsApp invite", () => {
    const text = colleagueInviteText("https://identiti.example/professionals/asha-rao");
    assert.ok(text.endsWith("https://identiti.example/professionals/asha-rao"));
    assert.ok(text.includes("on Tatva IDENTITI."));
    assert.ok(colleagueInviteText("https://x.example/p", "Site Passport").includes("on Site Passport."));
    assert.equal(whatsappShareHref("a b&c"), "https://wa.me/?text=a%20b%26c");
  });
});

describe("dismissed suggestions", () => {
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

  it("reads only well-formed ids", () => {
    assert.deepEqual(parseDismissed(null), []);
    assert.deepEqual(parseDismissed("not json"), []);
    assert.deepEqual(parseDismissed('{"a":1}'), []);
    assert.deepEqual(parseDismissed(JSON.stringify([id(1), 4, "<b>", id(1), id(2)])), [id(1), id(2)]);
  });

  it("adds, de-duplicates and removes", () => {
    const list = addDismissed(addDismissed([], id(1)), id(2));
    assert.deepEqual(addDismissed(list, id(1)), [id(2), id(1)]);
    assert.deepEqual(removeDismissed(list, id(1)), [id(2)]);
    assert.deepEqual(addDismissed(list, "nope nope"), list);
  });

  it("keeps the newest entries when the list is full", () => {
    let list: string[] = [];
    for (let i = 0; i < DISMISSED_LIMIT + 5; i++) list = addDismissed(list, id(i));
    assert.equal(list.length, DISMISSED_LIMIT);
    assert.equal(list[0], id(5));
    assert.equal(list.at(-1), id(DISMISSED_LIMIT + 4));
  });
});
