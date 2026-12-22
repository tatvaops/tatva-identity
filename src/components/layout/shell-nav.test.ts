import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ACTIVITY_LINKS,
  BUILD_PASSPORT_HREF,
  CHROME_TRAITS,
  CREATE_LINKS,
  PERSONAL_CREATE_IDS,
  VISITOR_PRIMARY,
  badgeLabel,
  chromeModeFor,
  chromeModeForPath,
  exploreGroups,
  hasIncomingRequests,
  isOpenChatRoute,
  isOwnProfilePath,
  memberTabFor,
  memberWorkHref,
  normaliseShellPath,
  ownPassportHref,
  primaryLinkFor,
  showsShellNotice,
  signInHref,
  unreadSuffix,
  visitorTabFor,
} from "./shell-nav";

const search = (query: string) => new URLSearchParams(query);
/** A conversation id as /messages?c= carries it. */
const CHAT = "c=7d2f9a64-1c3e-4b8a-9f10-2b6c5d4e3a21";

describe("normaliseShellPath", () => {
  it("drops the query, the fragment and a trailing slash", () => {
    assert.equal(normaliseShellPath("/messages/?c=1"), "/messages");
    assert.equal(normaliseShellPath("/feed#top"), "/feed");
    assert.equal(normaliseShellPath("/jobs///"), "/jobs");
  });

  it("reads anything unusable as the home page", () => {
    assert.equal(normaliseShellPath(""), "/");
    assert.equal(normaliseShellPath(null), "/");
    assert.equal(normaliseShellPath(undefined), "/");
    assert.equal(normaliseShellPath("feed"), "/");
    assert.equal(normaliseShellPath("/"), "/");
  });
});

describe("chromeModeForPath", () => {
  it("puts onboarding in focus", () => {
    assert.equal(chromeModeForPath("/onboarding"), "focus");
    assert.equal(chromeModeForPath("/onboarding/"), "focus");
  });

  it("gives the member's own pages the app chrome", () => {
    for (const path of [
      "/feed",
      "/messages",
      "/notifications",
      "/network",
      "/connections",
      "/followers",
      "/applications",
      "/saved",
      "/insights",
      "/settings",
      "/reports",
      "/graph",
      "/search",
      "/profile",
      "/passport",
      "/passport/documents",
    ]) {
      assert.equal(chromeModeForPath(path), "app", path);
    }
  });

  it("gives editors and staff pages under public records the app chrome", () => {
    for (const path of [
      "/jobs/create",
      "/gigs/create",
      "/companies/new",
      "/journals/new",
      "/projects/new",
      "/forum/new/service_brand/abc",
      "/jobs/42/edit",
      "/gigs/42/applications",
      "/companies/acme/edit",
      "/companies/acme/team",
    ]) {
      assert.equal(chromeModeForPath(path), "app", path);
    }
  });

  it("keeps public directories, profiles and records on the site chrome", () => {
    for (const path of [
      "/",
      "/professionals",
      "/professionals/asha-rao",
      "/gig-workers/ravi",
      "/passport/asha-rao",
      "/companies",
      "/companies/acme",
      "/companies/acme/followers",
      "/service-brands/acme",
      "/product-brands/acme/products/1",
      "/projects",
      "/projects/baner-office",
      "/journals/baner-office",
      "/careers",
      "/jobs",
      "/jobs/42",
      "/gigs/42",
      "/hire/carpenter/pune",
      "/forums",
      "/trust",
      "/skills",
      "/no-such-page",
    ]) {
      assert.equal(chromeModeForPath(path), "site", path);
    }
  });

  it("does not mistake a person called new for an editor", () => {
    assert.equal(chromeModeForPath("/professionals/new"), "site");
    assert.equal(chromeModeForPath("/professionals/new/edit"), "site");
  });
});

