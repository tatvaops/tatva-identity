import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, describe, it } from "node:test";
import { anon, canExecute, databaseAvailable, SKIP_REASON, serviceRole, user, withRollback, type Db } from "./harness";

/**
 * Regression tests for supabase/migrations/20261206110000_site_journals_link_only.sql.
 *
 * Before that migration, published "unlisted" journals (and every entry,
 * contributor and field note on them) could be listed straight through the
 * table API with the public anon key. Now the tables only show public journals
 * to outsiders, and unlisted ones are reachable only by slug through the
 * journal_get_by_slug / journal_entries_for / journal_field_notes_for RPCs.
 */

let available = false;
before(async () => {
  available = await databaseAvailable();
});

type Visibility = "public" | "unlisted" | "private";
type Status = "draft" | "pending_review" | "published" | "archived";

type Fixture = {
  owner: string;
  contributor: string;
  stranger: string;
  journalId: string;
  slug: string;
  entryId: string;
  restrictedEntryId: string;
  noteId: string;
  restrictedNoteId: string;
};

async function createJournal(
  db: Db,
  options: { visibility: Visibility; status?: Status; moderation?: "clean" | "flagged" | "restricted" },
): Promise<Fixture> {
  const owner = await db.createUser({ fullName: "Journal Owner" });
  const contributor = await db.createUser({ fullName: "Site Contributor" });
  const stranger = await db.createUser({ fullName: "Unrelated Member" });
  await db.asOwner();
  const journalId = randomUUID();
  const slug = `test-journal-${journalId.slice(0, 8)}`;
  await db.query(
    `insert into public.site_journals (id, slug, title, timeline_start_date, status, visibility, moderation_status, owner_id)
     values ($1, $2, 'Test villa build', '2026-01-05', $3, $4, $5, $6)`,
    [journalId, slug, options.status ?? "published", options.visibility, options.moderation ?? "clean", owner],
  );
  await db.query(
    `insert into public.site_journal_contributors (journal_id, profile_id, role, badge)
     values ($1, $2, 'owner', 'Owner'), ($1, $3, 'site engineer', null)`,
    [journalId, owner, contributor],
  );
  const entry = await db.one<{ id: string }>(
    `insert into public.site_journal_entries (journal_id, week_number, entry_type, title, content, created_by)
     values ($1, 1, 'progress', 'Footings poured', 'Footings poured and cured.', $2) returning id`,
    [journalId, owner],
  );
  const restricted = await db.one<{ id: string }>(
    `insert into public.site_journal_entries (journal_id, week_number, entry_type, title, content, created_by, moderation_status)
     values ($1, 2, 'progress', 'Removed by moderation', 'Restricted content.', $2, 'restricted') returning id`,
    [journalId, owner],
  );
  const note = await db.one<{ id: string }>(
    `insert into public.site_journal_field_notes (entry_id, author_id, content) values ($1, $2, 'Good curing practice.') returning id`,
    [entry.id, contributor],
  );
  const restrictedNote = await db.one<{ id: string }>(
    `insert into public.site_journal_field_notes (entry_id, author_id, content) values ($1, $2, 'Note on a restricted entry.') returning id`,
    [restricted.id, contributor],
  );
  return {
    owner,
    contributor,
    stranger,
    journalId,
    slug,
    entryId: entry.id,
    restrictedEntryId: restricted.id,
    noteId: note.id,
    restrictedNoteId: restrictedNote.id,
  };
}

async function tableCounts(db: Db, fx: Fixture) {
  const count = async (sql: string, params: unknown[]) => Number((await db.one<{ n: string }>(sql, params)).n);
  return {
    journals: await count(`select count(*) as n from public.site_journals where id = $1`, [fx.journalId]),
    listed: await count(`select count(*) as n from public.site_journals where status = 'published' and id = $1`, [fx.journalId]),
    entries: await count(`select count(*) as n from public.site_journal_entries where journal_id = $1`, [fx.journalId]),
    contributors: await count(`select count(*) as n from public.site_journal_contributors where journal_id = $1`, [fx.journalId]),
    notes: await count(`select count(*) as n from public.site_journal_field_notes where entry_id = any($1::uuid[])`, [
      [fx.entryId, fx.restrictedEntryId],
    ]),
  };
}

