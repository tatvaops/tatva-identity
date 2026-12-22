import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DRAFT_MAX_AGE_MS,
  coerceGigDraft,
  coerceJobDraft,
  parseStoredDraft,
  postingDraftKey,
  serializeDraft,
} from "@/lib/domain/posting-ui-draft";
import type { GigDraft, JobDraft } from "@/lib/domain/posting-ui-readiness";

const initialJob: JobDraft = {
  organisationId: "org-1",
  title: "",
  city: "",
  employmentType: "permanent",
  experienceLabel: "",
  salaryLabel: "",
  skills: "",
  description: "",
  responsibilities: "",
  requirements: "",
  easyApply: false,
};

const initialGig: GigDraft = {
  organisationId: "org-1",
  title: "",
  siteName: "",
  trade: "",
  shiftLabel: "",
  payLabel: "",
  startLabel: "",
  seats: "",
  duration: "1_shift",
  description: "",
  projectId: "",
  distanceKm: "",
};

const NOW = 1_800_000_000_000;
const coerceJob = (raw: unknown) => coerceJobDraft(raw, initialJob);

describe("posting drafts", () => {
  it("keys drafts per kind and listing", () => {
    assert.equal(postingDraftKey("job"), "identiti:posting-draft:v1:job:new");
    assert.equal(postingDraftKey("gig", "abc"), "identiti:posting-draft:v1:gig:abc");
  });

  it("scopes drafts to the signed-in user", () => {
    assert.equal(postingDraftKey("job", undefined, "user-a"), "identiti:posting-draft:v1:u-user-a:job:new");
    assert.equal(postingDraftKey("gig", "abc", "user-a"), "identiti:posting-draft:v1:u-user-a:gig:abc");
    assert.notEqual(postingDraftKey("job", undefined, "user-a"), postingDraftKey("job", undefined, "user-b"));
    assert.notEqual(postingDraftKey("job", undefined, "user-a"), postingDraftKey("job"));
  });

  it("round-trips a saved draft", () => {
    const values = { ...initialJob, title: "Site engineer", easyApply: true };
    const parsed = parseStoredDraft(serializeDraft(values, NOW - 1000), coerceJob, initialJob, NOW);
    assert.deepEqual(parsed, { savedAt: NOW - 1000, values });
  });

  it("ignores missing, broken, stale and unchanged drafts", () => {
    assert.equal(parseStoredDraft(null, coerceJob, initialJob, NOW), null);
    assert.equal(parseStoredDraft("{not json", coerceJob, initialJob, NOW), null);
    assert.equal(parseStoredDraft(JSON.stringify({ values: initialJob }), coerceJob, initialJob, NOW), null);
    const stale = serializeDraft({ ...initialJob, title: "Old" }, NOW - DRAFT_MAX_AGE_MS - 1);
    assert.equal(parseStoredDraft(stale, coerceJob, initialJob, NOW), null);
    assert.equal(parseStoredDraft(serializeDraft(initialJob, NOW), coerceJob, initialJob, NOW), null);
  });

  it("drops unknown fields and invalid enum values", () => {
    const job = coerceJobDraft({ title: "X", employmentType: "forever", easyApply: "yes", extra: 1 }, initialJob);
    assert.equal(job?.employmentType, "permanent");
    assert.equal(job?.easyApply, false);
    assert.equal(job && "extra" in job, false);
    const gig = coerceGigDraft({ duration: "1_week", seats: 4 }, initialGig);
    assert.equal(gig?.duration, "1_week");
    assert.equal(gig?.seats, "");
    assert.equal(coerceGigDraft(null, initialGig), null);
  });
});
