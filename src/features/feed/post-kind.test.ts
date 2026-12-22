import assert from "node:assert/strict";
import { test } from "node:test";
import { POST_TYPE_LABEL } from "@/lib/domain/post-types";
import { postKind } from "./post-kind";

test("plain updates carry no chip", () => {
  assert.equal(postKind("update"), null);
  assert.equal(postKind(""), null);
  assert.equal(postKind("   "), null);
  assert.equal(postKind(null), null);
  assert.equal(postKind(undefined), null);
});

test("openings are brand chips, everything else is neutral", () => {
  for (const type of ["hiring", "job_vacancy", "gig_requirement"]) {
    assert.equal(postKind(type)?.tone, "brand", type);
  }
  for (const type of ["site_progress", "project_completion", "case_study", "product_service", "skill_achievement"]) {
    assert.equal(postKind(type)?.tone, "neutral", type);
  }
});

test("a credential post never borrows the verified look", () => {
  const kind = postKind("certification");
  assert.deepEqual(kind, { label: "Credential", icon: "award", tone: "neutral" });
});

test("the composer's specific types keep their own words", () => {
  assert.equal(postKind("site_progress")?.label, "Site progress");
  assert.equal(postKind("project_completion")?.label, "Project completion");
  assert.equal(postKind("before_after")?.label, "Before and after");
  assert.equal(postKind("job_vacancy")?.label, "Job opening");
});

test("every type the composer can store has a chip or is a plain update", () => {
  for (const type of Object.keys(POST_TYPE_LABEL)) {
    const kind = postKind(type);
    if (type === "update") assert.equal(kind, null);
    else {
      assert.ok(kind, type);
      assert.notEqual(kind.icon, null, `${type} should have an icon`);
      assert.doesNotMatch(kind.label, /_/, type);
    }
  }
});

test("unknown and seeded types read as words, never raw keys", () => {
  assert.deepEqual(postKind("project_update"), { label: "Project update", icon: "flag", tone: "neutral" });
  assert.deepEqual(postKind("announcement"), { label: "Announcement", icon: "megaphone", tone: "neutral" });
  assert.deepEqual(postKind("safety_drill"), { label: "Safety drill", icon: null, tone: "neutral" });
  assert.deepEqual(postKind("mep_handover"), { label: "MEP handover", icon: null, tone: "neutral" });
});

test("lookups are case-insensitive and ignore prototype names", () => {
  assert.equal(postKind("HIRING")?.label, "Hiring");
  assert.deepEqual(postKind("constructor"), { label: "Constructor", icon: null, tone: "neutral" });
  assert.deepEqual(postKind("__proto__"), { label: "Proto", icon: null, tone: "neutral" });
});
