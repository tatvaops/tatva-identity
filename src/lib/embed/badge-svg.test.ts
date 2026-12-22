import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BADGE_CACHE_CONTROL,
  escapeXml,
  estimateTextWidth,
  parseBadgeSize,
  parseBadgeTheme,
  renderBadgeSvg,
  truncateText,
} from "@/lib/embed/badge-svg";

const plain = { name: "Asha Rao", verifications: [] as string[], demo: false };
const verified = { name: "Asha Rao", verifications: ["Identity verified", "Employment verified"], demo: false };

function dimensions(svg: string) {
  const match = /<svg[^>]* width="(\d+)" height="(\d+)"/.exec(svg);
  assert.ok(match, "svg has width and height");
  return { width: Number(match[1]), height: Number(match[2]) };
}

/** Text content with tags removed, to assert on what a reader sees. */
function visibleText(svg: string) {
  return svg.replace(/<title>[^<]*<\/title>/, "").replace(/<[^>]+>/g, " ");
}

describe("escapeXml", () => {
  it("escapes markup characters", () => {
    assert.equal(escapeXml(`<a href="x">Tom & 'Jerry'</a>`), "&lt;a href=&quot;x&quot;&gt;Tom &amp; &#39;Jerry&#39;&lt;/a&gt;");
  });
  it("drops characters XML 1.0 forbids", () => {
    assert.equal(escapeXml("A\u0000B\u0008C\u000BD\uFFFE"), "ABCD");
    assert.equal(escapeXml("tab\tline\nok"), "tab\tline\nok");
  });
});

describe("truncateText", () => {
  it("leaves short text alone and collapses whitespace", () => {
    assert.equal(truncateText("  Asha   Rao ", 20), "Asha Rao");
  });
  it("cuts by code point with an ellipsis", () => {
    assert.equal(truncateText("abcdefghij", 5), "abcd…");
    const cut = truncateText("😀😀😀😀😀😀", 4);
    assert.equal([...cut].length, 4);
    assert.ok(cut.endsWith("…"));
  });
});

describe("parse options", () => {
  it("fall back to light and medium", () => {
    assert.equal(parseBadgeTheme("dark"), "dark");
    assert.equal(parseBadgeTheme("DARK"), "light");
    assert.equal(parseBadgeTheme(null), "light");
    assert.equal(parseBadgeSize("sm"), "sm");
    assert.equal(parseBadgeSize("xl"), "md");
    assert.equal(parseBadgeSize(undefined), "md");
  });
});

