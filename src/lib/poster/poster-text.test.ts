import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  POSTER_CACHE_CONTROL,
  POSTER_SIZES,
  canonicalPosterRequest,
  contentDisposition,
  estimateLines,
  filenameSlug,
  fitPosterText,
  isAllowedPosterMediaUrl,
  packRows,
  posterCanDraw,
  posterExactText,
  posterImageIsDrawable,
  posterImageSize,
  posterKeyFromSegment,
  posterTextIsLossy,
  posterTextWidth,
  truncateToWidth,
  wrapPosterText,
  isSeedRecordId,
  joinPosterParts,
  listingIsOpen,
  listingPath,
  parsePosterFormat,
  pickPosterAccent,
  postedDateLabel,
  posterAbsoluteUrl,
  posterDate,
  posterAddressLines,
  posterDisplayUrl,
  posterFilename,
  posterMonogram,
  posterPath,
  posterSafeText,
  selectPersonChips,
  selectPosterRoles,
  sniffPosterImageType,
  truncatePosterText,
  verifiedProjectsLabel,
  wantsDownload,
  type PosterRole,
} from "@/lib/poster/poster-text";

describe("format and download flags", () => {
  it("defaults to the story poster and accepts square", () => {
    assert.equal(parsePosterFormat(null), "story");
    assert.equal(parsePosterFormat(""), "story");
    assert.equal(parsePosterFormat("portrait"), "story");
    assert.equal(parsePosterFormat("square"), "square");
    assert.equal(parsePosterFormat(" SQUARE "), "square");
    assert.deepEqual(POSTER_SIZES.story, { width: 1080, height: 1920 });
    assert.deepEqual(POSTER_SIZES.square, { width: 1080, height: 1080 });
  });

  it("treats only explicit values as a download request", () => {
    assert.equal(wantsDownload("1"), true);
    assert.equal(wantsDownload("true"), true);
    assert.equal(wantsDownload("0"), false);
    assert.equal(wantsDownload(""), false);
    assert.equal(wantsDownload(null), false);
  });

  it("caches at the CDN for ten minutes", () => {
    assert.equal(POSTER_CACHE_CONTROL, "public, s-maxage=600");
  });
});

