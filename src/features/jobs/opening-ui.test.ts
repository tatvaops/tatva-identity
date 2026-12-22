import assert from "node:assert/strict";
import { test } from "node:test";
import { gigRowFacts, jobRowFacts } from "./opening-ui";

const job = {
  city: "Pune",
  employmentType: "permanent" as const,
  experienceLabel: "4+ years",
  salaryLabel: "₹6–8 L per year",
  skills: ["Architecture", "Revit", "Site coordination", "AutoCAD"],
};

test("a job row says city, type and experience, with skills only on wider screens", () => {
  const facts = jobRowFacts(job, "Meridian Axis Infra");
  assert.deepEqual(
    facts.map((fact) => [fact.text, fact.only ?? "all"]),
    [
      ["Pune", "all"],
      ["Permanent", "all"],
      ["4+ years", "all"],
      ["Architecture, Revit, Site coordination +1", "wide"],
    ],
  );
});

test("a job row never prints seed filler or a city its organisation's name already ends with", () => {
  const facts = jobRowFacts(
    { ...job, city: "Bengaluru", experienceLabel: "Demonstration band", skills: [] },
    "Demonstration studio 3 — Bengaluru",
  );
  assert.deepEqual(
    facts.map((fact) => fact.text),
    ["Permanent"],
  );
});

const gig = {
  siteName: "Baner office fit-out",
  trade: "Electrical",
  shiftLabel: "Day shift",
  payLabel: "₹900 per day",
  startLabel: "Monday",
  duration: "1_week",
  distanceKm: 2,
  seats: 3,
};

test("a gig row leads with site, trade and shift, keeps seats for phones and leaves the distance out", () => {
  const facts = gigRowFacts(gig, "Aurum Habitat");
  const texts = facts.map((fact) => fact.text);
  assert.deepEqual(texts.slice(0, 3), ["Baner office fit-out", "Electrical", "Day shift"]);
  assert.ok(facts.slice(0, 3).every((fact) => fact.only === undefined), "the first three facts show on every screen");
  assert.ok(facts.filter((fact) => fact.text === "Monday").every((fact) => fact.only === "wide"));
  const seats = facts.find((fact) => fact.text === "3 seats left");
  assert.deepEqual(seats, { text: "3 seats left", tone: "brand", only: "phone" });
  assert.ok(!texts.some((text) => /km/.test(text)), "no distance on the list row");
});

test("a full gig marks its seats as a warning", () => {
  const facts = gigRowFacts({ ...gig, seats: 0 }, null);
  assert.deepEqual(facts.at(-1), { text: "All seats filled", tone: "warning", only: "phone" });
});

test("a gig of seed filler only has no facts", () => {
  const facts = gigRowFacts(
    {
      siteName: "Demonstration site 4",
      trade: null,
      shiftLabel: null,
      payLabel: "Demonstration pay label",
      startLabel: "Next demonstration window",
      duration: null,
      distanceKm: null,
      seats: null,
    },
    "Demonstration contractor 34 — Mumbai",
  );
  assert.deepEqual(facts, []);
});
