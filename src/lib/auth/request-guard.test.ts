import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isJsonContentType, isSameOriginRequest, rejectUnsafeJsonPost } from "./request-guard";

describe("isJsonContentType", () => {
  it("accepts application/json with or without parameters", () => {
    assert.equal(isJsonContentType("application/json"), true);
    assert.equal(isJsonContentType("Application/JSON; charset=utf-8"), true);
  });

  it("rejects form and text bodies", () => {
    assert.equal(isJsonContentType(null), false);
    assert.equal(isJsonContentType("application/x-www-form-urlencoded"), false);
    assert.equal(isJsonContentType("multipart/form-data; boundary=x"), false);
    assert.equal(isJsonContentType("text/plain"), false);
    assert.equal(isJsonContentType("application/json-patch+json"), false);
  });
});

describe("isSameOriginRequest", () => {
  it("allows requests without an Origin header", () => {
    assert.equal(isSameOriginRequest(new Headers({ host: "identiti.example" })), true);
  });

  it("allows an Origin that matches Host or X-Forwarded-Host", () => {
    assert.equal(isSameOriginRequest(new Headers({ origin: "https://identiti.example", host: "identiti.example" })), true);
    assert.equal(isSameOriginRequest(new Headers({ origin: "http://localhost:3000", host: "localhost:3000" })), true);
    assert.equal(
      isSameOriginRequest(
        new Headers({ origin: "https://identiti.example", host: "internal:8080", "x-forwarded-host": "identiti.example" }),
      ),
      true,
    );
  });

  it("rejects cross-site and opaque origins", () => {
    assert.equal(isSameOriginRequest(new Headers({ origin: "https://evil.test", host: "identiti.example" })), false);
    assert.equal(isSameOriginRequest(new Headers({ origin: "null", host: "identiti.example" })), false);
    assert.equal(isSameOriginRequest(new Headers({ origin: "not a url", host: "identiti.example" })), false);
    assert.equal(
      isSameOriginRequest(new Headers({ origin: "https://identiti.example.evil.test", host: "identiti.example" })),
      false,
    );
    assert.equal(isSameOriginRequest(new Headers({ origin: "http://localhost:4000", host: "localhost:3000" })), false);
  });

  it("rejects Sec-Fetch-Site: cross-site even without Origin", () => {
    assert.equal(isSameOriginRequest(new Headers({ "sec-fetch-site": "cross-site", host: "identiti.example" })), false);
    assert.equal(isSameOriginRequest(new Headers({ "sec-fetch-site": "same-origin", host: "identiti.example" })), true);
  });
});

describe("rejectUnsafeJsonPost", () => {
  it("returns 403 for a cross-site form post and 415 for a non-JSON body", () => {
    assert.equal(
      rejectUnsafeJsonPost(
        new Headers({ origin: "https://evil.test", host: "identiti.example", "content-type": "application/x-www-form-urlencoded" }),
      )?.status,
      403,
    );
    assert.equal(rejectUnsafeJsonPost(new Headers({ host: "identiti.example", "content-type": "text/plain" }))?.status, 415);
  });

  it("lets a same-origin JSON request through", () => {
    assert.equal(
      rejectUnsafeJsonPost(
        new Headers({ origin: "https://identiti.example", host: "identiti.example", "content-type": "application/json" }),
      ),
      null,
    );
  });
});
