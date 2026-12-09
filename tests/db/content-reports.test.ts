import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, describe, it } from "node:test";
import { anon, canExecute, databaseAvailable, serviceRole, SKIP_REASON, user, withRollback, type Db } from "./harness";

/**
 * Content reports (migration 20261209170000_content_report_integrity.sql):
 * members file through file_content_report(), never by writing the table;
 * operators resolve through console_resolve_content_report().
 */

let available = false;
before(async () => {
  available = await databaseAvailable();
});

type FileResult = { ok: boolean; id?: string; duplicate?: boolean; reason?: string };
type ResolveResult = { ok: boolean; status?: string; closed?: number; notified?: number; reason?: string };

async function post(db: Db, author: string, body = "Slab cast today"): Promise<string> {
  await db.asOwner();
  const row = await db.one<{ id: string }>(
    `insert into public.posts (author_profile_id, body, post_type) values ($1, $2, 'update') returning id`,
    [author, body],
  );
  return row.id;
}

async function operator(db: Db): Promise<string> {
  const id = await db.createUser({ fullName: "Ops Reviewer" });
  await db.asOwner();
  await db.query(`insert into public.platform_admins (profile_id, granted_by) values ($1, $1)`, [id]);
  return id;
}

async function file(db: Db, reporter: string, kind: string, entityId: string, reason = "Spam link to a scam") {
  await db.as(user(reporter));
  const row = await db.one<{ r: FileResult }>(`select public.file_content_report($1, $2, $3) as r`, [kind, entityId, reason]);
  return row.r;
}

async function resolve(db: Db, reportId: string, status: string, actor: string) {
  await db.as(serviceRole);
  const row = await db.one<{ r: ResolveResult }>(`select public.console_resolve_content_report($1, $2, $3) as r`, [
    reportId,
    status,
    actor,
  ]);
  return row.r;
}

describe("filing a report", () => {
  it("creates one open report with a normalised reason, and a repeat returns the same report", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const author = await db.createUser();
      const reporter = await db.createUser();
      const target = await post(db, author);
      const first = await file(db, reporter, "post", target, "  Spam\n\tlink   to a scam  ");
      assert.equal(first.ok, true);
      assert.equal(first.duplicate, false);
      const again = await file(db, reporter, "POST", target, "Different words this time");
      assert.deepEqual(again, { ok: true, id: first.id, duplicate: true });
      await db.asOwner();
      const rows = await db.query<{ reason: string; status: string; reporter_id: string }>(
        `select reason, status, reporter_id from public.content_reports where entity_id = $1`,
        [target],
      );
      assert.deepEqual(rows, [{ reason: "Spam link to a scam", status: "open", reporter_id: reporter }]);
    });
  });

  it("refuses unknown kinds, missing or hidden targets, own content and empty reasons", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const author = await db.createUser();
      const reporter = await db.createUser();
      const target = await post(db, author);
      const own = await post(db, reporter);
      const hidden = await post(db, author);
      await db.asOwner();
      await db.query(`update public.posts set hidden_at = now() where id = $1`, [hidden]);

      assert.equal((await file(db, reporter, "comment", target)).reason, "unsupported_kind");
      assert.equal((await file(db, reporter, "post", randomUUID())).reason, "not_found");
      assert.equal((await file(db, reporter, "post", hidden)).reason, "not_found");
      assert.equal((await file(db, reporter, "post", own)).reason, "own_content");
      assert.equal((await file(db, reporter, "profile", reporter)).reason, "own_content");
      assert.equal((await file(db, reporter, "post", target, "  \n ")).reason, "reason_required");
      assert.equal((await file(db, reporter, "post", target, "x".repeat(281))).reason, "reason_too_long");
      await db.asOwner();
      assert.equal((await db.query(`select 1 from public.content_reports`)).length, 0);
    });
  });

  it("caps one person at 20 reports an hour", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const author = await db.createUser();
      const reporter = await db.createUser();
      const targets: string[] = [];
      for (let i = 0; i < 21; i += 1) targets.push(await post(db, author, `Post ${i}`));
      for (const target of targets.slice(0, 20)) assert.equal((await file(db, reporter, "post", target)).ok, true);
      assert.equal((await file(db, reporter, "post", targets[20])).reason, "rate_limited");
    });
  });

  it("cannot be done by writing the table directly, or anonymously", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const author = await db.createUser();
      const reporter = await db.createUser();
      const target = await post(db, author);
      await db.as(user(reporter));
      assert.equal(
        await db.isBlocked(
          `insert into public.content_reports (reporter_id, entity_kind, entity_id, reason, status)
           values ($1, 'anything', $2, 'free text', 'dismissed')`,
          [reporter, target],
        ),
        true,
      );
      assert.equal(await canExecute(db, "anon", "file_content_report"), false);
      assert.equal(await canExecute(db, "authenticated", "file_content_report"), true);
      await db.as(anon);
      assert.equal(await db.isBlocked(`select public.file_content_report('post', $1, 'Spam link here')`, [target]), true);
    });
  });

  it("lets the reporter read their own report without the reviewer's identity, and nobody else's", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const author = await db.createUser();
      const reporter = await db.createUser();
      const stranger = await db.createUser();
      const target = await post(db, author);
      const filed = await file(db, reporter, "post", target);
      await db.as(user(reporter));
      const own = await db.query<{ id: string; status: string }>(`select id, status from public.content_reports`);
      assert.deepEqual(own, [{ id: filed.id, status: "open" }]);
      assert.equal(await db.isBlocked(`select reviewed_by from public.content_reports`), true);
      await db.as(user(stranger));
      assert.equal((await db.query(`select id from public.content_reports`)).length, 0);
    });
  });
});

