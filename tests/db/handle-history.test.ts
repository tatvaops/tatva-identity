import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { anon, databaseAvailable, SKIP_REASON, user, withRollback } from "./harness";

let available = false;
before(async () => {
  available = await databaseAvailable();
});

describe("profile handle history", () => {
  it("old handles keep resolving to the person after a rename", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const me = await db.createUser({ handle: "first-handle-x1" });
      await db.as(user(me));
      await db.query(`update public.profiles set handle = 'second-handle-x1' where id = $1`, [me]);
      await db.as(anon);
      const oldLink = await db.one<{ id: string }>(`select public.identity_resolve_handle('First-Handle-X1') as id`);
      const newLink = await db.one<{ id: string }>(`select public.identity_resolve_handle('second-handle-x1') as id`);
      assert.equal(oldLink.id, me);
      assert.equal(newLink.id, me);
    });
  });

  it("nobody else can claim a retired handle, but its owner can take it back", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const me = await db.createUser({ handle: "retired-handle-x2" });
      const other = await db.createUser();
      await db.as(user(me));
      await db.query(`update public.profiles set handle = 'renamed-handle-x2' where id = $1`, [me]);
      await db.as(user(other));
      const stolen = await db.attempt(`update public.profiles set handle = 'retired-handle-x2' where id = $1`, [other]);
      assert.equal(stolen.error?.code, "23505");
      await db.as(user(me));
      const back = await db.attempt(`update public.profiles set handle = 'retired-handle-x2' where id = $1`, [me]);
      assert.equal(back.error, null);
      await db.as(anon);
      assert.equal(
        (await db.one<{ id: string }>(`select public.identity_resolve_handle('renamed-handle-x2') as id`)).id,
        me,
      );
    });
  });

  it("does not resolve hidden profiles or unknown handles, and the history table is private", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const hidden = await db.createUser({ handle: "hidden-handle-x3" });
      await db.query(`update public.profiles set admin_hidden = true where id = $1`, [hidden]);
      await db.as(anon);
      assert.equal((await db.one<{ id: string | null }>(`select public.identity_resolve_handle('hidden-handle-x3') as id`)).id ?? null, null);
      assert.equal((await db.query(`select public.identity_resolve_handle('no-such-handle-zz') as id`))[0]?.id ?? null, null);
      const read = await db.attempt(`select * from public.profile_handle_history`);
      assert.equal(read.error?.code, "42501");
    });
  });
});