describe("renderBadgeSvg", () => {
  it("shows the IDENTITI mark text and the name", () => {
    for (const size of ["md", "sm"] as const) {
      const svg = renderBadgeSvg(plain, { size });
      assert.ok(svg.startsWith("<svg xmlns=\"http://www.w3.org/2000/svg\""));
      assert.ok(svg.endsWith("</svg>"));
      assert.match(visibleText(svg), /IDENTITI/);
      assert.match(visibleText(svg), /Asha Rao/);
    }
  });

  it("never implies verification when nothing is verified", () => {
    for (const size of ["md", "sm"] as const) {
      for (const theme of ["light", "dark"] as const) {
        const svg = renderBadgeSvg(plain, { size, theme });
        assert.match(svg, /Profile on IDENTITI/);
        assert.doesNotMatch(svg, /verif/i);
        assert.doesNotMatch(svg, /<circle/, "no tick");
      }
    }
  });

  it("shows exactly the true verifications", () => {
    const svg = renderBadgeSvg(verified);
    assert.match(svg, /Identity verified · Employment verified/);
    assert.doesNotMatch(svg, /Trade verified|GST verified|KYC verified|Profile on IDENTITI/);
    assert.match(svg, /<circle/);
    assert.match(renderBadgeSvg(verified, { size: "sm" }), /Identity verified \+1/);
  });

  it("labels demonstration records in both sizes", () => {
    for (const size of ["md", "sm"] as const) {
      assert.match(visibleText(renderBadgeSvg({ ...verified, demo: true }, { size })), /DEMO/);
      assert.doesNotMatch(visibleText(renderBadgeSvg(verified, { size })), /DEMO/i);
    }
  });

  it("escapes hostile names everywhere they appear", () => {
    const name = `"><script>alert(1)</script>&'`;
    for (const size of ["md", "sm"] as const) {
      const svg = renderBadgeSvg({ name, verifications: ["Identity verified"], demo: true }, { size });
      assert.doesNotMatch(svg, /<script/i);
      assert.doesNotMatch(svg, /aria-label="[^"]*"[^ >/]/, "attribute is not broken out of");
      assert.match(svg, /&lt;script&gt;/);
      // Every ampersand starts one of the five entities this renderer writes.
      assert.doesNotMatch(svg, /&(?!amp;|lt;|gt;|quot;|#39;)/);
    }
  });

  it("uses no scripts, external resources or foreign content", () => {
    const svg = renderBadgeSvg({ ...verified, demo: true }, { theme: "dark" });
    assert.doesNotMatch(svg, /<script|<foreignObject|<image|href=|url\(http|@import|on[a-z]+=/i);
  });

  it("themes and sizes differ as documented", () => {
    assert.deepEqual(dimensions(renderBadgeSvg(plain)).height, 64);
    assert.deepEqual(dimensions(renderBadgeSvg(plain, { size: "sm" })).height, 28);
    assert.match(renderBadgeSvg(plain), /fill="#ffffff" stroke="#d9dce6"/);
    assert.match(renderBadgeSvg(plain, { theme: "dark" }), /fill="#0b1224"/);
  });

  it("grows with the text and caps very long names", () => {
    const short = dimensions(renderBadgeSvg({ ...plain, name: "Al" })).width;
    const long = dimensions(renderBadgeSvg({ ...plain, name: "Alexandria Constructions Private Ltd" })).width;
    const huge = dimensions(renderBadgeSvg({ ...plain, name: "W".repeat(500) })).width;
    assert.ok(long > short);
    assert.ok(huge < 700, String(huge));
    assert.ok(estimateTextWidth("WWWW", 10) > estimateTextWidth("iiii", 10));
  });
});

describe("small badge layout", () => {
  const demo = { ...verified, demo: true };

  it("flows the name, tick and status as one text so they cannot overprint each other", () => {
    const svg = renderBadgeSvg(verified, { size: "sm" });
    const flow = /<text[^>]*>(?:<tspan[^>]*>[^<]*<\/tspan>){3}<\/text>/.exec(svg);
    assert.ok(flow, "one <text> holding name, tick and status");
    assert.match(flow[0], /Asha Rao<\/tspan><tspan dx="\d+"[^>]*>\u2713<\/tspan><tspan dx="\d+"[^>]*>Identity verified \+1/);
    // Nothing after the flowing text depends on where it ends.
    assert.ok(svg.endsWith(`${flow[0]}</svg>`));
  });

  it("draws the tick only for a true verification", () => {
    assert.match(renderBadgeSvg(verified, { size: "sm" }), /\u2713/);
    assert.doesNotMatch(renderBadgeSvg(plain, { size: "sm" }), /\u2713/);
  });

  it("puts the Demo pill before the name, where it cannot be pushed out", () => {
    const svg = renderBadgeSvg(demo, { size: "sm" });
    assert.ok(svg.indexOf(">DEMO<") > 0);
    assert.ok(svg.indexOf(">DEMO<") < svg.indexOf("Asha Rao</tspan>"));
  });

  it("pins the fixed labels to their width in both sizes", () => {
    for (const size of ["md", "sm"] as const) {
      const svg = renderBadgeSvg(demo, { size });
      assert.match(svg, /textLength="\d+" lengthAdjust="spacing"[^>]*>IDENTITI</);
      assert.match(svg, /textLength="\d+" lengthAdjust="spacing"[^>]*>DEMO</);
      // Names and status lines are never stretched or squeezed.
      assert.doesNotMatch(svg, /textLength[^>]*>(?:Asha|Identity)/);
    }
  });

  it("reserves at least as much width for semibold text as the estimate gives", () => {
    const name = "Raghavendra Venkataraman";
    const width = dimensions(renderBadgeSvg({ ...plain, name }, { size: "sm" })).width;
    assert.ok(width >= 28 + estimateTextWidth("IDENTITI", 9, 1.4) + estimateTextWidth(name, 11));
  });
});

describe("badge caching", () => {
  it("is shared-cacheable for five minutes", () => {
    assert.match(BADGE_CACHE_CONTROL, /\bpublic\b/);
    assert.match(BADGE_CACHE_CONTROL, /s-maxage=300/);
  });

  it("cannot keep a revoked claim alive for long", () => {
    const seconds = (key: string) => Number(new RegExp(`(?:^|[ ,])${key}=(\\d+)`).exec(BADGE_CACHE_CONTROL)?.[1] ?? Number.NaN);
    assert.ok(seconds("max-age") <= 60);
    assert.ok(seconds("stale-while-revalidate") <= 60);
    assert.ok(seconds("max-age") + seconds("s-maxage") + seconds("stale-while-revalidate") <= 600);
    assert.doesNotMatch(BADGE_CACHE_CONTROL, /stale-if-error/);
  });
});
