import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { anon, canExecute, databaseAvailable, SKIP_REASON, user, withRollback } from "./harness";

/**
 * Supabase exposes every function in the public schema as an RPC, and Postgres
 * grants EXECUTE on new functions to PUBLIC unless it is revoked. These tests
 * pin down who may call what, so a privileged helper can never again be
 * reachable with nothing but the public anon key.
 */

/** Maintenance helpers: only the migration owner / service role may run them. */
const OPERATOR_ONLY = [
  "seed_auth_user",
  "seed_demo_data",
  "seed_identiti_marketplace",
  "seed_identiti_media_connect",
  "seed_identiti_media_connect_legacy",
  "unseed_platform",
  "mark_seed",
  "crew_org_is_demo",
  "opening_alert_text",
  "opening_alert_place",
  "opening_alert_words_match",
];

/** Trigger bodies: never meant to be called as RPCs. */
const TRIGGER_FUNCTIONS = [
  "handle_new_user",
  "decrement_gig_seats",
  "enrich_verified_project",
  "set_updated_at",
  "sync_profile_handle",
  "work_confirmation_guard",
  "work_confirmation_lapse",
  "work_confirmation_hide_on_block",
  "crew_experience_guard",
  "crew_close_role_on_leave",
  "crew_org_unverified_withdraw",
  "opening_alerts_guard",
  "opening_alerts_fan_out",
  "opening_alerts_takedown",
  "enquiry_guard",
  "enquiry_note_reply",
  "enquiry_close_on_block",
];

/** RPCs that only make sense for a signed-in person. */
const SIGNED_IN_ONLY = [
  "notify_profile",
  "ensure_own_profile",
  "start_direct_conversation",
  "create_enquiry",
  "apply_community_endorsement",
  "record_search_appearances",
  "conversation_previews",
  "existing_person_conversation",
  "unread_message_counts",
  "write_audit",
  "answer_work_confirmation",
  "crew_invite_create",
  "crew_invite_revoke",
  "crew_invite_accept",
  "crew_team_roles",
  "crew_confirm_role",
];

let available = false;
before(async () => {
  available = await databaseAvailable();
});

describe("schema guard rails", () => {
  it("every table in public has row level security enabled", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const rows = await db.query<{ relname: string }>(
        `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity order by 1`,
      );
      assert.deepEqual(rows.map((row) => row.relname), []);
    });
  });

  it("every SECURITY DEFINER function pins its search_path", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const rows = await db.query<{ proname: string }>(
        `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.prosecdef
           and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) as setting where setting like 'search_path=%')
         order by 1`,
      );
      assert.deepEqual(rows.map((row) => row.proname), []);
    });
  });

  it("only public_profiles runs with its owner's rights, and it applies the profile row rules itself", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      // A view that does not run as the caller reads its base tables with the
      // owner's rights and bypasses their row level security, so it must filter
      // rows itself. public_profiles is the single deliberate case: the base
      // profiles table hides audience-controlled columns from API roles.
      const rows = await db.query<{ relname: string }>(
        `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relkind = 'v'
           and not coalesce(c.reloptions, '{}') @> array['security_invoker=true'] order by 1`,
      );
      assert.deepEqual(rows.map((row) => row.relname), ["public_profiles"]);
      const definition = await db.one<{ def: string }>(`select pg_get_viewdef('public.public_profiles'::regclass) as def`);
      assert.match(definition.def, /seed_visible\('profile'/);
      assert.match(definition.def, /admin_hidden/);
    });
  });
});

describe("function execute privileges", () => {
  for (const fn of OPERATOR_ONLY) {
    it(`${fn} is not callable by anon or authenticated`, async (t) => {
      if (!available) return t.skip(SKIP_REASON);
      await withRollback(async (db) => {
        assert.equal(await canExecute(db, "anon", fn), false, `anon can execute ${fn}`);
        assert.equal(await canExecute(db, "authenticated", fn), false, `authenticated can execute ${fn}`);
      });
    });
  }

  for (const fn of TRIGGER_FUNCTIONS) {
    it(`trigger function ${fn} is not exposed as an RPC`, async (t) => {
      if (!available) return t.skip(SKIP_REASON);
      await withRollback(async (db) => {
        assert.equal(await canExecute(db, "anon", fn), false, `anon can execute ${fn}`);
        assert.equal(await canExecute(db, "authenticated", fn), false, `authenticated can execute ${fn}`);
      });
    });
  }

  for (const fn of SIGNED_IN_ONLY) {
    it(`${fn} is not callable by anon`, async (t) => {
      if (!available) return t.skip(SKIP_REASON);
      await withRollback(async (db) => {
        assert.equal(await canExecute(db, "anon", fn), false, `anon can execute ${fn}`);
      });
    });
  }
});

describe("seed helpers cannot be abused through the public API", () => {
  it("an anonymous caller cannot mint a login with the seed helper", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      await db.as(anon);
      const result = await db.attempt(
        `select public.seed_auth_user('11111111-1111-4111-8111-111111111111', 'intruder@example.com', 'Intruder', 'intruder')`,
      );
      assert.equal(result.error?.code, "42501");
      await db.asOwner();
      const created = await db.query(`select 1 from auth.users where email = 'intruder@example.com'`);
      assert.equal(created.length, 0);
    });
  });

  it("a signed-in person cannot rename someone else's profile with the seed helper", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const victim = await db.createUser({ fullName: "Asha Verma", handle: "asha-verma" });
      const attacker = await db.createUser({ fullName: "Mallory" });
      await db.as(user(attacker));
      const result = await db.attempt(`select public.seed_auth_user($1, 'x@example.com', 'Vandalised', 'vandalised')`, [victim]);
      assert.equal(result.error?.code, "42501");
      await db.asOwner();
      const profile = await db.one<{ handle: string; full_name: string }>(
        `select handle, full_name from public.profiles where id = $1`,
        [victim],
      );
      assert.deepEqual(profile, { handle: "asha-verma", full_name: "Asha Verma" });
    });
  });

  it("an anonymous caller cannot delete demo data", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      await db.as(anon);
      const result = await db.attempt(`select public.unseed_platform()`);
      assert.equal(result.error?.code, "42501");
    });
  });

  it("no seeded account keeps the hard-coded demo password", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const row = await db.one<{ count: string }>(
        `select count(*) from auth.users
         where encrypted_password is not null and encrypted_password <> ''
           and encrypted_password = extensions.crypt('SeedLogin-demo-only', encrypted_password)`,
      );
      assert.equal(Number(row.count), 0);
    });
  });
});
