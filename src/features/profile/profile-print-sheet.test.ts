import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DEMO_DESCRIPTION } from "@/lib/domain/demo";
import type { PublicProfile } from "@/lib/types/identity";
import { ProfilePrintSheet } from "./profile-print-sheet";

const LIVE_ID = "7d1f0c2e-5b7a-4c39-9e0f-2a6b8c4d1e3f";
/** The platform seed and the network seed id shapes (see src/lib/domain/demo.ts). */
const DEMO_IDS = ["a0000000-0000-4000-8000-000000000001", "b2100000-0000-4000-8000-00000000001e"];
const NOW = new Date("2026-12-10T06:00:00Z");

function profile(overrides: Partial<PublicProfile> = {}): PublicProfile {
  return {
    id: LIVE_ID,
    handle: "asha-rao",
    fullName: "Asha Rao",
    headline: "Site engineer",
    about: null,
    avatarPath: null,
    coverPath: null,
    occupationMode: "white_collar",
    professionalTitle: null,
    classification: null,
    workerPassportId: null,
    currentOrganisationId: null,
    city: "Pune",
    state: "Maharashtra",
    country: "India",
    locality: null,
    languages: [],
    preferredWorkLocations: [],
    workPreference: null,
    availabilityStatus: "not_looking",
    willingToRelocate: false,
    willingToTravel: false,
    arrangement: "on_site",
    preferredRoles: [],
    preferredCities: [],
    website: null,
    emailVisibleTo: "none",
    aboutVisibleTo: "public",
    locationVisibleTo: "public",
    availabilityVisibleTo: "public",
    connectionsVisibleTo: "public",
    activityVisibleTo: "public",
    projectsVisibleTo: "public",
    experienceVisibleTo: "public",
    yearsExperience: null,
    specialisation: null,
    industriesServed: [],
    professionalInterests: [],
    identityVerified: false,
    employmentVerified: false,
    tradeVerified: false,
    ...overrides,
  };
}

/**
 * The sheet is wrapped in a client portal that renders nothing on the server, so render what it
 * wraps: exactly what reaches the printer.
 */
async function printed(input: Parameters<typeof ProfilePrintSheet>[0]): Promise<string> {
  const element = await ProfilePrintSheet(input);
  assert.ok(isValidElement(element), "the sheet renders while profile-print-one-pager is on (its default)");
  return renderToStaticMarkup((element as ReactElement<{ children: ReactNode }>).props.children);
}

const count = (html: string, needle: string) => html.split(needle).length - 1;

describe("ProfilePrintSheet demonstration label", () => {
  it("labels a demonstration profile at the top, beside the name and in the footer", async () => {
    for (const id of DEMO_IDS) {
      const html = await printed({ profile: profile({ id }), now: NOW });
      assert.match(html, /data-print-demo=""/, id);
      // Banner above the header, and again in the footer of the last page.
      assert.equal(count(html, DEMO_DESCRIPTION), 2, id);
      // The chip inside the name heading.
      assert.match(html, /<h2[^>]*>Asha Rao<span[^>]*>Demo<\/span><\/h2>/, id);
      assert.match(html, /Scan for the demonstration profile/, id);
      assert.doesNotMatch(html, /Scan for the live profile/, id);
    }
  });

  it("prints a live profile with no demonstration wording", async () => {
    const html = await printed({ profile: profile(), now: NOW });
    assert.doesNotMatch(html, /data-print-demo/);
    assert.equal(count(html, DEMO_DESCRIPTION), 0);
    assert.match(html, /<h2[^>]*>Asha Rao<\/h2>/);
    assert.match(html, /Scan for the live profile/);
  });

  it("dates the sheet in India time, not the server's UTC day", async () => {
    // 19:00 UTC on 22 December is 00:30 on 23 December in India.
    const html = await printed({ profile: profile(), now: new Date("2026-12-22T19:00:00Z") });
    assert.match(html, /Generated 23 December 2026 from IDENTITI/);
  });
});
