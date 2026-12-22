import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { TATVA_DEV_MEDIA_HOST, tatvaMediaHosts, tatvaMediaUrl } from "@/lib/tatva-ops/media";
import { TATVA_MAX_LIST_PAGES } from "@/lib/tatva-ops/paths";
import {
  fetchTatvaVendor,
  fetchTatvaVendorAddress,
  findTatvaVendorByPhone,
  listAllTatvaVendors,
  listTatvaVendors,
  matchTatvaVendorByPhone,
} from "@/lib/tatva-ops/vendors";

/**
 * The vendor, credential and picture rules of the TatvaOps integration brief, checked against a stand-in for TatvaOps:
 * nothing here reaches the network. Sign-in code requests are covered with the sign-in code.
 */

const VENDOR_A = "6aabc6b4807b2da6c9fb0cb1";
const VENDOR_B = "6aabc6b4807b2da6c9fb0cb2";
const VENDOR_C = "6aabc6b4807b2da6c9fb0cb3";
const NAMES = ["TATVA_SERVICE_TOKEN", "TATVA_VENDOR_API_KEY", "TATVA_PM_USERS_API_KEY", "TATVA_MEDIA_HOSTS", "TATVA_STACK"] as const;
/** An opaque access token, as a signed-in caller on this stack would hold. */
const CALLER_TOKEN = "caller-access-token-0123456789";
/** A token whose issuer names the production TatvaOps host, while these tests run on the Dev stack. */
const OTHER_STACK_TOKEN = [JSON.stringify({ alg: "none" }), JSON.stringify({ iss: "https://opsapi.withtatva.ai" })]
  .map((part) => Buffer.from(part).toString("base64url"))
  .concat("signature")
  .join(".");

type Call = { url: string; method: string; headers: Record<string, string>; body: unknown };
let calls: Call[] = [];
let answer: (url: string) => { status: number; body: unknown } = () => ({ status: 200, body: {} });
const realFetch = globalThis.fetch;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  calls = [];
  for (const name of NAMES) {
    saved[name] = process.env[name];
    delete process.env[name];
  }
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({
      url,
      method: init?.method ?? "GET",
      headers: Object.fromEntries(new Headers(init?.headers).entries()),
      body: typeof init?.body === "string" ? JSON.parse(init.body) : null,
    });
    const { status, body } = answer(url);
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = realFetch;
  for (const name of NAMES) {
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
  }
});

const vendorPage = (page: number, pages: number, vendors: Array<{ id: string; phone: string; archived?: boolean }>) => ({
  success: true,
  data: {
    vendors: vendors.map((v) => ({ vendor: { _id: v.id, companyName: `Vendor ${v.id.slice(-1)}`, phoneNumber: v.phone, isArchived: v.archived ?? false }, services: [] })),
    pagination: { page, limit: 100, total: pages * vendors.length, pages },
  },
});

const pageOf = (url: string) => Number(/page=(\d+)/.exec(url)?.[1]);

describe("vendor catalog", () => {
  it("uses the service token as Bearer, and never an API key", async () => {
    process.env.TATVA_SERVICE_TOKEN = "service-token";
    process.env.TATVA_VENDOR_API_KEY = "vendor-key";
    answer = () => ({ status: 200, body: vendorPage(1, 1, [{ id: VENDOR_A, phone: "9876543210" }]) });
    const listed = await listTatvaVendors(1, 100);
    assert.equal(listed.ok, true);
    assert.equal(calls[0].url, "https://devopsapi.withtatva.ai/vendor/api/vendors?page=1&limit=100");
    assert.equal(calls[0].headers.authorization, "Bearer service-token");
    assert.equal(calls[0].headers["x-api-key"], undefined);
    if (listed.ok) {
      assert.equal(listed.pagination?.total, 1);
      assert.equal(listed.items[0].id, VENDOR_A);
    }
    await fetchTatvaVendor(VENDOR_A);
    assert.equal(calls[1].url, `https://devopsapi.withtatva.ai/vendor/api/vendors/${VENDOR_A}`);
    assert.equal(calls[1].headers.authorization, "Bearer service-token");
    assert.equal(calls[1].headers["x-api-key"], undefined);
  });

  it("sends no API key in place of a missing service token, and keeps vendor detail closed", async () => {
    process.env.TATVA_VENDOR_API_KEY = "vendor-key";
    process.env.TATVA_PM_USERS_API_KEY = "users-key";
    answer = () => ({ status: 200, body: vendorPage(1, 1, [{ id: VENDOR_A, phone: "9876543210" }]) });
    await listTatvaVendors(1, 100);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].headers.authorization, undefined);
    assert.equal(calls[0].headers["x-api-key"], undefined);
    assert.equal(await fetchTatvaVendor(VENDOR_A), null);
    assert.equal(calls.length, 1);
  });

  it("refuses an id that is not a TatvaOps ObjectId without calling TatvaOps", async () => {
    process.env.TATVA_SERVICE_TOKEN = "service-token";
    assert.equal(await fetchTatvaVendor("v1"), null);
    assert.equal(await fetchTatvaVendor("../users/api/users"), null);
    assert.equal(calls.length, 0);
  });
});

