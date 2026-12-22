import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  OG_ACCENTS,
  humanise,
  joinParts,
  monogram,
  ogNameText,
  ogSafeText,
  organisationMonogram,
  pickAccent,
  selectChips,
  titleScale,
  truncateText,
} from "@/lib/og/og-text";

describe("ogSafeText", () => {
  it("collapses whitespace and trims", () => {
    assert.equal(ogSafeText("  Ravi \n\t Kumar\u00a0 "), "Ravi Kumar");
  });

  it("keeps accented Latin and typographic punctuation", () => {
    assert.equal(ogSafeText("Caf\u00e9 Zo\u00eb \u2013 \u201cstudio\u201d"), "Caf\u00e9 Zo\u00eb \u2013 \u201cstudio\u201d");
  });

  it("drops emoji and scripts the bundled font cannot draw, so no font is fetched", () => {
    assert.equal(ogSafeText("Asha \u{1F477} \u0906\u0936\u093e Builders"), "Asha Builders");
    assert.equal(ogSafeText("\u0906\u0936\u093e"), "");
  });

  it("spells out the rupee sign and bullets", () => {
    assert.equal(ogSafeText("\u20b9 40,000 \u2022 Pune"), "Rs 40,000 - Pune");
  });

  it("removes the soft hyphen and other invisible characters without leaving a gap", () => {
    assert.equal(ogSafeText("Wood\u00adwork super\u200bvisor\u200d\ufeff"), "Woodwork supervisor");
  });

  it("drops the Latin letters the bundled font has no glyph for", () => {
    assert.equal(ogSafeText("Abc\u0138def gh\u017fij\u0114"), "Abcdef ghij");
  });

  it("tidies the punctuation that stripped text leaves behind", () => {
    assert.equal(ogSafeText("Rajesh (\u0930\u093e\u091c\u0947\u0936) Kumar"), "Rajesh Kumar");
    assert.equal(ogSafeText("\u092c\u0922\u093c\u0908 \u00b7 Carpenter \u{1F600}"), "Carpenter");
    assert.equal(ogSafeText("Carpenter / \u092c\u0922\u093c\u0908"), "Carpenter");
    assert.equal(ogSafeText("Pune, \u092a\u0941\u0923\u0947, India"), "Pune, India");
    assert.equal(ogSafeText("Asha [\u{1F477}] Builders - \u{1F3D7}"), "Asha Builders");
  });

  it("leaves the author's own punctuation alone when nothing was stripped", () => {
    assert.equal(ogSafeText("- Carpenter ()"), "- Carpenter ()");
    assert.equal(ogSafeText("Job opening - closed"), "Job opening - closed");
    assert.equal(ogSafeText("M/s. A, B & Co."), "M/s. A, B & Co.");
  });

  it("is empty when most of the line could not be drawn", () => {
    assert.equal(ogSafeText("\u0930\u093e\u091c\u0947\u0936 \u0915\u0941\u092e\u093e\u0930 K"), "");
    assert.equal(ogSafeText("\u092a\u0941\u0923\u0947"), "");
    // Emoji are not letters: dropping them never empties a Latin line.
    assert.equal(ogSafeText("\u{1F477}\u{1F477}\u{1F477} Asha"), "Asha");
  });

  it("is stable when applied twice", () => {
    for (const value of ["Rajesh (\u0930\u093e\u091c\u0947\u0936) Kumar \u20b9", "\u20b9 40,000 \u2022 Pune", "\u092c\u0922\u093c\u0908 \u00b7 Carpenter"]) {
      assert.equal(ogSafeText(ogSafeText(value)), ogSafeText(value));
      assert.equal(ogNameText(ogNameText(value)), ogNameText(value));
    }
  });

  it("is empty for nothing", () => {
    assert.equal(ogSafeText(null), "");
    assert.equal(ogSafeText(undefined), "");
    assert.equal(ogSafeText(""), "");
  });
});

describe("ogNameText", () => {
  it("drops a rupee sign instead of spelling it out", () => {
    assert.equal(ogNameText("Rajesh (\u0930\u093e\u091c\u0947\u0936) Kumar \u20b9"), "Rajesh Kumar");
    assert.equal(ogNameText("\u20b9 Savings Interiors"), "Savings Interiors");
  });

  it("otherwise matches ogSafeText", () => {
    assert.equal(ogNameText("Caf\u00e9 Zo\u00eb & Sons (Pvt.) Ltd"), "Caf\u00e9 Zo\u00eb & Sons (Pvt.) Ltd");
    assert.equal(ogNameText(null), "");
  });
});

