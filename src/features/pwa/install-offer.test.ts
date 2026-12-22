import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  EMPTY_INSTALL_MEMORY,
  MAX_INSTALL_OFFERS,
  installOfferAllowedOn,
  installOfferVariant,
  isIosDevice,
  localDay,
  markDismissed,
  markInstalled,
  markOffered,
  parseInstallMemory,
  recordMemberVisit,
  type InstallMemory,
} from "@/features/pwa/install-offer";

const secondDay: InstallMemory = { ...EMPTY_INSTALL_MEMORY, visitDays: 2, lastVisitDay: "2026-12-22" };

function decide(overrides: Partial<Parameters<typeof installOfferVariant>[0]> = {}) {
  return installOfferVariant({
    memory: secondDay,
    platform: "prompt",
    standalone: false,
    trigger: "visit",
    member: true,
    pathname: "/jobs",
    ...overrides,
  });
}

describe("recordMemberVisit", () => {
  it("counts each day once", () => {
    let memory = recordMemberVisit(EMPTY_INSTALL_MEMORY, "2026-12-21");
    memory = recordMemberVisit(memory, "2026-12-21");
    assert.equal(memory.visitDays, 1);
    memory = recordMemberVisit(memory, "2026-12-22");
    assert.equal(memory.visitDays, 2);
    assert.equal(memory.lastVisitDay, "2026-12-22");
  });
});

describe("installOfferVariant", () => {
  it("offers on a member's second day, once", () => {
    assert.equal(decide(), "prompt");
    assert.equal(decide({ memory: { ...secondDay, visitDays: 1 } }), null);
    assert.equal(decide({ member: false }), null);
    assert.equal(decide({ memory: markOffered(secondDay) }), null);
  });

  it("offers right after the card is saved, even on the first day", () => {
    const firstDay = { ...EMPTY_INSTALL_MEMORY, visitDays: 1 };
    assert.equal(decide({ memory: firstDay, trigger: "card-saved" }), "prompt");
    assert.equal(decide({ memory: markOffered(firstDay), trigger: "card-saved" }), "prompt");
  });

  it("stops after the cap, a dismissal or an install", () => {
    let capped = secondDay;
    for (let index = 0; index < MAX_INSTALL_OFFERS; index += 1) capped = markOffered(capped);
    assert.equal(decide({ memory: capped, trigger: "card-saved" }), null);
    assert.equal(decide({ memory: markDismissed(secondDay, new Date()), trigger: "card-saved" }), null);
    assert.equal(decide({ memory: markInstalled(secondDay, new Date()), trigger: "card-saved" }), null);
  });

  it("shows the iPhone steps once, ever", () => {
    assert.equal(decide({ platform: "ios" }), "ios");
    assert.equal(decide({ platform: "ios", trigger: "card-saved", memory: markOffered(secondDay) }), null);
  });

  it("stays quiet without a way to install, inside the app, without a trigger or on quiet pages", () => {
    assert.equal(decide({ platform: "none" }), null);
    assert.equal(decide({ standalone: true }), null);
    assert.equal(decide({ trigger: null }), null);
    assert.equal(decide({ pathname: "/verify/ravi-kumar" }), null);
    assert.equal(decide({ pathname: "/offline" }), null);
  });
});

describe("installOfferAllowedOn", () => {
  it("keeps the offer off the gate check, sign-in, onboarding, admin, embeds and the card", () => {
    for (const path of ["/verify", "/verify/ravi", "/auth/sign-in", "/onboarding", "/admin/features", "/embed/person/x", "/offline"]) {
      assert.equal(installOfferAllowedOn(path), false, path);
    }
    for (const path of ["/", "/passport", "/jobs", "/verifyish", "/offline-help"]) {
      assert.equal(installOfferAllowedOn(path), true, path);
    }
    assert.equal(installOfferAllowedOn(null), false);
  });
});

describe("isIosDevice", () => {
  it("recognises iPhones and iPads that report a Mac", () => {
    assert.equal(isIosDevice({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)" }), true);
    assert.equal(isIosDevice({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", platform: "MacIntel", maxTouchPoints: 5 }), true);
    assert.equal(isIosDevice({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", platform: "MacIntel", maxTouchPoints: 0 }), false);
    assert.equal(isIosDevice({ userAgent: "Mozilla/5.0 (Linux; Android 14; SM-A146B)" }), false);
  });
});

describe("parseInstallMemory and localDay", () => {
  it("reads stored memory defensively", () => {
    assert.deepEqual(parseInstallMemory(null), EMPTY_INSTALL_MEMORY);
    assert.deepEqual(parseInstallMemory("{bad"), EMPTY_INSTALL_MEMORY);
    assert.deepEqual(
      parseInstallMemory(JSON.stringify({ visitDays: -3, lastVisitDay: "yesterday", offers: 1.7, dismissedAt: "never", installedAt: null })),
      { ...EMPTY_INSTALL_MEMORY, offers: 1 },
    );
    const stored = { visitDays: 4, lastVisitDay: "2026-12-20", offers: 1, dismissedAt: "2026-12-20T09:00:00.000Z", installedAt: null };
    assert.deepEqual(parseInstallMemory(JSON.stringify(stored)), stored);
  });

  it("formats the device's own date", () => {
    assert.equal(localDay(new Date(2026, 0, 5, 23, 30)), "2026-01-05");
  });
});