describe("walking every page of the catalog", () => {
  it("lists every page until pagination says the last one is done", async () => {
    process.env.TATVA_SERVICE_TOKEN = "service-token";
    const ids = [VENDOR_A, VENDOR_B, VENDOR_C];
    answer = (url) => ({ status: 200, body: vendorPage(pageOf(url), 3, [{ id: ids[pageOf(url) - 1], phone: "9000000001" }]) });
    const listed = await listAllTatvaVendors();
    assert.equal(listed.ok, true);
    if (listed.ok) assert.deepEqual(listed.items.map((vendor) => vendor.id), ids);
    assert.equal(calls.length, 3);
  });

  it("reads past a full page that holds a row without a real ObjectId", async () => {
    process.env.TATVA_SERVICE_TOKEN = "service-token";
    const fullPage = {
      success: true,
      data: {
        vendors: Array.from({ length: 100 }, (_, i) => ({
          vendor: { _id: i === 0 ? "not-an-object-id" : `6aabc6b4807b2da6c9fb0${String(i).padStart(3, "0")}`, phoneNumber: "9000000001" },
        })),
      },
    };
    const lastPage = { success: true, data: { vendors: [{ vendor: { _id: VENDOR_C, companyName: "Vendor 3", phoneNumber: "9876543210" } }] } };
    answer = (url) => ({ status: 200, body: pageOf(url) === 1 ? fullPage : lastPage });
    const found = await findTatvaVendorByPhone("9876543210");
    assert.equal(found?.id, VENDOR_C);
    assert.equal(calls.length, 2);
  });

  it("reports a catalog longer than the page cap instead of cutting it short", async () => {
    process.env.TATVA_SERVICE_TOKEN = "service-token";
    answer = (url) => ({ status: 200, body: vendorPage(pageOf(url), TATVA_MAX_LIST_PAGES + 1, [{ id: VENDOR_A, phone: "9000000001" }]) });
    assert.deepEqual(await matchTatvaVendorByPhone("9876543210"), { ok: false, error: "too_many_pages" });
    assert.equal(calls.length, TATVA_MAX_LIST_PAGES);
    assert.deepEqual(await listAllTatvaVendors(), { ok: false, error: "too_many_pages" });
  });
});

describe("vendor address", () => {
  it("uses the vendor-service key as x-api-key and no Bearer", async () => {
    process.env.TATVA_SERVICE_TOKEN = "service-token";
    process.env.TATVA_VENDOR_API_KEY = "vendor-key";
    answer = () => ({ status: 200, body: { success: true, data: [] } });
    await fetchTatvaVendorAddress(VENDOR_A);
    assert.equal(calls[0].url, `https://devopsapi.withtatva.ai/vendor/api/address/vendor/${VENDOR_A}`);
    assert.equal(calls[0].headers["x-api-key"], "vendor-key");
    assert.equal(calls[0].headers.authorization, undefined);
  });

  it("never sends the service token or the users key in place of the vendor-service key", async () => {
    process.env.TATVA_SERVICE_TOKEN = "service-token";
    process.env.TATVA_PM_USERS_API_KEY = "users-key";
    assert.equal(await fetchTatvaVendorAddress(VENDOR_A), null);
    assert.equal(calls.length, 0);
  });

  it("tries the vendor-service key first, then the caller's own access token, never the service token", async () => {
    process.env.TATVA_SERVICE_TOKEN = "service-token";
    process.env.TATVA_VENDOR_API_KEY = "vendor-key";
    answer = () => (calls.length === 1 ? { status: 401, body: { success: false } } : { status: 200, body: { success: true, data: [] } });
    assert.deepEqual(await fetchTatvaVendorAddress(VENDOR_A, { accessToken: CALLER_TOKEN }), { success: true, data: [] });
    assert.equal(calls.length, 2);
    assert.equal(calls[0].headers["x-api-key"], "vendor-key");
    assert.equal(calls[0].headers.authorization, undefined);
    assert.equal(calls[1].headers.authorization, `Bearer ${CALLER_TOKEN}`);
    assert.equal(calls[1].headers["x-api-key"], undefined);
  });

  it("never sends an access token minted on the other stack", async () => {
    process.env.TATVA_VENDOR_API_KEY = "vendor-key";
    assert.equal(await fetchTatvaVendorAddress(VENDOR_A, { accessToken: OTHER_STACK_TOKEN }), null);
    assert.equal(calls.length, 0);
  });
});