describe("text", () => {
  it("keeps what the bundled font can draw, the rupee sign included", () => {
    assert.equal(posterSafeText("  Site\u00a0engineer \n Pune "), "Site engineer Pune");
    assert.equal(posterSafeText("\u20b925,000 \u2013 35,000"), "\u20b925,000 \u2013 35,000");
    assert.equal(posterSafeText("\u20b9800/day \u2192 \u20b91000"), "\u20b9800/day \u2192 \u20b91000");
    assert.equal(posterSafeText("Fitter - (night shift)"), "Fitter - (night shift)");
    assert.equal(posterSafeText(null), "");
    assert.equal(posterSafeText(42 as unknown as string), "");
  });

  it("removes scripts the renderer cannot shape and tidies what they leave behind", () => {
    assert.equal(posterSafeText("Mason \ud83d\udc77 \u0930\u093e\u091c"), "Mason");
    assert.equal(posterSafeText("Mason (\u0930\u093e\u091c\u092e\u093f\u0938\u094d\u0924\u094d\u0930\u0940) \u2013 \u0938\u093e\u0907\u091f"), "Mason");
    assert.equal(posterSafeText("Site Engineer / \u0938\u093e\u0907\u091f \u0907\u0902\u091c\u0940\u0928\u093f\u092f\u0930"), "Site Engineer");
    assert.equal(posterSafeText("Carpenter \u2013 \u0ba4\u0b9a\u0bcd\u0b9a\u0bb0\u0bcd"), "Carpenter");
    assert.equal(posterSafeText("\u0930\u093e\u091c / Mason, Pune"), "Mason, Pune");
    assert.equal(posterSafeText("Helper [\u0939\u0947\u0932\u094d\u092a\u0930] (Pune)"), "Helper (Pune)");
    assert.equal(posterSafeText("\u0930\u093e\u091c\u092e\u093f\u0938\u094d\u0924\u094d\u0930\u0940"), "");
    assert.equal(posterCanDraw("\u0930\u093e\u091c\u092e\u093f\u0938\u094d\u0924\u094d\u0930\u0940"), false);
    assert.equal(posterCanDraw("Mason"), true);
  });

  it("prints exact values whole or not at all", () => {
    assert.equal(posterTextIsLossy("\u20b945,000 \u2013 \u20b960,000 per month + PF"), false);
    assert.equal(posterExactText("\u20b9800/day \u2192 \u20b91000"), "\u20b9800/day \u2192 \u20b91000");
    // A currency sign the font lacks: the pay is not printed with it missing.
    assert.equal(posterTextIsLossy("AED 3000 \u062f.\u0625"), true);
    assert.equal(posterExactText("AED 3000 \u062f.\u0625"), "");
    assert.equal(posterExactText("\u20b9800 \u092a\u094d\u0930\u0924\u093f \u0926\u093f\u0928"), "");
    // Emoji carry no part of the amount.
    assert.equal(posterTextIsLossy("\ud83d\udcb0 \u20b9900 per day"), false);
    assert.equal(posterExactText("\ud83d\udcb0 \u20b9900 per day"), "\u20b9900 per day");
    assert.equal(posterExactText(null), "");
  });

  it("truncates at a word boundary with an ellipsis", () => {
    assert.equal(truncatePosterText("Senior site engineer", 40), "Senior site engineer");
    assert.equal(truncatePosterText("Senior site engineer for metro works", 22), "Senior site engineer\u2026");
    assert.equal(truncatePosterText("Supercalifragilistic", 8), "Superca\u2026");
    assert.equal(truncatePosterText("abc", 0), "");
    assert.ok(truncatePosterText("Senior site engineer for metro works", 22).length <= 22);
  });

  it("measures capitals wider than lower-case text", () => {
    assert.equal(posterTextWidth("", 40), 0);
    const lower = posterTextWidth("senior site engineer", 40);
    const upper = posterTextWidth("SENIOR SITE ENGINEER", 40);
    assert.ok(upper > lower * 1.12, `${upper} vs ${lower}`);
    // "MMMM" at 100px: four advances of 0.877 em, padded.
    assert.ok(posterTextWidth("MMMM", 100) >= 350.8);
    assert.ok(posterTextWidth("MMMM", 100) < 366);
    assert.ok(posterTextWidth("iiii", 100) < 110);
    // An accented letter is as wide as its base; an unknown glyph is budgeted wide.
    assert.equal(posterTextWidth("\u00e9", 100), posterTextWidth("e", 100));
    assert.ok(posterTextWidth("\u0153", 100) > 90);
  });

  it("wraps at spaces, breaks over-long words, and keeps every line inside the width", () => {
    assert.deepEqual(wrapPosterText("", 40, 500), []);
    assert.deepEqual(wrapPosterText("one two", 40, 500), ["one two"]);
    assert.equal(estimateLines("one two", 40, 500), 1);
    const rows = wrapPosterText("SENIOR MEP COORDINATION MANAGER HIGH RISE COMMERCIAL TOWER", 60, 912);
    assert.ok(rows.length >= 2);
    assert.equal(rows.join(" "), "SENIOR MEP COORDINATION MANAGER HIGH RISE COMMERCIAL TOWER");
    for (const row of rows) assert.ok(posterTextWidth(row, 60) <= 912, row);
    const broken = wrapPosterText("W".repeat(60), 60, 600);
    assert.ok(broken.length > 1);
    assert.equal(broken.join(""), "W".repeat(60));
    for (const row of broken) assert.ok(posterTextWidth(row, 60) <= 600);
  });

  it("truncates to a pixel width", () => {
    assert.equal(truncateToWidth("Site engineer", 36, 612), "Site engineer");
    const cut = truncateToWidth("SENIOR MEP COORDINATION MANAGER HIGH RISE COMMERCIAL TOWER", 36, 612);
    assert.ok(cut.endsWith("\u2026"));
    assert.ok(posterTextWidth(cut, 36) <= 612);
    assert.ok(cut.startsWith("SENIOR MEP"));
    assert.equal(truncateToWidth("abc", 36, 0), "");
    assert.equal(truncateToWidth("WWWW", 100, 20), "\u2026");
  });

  it("picks the largest size that fits the line budget", () => {
    const short = fitPosterText("Site engineer", { maxWidth: 912, maxLines: 3, sizes: [62, 96, 84, 72] });
    assert.equal(short.fontSize, 96);
    assert.equal(short.text, "Site engineer");
    assert.equal(short.lines, 1);
    assert.deepEqual(short.rows, ["Site engineer"]);

    const long = fitPosterText("Senior planning and billing engineer, metro works", {
      maxWidth: 912,
      maxLines: 3,
      sizes: [96, 84, 72, 62],
    });
    assert.equal(long.text.endsWith("\u2026"), false);
    assert.ok(long.lines <= 3);
    assert.equal(long.rows.length, long.lines);
  });

  it("never exceeds the line budget, in capitals too", () => {
    const cases: Array<[string, number, number, number[]]> = [
      ["SENIOR MEP COORDINATION MANAGER HIGH RISE COMMERCIAL TOWER NAVI MUMBAI PHASE TWO", 912, 3, [88, 80, 72, 64, 56]],
      ["VENKATASUBRAMANIAN RAMACHANDRAN IYER KRISHNAMURTHY", 724, 2, [60, 52, 46, 40]],
      ["DAKSHIN INFRASTRUCTURE OPERATIONS AND MAINTENANCE PRIVATE LIMITED", 820, 2, [56, 48, 42]],
      ["Demonstration role ".repeat(20), 600, 2, [70, 60, 52]],
      ["W".repeat(200), 600, 2, [70, 60, 52]],
    ];
    for (const [text, maxWidth, maxLines, sizes] of cases) {
      const fitted = fitPosterText(text, { maxWidth, maxLines, sizes });
      assert.ok(fitted.lines <= maxLines, text);
      assert.equal(fitted.rows.length, fitted.lines);
      for (const row of fitted.rows) assert.ok(posterTextWidth(row, fitted.fontSize) <= maxWidth, row);
    }
    const cut = fitPosterText("Demonstration role ".repeat(20), { maxWidth: 600, maxLines: 2, sizes: [70, 60, 52] });
    assert.equal(cut.fontSize, 52);
    assert.ok(cut.text.endsWith("\u2026"));
    assert.deepEqual(fitPosterText("", { maxWidth: 600, maxLines: 2, sizes: [70] }), { text: "", fontSize: 70, lines: 0, rows: [] });
  });

  it("respects a height budget when one is given", () => {
    const text = "SENIOR MEP COORDINATION MANAGER HIGH RISE COMMERCIAL TOWER";
    const free = fitPosterText(text, { maxWidth: 912, maxLines: 3, sizes: [88, 72, 56] });
    const tight = fitPosterText(text, { maxWidth: 912, maxLines: 3, sizes: [88, 72, 56], maxHeight: 130, lineHeight: 1.08 });
    assert.ok(tight.lines * Math.round(tight.fontSize * 1.08) <= 130);
    assert.ok(tight.fontSize <= free.fontSize);
    // Even with no room at all one line is kept, at the smallest size.
    const none = fitPosterText(text, { maxWidth: 912, maxLines: 3, sizes: [88, 56], maxHeight: 10, lineHeight: 1.08 });
    assert.equal(none.lines, 1);
    assert.equal(none.fontSize, 56);
  });

  it("packs items into rows", () => {
    assert.deepEqual(packRows([], 900, 16), []);
    assert.deepEqual(packRows([300, 400, 350], 912, 16), [[0, 1], [2]]);
    assert.deepEqual(packRows([200, 200, 200], 912, 16), [[0, 1, 2]]);
    assert.deepEqual(packRows([1000, 100], 912, 16), [[0], [1]]);
  });

  it("builds monograms, joined lines and stable accents", () => {
    // Organisations: the first two words, as the OrgMonogram tile on the page.
    assert.equal(posterMonogram("coastal grid erectors"), "CG");
    assert.equal(posterMonogram("coastal grid erectors", "organisation"), "CG");
    assert.equal(posterMonogram("Demonstration materials 30 \u2014 Facade", "organisation"), "DM");
    assert.equal(posterMonogram("L&T Interiors", "organisation"), "LT");
    assert.equal(posterMonogram("Acme", "organisation"), "AC");
    // People: first and last name, as initialsFromName on the profile page.
    assert.equal(posterMonogram("Asha Rao", "person"), "AR");
    assert.equal(posterMonogram("Asha Devi Rao", "person"), "AR");
    assert.equal(posterMonogram("Aditi", "person"), "AD");
    assert.equal(posterMonogram("", "person"), "I");
    assert.equal(posterMonogram(""), "I");
    assert.equal(posterMonogram("\u0930\u093e\u091c", "person", "?"), "?");
    assert.equal(joinPosterParts(["Pune", null, " pune ", "Maharashtra"]), "Pune, Maharashtra");
    assert.equal(joinPosterParts([null, ""]), null);
    assert.deepEqual(pickPosterAccent("abc"), pickPosterAccent("abc"));
  });
});

