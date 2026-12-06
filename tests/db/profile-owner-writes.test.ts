import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { PROFILE_OWNER_WRITABLE_COLUMNS, type ProfileOwnerColumn } from "../../src/lib/data/profile-write";
import { databaseAvailable, SKIP_REASON, user, withRollback, type Db } from "./harness";

let available = false;
before(async () => {
  available = await databaseAvailable();
});

/**
 * A value the app would send for each column, and how to compare what was stored.
 * `org` is replaced by a real organisation id created in the fixture.
 */
const SAMPLES: Record<ProfileOwnerColumn, { sql: string; value: unknown }> = {
  handle: { sql: "text", value: "owner-write-check-x9" },
  full_name: { sql: "text", value: "Asha Rao" },
  headline: { sql: "text", value: "Site engineer, residential towers" },
  about: { sql: "text", value: "Twelve years on high-rise sites." },
  website: { sql: "text", value: "https://example.com" },
  professional_title: { sql: "text", value: "engineer" },
  specialisation: { sql: "text", value: "Formwork" },
  occupation_mode: { sql: "text", value: "contractor" },
  avatar_path: { sql: "text", value: "uid/avatar.jpg" },
  cover_path: { sql: "text", value: "uid/cover.jpg" },
  current_organisation_id: { sql: "uuid", value: "org" },
  city: { sql: "text", value: "Pune" },
  state: { sql: "text", value: "Maharashtra" },
  locality: { sql: "text", value: "Baner" },
  languages: { sql: "text[]", value: ["Marathi", "Hindi"] },
  preferred_work_locations: { sql: "text[]", value: ["Pune", "Mumbai"] },
  willing_to_relocate: { sql: "boolean", value: true },
  willing_to_travel: { sql: "boolean", value: true },
  arrangement: { sql: "text", value: "hybrid" },
  availability_status: { sql: "text", value: "open_to_gigs" },
  preferred_roles: { sql: "text[]", value: ["Shuttering carpenter"] },
  daily_rate_inr: { sql: "integer", value: 1800 },
  monthly_salary_inr: { sql: "integer", value: 52000 },
  notice_period: { sql: "text", value: "15 days" },
  email_visible_to: { sql: "text", value: "connections" },
  about_visible_to: { sql: "text", value: "connections" },
  location_visible_to: { sql: "text", value: "private" },
  availability_visible_to: { sql: "text", value: "recruiters" },
  connections_visible_to: { sql: "text", value: "private" },
  activity_visible_to: { sql: "text", value: "private" },
  projects_visible_to: { sql: "text", value: "connections" },
  experience_visible_to: { sql: "text", value: "recruiters" },
  notify_connections: { sql: "boolean", value: false },
  notify_messages: { sql: "boolean", value: false },
  notify_applications: { sql: "boolean", value: false },
  notify_social: { sql: "boolean", value: false },
  notify_organisation: { sql: "boolean", value: false },
  onboarding_step: { sql: "integer", value: 4 },
  onboarding_completed_at: { sql: "timestamptz", value: "2026-12-01T10:00:00.000Z" },
};

async function fixture(db: Db) {
  const me = await db.createUser();
  await db.asOwner();
  const org = await db.one<{ id: string }>(
    `insert into public.organisations (slug, name, created_by) values ('owner-write-org-x9', 'Owner Write Org', $1) returning id`,
    [me],
  );
  return { me, org: org.id };
}

function expected(column: ProfileOwnerColumn, org: string) {
  const sample = SAMPLES[column];
  return sample.value === "org" ? org : sample.value;
}

function normalise(value: unknown) {
  return value instanceof Date ? value.toISOString() : value;
}

describe("profile columns the app writes for its owner", () => {
  it("the sample list covers every column the app writes", () => {
    assert.deepEqual(Object.keys(SAMPLES).sort(), [...PROFILE_OWNER_WRITABLE_COLUMNS].sort());
  });

  for (const column of PROFILE_OWNER_WRITABLE_COLUMNS) {
    it(`${column} is writable by the owner and is actually stored`, async (t) => {
      if (!available) return t.skip(SKIP_REASON);
      await withRollback(async (db) => {
        const { me, org } = await fixture(db);
        const value = expected(column, org);
        await db.as(user(me));
        // The same shape PostgREST sends for update(...).eq("id", me).select("id").
        const result = await db.attempt(
          `update public.profiles set ${column} = $2::${SAMPLES[column].sql} where id = $1 returning id`,
          [me, value],
        );
        assert.equal(result.error, null, `${column}: ${result.error?.message}`);
        assert.equal(result.rowCount, 1, `${column}: no row updated`);
        await db.asOwner();
        const stored = await db.one<{ value: unknown }>(`select ${column} as value from public.profiles where id = $1`, [me]);
        assert.deepEqual(normalise(stored.value), value, `${column} was silently reverted`);
      });
    });
  }

  it("the privacy and notification settings save together in one statement", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { me } = await fixture(db);
      await db.as(user(me));
      const result = await db.attempt(
        `update public.profiles set about_visible_to = 'private', location_visible_to = 'private', email_visible_to = 'none',
           availability_visible_to = 'private', connections_visible_to = 'private', activity_visible_to = 'private',
           projects_visible_to = 'private', experience_visible_to = 'private',
           notify_connections = false, notify_messages = false, notify_applications = false, notify_social = false,
           notify_organisation = false
         where id = $1 returning id`,
        [me],
      );
      assert.equal(result.error, null, result.error?.message);
      assert.equal(result.rowCount, 1);
    });
  });

  it("another member's row is never updated (the app reports zero rows as a failure)", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { me } = await fixture(db);
      const other = await db.createUser();
      await db.as(user(me));
      const result = await db.attempt(`update public.profiles set activity_visible_to = 'public' where id = $1 returning id`, [other]);
      assert.equal(result.rowCount, 0);
    });
  });

  it("a member still cannot write verification or moderation flags", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { me } = await fixture(db);
      await db.as(user(me));
      await db.attempt(`update public.profiles set identity_verified = true, admin_hidden = false where id = $1`, [me]);
      await db.asOwner();
      const row = await db.one<{ identity_verified: boolean }>(`select identity_verified from public.profiles where id = $1`, [me]);
      assert.equal(row.identity_verified, false);
    });
  });
});
