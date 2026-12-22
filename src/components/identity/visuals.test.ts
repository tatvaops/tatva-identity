import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { InitialsAvatar, OrgMonogram, orgInitials } from "./visuals";

describe("orgInitials", () => {
  it("uses the first two words, so names that differ only at the end keep one mark", () => {
    assert.equal(orgInitials("Demonstration contractor 35 \u2014 Pune"), "DC");
    assert.equal(orgInitials("Demonstration materials 25 \u2014 Lighting"), "DM");
    assert.equal(orgInitials("Lumen Atelier"), "LA");
  });

  it("uses two letters of a single word and ignores punctuation", () => {
    assert.equal(orgInitials("Vertex"), "VE");
    assert.equal(orgInitials("  L&T Construction "), "LT");
  });

  it("takes one letter from each word of a name in an Indian script", () => {
    assert.equal(orgInitials("\u0928\u093f\u0930\u094d\u092e\u093e\u0923 \u0915\u0902\u092a\u0928\u0940"), "\u0928\u0915");
  });

  it("falls back to a neutral dot when there is no name", () => {
    assert.equal(orgInitials(""), "\u00b7");
    assert.equal(orgInitials(null), "\u00b7");
    assert.equal(orgInitials(undefined), "\u00b7");
  });
});

describe("OrgMonogram", () => {
  it("derives the mark from the name", () => {
    const html = renderToStaticMarkup(createElement(OrgMonogram, { name: "Demonstration contractor 35 \u2014 Pune" }));
    assert.match(html, />DC</);
  });

  it("keeps explicit initials from a square InitialsAvatar (legacy callers)", () => {
    const html = renderToStaticMarkup(
      createElement(InitialsAvatar, { initials: "DP", hue: 10, className: "rounded-lg" }),
    );
    assert.match(html, /org-monogram/);
    assert.match(html, />DP</);
  });
});