async function rpcRows(db: Db, fx: Fixture) {
  const bySlug = await db.query<{ id: string }>(`select id from public.journal_get_by_slug($1)`, [fx.slug]);
  const entries = await db.query<{ id: string }>(`select id from public.journal_entries_for($1)`, [fx.journalId]);
  const notes = await db.query<{ id: string }>(`select id from public.journal_field_notes_for($1::uuid[])`, [
    [fx.entryId, fx.restrictedEntryId],
  ]);
  return {
    bySlug: bySlug.map((row) => row.id),
    entries: entries.map((row) => row.id),
    notes: notes.map((row) => row.id),
  };
}

describe("unlisted site journals are link-only", () => {
  it("anon and an unrelated member cannot list or read an unlisted journal through the tables", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const fx = await createJournal(db, { visibility: "unlisted" });
      for (const persona of [anon, user(fx.stranger)]) {
        await db.as(persona);
        assert.deepEqual(await tableCounts(db, fx), { journals: 0, listed: 0, entries: 0, contributors: 0, notes: 0 });
        const bySlug = await db.query(`select id from public.site_journals where slug = $1`, [fx.slug]);
        assert.equal(bySlug.length, 0, "a direct slug filter on the table must not reveal it either");
      }
    });
  });

  it("anyone holding the slug can read it, its entries and notes through the RPCs, without restricted entries", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const fx = await createJournal(db, { visibility: "unlisted" });
      for (const persona of [anon, user(fx.stranger)]) {
        await db.as(persona);
        assert.deepEqual(await rpcRows(db, fx), {
          bySlug: [fx.journalId],
          entries: [fx.entryId],
          notes: [fx.noteId],
        });
      }
    });
  });

  it("entries and notes RPCs refuse an unlisted journal that is not published", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      for (const status of ["draft", "pending_review", "archived"] as const) {
        const fx = await createJournal(db, { visibility: "unlisted", status });
        await db.as(anon);
        assert.deepEqual(await rpcRows(db, fx), { bySlug: [], entries: [], notes: [] }, status);
      }
    });
  });

  it("a signed-in link holder can post a field note on an unlisted journal's entry but not on a restricted one", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const fx = await createJournal(db, { visibility: "unlisted" });
      await db.as(user(fx.stranger));
      const ok = await db.attempt(
        `insert into public.site_journal_field_notes (entry_id, author_id, content) values ($1, $2, 'Seen this on our site too.')`,
        [fx.entryId, fx.stranger],
      );
      assert.equal(ok.error, null);
      assert.equal(
        await db.isBlocked(
          `insert into public.site_journal_field_notes (entry_id, author_id, content) values ($1, $2, 'On a restricted entry.')`,
          [fx.restrictedEntryId, fx.stranger],
        ),
        true,
      );
    });
  });
});

