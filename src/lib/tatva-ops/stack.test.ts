import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  PRODUCTION_SUPABASE_REF,
  TATVA_DEV_API_ORIGIN,
  TATVA_PROD_API_ORIGIN,
  explainTatvaStack,
  ignoredTatvaUrlVariables,
  resolveTatvaApiBaseUrl,
  resolveTatvaStack,
  resetTatvaStackAnnounceForTests,
  supabaseProjectRef,
  tatvaApiOrigin,
} from "@/lib/tatva-ops/stack";

const PROD_ENV = {
  NODE_ENV: "production",
  VERCEL_ENV: "production",
  NEXT_PUBLIC_SUPABASE_URL: `https://${PRODUCTION_SUPABASE_REF}.supabase.co`,
  NEXT_PUBLIC_APP_ORIGIN: "https://tatva-identiti.vercel.app",
} as const;

describe("tatva-ops stack selection", () => {
  it("reads the Supabase project ref from the URL", () => {
    assert.equal(supabaseProjectRef(`https://${PRODUCTION_SUPABASE_REF}.supabase.co`), PRODUCTION_SUPABASE_REF);
    assert.equal(supabaseProjectRef("https://example.supabase.co/"), "example");
    assert.equal(supabaseProjectRef("not-a-url"), null);
  });

  it("stays on devopsapi for local, preview, and non-prod databases", () => {
    assert.equal(resolveTatvaStack({ NODE_ENV: "development" }), "dev");
    assert.equal(
      resolveTatvaStack({
        NODE_ENV: "production",
        VERCEL_ENV: "preview",
        NEXT_PUBLIC_SUPABASE_URL: `https://${PRODUCTION_SUPABASE_REF}.supabase.co`,
      }),
      "dev",
    );
    assert.equal(
      resolveTatvaStack({
        NODE_ENV: "production",
        VERCEL_ENV: "production",
        NEXT_PUBLIC_SUPABASE_URL: "https://otherproject.supabase.co",
      }),
      "dev",
    );
    assert.equal(tatvaApiOrigin("dev"), TATVA_DEV_API_ORIGIN);
  });

  it("uses opsapi only for production Identiti when TATVA_STACK is not dev", () => {
    assert.equal(resolveTatvaStack({ ...PROD_ENV }), "prod");
    assert.equal(tatvaApiOrigin("prod"), TATVA_PROD_API_ORIGIN);
    resetTatvaStackAnnounceForTests();
    assert.equal(resolveTatvaApiBaseUrl({ ...PROD_ENV }), TATVA_PROD_API_ORIGIN);
  });

  it("lets TATVA_STACK=dev force devopsapi even on production Identiti", () => {
    const explained = explainTatvaStack({ ...PROD_ENV, TATVA_STACK: "dev" });
    assert.equal(explained.stack, "dev");
    assert.equal(explained.readyForProd, true);
    assert.equal(explained.reason, "TATVA_STACK=dev");
    assert.equal(resolveTatvaApiBaseUrl({ ...PROD_ENV, TATVA_STACK: "dev" }), TATVA_DEV_API_ORIGIN);
  });

  it("ignores human-set TatvaOps URL variables for host selection", () => {
    resetTatvaStackAnnounceForTests();
    assert.equal(
      resolveTatvaApiBaseUrl({
        NODE_ENV: "development",
        TATVA_USERS_API_BASE_URL: TATVA_PROD_API_ORIGIN,
        TATVA_STACK: "prod",
      }),
      TATVA_DEV_API_ORIGIN,
    );
    assert.deepEqual(ignoredTatvaUrlVariables({ TATVA_USERS_API_BASE_URL: TATVA_PROD_API_ORIGIN }, TATVA_DEV_API_ORIGIN), [
      "TATVA_USERS_API_BASE_URL",
    ]);
  });

  it("treats a Dev app origin as non-production", () => {
    assert.equal(
      resolveTatvaStack({
        ...PROD_ENV,
        NEXT_PUBLIC_APP_ORIGIN: "https://tatva-identity-dev.vercel.app",
      }),
      "dev",
    );
  });
});