describe("finding a vendor by phone", () => {
  it("walks the pages in order, skips archived vendors, matches on the last 10 digits, and stops at the match", async () => {
    process.env.TATVA_SERVICE_TOKEN = "service-token";
    answer = (url) =>
      url.includes("page=1&")
        ? { status: 200, body: vendorPage(1, 3, [{ id: VENDOR_A, phone: "9000000001" }, { id: VENDOR_B, phone: "+91 98765 43210", archived: true }]) }
        : url.includes("page=2&")
          ? { status: 200, body: vendorPage(2, 3, [{ id: VENDOR_C, phone: "0091-98765-43210" }]) }
          : { status: 200, body: vendorPage(3, 3, []) };
    const found = await findTatvaVendorByPhone("98765 43210");
    assert.equal(found?.id, VENDOR_C);
    assert.equal(found?.companyName, "Vendor 3");
    assert.equal(found?.phoneNumber, "0091-98765-43210");
    assert.equal(found?.isArchived, false);
    assert.equal(calls.length, 2);
  });

  it("says nobody has the number only after the last page", async () => {
    process.env.TATVA_SERVICE_TOKEN = "service-token";
    answer = (url) => ({ status: 200, body: vendorPage(pageOf(url), 3, [{ id: VENDOR_A, phone: "9000000001" }]) });
    assert.deepEqual(await matchTatvaVendorByPhone("9876543210"), { ok: true, vendor: null });
    assert.equal(calls.length, 3);
  });

  it("does not claim a miss when a page fails", async () => {
    process.env.TATVA_SERVICE_TOKEN = "service-token";
    answer = (url) => (url.includes("page=1&") ? { status: 200, body: vendorPage(1, 2, [{ id: VENDOR_A, phone: "9000000001" }]) } : { status: 502, body: {} });
    assert.deepEqual(await matchTatvaVendorByPhone("9876543210"), { ok: false, error: "upstream" });
    assert.equal(await findTatvaVendorByPhone("9876543210"), null);
  });

  it("refuses a number without 10 digits before calling TatvaOps", async () => {
    process.env.TATVA_SERVICE_TOKEN = "service-token";
    assert.deepEqual(await matchTatvaVendorByPhone("98765"), { ok: false, error: "invalid_phone" });
    assert.equal(calls.length, 0);
  });
});

describe("TatvaOps picture hosts", () => {
  it("accept the Dev CloudFront host on Dev only", () => {
    assert.deepEqual(tatvaMediaHosts({}, "dev"), [TATVA_DEV_MEDIA_HOST]);
    assert.deepEqual(tatvaMediaHosts({ TATVA_MEDIA_HOSTS: TATVA_DEV_MEDIA_HOST }, "prod"), []);
    assert.deepEqual(tatvaMediaHosts({}, "prod"), []);
  });

  it("take production hosts from TATVA_MEDIA_HOSTS, written as hosts or links, and never an S3 bucket", () => {
    assert.deepEqual(
      tatvaMediaHosts({ TATVA_MEDIA_HOSTS: "https://prod123.cloudfront.net/, tatvaops-local.s3.amazonaws.com" }, "prod"),
      ["prod123.cloudfront.net"],
    );
  });

  it("accept only https links on an approved host", () => {
    assert.equal(tatvaMediaUrl(`https://${TATVA_DEV_MEDIA_HOST}/tatvavendor/a.jpg`), `https://${TATVA_DEV_MEDIA_HOST}/tatvavendor/a.jpg`);
    assert.equal(tatvaMediaUrl("https://elsewhere.example/a.jpg"), null);
    assert.equal(tatvaMediaUrl("tatvavendor/a.jpg"), null);
    assert.equal(tatvaMediaUrl(`https://user:pass@${TATVA_DEV_MEDIA_HOST}/a.jpg`), null);
    assert.equal(tatvaMediaUrl(null), null);
  });
});
