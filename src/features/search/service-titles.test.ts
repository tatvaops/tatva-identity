import assert from "node:assert/strict";
import { test } from "node:test";
import { serviceTitles } from "./service-titles";

test("a named service leads, with its organisation underneath", () => {
  assert.deepEqual(serviceTitles({ name: "Terrace waterproofing", organisationName: "Acme Builders" }), {
    title: "Terrace waterproofing",
    secondary: "Acme Builders",
  });
});

test("a generic demonstration name gives way to the organisation", () => {
  assert.deepEqual(
    serviceTitles({ name: "Waterproofing \u2014 demonstration offering", organisationName: "Demonstration contractor 35" }),
    { title: "Demonstration contractor 35", secondary: "Waterproofing \u2014 demonstration offering" },
  );
  assert.equal(serviceTitles({ name: "Painting - Demonstration Offering", organisationName: "Org" }).title, "Org");
});

test("without an organisation the service name stays the title", () => {
  assert.deepEqual(serviceTitles({ name: "Flooring \u2014 demonstration offering" }), {
    title: "Flooring \u2014 demonstration offering",
    secondary: null,
  });
  assert.deepEqual(serviceTitles({ name: "Flooring", organisationName: "  " }), { title: "Flooring", secondary: null });
});
