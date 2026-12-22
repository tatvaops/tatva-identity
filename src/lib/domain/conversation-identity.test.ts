import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buyerSidePeerName,
  conversationIdentity,
  isOrganisationThread,
  undeliverableNotice,
  type ConversationIdentityInput,
} from "@/lib/domain/conversation-identity";

const ORG_ID = "6b1f0c52-8d3e-4b7a-9c1d-2e3f4a5b6c7d";
const organisation = {
  id: ORG_ID,
  name: "Aurum Habitat",
  slug: "aurum-habitat",
  logoPath: "logos/aurum.png",
  href: "/service-brands/aurum-habitat",
};
const owner = { id: "owner-id", name: "Asha Rao", avatarPath: "avatars/asha.png", href: "/professionals/asha" };
const buyer = { id: "buyer-id", name: "Rohan  Mehta", avatarPath: null, href: "/professionals/rohan" };

function thread(overrides: Partial<ConversationIdentityInput> = {}): ConversationIdentityInput {
  return {
    kind: "enquiry",
    storedTitle: "Aurum Habitat",
    organisationId: ORG_ID,
    memberCount: 2,
    peer: owner,
    organisation,
    viewerOnOrganisationSide: false,
    ...overrides,
  };
}

describe("conversationIdentity", () => {
  it("the buyer sees the business: its name, logo and page", () => {
    const identity = conversationIdentity(thread());
    assert.equal(identity.title, "Aurum Habitat");
    assert.equal(identity.avatarPath, "logos/aurum.png");
    assert.equal(identity.avatarShape, "square");
    assert.equal(identity.href, "/service-brands/aurum-habitat");
    assert.equal(identity.viewerSide, "buyer");
    assert.equal(identity.subtitle, null);
    assert.equal(identity.undeliverable, false);
  });

  it("the organisation side sees the buyer, with the organisation underneath", () => {
    const identity = conversationIdentity(thread({ peer: buyer, viewerOnOrganisationSide: true }));
    assert.equal(identity.title, "Rohan Mehta");
    assert.equal(identity.subtitle, "Enquiry · Aurum Habitat");
    assert.equal(identity.avatarShape, "round");
    assert.equal(identity.href, "/professionals/rohan");
    assert.equal(identity.viewerSide, "organisation");
    const plain = conversationIdentity(thread({ kind: "organisation", peer: buyer, viewerOnOrganisationSide: true }));
    assert.equal(plain.subtitle, "Organisation · Aurum Habitat");
  });

  it("a hidden organisation falls back to the stored title, with nothing to open", () => {
    const identity = conversationIdentity(thread({ organisation: null, storedTitle: "Aurum Habitat (old name)" }));
    assert.equal(identity.title, "Aurum Habitat (old name)");
    assert.equal(identity.href, null);
    assert.equal(identity.avatarPath, null);
    assert.equal(identity.avatarShape, "square");
  });

  it("a one-member organisation thread is undeliverable", () => {
    const identity = conversationIdentity(thread({ memberCount: 1, peer: null }));
    assert.equal(identity.undeliverable, true);
    assert.equal(identity.title, "Aurum Habitat");
    assert.match(undeliverableNotice("Aurum Habitat"), /^Nobody at Aurum Habitat can read this conversation yet/);
    assert.match(undeliverableNotice(null), /^Nobody at this organisation/);
  });

  it("person threads are unchanged", () => {
    const identity = conversationIdentity(
      thread({ kind: "person", organisationId: null, organisation: null, storedTitle: "Old title", peer: owner }),
    );
    assert.deepEqual(identity, {
      title: "Asha Rao",
      subtitle: null,
      avatarPath: "avatars/asha.png",
      avatarShape: "round",
      href: "/professionals/asha",
      viewerSide: null,
      organisation: null,
      undeliverable: false,
    });
    assert.equal(conversationIdentity(thread({ kind: "job", peer: null, storedTitle: "Site engineer" })).title, "Site engineer");
  });

  it("only organisation and enquiry threads with an organisation count", () => {
    assert.equal(isOrganisationThread("enquiry", ORG_ID), true);
    assert.equal(isOrganisationThread("organisation", ORG_ID), true);
    assert.equal(isOrganisationThread("enquiry", null), false);
    assert.equal(isOrganisationThread("job", ORG_ID), false);
  });
});

describe("buyerSidePeerName", () => {
  it("names the person Block and Report act on, with the business the heading shows", () => {
    assert.equal(buyerSidePeerName("Asha  Rao", "Aurum Habitat"), "Asha Rao (Aurum Habitat)");
    assert.equal(buyerSidePeerName("Asha Rao", null), "Asha Rao");
  });

  it("never stands the business in for the person", () => {
    assert.equal(buyerSidePeerName(null, "Aurum Habitat"), "the person who replies for Aurum Habitat");
    assert.equal(buyerSidePeerName("  ", "  "), "this person");
  });
});