describe("dates", () => {
  it("prints the listing date in India time", () => {
    assert.equal(posterDate("2026-12-09T10:00:00Z"), "9 Dec 2026");
    // 20:00 UTC is already the next day in India.
    assert.equal(posterDate("2026-12-31T20:00:00Z"), "1 Jan 2027");
    assert.equal(postedDateLabel("2026-12-09T10:00:00Z"), "Posted 9 Dec 2026");
    assert.equal(postedDateLabel("not a date"), null);
    assert.equal(postedDateLabel(null), null);
  });
});

describe("demonstration ids", () => {
  it("recognises both seed batches and no live id", () => {
    assert.equal(isSeedRecordId("a0000000-0000-4000-8000-000000000011"), true);
    assert.equal(isSeedRecordId("f2100000-0000-4000-8000-000000000001"), true);
    assert.equal(isSeedRecordId("3f2b8c1e-9a4d-4c7b-b1e2-5d6f7a8b9c0d"), false);
    assert.equal(isSeedRecordId(null), false);
    assert.equal(isSeedRecordId("-0000-4000-8000-"), false);
  });
});

describe("verification chips", () => {
  it("shows a chip only for a strictly true flag", () => {
    assert.deepEqual(selectPersonChips({}), []);
    assert.deepEqual(selectPersonChips({ identityVerified: false, employmentVerified: null, verifiedProjects: 0 }), []);
    assert.deepEqual(selectPersonChips({ identityVerified: "true", employmentVerified: 1, verifiedProjects: "3" }), []);
    assert.deepEqual(selectPersonChips({ identityVerified: true }), ["Identity verified"]);
    assert.deepEqual(selectPersonChips({ identityVerified: true, employmentVerified: true, verifiedProjects: 3 }), [
      "Identity verified",
      "Employment verified",
      "3 verified projects",
    ]);
  });

  it("counts verified projects honestly", () => {
    assert.equal(verifiedProjectsLabel(1), "1 verified project");
    assert.equal(verifiedProjectsLabel(12), "12 verified projects");
    assert.equal(verifiedProjectsLabel(0), null);
    assert.equal(verifiedProjectsLabel(-2), null);
    assert.equal(verifiedProjectsLabel(2.5), null);
    assert.equal(verifiedProjectsLabel(Number.NaN), null);
    assert.equal(verifiedProjectsLabel(undefined), null);
  });
});

