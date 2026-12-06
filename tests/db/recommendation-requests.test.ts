import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { anon, databaseAvailable, SKIP_REASON, user, withRollback } from "./harness";

let available = false;
before(async () => {
  available = await databaseAvailable();
});

describe("recommendation requests", () => {
  it("the person asked sees the request and can answer it once", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const asker = await db.createUser();
      const asked = await db.createUser();
      await db.as(user(asker));
      const row = await db.one<{ id: string; status: string }>(
        `insert into public.recommendation_requests (from_profile_id, to_profile_id, status) values ($1, $2, 'fulfilled') returning id, status`,
        [asker, asked],
      );
      assert.equal(row.status, "pending");
      await db.as(user(asked));
      assert.equal((await db.query(`select 1 from public.recommendation_requests where to_profile_id = $1`, [asked])).length, 1);
      const answered = await db.attempt(`update public.recommendation_requests set status = 'declined' where id = $1`, [row.id]);
      assert.equal(answered.error, null);
      assert.equal(answered.rowCount, 1);
      const again = await db.attempt(`update public.recommendation_requests set status = 'pending' where id = $1`, [row.id]);
      assert.equal(again.error?.code, "42501");
    });
  });

  it("the asker cannot answer or re-target their own request, and duplicates are refused", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const asker = await db.createUser();
      const asked = await db.createUser();
      const other = await db.createUser();
      await db.as(user(asker));
      const row = await db.one<{ id: string }>(
        `insert into public.recommendation_requests (from_profile_id, to_profile_id) values ($1, $2) returning id`,
        [asker, asked],
      );
      assert.equal(await db.isBlocked(`update public.recommendation_requests set status = 'fulfilled' where id = $1`, [row.id]), true);
      assert.equal(await db.isBlocked(`update public.recommendation_requests set to_profile_id = $2 where id = $1`, [row.id, other]), true);
      const duplicate = await db.attempt(
        `insert into public.recommendation_requests (from_profile_id, to_profile_id) values ($1, $2)`,
        [asker, asked],
      );
      assert.equal(duplicate.error?.code, "23505");
    });
  });

  it("strangers and anonymous visitors see nothing", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const asker = await db.createUser();
      const asked = await db.createUser();
      const stranger = await db.createUser();
      await db.as(user(asker));
      await db.query(`insert into public.recommendation_requests (from_profile_id, to_profile_id) values ($1, $2)`, [asker, asked]);
      await db.as(user(stranger));
      assert.equal((await db.query(`select 1 from public.recommendation_requests`)).length, 0);
      await db.as(anon);
      assert.equal((await db.attempt(`select 1 from public.recommendation_requests`)).error?.code, "42501");
    });
  });
});
