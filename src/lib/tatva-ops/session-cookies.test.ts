import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NextResponse } from "next/server";
import {
  TATVA_OPS_ACCESS_COOKIE,
  TATVA_OPS_COOKIE_VALUE_MAX,
  TATVA_OPS_ISSUER_COOKIE,
  TATVA_OPS_USER_COOKIE,
  attachTatvaOpsSessionCookies,
} from "@/lib/tatva-ops/session-cookies";

describe("TatvaOps session cookies", () => {
  it("still records issuer and user when the access token is too large for a cookie", () => {
    const response = NextResponse.json({ ok: true });
    attachTatvaOpsSessionCookies(response, {
      accessToken: "a".repeat(TATVA_OPS_COOKIE_VALUE_MAX + 50),
      refreshToken: "r".repeat(40),
      userId: "6aad08e3674a0e84b6a26aa2",
      issuer: "devopsapi.withtatva.ai",
    });
    assert.equal(response.cookies.get(TATVA_OPS_ACCESS_COOKIE), undefined);
    assert.equal(response.cookies.get(TATVA_OPS_USER_COOKIE)?.value, "6aad08e3674a0e84b6a26aa2");
    assert.equal(response.cookies.get(TATVA_OPS_ISSUER_COOKIE)?.value, "devopsapi.withtatva.ai");
  });

  it("stores a normal access token", () => {
    const response = NextResponse.json({ ok: true });
    const token = "t".repeat(40);
    attachTatvaOpsSessionCookies(response, {
      accessToken: token,
      userId: "6aad08e3674a0e84b6a26aa2",
      issuer: "devopsapi.withtatva.ai",
    });
    assert.equal(response.cookies.get(TATVA_OPS_ACCESS_COOKIE)?.value, token);
  });
});
