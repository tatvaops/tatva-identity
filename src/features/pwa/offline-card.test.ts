import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildOfflineCard,
  cardCheckPath,
  displayCheckUrl,
  formatSavedAt,
  isCardCheckUrl,
  isSafePhotoDataUrl,
  newerCardSwitch,
  offlineCardPayload,
  parseCardSwitch,
  parseOfflineCard,
  shouldStoreCardSwitch,
  type OfflineCardPayload,
} from "@/features/pwa/offline-card";

const LIVE_ID = "7d1f0c2e-5b7a-4c39-9e0f-2a6b8c4d1e3f";
const DEMO_ID = "a0000000-0000-4000-8000-000000000001";
const PHOTO = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAEBAQ==";

function profile(overrides: Partial<Parameters<typeof offlineCardPayload>[0]> = {}) {
  return {
    id: LIVE_ID,
    handle: "ravi-kumar",
    fullName: "Ravi Kumar",
    headline: "Site mason, 12 years",
    specialisation: "Brick and block work",
    professionalTitle: "skilled_trade" as const,
    city: "Pune",
    ...overrides,
  };
}

function payload(overrides: Partial<OfflineCardPayload> = {}): OfflineCardPayload {
  return {
    handle: "ravi-kumar",
    name: "Ravi Kumar",
    role: "Site mason",
    city: "Pune",
    photoUrl: null,
    demo: false,
    checkPath: "/verify/ravi-kumar",
    ...overrides,
  };
}

describe("offlineCardPayload", () => {
  it("builds the public card with the gate check link", () => {
    const card = offlineCardPayload(profile(), { gateCheck: true, photoUrl: "https://x.supabase.co/storage/v1/object/public/a.jpg" });
    assert.deepEqual(card, {
      handle: "ravi-kumar",
      name: "Ravi Kumar",
      role: "Site mason, 12 years",
      city: "Pune",
      photoUrl: "https://x.supabase.co/storage/v1/object/public/a.jpg",
      demo: false,
      checkPath: "/verify/ravi-kumar",
    });
  });

  it("falls back to the specialisation, then the title category, for the trade line", () => {
    assert.equal(offlineCardPayload(profile({ headline: "  " }), { gateCheck: true, photoUrl: null })?.role, "Brick and block work");
    assert.equal(
      offlineCardPayload(profile({ headline: null, specialisation: null }), { gateCheck: true, photoUrl: null })?.role,
      "Skilled trade",
    );
    assert.equal(
      offlineCardPayload(profile({ headline: null, specialisation: null, professionalTitle: null }), { gateCheck: true, photoUrl: null })?.role,
      null,
    );
  });

  it("keeps a city the privacy rules already removed off the card", () => {
    assert.equal(offlineCardPayload(profile({ city: null }), { gateCheck: true, photoUrl: null })?.city, null);
  });

  it("labels demonstration records", () => {
    assert.equal(offlineCardPayload(profile({ id: DEMO_ID }), { gateCheck: true, photoUrl: null })?.demo, true);
  });

  it("links the public passport when the gate check is switched off", () => {
    assert.equal(offlineCardPayload(profile(), { gateCheck: false, photoUrl: null })?.checkPath, "/passport/ravi-kumar");
  });

  it("refuses a card without a name or handle, and photo links that are not http(s)", () => {
    assert.equal(offlineCardPayload(profile({ fullName: " " }), { gateCheck: true, photoUrl: null }), null);
    assert.equal(offlineCardPayload(profile({ handle: "" }), { gateCheck: true, photoUrl: null }), null);
    assert.equal(offlineCardPayload(profile(), { gateCheck: true, photoUrl: "javascript:alert(1)" })?.photoUrl, null);
  });
});

describe("cardCheckPath", () => {
  it("uses the gate check only for handles it accepts", () => {
    assert.equal(cardCheckPath("ravi-kumar", true), "/verify/ravi-kumar");
    assert.equal(cardCheckPath("documents", true), "/passport/documents");
    assert.equal(cardCheckPath("ravi kumar", true), "/passport/ravi%20kumar");
  });
});