describe("chromeModeFor", () => {
  it("makes an open conversation immersive", () => {
    assert.equal(chromeModeFor("/messages", search(CHAT)), "immersive");
    assert.equal(isOpenChatRoute("/messages", search(`${CHAT}&q=asha`)), true);
    // Seeded conversations use uuids of any version.
    assert.equal(isOpenChatRoute("/messages", search("c=00000000-0000-0000-0000-000000000001")), true);
  });

  it("keeps the inbox list in the app chrome", () => {
    assert.equal(chromeModeFor("/messages", search("")), "app");
    assert.equal(chromeModeFor("/messages", search("c=")), "app");
    assert.equal(chromeModeFor("/messages", search("c=%20")), "app");
    assert.equal(chromeModeFor("/messages", search("person=8b1c")), "app");
    assert.equal(chromeModeFor("/messages", null), "app");
    // Not a conversation id: the inbox shows its list, so the chrome stays.
    assert.equal(chromeModeFor("/messages", search("c=8b1c")), "app");
  });

  it("only treats the inbox as a chat", () => {
    assert.equal(chromeModeFor("/feed", search(CHAT)), "app");
    assert.equal(chromeModeFor("/messages/archive", search(CHAT)), "app");
    assert.equal(chromeModeFor("/professionals", search(CHAT)), "site");
  });

  it("follows the immersive thread switch", () => {
    assert.equal(chromeModeFor("/messages", search(CHAT), false), "app");
  });

  it("does not change focus pages", () => {
    assert.equal(chromeModeFor("/onboarding", search("c=1")), "focus");
  });
});

describe("CHROME_TRAITS", () => {
  it("shows the footer on public pages only", () => {
    assert.equal(CHROME_TRAITS.site.footer, true);
    assert.equal(CHROME_TRAITS.app.footer, false);
    assert.equal(CHROME_TRAITS.focus.footer, false);
    assert.equal(CHROME_TRAITS.immersive.footer, false);
  });

  it("drops navigation in focus and the phone chrome in a chat", () => {
    assert.equal(CHROME_TRAITS.focus.header, "focus");
    assert.equal(CHROME_TRAITS.focus.bottomBar, false);
    assert.equal(CHROME_TRAITS.immersive.header, "hidden-below-lg");
    assert.equal(CHROME_TRAITS.immersive.bottomBar, false);
    assert.equal(CHROME_TRAITS.app.bottomBar, true);
    assert.equal(CHROME_TRAITS.site.bottomBar, true);
  });
});

describe("showsShellNotice", () => {
  it("shows the member callout on app pages", () => {
    assert.equal(showsShellNotice("/feed", "app"), true);
    assert.equal(showsShellNotice("/passport/documents", "app"), true);
    assert.equal(showsShellNotice("/network", "app"), true);
  });

  it("keeps it off the inbox, settings, the passport editor, focus and public pages", () => {
    assert.equal(showsShellNotice("/passport", "app"), false);
    assert.equal(showsShellNotice("/messages", "app"), false);
    assert.equal(showsShellNotice("/messages", "immersive"), false);
    assert.equal(showsShellNotice("/settings", "app"), false);
    assert.equal(showsShellNotice("/onboarding", "focus"), false);
    assert.equal(showsShellNotice("/professionals", "site"), false);
  });
});

