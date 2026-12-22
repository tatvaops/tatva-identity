import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FeatureFlagsProvider } from "@/components/providers/feature-flags-provider";
import { ProfileVCardButton, offersVCard, type ProfileVCardContact } from "./profile-vcard";

const LIVE_ID = "7d1f0c2e-5b7a-4c39-9e0f-2a6b8c4d1e3f";
/** The platform seed and the network seed id shapes (see src/lib/domain/demo.ts). */
const DEMO_IDS = ["a0000000-0000-4000-8000-000000000001", "b2100000-0000-4000-8000-00000000001e"];

function contact(id?: string): ProfileVCardContact {
  return {
    id,
    fullName: "Asha Rao",
    handle: "asha-rao",
    occupationMode: "white_collar",
    headline: "Site engineer",
    city: "Pune",
    state: "Maharashtra",
    country: "India",
    website: null,
  };
}

describe("offersVCard", () => {
  it("offers a contact card for a live profile", () => {
    assert.equal(offersVCard(contact(LIVE_ID)), true);
  });

  it("never offers one for a demonstration record, from either seed", () => {
    for (const id of DEMO_IDS) assert.equal(offersVCard(contact(id)), false, id);
  });

  it("keeps the card for a caller that passes no id, as before", () => {
    assert.equal(offersVCard(contact(undefined)), true);
  });
});

describe("ProfileVCardButton", () => {
  it("shows Save contact on a live profile", () => {
    const html = renderToStaticMarkup(createElement(ProfileVCardButton, { contact: contact(LIVE_ID) }));
    assert.match(html, /Save contact/);
    assert.match(html, /for Asha Rao \(\.vcf contact card\)/);
  });

  it("renders nothing on a demonstration profile, so no fake person lands in an address book", () => {
    for (const id of DEMO_IDS) {
      assert.equal(renderToStaticMarkup(createElement(ProfileVCardButton, { contact: contact(id) })), "", id);
    }
  });

  it("stays hidden while the operator switch is off", () => {
    const flags: ComponentProps<typeof FeatureFlagsProvider>["value"] = { "profile-vcard-download": false };
    const html = renderToStaticMarkup(
      createElement(
        FeatureFlagsProvider,
        // The child goes in createElement's third argument (react/no-children-prop), so the props object has none.
        { value: flags } as ComponentProps<typeof FeatureFlagsProvider>,
        createElement(ProfileVCardButton, { contact: contact(LIVE_ID) }),
      ),
    );
    assert.equal(html, "");
  });
});