describe("buildOfflineCard and parseOfflineCard", () => {
  const savedAt = new Date("2026-12-22T10:12:00.000Z");

  it("stores an absolute link on the site's origin and reads it back unchanged", () => {
    const card = buildOfflineCard(payload(), { origin: "https://identiti.example", savedAt, photo: PHOTO });
    assert.ok(card);
    assert.equal(card.checkUrl, "https://identiti.example/verify/ravi-kumar");
    assert.equal(card.savedAt, "2026-12-22T10:12:00.000Z");
    assert.equal(card.photo, PHOTO);
    assert.deepEqual(parseOfflineCard(JSON.stringify(card)), card);
  });

  it("drops a photo that is not a small image data URL", () => {
    assert.equal(buildOfflineCard(payload(), { origin: "https://identiti.example", savedAt, photo: "https://evil.example/a.png" })?.photo, null);
    assert.equal(buildOfflineCard(payload(), { origin: "https://identiti.example", savedAt, photo: "data:image/svg+xml;base64,PHN2Zz4=" })?.photo, null);
  });

  it("reads nothing from malformed or tampered storage", () => {
    const good = buildOfflineCard(payload(), { origin: "https://identiti.example", savedAt, photo: null });
    assert.ok(good);
    assert.equal(parseOfflineCard(null), null);
    assert.equal(parseOfflineCard(undefined), null);
    assert.equal(parseOfflineCard("not json"), null);
    assert.equal(parseOfflineCard(JSON.stringify({ ...good, v: 2 })), null);
    assert.equal(parseOfflineCard(JSON.stringify({ ...good, name: "" })), null);
    assert.equal(parseOfflineCard(JSON.stringify({ ...good, checkUrl: "javascript:alert(1)" })), null);
    assert.equal(parseOfflineCard(JSON.stringify({ ...good, checkUrl: "https://identiti.example/jobs/1" })), null);
    assert.equal(parseOfflineCard(JSON.stringify({ ...good, savedAt: "yesterday" })), null);
    // A bad optional field is dropped rather than shown.
    assert.equal(parseOfflineCard(JSON.stringify({ ...good, photo: "data:text/html;base64,PGI+" }))?.photo, null);
    assert.equal(parseOfflineCard(JSON.stringify({ ...good, demo: "yes" }))?.demo, false);
  });
});

describe("isCardCheckUrl", () => {
  it("accepts only gate check and passport links over http(s)", () => {
    assert.equal(isCardCheckUrl("https://identiti.example/verify/ravi-kumar"), true);
    assert.equal(isCardCheckUrl("http://localhost:3100/passport/ravi-kumar"), true);
    assert.equal(isCardCheckUrl("https://identiti.example/verify/ravi-kumar?next=x"), false);
    assert.equal(isCardCheckUrl("https://user:pw@identiti.example/verify/ravi-kumar"), false);
    assert.equal(isCardCheckUrl("ftp://identiti.example/verify/ravi-kumar"), false);
    assert.equal(isCardCheckUrl("https://identiti.example/verify/a/b"), false);
    assert.equal(isCardCheckUrl(42), false);
  });
});

describe("isSafePhotoDataUrl", () => {
  it("accepts small base64 JPEG, PNG and WebP only", () => {
    assert.equal(isSafePhotoDataUrl(PHOTO), true);
    assert.equal(isSafePhotoDataUrl("data:image/png;base64,iVBORw0KGgo="), true);
    assert.equal(isSafePhotoDataUrl("data:image/svg+xml;base64,PHN2Zz4="), false);
    assert.equal(isSafePhotoDataUrl(`data:image/jpeg;base64,${"A".repeat(250_000)}`), false);
  });
});

describe("formatSavedAt and displayCheckUrl", () => {
  it("prints the saved time in Indian English", () => {
    assert.equal(formatSavedAt("2026-12-22T10:12:00.000Z", "Asia/Kolkata"), "22 Dec 2026, 3:42 pm");
    assert.equal(formatSavedAt("nonsense"), "");
  });

  it("prints the QR link without its scheme", () => {
    assert.equal(displayCheckUrl("https://identiti.example/verify/ravi-kumar"), "identiti.example/verify/ravi-kumar");
  });
});

describe("card switch readings", () => {
  it("follows the newest reading", () => {
    const fromCachedPage = { on: true, at: 1_000 };
    const fromLaterPage = { on: false, at: 5_000 };
    assert.deepEqual(newerCardSwitch(fromCachedPage, fromLaterPage), fromLaterPage);
    assert.deepEqual(newerCardSwitch(fromLaterPage, fromCachedPage), fromLaterPage);
    assert.deepEqual(newerCardSwitch(fromCachedPage, null), fromCachedPage);
  });

  it("never lets an older page overwrite a newer reading", () => {
    assert.equal(shouldStoreCardSwitch(null, { on: true, at: 1 }), true);
    assert.equal(shouldStoreCardSwitch({ on: false, at: 5 }, { on: true, at: 1 }), false);
    assert.equal(shouldStoreCardSwitch({ on: false, at: 5 }, { on: true, at: 9 }), true);
    assert.equal(shouldStoreCardSwitch({ on: true, at: 5 }, { on: true, at: 5 }), false);
  });

  it("parses stored readings defensively", () => {
    assert.deepEqual(parseCardSwitch(JSON.stringify({ on: false, at: 12 })), { on: false, at: 12 });
    assert.equal(parseCardSwitch("{}"), null);
    assert.equal(parseCardSwitch("null"), null);
    assert.equal(parseCardSwitch("nope"), null);
    assert.equal(parseCardSwitch(JSON.stringify({ on: "yes", at: 12 })), null);
  });
});