describe("roles", () => {
  const role = (n: number, extra: Partial<PosterRole> = {}): PosterRole => ({
    kind: "job",
    id: `id-${n}`,
    title: `Role ${n}`,
    place: "Pune",
    createdAt: `2026-12-${String(n).padStart(2, "0")}T00:00:00Z`,
    ...extra,
  });

  it("lists at most five roles, newest first, and counts the rest", () => {
    const picked = selectPosterRoles([1, 2, 3, 4, 5, 6, 7].map((n) => role(n)));
    assert.deepEqual(picked.roles.map((item) => item.title), ["Role 7", "Role 6", "Role 5", "Role 4", "Role 3"]);
    assert.equal(picked.more, 2);
  });

  it("drops untitled rows and repeats, and cleans places", () => {
    const picked = selectPosterRoles([role(1), role(1), role(2, { title: "  " }), role(3, { place: " " })]);
    assert.deepEqual(picked.roles.map((item) => item.id), ["id-3", "id-1"]);
    assert.equal(picked.roles[0]!.place, null);
    assert.equal(picked.more, 0);
    assert.deepEqual(selectPosterRoles([]), { roles: [], more: 0 });
  });

  it("counts open roles whose titles cannot be drawn instead of hiding them", () => {
    const hindi = "\u0930\u093e\u091c\u092e\u093f\u0938\u094d\u0924\u094d\u0930\u0940";
    const mixed = selectPosterRoles([role(1), role(2, { title: hindi }), role(3, { title: hindi })]);
    assert.deepEqual(mixed.roles.map((item) => item.id), ["id-1"]);
    assert.equal(mixed.more, 2);
    assert.deepEqual(selectPosterRoles([role(1, { title: hindi }), role(2, { title: hindi })]), { roles: [], more: 2 });
  });

  it("treats closed listings and filled gigs as not open", () => {
    assert.equal(listingIsOpen({ closedAt: null }), true);
    assert.equal(listingIsOpen({ closedAt: null, seats: 4 }), true);
    assert.equal(listingIsOpen({ closedAt: null, seats: null }), true);
    assert.equal(listingIsOpen({ closedAt: "2026-12-01T00:00:00Z" }), false);
    assert.equal(listingIsOpen({ closedAt: null, seats: 0 }), false);
  });
});

