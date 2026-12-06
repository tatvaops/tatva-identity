import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isCrossSiteWrite, isJsonRequest, MALFORMED_JSON, parseListQuery, readJsonBody } from "./http";

describe("write request checks", () => {
  const url = "https://identiti.example/api/site-journals/x";
  const req = (headers: Record<string, string>) => new Request(url, { method: "POST", headers });

  it("refuses another site's Origin and accepts our own", () => {
    assert.equal(isCrossSiteWrite(req({ origin: "https://evil.example" })), true);
    assert.equal(isCrossSiteWrite(req({ origin: "https://identiti.example" })), false);
    assert.equal(isCrossSiteWrite(req({ origin: "null" })), true);
  });

  it("falls back to Sec-Fetch-Site, and lets header-less server clients through", () => {
    assert.equal(isCrossSiteWrite(req({ "sec-fetch-site": "cross-site" })), true);
    assert.equal(isCrossSiteWrite(req({ "sec-fetch-site": "same-origin" })), false);
    assert.equal(isCrossSiteWrite(req({})), false);
  });

  it("needs a declared JSON body", () => {
    assert.equal(isJsonRequest(req({ "content-type": "application/json; charset=utf-8" })), true);
    assert.equal(isJsonRequest(req({ "content-type": "text/plain" })), false);
    assert.equal(isJsonRequest(req({ "content-type": "application/x-www-form-urlencoded" })), false);
    assert.equal(isJsonRequest(req({})), false);
  });
});

function post(body: string) {
  return new Request("http://localhost/api/site-journals", { method: "POST", body });
}

describe("readJsonBody", () => {
  it("parses a valid JSON body", async () => {
    assert.deepEqual(await readJsonBody(post('{"title":"Villa"}')), { ok: true, body: { title: "Villa" } });
  });

  it("rejects malformed, empty and missing bodies", async () => {
    for (const body of ["{not json", "", "   "]) {
      assert.deepEqual(await readJsonBody(post(body)), { ok: false, error: MALFORMED_JSON }, JSON.stringify(body));
    }
    const noBody = new Request("http://localhost/api/site-journals", { method: "POST" });
    assert.deepEqual(await readJsonBody(noBody), { ok: false, error: MALFORMED_JSON });
  });
});

describe("parseListQuery", () => {
  it("maps known filters and trims blanks away", () => {
    const parsed = parseListQuery(new URLSearchParams("q=%20slab%20&city=Pune&projectType=&risk=watch&includeUnpublished=true"));
    assert.deepEqual(parsed, {
      ok: true,
      filters: { q: "slab", city: "Pune", projectType: undefined, risk: "watch", includeUnpublished: true },
    });
  });

  it("defaults to public listing", () => {
    const parsed = parseListQuery(new URLSearchParams(""));
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.equal(parsed.filters.includeUnpublished, false);
      assert.equal(parsed.filters.risk, undefined);
    }
  });

  it("never accepts an owner id, even an empty one", () => {
    for (const query of ["ownerId=11111111-1111-4111-8111-111111111111", "includeUnpublished=true&ownerId=", "ownerId"]) {
      assert.equal(parseListQuery(new URLSearchParams(query)).ok, false, query);
    }
  });

  it("rejects an unknown risk filter", () => {
    assert.equal(parseListQuery(new URLSearchParams("risk=high")).ok, false);
  });
});
