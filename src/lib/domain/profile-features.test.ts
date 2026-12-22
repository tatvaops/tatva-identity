import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  credentialValidity,
  formatMonths,
  formatRoleRange,
  monthIndexFromIso,
  roleSpan,
  sortExperiencesForTimeline,
  spanMonths,
  totalExperienceMonths,
} from "@/lib/domain/profile-durations";
import { buildVCard, escapeVCardText, foldVCardLine, safeVCardUrl, vCardFileName } from "@/lib/domain/profile-vcard";
import { profileCompleteness } from "@/lib/domain/profile-completeness";
import { audienceRows, profileForAudience } from "@/lib/domain/profile-audience";
import type { PublicProfile } from "@/lib/types/identity";

const NOW = new Date(Date.UTC(2026, 11, 14));

function role(startDate: string | null, endDate: string | null, isCurrent = false) {
  return { startDate, endDate, isCurrent };
}

function person(partial: Partial<PublicProfile> = {}): PublicProfile {
  return {
    id: "p1",
    handle: "asha",
    fullName: "Asha Rao",
    headline: null,
    about: null,
    avatarPath: null,
    coverPath: null,
    occupationMode: "white_collar",
    professionalTitle: null,
    classification: null,
    workerPassportId: null,
    currentOrganisationId: null,
    city: null,
    state: null,
    country: "India",
    locality: null,
    languages: [],
    preferredWorkLocations: [],
    workPreference: null,
    availabilityStatus: "open_to_jobs",
    willingToRelocate: false,
    willingToTravel: false,
    arrangement: "on_site",
    preferredRoles: ["Site engineer"],
    preferredCities: [],
    website: null,
    emailVisibleTo: "none",
    aboutVisibleTo: "public",
    locationVisibleTo: "public",
    availabilityVisibleTo: "public",
    connectionsVisibleTo: "public",
    activityVisibleTo: "public",
    projectsVisibleTo: "public",
    experienceVisibleTo: "public",
    yearsExperience: null,
    specialisation: null,
    industriesServed: [],
    professionalInterests: [],
    identityVerified: false,
    employmentVerified: false,
    tradeVerified: false,
    ...partial,
  };
}

describe("profile durations", () => {
  it("parses ISO dates to month indexes", () => {
    assert.equal(monthIndexFromIso("2021-03-15"), 2021 * 12 + 2);
    assert.equal(monthIndexFromIso("2021"), 2021 * 12);
    assert.equal(monthIndexFromIso("garbage"), null);
    assert.equal(monthIndexFromIso(null), null);
  });

  it("counts both the first and last month", () => {
    assert.equal(spanMonths(roleSpan(role("2020-01-01", "2020-03-31"), NOW)), 3);
    assert.equal(spanMonths(roleSpan(role("2020-01-01", "2020-01-20"), NOW)), 1);
  });

  it("runs current and open-ended roles to today", () => {
    const span = roleSpan(role("2026-01-01", null), NOW);
    assert.equal(span?.ongoing, true);
    assert.equal(spanMonths(span), 12);
    assert.equal(roleSpan(role("2026-01-01", "2026-02-01", true), NOW)?.ongoing, true);
  });

  it("rejects missing starts and reversed ranges", () => {
    assert.equal(roleSpan(role(null, "2020-01-01"), NOW), null);
    assert.equal(roleSpan(role("2022-05-01", "2021-01-01"), NOW), null);
  });

  it("formats month counts", () => {
    assert.equal(formatMonths(1), "1 mo");
    assert.equal(formatMonths(8), "8 mos");
    assert.equal(formatMonths(12), "1 yr");
    assert.equal(formatMonths(27), "2 yrs 3 mos");
    assert.equal(formatMonths(0), null);
    assert.equal(formatMonths(null), null);
  });

  it("merges overlapping roles so concurrent work is not double counted", () => {
    const total = totalExperienceMonths(
      [role("2020-01-01", "2020-12-31"), role("2020-06-01", "2021-06-30"), role("2023-01-01", "2023-03-31")],
      NOW,
    );
    assert.equal(total, 18 + 3);
  });

  it("puts current roles first and undated roles last", () => {
    const sorted = sortExperiencesForTimeline(
      [
        { id: "old", ...role("2015-01-01", "2016-01-01") },
        { id: "undated", ...role(null, null) },
        { id: "current", ...role("2024-01-01", null, true) },
        { id: "recent", ...role("2019-01-01", "2023-12-01") },
      ],
      NOW,
    );
    assert.deepEqual(sorted.map((row) => row.id), ["current", "recent", "old", "undated"]);
  });

  it("formats role ranges", () => {
    assert.equal(formatRoleRange(role("2021-03-01", "2023-06-30"), NOW), "Mar 2021 – Jun 2023");
    assert.equal(formatRoleRange(role("2021-03-01", null), NOW), "Mar 2021 – Present");
    assert.equal(formatRoleRange(role(null, null), NOW), null);
  });
});

