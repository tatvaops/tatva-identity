import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  GIG_LIMITS,
  JOB_LIMITS,
  gigReadiness,
  jobReadiness,
  readinessSummary,
  splitPostingList,
  validateGigDraft,
  validateJobDraft,
  type GigDraft,
  type JobDraft,
} from "@/lib/domain/posting-ui-readiness";
import { gigPostSchema, jobPostSchema } from "@/lib/domain/workspace-schemas";

const ORG = "6f1c1f8e-2a4b-4c1d-9e3f-1a2b3c4d5e6f";

const job = (over: Partial<JobDraft> = {}): JobDraft => ({
  organisationId: ORG,
  title: "Site engineer",
  city: "",
  employmentType: "permanent",
  experienceLabel: "",
  salaryLabel: "",
  skills: "",
  description: "",
  responsibilities: "",
  requirements: "",
  easyApply: false,
  ...over,
});

const gig = (over: Partial<GigDraft> = {}): GigDraft => ({
  organisationId: ORG,
  title: "Bar bender",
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
  ...over,
});

describe("posting validation", () => {
  it("accepts a minimal job and gig", () => {
    assert.deepEqual(validateJobDraft(job()), {});
    assert.deepEqual(validateGigDraft(gig()), {});
  });

  it("asks for a title with a friendly example", () => {
    assert.match(validateJobDraft(job({ title: "  " })).title ?? "", /Add a job title/);
    assert.match(validateGigDraft(gig({ title: "" })).title ?? "", /Add a gig title/);
    assert.match(validateJobDraft(job({ title: "A" })).title ?? "", /at least 2/);
  });

  it("says how far over a limit a field is", () => {
    const errors = validateJobDraft(job({ city: "x".repeat(JOB_LIMITS.city + 3) }));
    assert.match(errors.city ?? "", /3 over/);
  });

  it("checks gig seats and distance are numbers", () => {
    assert.ok(validateGigDraft(gig({ seats: "four" })).seats);
    assert.ok(validateGigDraft(gig({ seats: "12345" })).seats);
    assert.equal(validateGigDraft(gig({ seats: "0" })).seats, undefined);
    assert.ok(validateGigDraft(gig({ distanceKm: "near" })).distanceKm);
    assert.equal(validateGigDraft(gig({ distanceKm: "3.5" })).distanceKm, undefined);
  });

  it("agrees with the server schemas at every limit", () => {
    for (const [key, limit] of Object.entries(JOB_LIMITS)) {
      const atLimit = job({ [key]: "x".repeat(limit) } as Partial<JobDraft>);
      const overLimit = job({ [key]: "x".repeat(limit + 1) } as Partial<JobDraft>);
      assert.equal(jobPostSchema.safeParse(atLimit).success, true, `${key} at limit`);
      assert.equal(jobPostSchema.safeParse(overLimit).success, false, `${key} over limit`);
      assert.ok(validateJobDraft(overLimit)[key], `${key} flagged`);
    }
    for (const [key, limit] of Object.entries(GIG_LIMITS)) {
      if (key === "seats" || key === "distanceKm") continue;
      const atLimit = gig({ [key]: "x".repeat(limit) } as Partial<GigDraft>);
      const overLimit = gig({ [key]: "x".repeat(limit + 1) } as Partial<GigDraft>);
      assert.equal(gigPostSchema.safeParse(atLimit).success, true, `${key} at limit`);
      assert.equal(gigPostSchema.safeParse(overLimit).success, false, `${key} over limit`);
      assert.ok(validateGigDraft(overLimit)[key], `${key} flagged`);
    }
  });

  it("passes the server schema whenever the client finds no errors", () => {
    const filled = gig({ seats: "4", distanceKm: "12.5", payLabel: "₹900 per day" });
    assert.deepEqual(validateGigDraft(filled), {});
    assert.equal(gigPostSchema.safeParse(filled).success, true);
  });
});

describe("posting readiness", () => {
  it("splits lists the way the server does", () => {
    assert.deepEqual(splitPostingList("AutoCAD, BBS;\nRevit ,"), ["AutoCAD", "BBS", "Revit"]);
  });

  it("counts filled details and flags the required title", () => {
    const empty = readinessSummary(jobReadiness(job({ title: "" })));
    assert.equal(empty.done, 0);
    assert.deepEqual(empty.missingRequired, ["Job title"]);
    const full = readinessSummary(
      jobReadiness(
        job({
          city: "Pune",
          salaryLabel: "₹6–9 L per year",
          skills: "AutoCAD",
          description: "x".repeat(120),
          responsibilities: "Run site",
          requirements: "B.E. Civil",
        }),
      ),
    );
    assert.equal(full.done, full.total);
    assert.equal(full.percent, 100);
  });

  it("only counts a valid seat number as done", () => {
    const seats = (value: string) => gigReadiness(gig({ seats: value })).find((check) => check.field === "seats")?.done;
    assert.equal(seats("3"), true);
    assert.equal(seats("0"), true);
    assert.equal(seats("many"), false);
  });
});
