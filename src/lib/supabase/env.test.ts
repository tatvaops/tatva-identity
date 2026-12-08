import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { jwtProjectRef, supabaseAnonKey, supabaseServiceRoleKey, supabaseUrl } from "@/lib/supabase/env";

const RETIRED = "kujygjzfcolbjkhsxarj";
const ACTIVE = "ridivwybxpmryutaublg";

function jwt(ref: string, role = "anon") {
  const payload = Buffer.from(JSON.stringify({ ref, role })).toString("base64url");
  return `eyJhbGciOiJub25lIn0.${payload}.sig`;
}

const ORIGINAL = {
  url: process.env.NEXT_PUBLIC_SUPABASE_URL,
  anon: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  service: process.env.SUPABASE_SERVICE_ROLE_KEY,
};

afterEach(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = ORIGINAL.url;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = ORIGINAL.anon;
  process.env.SUPABASE_SERVICE_ROLE_KEY = ORIGINAL.service;
});

describe("supabase project selection", () => {
  it("keeps a configured project when that host is current", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = `https://${ACTIVE}.supabase.co`;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = jwt(ACTIVE);
    process.env.SUPABASE_SERVICE_ROLE_KEY = jwt(ACTIVE, "service_role");
    assert.equal(supabaseUrl(), `https://${ACTIVE}.supabase.co`);
    assert.equal(jwtProjectRef(supabaseAnonKey()), ACTIVE);
    assert.equal(jwtProjectRef(supabaseServiceRoleKey()), ACTIVE);
  });

  it("follows the live project when the environment still names the retired host", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = `https://${RETIRED}.supabase.co`;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = jwt(RETIRED);
    process.env.SUPABASE_SERVICE_ROLE_KEY = jwt(RETIRED, "service_role");
    assert.equal(supabaseUrl(), `https://${ACTIVE}.supabase.co`);
    assert.equal(jwtProjectRef(supabaseAnonKey()), ACTIVE);
    assert.equal(supabaseServiceRoleKey(), null);
  });
});
