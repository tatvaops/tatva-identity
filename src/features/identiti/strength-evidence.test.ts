import assert from "node:assert/strict";
import { test } from "node:test";
import { isPlaceholderOperatorNote, operatorNoteFootnote, strengthEvidence, strengthEvidenceLine } from "./strength-evidence";

test("seed placeholder notes are recognised and real notes are not", () => {
  assert.equal(isPlaceholderOperatorNote("Stored demonstration summary. Public profile will hide this until the evidence threshold is met."), true);
  assert.equal(isPlaceholderOperatorNote("Demonstration AI pulse from labelled forum excerpts. This is not a live scrape."), true);
  assert.equal(isPlaceholderOperatorNote("  demonstration ai pulse"), true);
  assert.equal(isPlaceholderOperatorNote("Site visit on 4 Dec: QC notes match the two featured projects."), false);
  assert.equal(isPlaceholderOperatorNote("We stored demonstration summary sheets at the depot."), false);
  assert.equal(isPlaceholderOperatorNote(""), false);
  assert.equal(isPlaceholderOperatorNote(null), false);
});

test("a review claim is rebuilt from the verified review count, never the typed number", () => {
  const none = strengthEvidence({ metric_label: "18 verified reviews mention this", operatorEntered: false }, 0);
  assert.equal(none.claim, "No verified reviews on file yet");
  assert.equal(none.source, "Self-declared by the brand");
  assert.equal(strengthEvidence({ metric_label: "18 verified reviews mention this", operatorEntered: false }, 3).claim, "3 verified reviews on file");
  assert.equal(strengthEvidence({ metric_label: "Top review score", operatorEntered: false }, 1).claim, "1 verified review on file");
  assert.equal(strengthEvidence({ metric_label: "40 reviews", operatorEntered: false }, null).claim, "No verified reviews on file yet");
  assert.equal(strengthEvidence({ metric_label: "40 reviews", operatorEntered: false }, Number.NaN).claim, "No verified reviews on file yet");
});

test("other claims are kept as typed and always carry their source", () => {
  const typed = strengthEvidence({ metric_label: " QC notes on both featured projects ", operatorEntered: true }, 0);
  assert.equal(typed.claim, "QC notes on both featured projects");
  assert.equal(typed.source, "Recorded by TatvaOps operations, not independently verified");
  const bare = strengthEvidence({ metric_label: null, operatorEntered: false }, 9);
  assert.equal(bare.claim, null);
  assert.equal(bare.source, "Self-declared by the brand");
});

test("the row line names the source first and never attributes the review count to it", () => {
  const rebuilt = strengthEvidenceLine(strengthEvidence({ metric_label: "18 verified reviews mention this", operatorEntered: false }, 0));
  assert.equal(rebuilt, "Strength self-declared by the brand. No verified reviews on file yet.");
  assert.doesNotMatch(rebuilt, /·/);
  assert.equal(
    strengthEvidenceLine(strengthEvidence({ metric_label: "40 reviews", operatorEntered: true }, 2)),
    "Strength recorded by TatvaOps operations, not independently verified. 2 verified reviews on file.",
  );
  assert.equal(
    strengthEvidenceLine(strengthEvidence({ metric_label: "QC notes on both featured projects", operatorEntered: false }, 0)),
    "Self-declared by the brand: QC notes on both featured projects",
  );
  assert.equal(strengthEvidenceLine(strengthEvidence({ metric_label: null, operatorEntered: false }, 5)), "Self-declared by the brand.");
});

test("the operator footnote never asserts what the note calls itself", () => {
  const neutral = "Any mention of AI is part of the typed text: no AI model wrote or summarised this note, and it is not a customer review.";
  const ai = operatorNoteFootnote("Demonstration AI pulse from labelled forum excerpts.", "9 Dec 2026");
  assert.equal(ai, `Typed in by TatvaOps operations on 9 Dec 2026. ${neutral}`);
  for (const note of [
    "This is not an AI summary; site teams were present on both visits.",
    "Uses AI-assisted clash detection on MEP drawings.",
    "AI summary of the last three handovers.",
  ]) {
    const footnote = operatorNoteFootnote(note, null);
    assert.equal(footnote, `Typed in by TatvaOps operations. ${neutral}`);
    assert.doesNotMatch(footnote, /calls itself|AI pulse/);
  }
  const plain = operatorNoteFootnote("Site teams were present on both visits.", null);
  assert.equal(plain, "Typed in by TatvaOps operations. No AI model wrote or summarised it, and it is not a customer review.");
  assert.doesNotMatch(operatorNoteFootnote("Paid on time, maintained the site.", null), /mention of AI/);
});