describe("private and restricted journals stay closed", () => {
  it("a private published journal is never readable by outsiders, even by slug", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const fx = await createJournal(db, { visibility: "private" });
      for (const persona of [anon, user(fx.stranger)]) {
        await db.as(persona);
        assert.deepEqual(await tableCounts(db, fx), { journals: 0, listed: 0, entries: 0, contributors: 0, notes: 0 });
        assert.deepEqual(await rpcRows(db, fx), { bySlug: [], entries: [], notes: [] });
        assert.equal(
          await db.isBlocked(
            `insert into public.site_journal_field_notes (entry_id, author_id, content) values ($1, $2, 'Hello')`,
            [fx.entryId, fx.stranger],
          ),
          true,
        );
      }
    });
  });

  it("a restricted journal is never readable by outsiders, whatever its visibility", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      for (const visibility of ["public", "unlisted"] as const) {
        const fx = await createJournal(db, { visibility, moderation: "restricted" });
        await db.as(anon);
        assert.deepEqual(await tableCounts(db, fx), { journals: 0, listed: 0, entries: 0, contributors: 0, notes: 0 });
        assert.deepEqual(await rpcRows(db, fx), { bySlug: [], entries: [], notes: [] });
      }
    });
  });

  it("restricted entries never appear to outsiders on a public journal", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const fx = await createJournal(db, { visibility: "public" });
      await db.as(anon);
      const entries = await db.query<{ id: string }>(`select id from public.site_journal_entries where journal_id = $1`, [fx.journalId]);
      assert.deepEqual(entries.map((row) => row.id), [fx.entryId]);
      assert.deepEqual((await rpcRows(db, fx)).entries, [fx.entryId]);
    });
  });
});

describe("owners, contributors and public journals are unaffected", () => {
  it("public published journals still list normally for anon and members", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const fx = await createJournal(db, { visibility: "public" });
      for (const persona of [anon, user(fx.stranger)]) {
        await db.as(persona);
        assert.deepEqual(await tableCounts(db, fx), { journals: 1, listed: 1, entries: 1, contributors: 2, notes: 1 });
        assert.deepEqual(await rpcRows(db, fx), { bySlug: [fx.journalId], entries: [fx.entryId], notes: [fx.noteId] });
      }
    });
  });

  it("owners and contributors still read everything of theirs through the tables and the RPCs", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      for (const visibility of ["unlisted", "private"] as const) {
        for (const status of ["draft", "published"] as const) {
          const fx = await createJournal(db, { visibility, status });
          for (const member of [fx.owner, fx.contributor]) {
            await db.as(user(member));
            const counts = await tableCounts(db, fx);
            assert.equal(counts.journals, 1, `${visibility}/${status}`);
            // Restricted entries stay hidden from the entries table for everyone, as before.
            assert.equal(counts.entries, 1, `${visibility}/${status}`);
            assert.equal(counts.contributors, 2, `${visibility}/${status}`);
            // Notes on a restricted entry are hidden too, because the entry itself is.
            assert.equal(counts.notes, 1, `${visibility}/${status}`);
            assert.deepEqual(await rpcRows(db, fx), {
              bySlug: [fx.journalId],
              entries: [fx.entryId],
              notes: [fx.noteId],
            });
          }
        }
      }
    });
  });

  it("the service role still reads every journal", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const fx = await createJournal(db, { visibility: "unlisted" });
      await db.as(serviceRole);
      assert.equal((await db.query(`select 1 from public.site_journals where id = $1`, [fx.journalId])).length, 1);
    });
  });
});

describe("link-only RPC privileges", () => {
  for (const fn of ["journal_get_by_slug", "journal_entries_for", "journal_field_notes_for"]) {
    it(`${fn} is callable by anon and authenticated and pins its search_path`, async (t) => {
      if (!available) return t.skip(SKIP_REASON);
      await withRollback(async (db) => {
        assert.equal(await canExecute(db, "anon", fn), true);
        assert.equal(await canExecute(db, "authenticated", fn), true);
        const row = await db.one<{ definer: boolean; config: string[] | null }>(
          `select p.prosecdef as definer, p.proconfig as config
           from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname = $1`,
          [fn],
        );
        assert.equal(row.definer, true);
        assert.ok((row.config ?? []).some((setting) => setting.startsWith("search_path=")));
      });
    });
  }

  it("a null or empty entry list returns no notes", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      await db.as(anon);
      assert.equal((await db.query(`select 1 from public.journal_field_notes_for(null)`)).length, 0);
      assert.equal((await db.query(`select 1 from public.journal_field_notes_for('{}'::uuid[])`)).length, 0);
    });
  });
});