describe("profile vCard", () => {
  it("escapes reserved characters", () => {
    assert.equal(escapeVCardText("a,b;c\\d\ne"), "a\\,b\\;c\\\\d\\ne");
  });

  it("folds long lines at 75 octets", () => {
    const folded = foldVCardLine(`NOTE:${"x".repeat(200)}`);
    for (const line of folded.split("\r\n")) assert.ok(new TextEncoder().encode(line).length <= 75);
    assert.equal(folded.replace(/\r\n /g, ""), `NOTE:${"x".repeat(200)}`);
  });

  it("builds a card with public fields only", () => {
    const card = buildVCard({
      fullName: "Asha K Rao",
      headline: "Site engineer, Bengaluru",
      city: "Bengaluru",
      state: "Karnataka",
      country: "India",
      profileUrl: "https://example.com/professionals/asha",
      website: "asha.dev",
    });
    assert.match(card, /^BEGIN:VCARD\r\nVERSION:3\.0\r\n/);
    assert.match(card, /\r\nN:Rao;Asha K;;;\r\n/);
    assert.match(card, /\r\nFN:Asha K Rao\r\n/);
    assert.match(card, /\r\nTITLE:Site engineer\\, Bengaluru\r\n/);
    assert.match(card, /\r\nADR;TYPE=WORK:;;;Bengaluru;Karnataka;;India\r\n/);
    assert.match(card, /\r\nURL:https:\/\/example\.com\/professionals\/asha\r\n/);
    assert.match(card, /\r\nURL;TYPE=WORK:https:\/\/asha\.dev\/\r\n/);
    assert.doesNotMatch(card, /EMAIL|TEL/);
    assert.ok(card.endsWith("END:VCARD\r\n"));
  });

  it("never lets a website value add content lines to the card", () => {
    for (const website of [
      "example.com\r\nTEL:+911234567890",
      "x.com\r\nTEL:+911234567890\r\nEND:VCARD\r\nBEGIN:VCARD",
      "x.com\nEMAIL:a@b.c",
      "x.com\u2028TEL:1",
      "https://x.com/ a",
    ]) {
      const card = buildVCard({ fullName: "A B", profileUrl: "https://id.example/p/a", website });
      assert.doesNotMatch(card, /TEL|EMAIL/, website);
      assert.equal(card.match(/BEGIN:VCARD/g)?.length, 1, website);
      assert.equal(card.match(/END:VCARD/g)?.length, 1, website);
      assert.doesNotMatch(card, /URL;TYPE=WORK/, website);
    }
  });

  it("writes only http(s) URLs, normalised", () => {
    assert.equal(safeVCardUrl("asha.dev"), "https://asha.dev/");
    assert.equal(safeVCardUrl(" http://asha.dev/work?x=1 "), "http://asha.dev/work?x=1");
    assert.equal(safeVCardUrl("javascript:alert(1)"), null);
    assert.equal(safeVCardUrl("mailto:a@b.c"), null);
    assert.equal(safeVCardUrl("https://"), null);
    assert.equal(safeVCardUrl(""), null);
    assert.equal(safeVCardUrl(null), null);
    const card = buildVCard({ fullName: "A B", profileUrl: "https://id.example/p/a\r\nTEL:1" });
    assert.doesNotMatch(card, /TEL|\r\nURL/);
  });

  it("makes ASCII file names", () => {
    assert.equal(vCardFileName("Aśha  Rao"), "asha-rao.vcf");
    assert.equal(vCardFileName("मीरा"), "contact.vcf");
  });
});

