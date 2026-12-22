import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ENTRY_DRAFT_MAX_AGE_MS,
  countWords,
  entryDraftKey,
  isDraftMeaningful,
  parseEntryDraft,
  readingMinutes,
  serializeEntryDraft,
  summarizeEntries,
} from "./journal-ui-draft";

describe("journal entry drafts", () => {
  const now = 1_800_000_000_000;

  it("round-trips a meaningful draft", () => {
    const raw = serializeEntryDraft({
      fields: { title: "Slab poured", content: "Level 3 slab", week_number: "12" },
      media: [{ type: "image", url: "user/photo.jpg" }],
      savedAt: now - 1000,
    });
    const draft = parseEntryDraft(raw, now);
    assert.ok(draft);
    assert.equal(draft.fields.title, "Slab poured");
    assert.equal(draft.fields.week_number, "12");
    assert.equal(draft.media.length, 1);
  });

  it("ignores malformed, stale and default-only drafts", () => {
    assert.equal(parseEntryDraft(null, now), null);
    assert.equal(parseEntryDraft("{not json", now), null);
    assert.equal(parseEntryDraft(JSON.stringify({ fields: { title: "x" } }), now), null);
    const stale = serializeEntryDraft({ fields: { title: "Old" }, media: [], savedAt: now - ENTRY_DRAFT_MAX_AGE_MS - 1 });
    assert.equal(parseEntryDraft(stale, now), null);
    const defaultsOnly = serializeEntryDraft({
      fields: { entry_type: "Execution Update", risk_level: "low", week_number: "3" },
      media: [],
      savedAt: now,
    });
    assert.equal(parseEntryDraft(defaultsOnly, now), null);
  });

  it("drops unknown fields and invalid media", () => {
    const raw = JSON.stringify({
      fields: { title: "Kept", injected: "<script>", content: 42 },
      media: [{ type: "image", url: "" }, { type: "pdf", url: "a" }, { type: "video", url: "https://youtu.be/x" }],
      savedAt: now,
    });
    const draft = parseEntryDraft(raw, now);
    assert.ok(draft);
    assert.deepEqual(Object.keys(draft.fields), ["title"]);
    assert.equal(draft.media.length, 1);
    assert.equal(draft.media[0].type, "video");
  });

  it("scopes the storage key to the journal", () => {
    assert.notEqual(entryDraftKey("a"), entryDraftKey("b"));
  });

  it("scopes the storage key to the member as well", () => {
    assert.notEqual(entryDraftKey("a", "user-1"), entryDraftKey("a", "user-2"));
    assert.notEqual(entryDraftKey("a", "user-1"), entryDraftKey("a"));
    assert.notEqual(entryDraftKey("a", "user-1"), entryDraftKey("b", "user-1"));
    assert.equal(entryDraftKey("a", null), entryDraftKey("a"));
  });

  it("treats media alone as meaningful", () => {
    assert.equal(isDraftMeaningful({ fields: {}, media: [{ type: "image", url: "x" }] }), true);
    assert.equal(isDraftMeaningful({ fields: { title: "   " }, media: [] }), false);
  });
});

describe("word counts", () => {
  it("counts words, not punctuation", () => {
    assert.equal(countWords(""), 0);
    assert.equal(countWords("   "), 0);
    assert.equal(countWords("Rebar delivered — 12 t, on time."), 6);
    assert.equal(countWords("स्लैब डाला गया"), 3);
  });

  it("rounds reading time up to a minute", () => {
    assert.equal(readingMinutes(0), 0);
    assert.equal(readingMinutes(10), 1);
    assert.equal(readingMinutes(660), 3);
  });
});

describe("entry summary", () => {
  it("summarises weeks and high-risk entries", () => {
    assert.deepEqual(summarizeEntries([]), { total: 0, highRisk: 0, firstWeek: null, lastWeek: null });
    assert.deepEqual(
      summarizeEntries([
        { id: "a", weekNumber: 9, title: "A", riskLevel: "high" },
        { id: "b", weekNumber: 2, title: "B", riskLevel: "low" },
        { id: "c", weekNumber: 5, title: "C", riskLevel: "high" },
      ]),
      { total: 3, highRisk: 2, firstWeek: 2, lastWeek: 9 },
    );
  });
});