describe("memberTabFor", () => {
  it("finds Home, Inbox and Network", () => {
    assert.equal(memberTabFor("/feed"), "home");
    assert.equal(memberTabFor("/messages"), "inbox");
    assert.equal(memberTabFor("/network"), "network");
    assert.equal(memberTabFor("/connections"), "network");
    assert.equal(memberTabFor("/followers"), "network");
  });

  it("finds Work on every board, opening and application", () => {
    for (const path of ["/careers", "/jobs", "/jobs/42", "/jobs/create", "/gigs", "/gigs/42/applications", "/applications"]) {
      assert.equal(memberTabFor(path), "work", path);
    }
  });

  it("finds Me on the member's own passport, page and settings", () => {
    for (const path of ["/passport", "/passport/documents", "/settings", "/saved", "/insights", "/reports", "/profile"]) {
      assert.equal(memberTabFor(path, "asha-rao"), "me", path);
    }
    for (const path of ["/professionals/asha-rao", "/gig-workers/asha-rao", "/people/asha-rao", "/passport/asha-rao"]) {
      assert.equal(memberTabFor(path, "asha-rao"), "me", path);
    }
  });

  it("does not light Me on someone else's page", () => {
    assert.equal(memberTabFor("/professionals/ravi", "asha-rao"), null);
    assert.equal(memberTabFor("/passport/ravi", "asha-rao"), null);
    assert.equal(memberTabFor("/professionals/asha-rao", null), null);
  });

  it("lights nothing on directories and records", () => {
    for (const path of ["/", "/professionals", "/companies/acme", "/projects", "/notifications", "/search"]) {
      assert.equal(memberTabFor(path, "asha-rao"), null, path);
    }
  });
});

describe("isOwnProfilePath", () => {
  it("matches whole addresses only", () => {
    assert.equal(isOwnProfilePath("/professionals/asha", "asha"), true);
    assert.equal(isOwnProfilePath("/professionals/asha-rao", "asha"), false);
    assert.equal(isOwnProfilePath("/professionals/asha/projects", "asha"), false);
    assert.equal(isOwnProfilePath("/professionals/asha", ""), false);
  });
});

describe("memberWorkHref", () => {
  it("opens gigs for site and gig workers", () => {
    assert.equal(memberWorkHref("blue_collar"), "/gigs");
    assert.equal(memberWorkHref("contractor", true), "/gigs");
  });

  it("opens roles for everyone else", () => {
    assert.equal(memberWorkHref("white_collar"), "/jobs");
    assert.equal(memberWorkHref("freelancer"), "/jobs");
    assert.equal(memberWorkHref(null), "/jobs");
    assert.equal(memberWorkHref(undefined), "/jobs");
  });

  it("opens Careers while it is the one roles board", () => {
    assert.equal(memberWorkHref("white_collar", true), "/careers");
  });
});

describe("ownPassportHref", () => {
  it("opens the member's public page by trade", () => {
    assert.equal(ownPassportHref({ handle: "asha", occupationMode: "white_collar" }, true), "/professionals/asha");
    assert.equal(ownPassportHref({ handle: "ravi", occupationMode: "blue_collar" }, true), "/gig-workers/ravi");
  });

  it("sends people without a profile to set one up or sign in", () => {
    assert.equal(ownPassportHref(null, true), "/onboarding");
    assert.equal(ownPassportHref(null, false), "/auth/sign-in");
  });
});

describe("visitor navigation", () => {
  it("finds the visitor's tab", () => {
    assert.equal(visitorTabFor("/"), "discover");
    assert.equal(visitorTabFor("/professionals"), "people");
    assert.equal(visitorTabFor("/gig-workers/ravi"), "people");
    assert.equal(visitorTabFor("/hire/carpenter/pune"), "people");
    assert.equal(visitorTabFor("/careers"), "work");
    assert.equal(visitorTabFor("/gigs/42"), "work");
    assert.equal(visitorTabFor("/companies"), null);
  });

  it("lists people before companies, projects and work", () => {
    assert.deepEqual(
      VISITOR_PRIMARY.map((link) => link.id),
      ["people", "companies", "projects", "work"],
    );
  });

  it("lights the primary link for every directory it covers", () => {
    assert.equal(primaryLinkFor("/people/asha"), "people");
    assert.equal(primaryLinkFor("/service-brands"), "companies");
    assert.equal(primaryLinkFor("/product-brands/acme"), "companies");
    assert.equal(primaryLinkFor("/services"), "companies");
    assert.equal(primaryLinkFor("/journals/baner"), "projects");
    assert.equal(primaryLinkFor("/jobs"), "work");
    assert.equal(primaryLinkFor("/forums"), null);
    assert.equal(primaryLinkFor("/"), null);
  });

  it("returns a visitor to the page they signed in from", () => {
    assert.equal(signInHref("/"), "/auth/sign-in");
    assert.equal(signInHref("/auth/sign-in"), "/auth/sign-in");
    assert.equal(signInHref("/professionals/asha"), "/auth/sign-in?next=%2Fprofessionals%2Fasha");
    assert.equal(signInHref("/jobs/42?ref=x"), "/auth/sign-in?next=%2Fjobs%2F42");
  });

  it("starts a passport with sign-in and onboarding", () => {
    assert.equal(BUILD_PASSPORT_HREF, "/auth/sign-in?next=/onboarding");
  });
});