describe("profile completeness", () => {
  it("counts only real fields and points at the first gap", () => {
    const result = profileCompleteness({
      profile: person({ avatarPath: "a.jpg", headline: "Engineer" }),
      skillCount: 2,
      experienceCount: 0,
      projectCount: 0,
      credentialCount: 0,
      educationCount: 0,
      recommendationCount: 0,
    });
    assert.equal(result.total, 12);
    assert.equal(result.done, 3);
    assert.equal(result.percent, 25);
    assert.equal(result.next?.id, "about");
  });

  it("treats blank strings as missing and reports no next step when complete", () => {
    const blank = profileCompleteness({
      profile: person({ about: "   ", languages: [" "] }),
      skillCount: 0,
      experienceCount: 0,
      projectCount: 0,
      credentialCount: 0,
      educationCount: 0,
      recommendationCount: 0,
    });
    assert.equal(blank.done, 0);
    const full = profileCompleteness({
      profile: person({ avatarPath: "a", coverPath: "c", headline: "h", about: "a", city: "c", languages: ["Kannada"] }),
      skillCount: 1,
      experienceCount: 1,
      projectCount: 1,
      credentialCount: 1,
      educationCount: 1,
      recommendationCount: 1,
    });
    assert.equal(full.percent, 100);
    assert.equal(full.next, null);
  });

  it("drops omitted items from the total and relabels an overridden item", () => {
    const gig = profileCompleteness({
      profile: person({ avatarPath: "a", coverPath: "c", headline: "h", about: "a", city: "c", languages: ["Kannada"] }),
      skillCount: 1,
      experienceCount: 1,
      projectCount: 0,
      credentialCount: 0,
      educationCount: 0,
      recommendationCount: 1,
      omit: ["credentials", "education"],
      overrides: { projects: { label: "A work photo", href: "/passport?section=evidence" } },
    });
    assert.equal(gig.total, 10);
    assert.equal(gig.done, 9);
    assert.equal(gig.percent, 90);
    assert.equal(gig.items.some((item) => item.id === "credentials" || item.id === "education"), false);
    assert.equal(gig.next?.id, "projects");
    assert.equal(gig.next?.label, "A work photo");
    assert.equal(gig.next?.href, "/passport?section=evidence");
    assert.equal(gig.next?.done, false);
  });
});

describe("credential validity", () => {
  it("labels past expiry dates as expired and future ones as valid", () => {
    assert.deepEqual(credentialValidity("2023-04-30", NOW), { expired: true, label: "expired Apr 2023" });
    assert.deepEqual(credentialValidity("2027-01-15", NOW), { expired: false, label: "valid through Jan 2027" });
  });

  it("compares full dates by day and month-only dates by month", () => {
    assert.equal(credentialValidity("2026-12-13", NOW)?.expired, true);
    assert.equal(credentialValidity("2026-12-14", NOW)?.expired, false);
    assert.equal(credentialValidity("2026-12", NOW)?.expired, false);
    assert.equal(credentialValidity("2026-11", NOW)?.expired, true);
  });

  it("returns null for missing or unreadable dates", () => {
    assert.equal(credentialValidity(null, NOW), null);
    assert.equal(credentialValidity("soon", NOW), null);
  });
});

describe("profile audience preview", () => {
  const profile = person({
    about: "Hello",
    city: "Pune",
    aboutVisibleTo: "connections",
    locationVisibleTo: "recruiters",
    projectsVisibleTo: "private",
  });

  it("mirrors the route privacy rules for each audience", () => {
    assert.equal(profileForAudience(profile, "public").about, null);
    assert.equal(profileForAudience(profile, "public").city, null);
    assert.equal(profileForAudience(profile, "connections").about, "Hello");
    assert.equal(profileForAudience(profile, "recruiters").city, "Pune");
    assert.equal(profileForAudience(profile, "recruiters").about, null);
  });

  it("lists who sees each section", () => {
    const rows = Object.fromEntries(audienceRows(profile, "public").map((row) => [row.id, row]));
    assert.equal(rows.about.visible, false);
    assert.equal(rows.about.setting, "Connections only");
    assert.equal(rows.projects.visible, false);
    assert.equal(rows.projects.setting, "Only you");
    assert.equal(rows.experience.visible, true);
  });
});
