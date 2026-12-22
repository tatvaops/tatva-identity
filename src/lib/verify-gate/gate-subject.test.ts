import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { PublicProfile } from "@/lib/types/identity";
import { loadGateSubjectWith, type GateReads } from "./gate-subject";

const NOW = new Date("2026-12-14T10:12:00Z");

const profile = (over: Partial<PublicProfile> = {}) =>
  ({
    id: "11111111-1111-4111-8111-111111111111",
    handle: "ravi-kumar",
    fullName: "Ravi Kumar",
    avatarPath: null,
    headline: "Site supervisor",
    specialisation: null,
    professionalTitle: null,
    currentOrganisationId: "org-1",
    experienceVisibleTo: "public",
    identityVerified: true,
    employmentVerified: false,
    ...over,
  }) as unknown as PublicProfile;

function reads(over: Partial<GateReads> = {}): GateReads & { calls: string[] } {
  const calls: string[] = [];
  const base: GateReads = {
    async profileByHandle() {
      calls.push("profile");
      return { ok: true, data: profile() };
    },
    async renamedHandle() {
      calls.push("renamed");
      return null;
    },
    async publicCredentials() {
      calls.push("credentials");
      return { ok: true, data: [] };
    },
    async experiences() {
      calls.push("experiences");
      return { ok: true, data: [] };
    },
    async organisationName() {
      calls.push("organisation");
      return { id: "org-1", name: "Acme Builders" };
    },
  };
  return Object.assign({ ...base, ...over }, { calls });
}

describe("gate subject loader", () => {
  it("builds the card from the reads it is given", async () => {
    const loaded = await loadGateSubjectWith(reads(), "ravi-kumar", NOW);
    assert.equal(loaded.status, "ok");
    if (loaded.status !== "ok") return;
    assert.equal(loaded.subject.fullName, "Ravi Kumar");
    assert.equal(loaded.subject.summary.headline, "1 of 2 checks verified");
    assert.deepEqual(loaded.subject.employer, { name: "Acme Builders", role: null, basis: "profile" });
    assert.equal(loaded.subject.checkedAt, "14 Dec 2026, 15:42 IST");
    assert.equal(loaded.subject.checkedAtIso, "2026-12-14T10:12:00.000Z");
  });

  // The public_profiles view returns an admin-hidden row to its own signed-in
  // owner. The gate reads anonymously (see load.ts), so that row is absent
  // here, and an absent row must give "missing" with no data, whoever asks.
  it("gives a hidden or unknown passport as missing, with no data and no further reads", async () => {
    const r = reads({ profileByHandle: async () => ({ ok: true, data: null }) });
    assert.deepEqual(await loadGateSubjectWith(r, "ravi-kumar", NOW), { status: "missing" });
    assert.deepEqual(r.calls, ["renamed"]);
  });

  it("refuses a malformed handle before any read", async () => {
    const r = reads();
    assert.deepEqual(await loadGateSubjectWith(r, "../admin", NOW), { status: "missing" });
    assert.deepEqual(r.calls, []);
  });

  it("follows a renamed handle", async () => {
    const r = reads({ profileByHandle: async () => ({ ok: true, data: null }), renamedHandle: async () => "ravi-k" });
    assert.deepEqual(await loadGateSubjectWith(r, "ravi-kumar", NOW), { status: "moved", handle: "ravi-k" });
    const loop = reads({ profileByHandle: async () => ({ ok: true, data: null }), renamedHandle: async () => "ravi-kumar" });
    assert.deepEqual(await loadGateSubjectWith(loop, "ravi-kumar", NOW), { status: "missing" });
  });

  it("retries a failed profile read once, then reports unavailable", async () => {
    let attempts = 0;
    const flaky = reads({
      profileByHandle: async () => (++attempts === 1 ? { ok: false } : { ok: true, data: profile() }),
    });
    assert.equal((await loadGateSubjectWith(flaky, "ravi-kumar", NOW)).status, "ok");
    assert.equal(attempts, 2);

    attempts = 0;
    const down = reads({ profileByHandle: async () => (attempts++, { ok: false }) });
    assert.deepEqual(await loadGateSubjectWith(down, "ravi-kumar", NOW), { status: "unavailable" });
    assert.equal(attempts, 2);
  });

  it("never shows a partial checklist when a credential or experience read fails", async () => {
    const noCreds = reads({ publicCredentials: async () => ({ ok: false }) });
    assert.deepEqual(await loadGateSubjectWith(noCreds, "ravi-kumar", NOW), { status: "unavailable" });
    const noExp = reads({ experiences: async () => ({ ok: false }) });
    assert.deepEqual(await loadGateSubjectWith(noExp, "ravi-kumar", NOW), { status: "unavailable" });
  });

  it("does not read or show the employer when experience is not public", async () => {
    const r = reads({ profileByHandle: async () => ({ ok: true, data: profile({ experienceVisibleTo: "connections" } as Partial<PublicProfile>) }) });
    const loaded = await loadGateSubjectWith(r, "ravi-kumar", NOW);
    assert.equal(loaded.status, "ok");
    if (loaded.status === "ok") assert.equal(loaded.subject.employer, null);
    assert.deepEqual(r.calls, ["credentials"]);
  });
});