describe("exploreGroups", () => {
  const all = (groups: ReturnType<typeof exploreGroups>) => groups.flatMap((group) => group.links.map((link) => link.href));

  it("puts people first", () => {
    const groups = exploreGroups({ hirePages: true, singleBoard: false, includeFeed: true });
    assert.equal(groups[0]?.id, "people");
    assert.deepEqual(
      groups.map((group) => group.id),
      ["people", "companies", "proof", "work", "community"],
    );
  });

  it("follows the hire pages and single board switches", () => {
    assert.equal(all(exploreGroups({ hirePages: true, singleBoard: false, includeFeed: true })).includes("/hire"), true);
    assert.equal(all(exploreGroups({ hirePages: false, singleBoard: false, includeFeed: true })).includes("/hire"), false);
    assert.equal(all(exploreGroups({ hirePages: true, singleBoard: true, includeFeed: true })).includes("/jobs"), false);
    assert.equal(all(exploreGroups({ hirePages: true, singleBoard: false, includeFeed: true })).includes("/jobs"), true);
  });

  it("leaves the feed out where Home already leads to it", () => {
    assert.equal(all(exploreGroups({ hirePages: true, singleBoard: false, includeFeed: false })).includes("/feed"), false);
  });

  it("never lists one destination twice", () => {
    const hrefs = all(exploreGroups({ hirePages: true, singleBoard: false, includeFeed: true }));
    assert.equal(new Set(hrefs).size, hrefs.length);
  });
});

describe("menus", () => {
  it("starts an update, a work photo and each kind of listing", () => {
    assert.deepEqual(
      CREATE_LINKS.map((link) => link.href),
      [
        "/feed?compose=1",
        "/passport?section=evidence&edit=evidence",
        "/journals/new",
        "/jobs/create",
        "/gigs/create",
        "/companies/new",
      ],
    );
    assert.deepEqual(
      CREATE_LINKS.filter((link) => PERSONAL_CREATE_IDS.has(link.id)).map((link) => link.id),
      ["update", "photo", "journal"],
    );
  });

  it("groups the member's activity", () => {
    assert.deepEqual(
      ACTIVITY_LINKS.map((link) => link.href),
      ["/applications", "/saved", "/insights", "/network"],
    );
  });
});

describe("counts", () => {
  it("shows a badge only for something real to count", () => {
    assert.equal(badgeLabel(0), null);
    assert.equal(badgeLabel(-2), null);
    assert.equal(badgeLabel(Number.NaN), null);
    assert.equal(badgeLabel(null), null);
    assert.equal(badgeLabel(undefined), null);
    assert.equal(badgeLabel(1), "1");
    assert.equal(badgeLabel(2.7), "2");
    assert.equal(badgeLabel(99), "99");
    assert.equal(badgeLabel(100), "99+");
  });

  it("says the count to screen readers", () => {
    assert.equal(unreadSuffix(0), "");
    assert.equal(unreadSuffix(3), ", 3 unread");
    assert.equal(unreadSuffix(240), ", more than 99 unread");
  });

  it("notices an incoming connection request", () => {
    assert.equal(hasIncomingRequests({ a: "connected", b: "pending" }), false);
    assert.equal(hasIncomingRequests({ a: "connected", b: "incoming" }), true);
    assert.equal(hasIncomingRequests({}), false);
    assert.equal(hasIncomingRequests(null), false);
  });
});
