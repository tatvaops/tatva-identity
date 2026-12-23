import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  jwtProjectRef,
  serviceRoleKeyStatus,
  sessionsConfigured,
  supabaseAnonKey,
  supabaseServiceRoleKey,
  supabaseUrl,
} from "@/lib/supabase/env";

const RETIRED = "kujygjzfcolbjkhsxarj";
const ACTIVE = "ridivwybxpmryutaublg";

/** A fake, unsigned JWT-shaped token carrying these claims. */
function token(claims: object) {
  return `eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.sig`;
}

function jwt(ref: string, role = "anon") {
  return token({ ref, role });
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

describe("service-role key status", () => {
  const ACTIVE_URL = `https://${ACTIVE}.supabase.co`;
  const OTHER = "abcdefghijklmnopqrst";
  /** Fake keys only: unsigned JWT-shaped tokens and a made-up secret in the new format. */
  const keys = {
    active: jwt(ACTIVE, "service_role"),
    otherProject: jwt(OTHER, "service_role"),
    newFormat: "sb_secret_fake_0000000000000000000000",
    /** The project's anon key pasted in by mistake: it sits next to service_role in Supabase's legacy keys. */
    activeAnon: jwt(ACTIVE, "anon"),
    activeNoRole: token({ ref: ACTIVE }),
  };

  it("names which case holds for each kind of key", () => {
    const status = (key: string | null | undefined) => serviceRoleKeyStatus({ key, url: ACTIVE_URL });
    assert.equal(status(keys.active), "ok");
    assert.equal(status(` ${keys.active} `), "ok");
    assert.equal(status(keys.otherProject), "other_project");
    assert.equal(status(jwt(OTHER, "anon")), "other_project");
    assert.equal(status(keys.newFormat), "not_a_jwt");
    assert.equal(status("not.a-jwt"), "not_a_jwt");
    assert.equal(status(keys.activeAnon), "not_service_role");
    assert.equal(status(keys.activeNoRole), "not_service_role");
    assert.equal(status(jwt(ACTIVE, "authenticated")), "not_service_role");
    assert.equal(status(""), "missing");
    assert.equal(status("   "), "missing");
    assert.equal(status(undefined), "missing");
    assert.equal(status(null), "missing");
  });

  it("keeps a local stack as it was: its own service_role JWT or a key that is not a JWT, but not its anon key", () => {
    const LOCAL_URL = "http://127.0.0.1:54321";
    const status = (key: string) => serviceRoleKeyStatus({ key, url: LOCAL_URL });
    // The local stack's keys carry no project ref.
    assert.equal(status(token({ iss: "supabase-demo", role: "service_role" })), "ok");
    assert.equal(status(keys.newFormat), "ok");
    assert.equal(status(token({ iss: "supabase-demo", role: "anon" })), "not_service_role");
    assert.equal(status(keys.active), "other_project");
  });

  it("checks against the project the URL resolves to, so the retired project's key belongs to another project", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = `https://${RETIRED}.supabase.co`;
    process.env.SUPABASE_SERVICE_ROLE_KEY = jwt(RETIRED, "service_role");
    assert.equal(serviceRoleKeyStatus(), "other_project");
    process.env.SUPABASE_SERVICE_ROLE_KEY = keys.active;
    assert.equal(serviceRoleKeyStatus(), "ok");
  });

  it("agrees with supabaseServiceRoleKey(): the key is used exactly when its status is ok", () => {
    for (const url of [ACTIVE_URL, `https://${RETIRED}.supabase.co`]) {
      process.env.NEXT_PUBLIC_SUPABASE_URL = url;
      for (const key of [
        keys.active,
        keys.otherProject,
        keys.newFormat,
        keys.activeAnon,
        keys.activeNoRole,
        jwt(RETIRED, "service_role"),
        "",
        "   ",
      ]) {
        process.env.SUPABASE_SERVICE_ROLE_KEY = key;
        const status = serviceRoleKeyStatus();
        assert.equal(supabaseServiceRoleKey() !== null, status === "ok", `${url} ${status}`);
      }
    }
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    assert.equal(serviceRoleKeyStatus(), "missing");
    assert.equal(supabaseServiceRoleKey(), null);
  });
});

describe("sessionsConfigured", () => {
  it("is true only with the project URL, the anon key and a usable service-role key", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = `https://${ACTIVE}.supabase.co`;
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = jwt(ACTIVE);
    process.env.SUPABASE_SERVICE_ROLE_KEY = jwt(ACTIVE, "service_role");
    assert.equal(sessionsConfigured(), true);

    for (const key of [
      jwt("abcdefghijklmnopqrst", "service_role"),
      "sb_secret_fake_0000000000000000000000",
      jwt(ACTIVE),
      token({ ref: ACTIVE }),
      "",
      "   ",
    ]) {
      process.env.SUPABASE_SERVICE_ROLE_KEY = key;
      assert.equal(sessionsConfigured(), false, JSON.stringify(key));
    }
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    assert.equal(sessionsConfigured(), false, "no key");

    process.env.SUPABASE_SERVICE_ROLE_KEY = jwt(ACTIVE, "service_role");
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    assert.equal(sessionsConfigured(), false, "no URL");
  });

  it("also needs the anon key that writes the session cookies", () => {
    const other = "abcdefghijklmnopqrst";
    process.env.NEXT_PUBLIC_SUPABASE_URL = `https://${other}.supabase.co`;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    process.env.SUPABASE_SERVICE_ROLE_KEY = jwt(other, "service_role");
    assert.equal(serviceRoleKeyStatus(), "ok");
    assert.equal(sessionsConfigured(), false);
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = jwt(other);
    assert.equal(sessionsConfigured(), true);
  });
});
