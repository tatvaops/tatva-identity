import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ProjectCard } from "@/components/cards/entity-cards";
import { isDemoRecordId } from "@/lib/domain/demo";
import type { NetworkProject } from "@/lib/types/identity";

const DEMO_ID = "a0000000-0000-4000-8000-000000000001";

function project(overrides: Partial<NetworkProject>): NetworkProject {
  return {
    id: "3f1c2a7e-5b7d-4c1e-9f55-0a1b2c3d4e5f",
    slug: "sample-site",
    name: "Sample site",
    type: "civil_works",
    status: "in_progress",
    city: "Pune",
    locality: null,
    verified: true,
    coverImageUrl: null,
    ...overrides,
  } as NetworkProject;
}

describe("ProjectCard", () => {
  it("labels status and type in sentence case, as the project page does", () => {
    const html = renderToStaticMarkup(<ProjectCard project={project({})} />);
    assert.match(html, />In progress</);
    assert.doesNotMatch(html, /capitalize/);
    assert.match(html, /Civil works/);
    assert.doesNotMatch(html, /civil_works|in_progress/);
  });

  it("leaves an already labelled type unchanged", () => {
    const html = renderToStaticMarkup(<ProjectCard project={project({ type: "Civil works" })} />);
    assert.match(html, /Pune · Civil works/);
  });

  it("shows the verified chip on a real record", () => {
    assert.match(renderToStaticMarkup(<ProjectCard project={project({})} />), />Verified</);
  });

  it("never shows a verified chip beside the Demo label", () => {
    const html = renderToStaticMarkup(<ProjectCard project={project({ id: DEMO_ID })} />);
    assert.equal(isDemoRecordId(DEMO_ID), true);
    assert.match(html, /Demo/);
    assert.doesNotMatch(html, />Verified</);
  });
});