describe("truncateText", () => {
  it("returns short text unchanged", () => {
    assert.equal(truncateText("Site engineer", 40), "Site engineer");
  });

  it("cuts at a word boundary and never exceeds the limit", () => {
    const out = truncateText("Senior interior fit-out supervisor for commercial projects", 30);
    assert.ok(out.length <= 30);
    assert.ok(out.endsWith("\u2026"));
    assert.equal(out, "Senior interior fit-out\u2026");
  });

  it("hard-cuts one long word", () => {
    const out = truncateText("A".repeat(50), 10);
    assert.equal(out, `${"A".repeat(9)}\u2026`);
  });

  it("handles empty input and tiny limits", () => {
    assert.equal(truncateText(null, 10), "");
    assert.equal(truncateText("Hello", 0), "");
    assert.equal(truncateText("Hello", 1), "\u2026");
  });
});

describe("organisationMonogram", () => {
  it("uses the first two words, like the organisation's tile on the site", () => {
    assert.equal(organisationMonogram("Demonstration contractor 35 \u2014 Pune"), "DC");
    assert.equal(organisationMonogram("Coastal Grid Erectors"), "CG");
    assert.equal(organisationMonogram("Tatva"), "TA");
  });

  it("falls back when nothing can be drawn", () => {
    assert.equal(organisationMonogram("\u0906\u0936\u093e"), "I");
    assert.equal(organisationMonogram(null, "?"), "?");
  });
});

describe("monogram", () => {
  it("uses first and last initials", () => {
    assert.equal(monogram("ravi kumar sharma"), "RS");
    assert.equal(monogram("Tatva"), "T");
  });

  it("ignores punctuation-only words and undrawable scripts", () => {
    assert.equal(monogram("& Sons (Pvt.) Ltd"), "SL");
    assert.equal(monogram("\u0906\u0936\u093e"), "I");
    assert.equal(monogram(null, "?"), "?");
  });

  it("never takes an initial from a spelled-out rupee sign", () => {
    assert.equal(monogram("Rajesh (\u0930\u093e\u091c\u0947\u0936) Kumar \u20b9"), "RK");
  });
});

describe("pickAccent", () => {
  it("is stable for the same seed and always from the palette", () => {
    const a = pickAccent("3f2b8c1e-7d4a-4f6b-9a1c-2e5d8f0b7c3a");
    assert.deepEqual(a, pickAccent("3f2b8c1e-7d4a-4f6b-9a1c-2e5d8f0b7c3a"));
    assert.ok(OG_ACCENTS.includes(a));
    assert.ok(OG_ACCENTS.includes(pickAccent(null)));
  });

  it("spreads different seeds over more than one colour", () => {
    const seen = new Set(Array.from({ length: 40 }, (_, index) => pickAccent(`seed-${index}`).from));
    assert.ok(seen.size > 1);
  });
});

describe("selectChips", () => {
  it("keeps only flags that are strictly true", () => {
    assert.deepEqual(
      selectChips([
        { label: "Identity verified", active: true },
        { label: "Employment verified", active: false },
        { label: "Trade verified", active: null },
        { label: "GST verified", active: undefined },
        { label: "KYC verified", active: "true" },
        { label: "Verified project", active: 1 },
      ]),
      ["Identity verified"],
    );
  });

  it("returns nothing when no flag is true", () => {
    assert.deepEqual(selectChips([{ label: "Identity verified", active: false }]), []);
    assert.deepEqual(selectChips([]), []);
  });

  it("drops repeats and respects the limit", () => {
    const all = ["A", "A", "B", "C", "D"].map((label) => ({ label, active: true }));
    assert.deepEqual(selectChips(all), ["A", "B", "C"]);
    assert.deepEqual(selectChips(all, 2), ["A", "B"]);
  });
});

describe("joinParts", () => {
  it("joins what is present without repeats", () => {
    assert.equal(joinParts(["Baner", "Pune", null, "", "pune"]), "Baner, Pune");
    assert.equal(joinParts(["Pune", "Permanent"], " - "), "Pune - Permanent");
  });

  it("is null when nothing is present", () => {
    assert.equal(joinParts([null, undefined, "  "]), null);
  });
});

describe("humanise", () => {
  it("turns enum values into labels", () => {
    assert.equal(humanise("general_contractor"), "General contractor");
    assert.equal(humanise(null), null);
    assert.equal(humanise(" "), null);
  });
});

describe("titleScale", () => {
  it("shrinks long titles and widens their budget", () => {
    const short = titleScale("Ravi Kumar", true);
    const long = titleScale("Ravi Kumar ".repeat(8), true);
    assert.ok(short.fontSize > long.fontSize);
    assert.ok(long.maxChars > short.maxChars);
  });

  it("leaves room for three lines of a long title beside a cover photo", () => {
    for (const title of [
      "Four-storey residence, structure to handover in Indiranagar",
      "Prestige Lakeside Habitat Clubhouse Interiors Phase Two",
    ]) {
      assert.equal(truncateText(title, titleScale(title, false).maxChars), title);
    }
    assert.ok(titleScale("A".repeat(200), false).maxChars <= 72);
  });

  it("uses smaller type beside a cover photo", () => {
    assert.ok(titleScale("Ravi Kumar", false).fontSize < titleScale("Ravi Kumar", true).fontSize);
  });
});