describe("urls and filenames", () => {
  it("builds canonical and poster paths", () => {
    assert.equal(listingPath("job", "abc"), "/jobs/abc");
    assert.equal(listingPath("gig", "a b"), "/gigs/a%20b");
    assert.equal(posterAbsoluteUrl("https://identiti.example/", "/jobs/abc"), "https://identiti.example/jobs/abc");
    assert.equal(posterAbsoluteUrl("https://identiti.example", "jobs/abc"), "https://identiti.example/jobs/abc");
    // Poster addresses end in ".png": the session proxy skips image paths.
    assert.equal(posterPath("job", "abc"), "/poster/job/abc.png");
    assert.equal(posterPath("person", "asha-rao", { format: "square" }), "/poster/person/asha-rao.png?format=square");
    assert.equal(posterPath("company", "acme", { format: "story", download: true }), "/poster/company/acme.png?download=1");
    assert.equal(posterPath("gig", "abc", { format: "square", download: true }), "/poster/gig/abc.png?format=square&download=1");
  });

  it("reads the record key from the path segment", () => {
    assert.equal(posterKeyFromSegment("asha-rao.png"), "asha-rao");
    assert.equal(posterKeyFromSegment("asha-rao"), "asha-rao");
    assert.equal(posterKeyFromSegment("asha.rao.PNG"), "asha.rao");
    assert.equal(posterKeyFromSegment(".png"), null);
    assert.equal(posterKeyFromSegment("a b.png"), null);
    assert.equal(posterKeyFromSegment("../etc.png"), null);
    assert.equal(posterKeyFromSegment("a%2Fb"), null);
    assert.equal(posterKeyFromSegment("x".repeat(200)), null);
    assert.equal(posterKeyFromSegment(null), null);
  });

  it("maps every spelling of a poster request onto one of four canonical addresses", () => {
    const at = (path: string, segment: string) => canonicalPosterRequest(`https://identiti.example${path}`, "company", segment);
    assert.deepEqual(at("/poster/company/acme.png", "acme.png"), { key: "acme", canonical: "/poster/company/acme.png", isCanonical: true });
    assert.equal(at("/poster/company/acme.png?format=square", "acme.png")?.isCanonical, true);
    assert.equal(at("/poster/company/acme.png?download=1", "acme.png")?.isCanonical, true);
    assert.equal(at("/poster/company/acme.png?format=square&download=1", "acme.png")?.isCanonical, true);
    // No ".png", unknown parameters, unknown formats, other flag spellings and other orders are all redirected.
    assert.deepEqual(at("/poster/company/acme", "acme"), { key: "acme", canonical: "/poster/company/acme.png", isCanonical: false });
    assert.deepEqual(at("/poster/company/acme.png?x=1", "acme.png"), { key: "acme", canonical: "/poster/company/acme.png", isCanonical: false });
    assert.equal(at("/poster/company/acme.png?format=banner", "acme.png")?.canonical, "/poster/company/acme.png");
    assert.equal(at("/poster/company/acme.png?format=story", "acme.png")?.isCanonical, false);
    assert.equal(at("/poster/company/acme.png?format=SQUARE%20", "acme.png")?.canonical, "/poster/company/acme.png?format=square");
    assert.equal(at("/poster/company/acme.png?download=true", "acme.png")?.canonical, "/poster/company/acme.png?download=1");
    assert.equal(at("/poster/company/acme.png?download=1&format=square", "acme.png")?.isCanonical, false);
    assert.equal(at("/poster/company/acme.PNG", "acme.PNG")?.isCanonical, false);
    assert.equal(at("/poster/company/acme.png?", "acme.png")?.isCanonical, true);
    assert.equal(at("/poster/company/a%20b.png", "a b.png"), null);
  });

  it("prints the address without scheme, www or trailing slash", () => {
    assert.deepEqual(posterDisplayUrl("https://www.identiti.example/professionals/asha-rao/"), {
      host: "identiti.example",
      path: "/professionals/asha-rao",
      full: "identiti.example/professionals/asha-rao",
    });
    assert.equal(posterDisplayUrl("identiti.example/jobs/1").full, "identiti.example/jobs/1");
  });

  it("prints an address whole or as the host alone, never cut", () => {
    const short = posterAddressLines("https://identiti.example/professionals/asha-rao", 26, 624);
    assert.deepEqual(short, { lines: ["identiti.example/professionals/asha-rao"], whole: true });
    // Too long for one line, but host and path each fit a line.
    const two = posterAddressLines("https://tatva-identity-dev.vercel.app/professionals/asha-rao", 26, 420);
    assert.deepEqual(two, { lines: ["tatva-identity-dev.vercel.app", "/professionals/asha-rao"], whole: true });
    // A listing id does not fit: the host alone, and the poster must not invite typing it.
    const long = posterAddressLines("https://tatva-identity-dev.vercel.app/jobs/f2100000-0000-4000-8000-00000000001e", 26, 420);
    assert.deepEqual(long, { lines: ["tatva-identity-dev.vercel.app"], whole: false });
    for (const address of [short, two, long]) {
      for (const line of address.lines) {
        assert.equal(line.includes("\u2026"), false);
        assert.ok(posterTextWidth(line, 26) <= 624);
      }
    }
    assert.deepEqual(posterAddressLines("https://identiti.example/", 26, 624), { lines: ["identiti.example"], whole: true });
  });

  it("builds safe, readable filenames", () => {
    assert.equal(filenameSlug("Site Engineer \u2014 M\u00e9tro (Pune)"), "site-engineer-metro-pune");
    assert.equal(filenameSlug("../../etc/passwd"), "etc-passwd");
    assert.equal(filenameSlug("\u0930\u093e\u091c"), "");
    assert.equal(posterFilename("job", ["Site Engineer", "Acme Interiors"], "story"), "identiti-hiring-site-engineer-acme-interiors-story.png");
    assert.equal(posterFilename("person", ["asha.rao"], "square"), "identiti-passport-asha-rao-square.png");
    assert.equal(posterFilename("company", [null, ""], "story"), "identiti-now-hiring-story.png");
    const long = posterFilename("gig", ["x".repeat(200)], "story");
    assert.ok(long.length <= 90);
    assert.match(long, /^[a-z0-9-]+\.png$/);
  });

  it("writes the Content-Disposition header", () => {
    assert.equal(contentDisposition("identiti-passport-asha-story.png", true), 'attachment; filename="identiti-passport-asha-story.png"');
    assert.equal(contentDisposition("a.png", false), 'inline; filename="a.png"');
    assert.equal(contentDisposition('a"\r\nX-Evil: 1.png', true), 'attachment; filename="aX-Evil1.png"');
    assert.equal(contentDisposition("", true), 'attachment; filename="identiti-poster.png"');
  });
});

