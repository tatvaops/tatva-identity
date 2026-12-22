import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertSameStackToken } from "@/lib/tatva-ops/projects";
import { PRODUCTION_SUPABASE_REF } from "@/lib/tatva-ops/stack";

const DEV_ENV = { NODE_ENV: "development" };
const PROD_ENV = {
  NODE_ENV: "production",
  VERCEL_ENV: "production",
  NEXT_PUBLIC_SUPABASE_URL: `https://${PRODUCTION_SUPABASE_REF}.supabase.co`,
  NEXT_PUBLIC_APP_ORIGIN: "https://tatva-identiti.vercel.app",
};

/** An unsigned JWT-shaped token: only the payload's issuer matters here. */
function tokenFrom(iss: string): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${part({ alg: "HS256", typ: "JWT" })}.${part({ iss, sub: "pm-user" })}.signature`;
}

describe("assertSameStackToken", () => {
  it("accepts a Dev token on Dev, whatever form its issuer takes", () => {
    for (const iss of ["devopsapi.withtatva.ai", "https://devopsapi.withtatva.ai", "https://devopsapi.withtatva.ai/auth", "HTTPS://DEVOPSAPI.WITHTATVA.AI"]) {
      assert.equal(assertSameStackToken(tokenFrom(iss), DEV_ENV), true, iss);
    }
  });

  it("refuses a Prod token on Dev", () => {
    for (const iss of ["opsapi.withtatva.ai", "https://opsapi.withtatva.ai/", "https://auth.opsapi.withtatva.ai"]) {
      assert.equal(assertSameStackToken(tokenFrom(iss), DEV_ENV), false, iss);
    }
  });

  it("accepts a Prod token on Prod and refuses a Dev token there", () => {
    assert.equal(assertSameStackToken(tokenFrom("https://opsapi.withtatva.ai"), PROD_ENV), true);
    assert.equal(assertSameStackToken(tokenFrom("https://devopsapi.withtatva.ai"), PROD_ENV), false);
    assert.equal(assertSameStackToken(tokenFrom("devopsapi.withtatva.ai"), PROD_ENV), false);
  });

  it("leaves opaque tokens and logical issuers to the cookie issuer binding", () => {
    assert.equal(assertSameStackToken("opaque-access-token-value", DEV_ENV), true);
    assert.equal(assertSameStackToken(tokenFrom("tatva-pm"), DEV_ENV), true);
    assert.equal(assertSameStackToken(tokenFrom("tatva-pm"), PROD_ENV), true);
  });
});