describe("resolving a report", () => {
  it("closes every open report on the target, stamps the reviewer, audits once and tells each reporter", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const ops = await operator(db);
      const author = await db.createUser();
      const first = await db.createUser();
      const second = await db.createUser();
      const target = await post(db, author);
      const other = await post(db, author, "Another post");
      const a = await file(db, first, "post", target);
      const b = await file(db, second, "post", target, "Harassment of a worker");
      const untouched = await file(db, first, "post", other);

      const result = await resolve(db, a.id!, "actioned", ops);
      assert.deepEqual(result, { ok: true, status: "actioned", closed: 2, notified: 2 });

      await db.asOwner();
      const rows = await db.query<{ id: string; status: string; reviewed_by: string | null; stamped: boolean }>(
        `select id, status, reviewed_by, reviewed_at is not null as stamped from public.content_reports order by created_at, id`,
      );
      const byId = new Map(rows.map((row) => [row.id, row]));
      assert.deepEqual(byId.get(a.id!), { id: a.id, status: "actioned", reviewed_by: ops, stamped: true });
      assert.deepEqual(byId.get(b.id!), { id: b.id, status: "actioned", reviewed_by: ops, stamped: true });
      assert.deepEqual(byId.get(untouched.id!), { id: untouched.id, status: "open", reviewed_by: null, stamped: false });

      const audit = await db.query<{ action: string; detail: { report_ids: string[]; reporters_notified: number } }>(
        `select action, detail from public.audit_logs where entity_kind = 'content_report' and entity_id = $1`,
        [a.id],
      );
      assert.equal(audit.length, 1);
      assert.equal(audit[0].action, "report_actioned");
      assert.deepEqual([...audit[0].detail.report_ids].sort(), [a.id, b.id].sort());
      assert.equal(audit[0].detail.reporters_notified, 2);

      const notices = await db.query<{ profile_id: string; kind: string; title: string }>(
        `select profile_id, kind, title from public.notifications where kind = 'operator' order by profile_id`,
      );
      assert.deepEqual(
        notices.map((row) => row.profile_id).sort(),
        [first, second].sort(),
      );
      assert.ok(notices.every((row) => row.title === "Your report was acted on"));

      assert.equal((await resolve(db, b.id!, "dismissed", ops)).reason, "not_open");
    });
  });

  it("refuses bad statuses, unknown reports, non-operators and every API role", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const ops = await operator(db);
      const author = await db.createUser();
      const reporter = await db.createUser();
      const target = await post(db, author);
      const filed = await file(db, reporter, "post", target);

      assert.equal((await resolve(db, filed.id!, "deleted", ops)).reason, "invalid_status");
      assert.equal((await resolve(db, randomUUID(), "dismissed", ops)).reason, "not_found");
      assert.equal((await resolve(db, filed.id!, "dismissed", reporter)).reason, "not_operator");

      assert.equal(await canExecute(db, "anon", "console_resolve_content_report"), false);
      assert.equal(await canExecute(db, "authenticated", "console_resolve_content_report"), false);
      await db.as(user(ops));
      assert.equal(
        await db.isBlocked(`select public.console_resolve_content_report($1, 'dismissed', $2)`, [filed.id, ops]),
        true,
      );
      await db.asOwner();
      const row = await db.one<{ status: string }>(`select status from public.content_reports where id = $1`, [filed.id]);
      assert.equal(row.status, "open");
    });
  });
});