describe("media allow-list", () => {
  const base = "https://abc.supabase.co";

  it("allows only this project's public bucket, and the seed photo host for demonstration records", () => {
    assert.equal(isAllowedPosterMediaUrl(`${base}/storage/v1/object/public/identity-public/a.png`, base), true);
    assert.equal(isAllowedPosterMediaUrl(`${base}/storage/v1/object/public/identity-public/avatars/u/a.jpg`, base, { demo: true }), true);
    assert.equal(
      isAllowedPosterMediaUrl("http://localhost:54321/storage/v1/object/public/identity-public/a.png", "http://localhost:54321"),
      true,
    );
    assert.equal(isAllowedPosterMediaUrl("https://images.unsplash.com/photo-1?w=400", base, { demo: true }), true);
  });

  it("refuses other Supabase projects, other buckets and stock photos on live records", () => {
    assert.equal(isAllowedPosterMediaUrl("https://evil.supabase.co/storage/v1/object/public/a/b.png", base), false);
    assert.equal(isAllowedPosterMediaUrl("https://evil.supabase.co/storage/v1/object/public/identity-public/b.png", base), false);
    assert.equal(isAllowedPosterMediaUrl("https://evil.supabase.co/storage/v1/object/public/identity-public/b.png", base, { demo: true }), false);
    assert.equal(isAllowedPosterMediaUrl(`${base}/storage/v1/object/public/other-bucket/a.png`, base), false);
    assert.equal(isAllowedPosterMediaUrl(`${base}/storage/v1/object/public/identity-public/`, base), false);
    assert.equal(isAllowedPosterMediaUrl(`${base}/storage/v1/object/public/identity-public/../../sign/x`, base), false);
    assert.equal(isAllowedPosterMediaUrl("https://images.unsplash.com/photo-1?w=400", base), false);
    assert.equal(isAllowedPosterMediaUrl("https://images.unsplash.com/photo-1?w=400", base, { demo: false }), false);
    assert.equal(isAllowedPosterMediaUrl("https://images.unsplash.com/anything-else", base, { demo: true }), false);
    assert.equal(isAllowedPosterMediaUrl(`${base}/storage/v1/object/public/identity-public/a.png`, null), false);
  });

  it("recognises drawable formats by their first bytes and refuses the rest", () => {
    const pad = (head: number[]) => Uint8Array.from([...head, ...new Array(16).fill(0)]);
    assert.equal(sniffPosterImageType(pad([0x89, 0x50, 0x4e, 0x47])), "image/png");
    assert.equal(sniffPosterImageType(pad([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
    assert.equal(sniffPosterImageType(pad([0x47, 0x49, 0x46, 0x38])), "image/gif");
    // WebP is drawn blank by the renderer, so it is refused.
    assert.equal(sniffPosterImageType(Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0, 0])), null);
    assert.equal(sniffPosterImageType(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>")), null);
    assert.equal(sniffPosterImageType(Uint8Array.from([0x89, 0x50])), null);
  });

  const png = (width: number, height: number) => {
    const bytes = new Uint8Array(33);
    bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
    new DataView(bytes.buffer).setUint32(16, width);
    new DataView(bytes.buffer).setUint32(20, height);
    return bytes;
  };
  const jpeg = (width: number, height: number) =>
    Uint8Array.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46, // SOI, APP0 (length 4)
      0xff, 0xdb, 0x00, 0x03, 0x00, // DQT (length 3)
      0xff, 0xc2, 0x00, 0x0b, 0x08, height >> 8, height & 0xff, width >> 8, width & 0xff, 0x03, 0, 0, 0, 0,
    ]);
  const gif = (width: number, height: number) =>
    Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, width & 0xff, width >> 8, height & 0xff, height >> 8, 0, 0, 0]);

  it("reads pixel sizes from the image header", () => {
    assert.deepEqual(posterImageSize(png(640, 480), "image/png"), { width: 640, height: 480 });
    assert.deepEqual(posterImageSize(jpeg(1600, 1200), "image/jpeg"), { width: 1600, height: 1200 });
    assert.deepEqual(posterImageSize(gif(320, 200), "image/gif"), { width: 320, height: 200 });
    assert.equal(posterImageSize(Uint8Array.from([0xff, 0xd8, 0xff, 0xd9, 0, 0, 0, 0, 0, 0, 0, 0]), "image/jpeg"), null);
    assert.equal(posterImageSize(png(640, 480).slice(0, 20), "image/png"), null);
  });

  it("refuses images whose declared canvas is too large to decode safely", () => {
    assert.equal(posterImageIsDrawable(png(640, 480)), "image/png");
    assert.equal(posterImageIsDrawable(png(4096, 4096)), "image/png");
    assert.equal(posterImageIsDrawable(png(20000, 20000)), null);
    assert.equal(posterImageIsDrawable(png(4097, 10)), null);
    assert.equal(posterImageIsDrawable(png(0, 10)), null);
    assert.equal(posterImageIsDrawable(png(0xffffffff, 1)), null);
    assert.equal(posterImageIsDrawable(jpeg(1600, 1200)), "image/jpeg");
    assert.equal(posterImageIsDrawable(jpeg(9000, 9000)), null);
    assert.equal(posterImageIsDrawable(gif(320, 200)), "image/gif");
    assert.equal(posterImageIsDrawable(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>")), null);
  });
});
