import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, describe, it } from "node:test";
import { anon, databaseAvailable, SKIP_REASON, user, withRollback, type Db } from "./harness";

/**
 * Database facts the data loaders and member actions rely on. If one of these
 * stops holding, a loader would start leaking or hiding rows, so they are
 * pinned here rather than assumed.
 */

let available = false;
before(async () => {
  available = await databaseAvailable();
});

async function createOrganisation(db: Db, creator: string) {
  await db.asOwner();
  const id = randomUUID();
  await db.query(
    `insert into public.organisations (id, name, slug, organisation_type, created_by) values ($1, 'Loader Works', $2, 'employer', $3)`,
    [id, `loader-${id.slice(0, 8)}`, creator],
  );
  await db.query(
    `insert into public.organisation_members (organisation_id, profile_id, org_role, invite_status, member_kind, visibility)
     values ($1, $2, 'owner', 'active', 'leadership', 'public')`,
    [id, creator],
  );
  return id;
}

describe("viewerBlockedIds: an unfiltered read of profile_blocks returns only the caller's own blocks", () => {
  it("a member sees their own blocks and nobody else's; a visitor sees none", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const me = await db.createUser();
      const other = await db.createUser();
      const third = await db.createUser();
      await db.asOwner();
      await db.query(`insert into public.profile_blocks (blocker_id, blocked_id) values ($1, $2), ($3, $1)`, [me, other, third]);
      await db.as(user(me));
      const mine = await db.query<{ blocked_id: string }>(`select blocked_id from public.profile_blocks`);
      assert.deepEqual(
        mine.map((row) => row.blocked_id),
        [other],
        "only rows where I am the blocker (not who blocked me, not third parties)",
      );
      await db.as(anon);
      const visitor = await db.attempt(`select blocked_id from public.profile_blocks`);
      assert.ok(visitor.error !== null || visitor.rows.length === 0);
    });
  });
});

describe("directory filters run in the database", () => {
  it("public_profiles can be filtered by occupation and paged by name with an id tiebreak", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const ids: string[] = [];
      for (const [name, mode] of [
        ["Zubair Loader", "blue_collar"],
        ["Zubair Loader", "contractor"],
        ["Aarti Loader", "white_collar"],
      ] as const) {
        const id = await db.createUser({ fullName: name });
        await db.query(`update public.profiles set occupation_mode = $2 where id = $1`, [id, mode]);
        ids.push(id);
      }
      await db.as(anon);
      const gig = await db.query<{ id: string; occupation_mode: string }>(
        `select id, occupation_mode from public.public_profiles
          where id = any($1) and occupation_mode in ('blue_collar', 'contractor')
          order by full_name, id`,
        [ids],
      );
      assert.equal(gig.length, 2);
      assert.ok(gig.every((row) => row.occupation_mode === "blue_collar" || row.occupation_mode === "contractor"));
      assert.deepEqual(
        gig.map((row) => row.id),
        [ids[0], ids[1]].sort(),
        "equal names are ordered by id, so pages never repeat or skip a person",
      );
    });
  });
});

describe("listing conversations: the application lookup is only answerable by the listing's staff", () => {
  it("staff see an application on their listing; staff of another organisation see nothing", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const candidate = await db.createUser();
      const outsider = await db.createUser();
      const org = await createOrganisation(db, owner);
      const outsiderOrg = await createOrganisation(db, outsider);
      void outsiderOrg;
      await db.asOwner();
      const job = await db.one<{ id: string }>(`insert into public.job_posts (organisation_id, title) values ($1, 'Foreman') returning id`, [org]);
      await db.as(user(candidate));
      await db.query(`insert into public.job_applications (job_id, profile_id) values ($1, $2)`, [job.id, candidate]);

      const lookup = `select id, status from public.job_applications where job_id = $1 and profile_id = $2`;
      await db.as(user(owner));
      assert.equal((await db.query(lookup, [job.id, candidate])).length, 1);
      assert.equal(
        (await db.one<{ ok: boolean }>(`select public.is_org_staff($1) as ok`, [org])).ok,
        true,
      );
      await db.as(user(outsider));
      assert.equal((await db.query(lookup, [job.id, candidate])).length, 0);
      assert.equal((await db.one<{ ok: boolean }>(`select public.is_org_staff($1) as ok`, [org])).ok, false);
    });
  });
});

describe("organisation owner flag", () => {
  it("signed-in callers may read created_by (Organisation.isOwner); visitors may not", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const org = await createOrganisation(db, owner);
      await db.as(user(owner));
      const row = await db.one<{ created_by: string }>(`select created_by from public.organisations where id = $1`, [org]);
      assert.equal(row.created_by, owner);
      await db.as(anon);
      const visitor = await db.attempt(`select created_by from public.organisations where id = $1`, [org]);
      assert.equal(visitor.error?.code, "42501", "anonymous reads fall back to the granted columns");
    });
  });
});

describe("idempotent member toggles", () => {
  it("a second follow, save, reaction, block or mute is a unique violation the actions treat as success", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const me = await db.createUser();
      const other = await db.createUser();
      await db.asOwner();
      const post = await db.one<{ id: string }>(
        `insert into public.posts (author_profile_id, body, post_type) values ($1, 'Slab cast today', 'update') returning id`,
        [other],
      );
      await db.as(user(me));
      const statements: [string, unknown[]][] = [
        [`insert into public.follows (follower_id, person_id) values ($1, $2)`, [me, other]],
        [`insert into public.saved_items (profile_id, entity_kind, entity_id) values ($1, 'profile', $2)`, [me, other]],
        [`insert into public.post_reactions (post_id, profile_id, kind) values ($2, $1, 'like')`, [me, post.id]],
        [`insert into public.profile_mutes (muter_id, muted_id) values ($1, $2)`, [me, other]],
        [`insert into public.profile_blocks (blocker_id, blocked_id) values ($1, $2)`, [me, other]],
      ];
      for (const [sql, params] of statements) {
        const first = await db.attempt(sql, params);
        assert.equal(first.error, null, `${sql}: ${first.error?.message}`);
        const second = await db.attempt(sql, params);
        assert.equal(second.error?.code, "23505", sql);
      }
    });
  });

  it("a second pending recommendation request is a unique violation (no duplicate notification)", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const me = await db.createUser();
      const other = await db.createUser();
      await db.as(user(me));
      const sql = `insert into public.recommendation_requests (from_profile_id, to_profile_id) values ($1, $2)`;
      assert.equal((await db.attempt(sql, [me, other])).error, null);
      assert.equal((await db.attempt(sql, [me, other])).error?.code, "23505");
    });
  });
});
