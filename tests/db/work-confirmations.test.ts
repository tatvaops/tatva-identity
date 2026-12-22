import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { before, describe, it } from "node:test";
import { anon, canExecute, databaseAvailable, type Db, type Persona, serviceRole, SKIP_REASON, user, withRollback } from "./harness";

/**
 * Work confirmations by link (supabase/migrations/20261222200000_work_confirmations.sql).
 * A member asks someone to confirm one self-declared role or one claimed work
 * photo. These tests pin down what the database itself enforces, whatever the
 * app does: who may ask, what a link shows, who may answer, the caps, the
 * lapse on edit, and who may read an answer.
 */

let available = false;
before(async () => {
  available = await databaseAvailable();
});

type Json = Record<string, unknown>;
type Item = { experienceId?: string; photoId?: string };

function newToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: createHash("sha256").update(token).digest("hex") };
}

async function addRole(db: Db, owner: string, title = "Site supervisor") {
  await db.asOwner();
  const row = await db.one<{ id: string }>(
    `insert into public.professional_experiences (profile_id, title, organisation_name_text, start_date)
     values ($1, $2, 'Shree Builders', '2023-01-01') returning id`,
    [owner, title],
  );
  return row.id;
}

async function addPhoto(db: Db, owner: string, caption = "Kitchen wall tiling") {
  await db.asOwner();
  const row = await db.one<{ id: string }>(
    `insert into public.work_portfolio_items (profile_id, kind, image_url, caption, work_category)
     values ($1, 'photo', 'portfolio/kitchen.jpg', $2, 'Tiling') returning id`,
    [owner, caption],
  );
  return row.id;
}

const INSERT_LINK = `insert into public.work_confirmations (requester_id, experience_id, portfolio_item_id, token_hash, sent_to_label)
                     values ($1, $2, $3, $4, $5)`;

async function ask(db: Db, requester: string, item: Item, sentTo: string | null = "Ravi, site supervisor") {
  const link = newToken();
  await db.as(user(requester));
  await db.query(INSERT_LINK, [requester, item.experienceId ?? null, item.photoId ?? null, link.hash, sentTo]);
  return link;
}

async function tryAsk(db: Db, requester: string, item: Item) {
  const link = newToken();
  await db.as(user(requester));
  return db.attempt(INSERT_LINK, [requester, item.experienceId ?? null, item.photoId ?? null, link.hash, null]);
}

type AnswerOptions = {
  confirm?: boolean;
  relationship?: string | null;
  role?: string | null;
  organisationId?: string | null;
  organisationText?: string | null;
  note?: string | null;
};

async function answer(db: Db, confirmer: string, hash: string, options: AnswerOptions = {}) {
  await db.as(user(confirmer));
  const row = await db.one<{ result: Json }>(`select public.answer_work_confirmation($1, $2, $3, $4, $5, $6, $7) as result`, [
    hash,
    options.confirm ?? true,
    options.relationship === undefined ? "supervisor" : options.relationship,
    options.role === undefined ? "Site engineer" : options.role,
    options.organisationId ?? null,
    options.organisationText === undefined ? "Shree Builders" : options.organisationText,
    options.note ?? null,
  ]);
  return row.result;
}

async function open(db: Db, persona: Persona, hash: string) {
  await db.as(persona);
  const row = await db.one<{ result: Json }>(`select public.work_confirmation_open($1) as result`, [hash]);
  return row.result;
}

async function linkRow(db: Db, hash: string) {
  await db.asOwner();
  return db.one<Json>(`select * from public.work_confirmations where token_hash = $1`, [hash]);
}

async function createOrganisation(db: Db, creator: string, name = "Shree Builders") {
  await db.asOwner();
  const id = randomUUID();
  await db.query(
    `insert into public.organisations (id, name, slug, organisation_type, created_by) values ($1, $2, $3, 'employer', $4)`,
    [id, name, `wc-${id.slice(0, 8)}`, creator],
  );
  await db.query(
    `insert into public.organisation_members (organisation_id, profile_id, org_role, invite_status, member_kind, visibility)
     values ($1, $2, 'owner', 'active', 'leadership', 'public')`,
    [id, creator],
  );
  return id;
}

async function people(db: Db) {
  const asker = await db.createUser({ fullName: "Asha Verma", handle: `asha-${randomUUID().slice(0, 6)}` });
  const confirmer = await db.createUser({ fullName: "Ravi Kumar", handle: `ravi-${randomUUID().slice(0, 6)}` });
  const stranger = await db.createUser({ fullName: "Deepa Nair", handle: `deepa-${randomUUID().slice(0, 6)}` });
  return { asker, confirmer, stranger };
}

async function visibleIds(db: Db, persona: Persona, hash: string) {
  const row = await linkRow(db, hash);
  await db.as(persona);
  const rows = await db.query<{ id: string }>(`select id from public.work_confirmations where id = $1`, [row.id]);
  return rows.length;
}

describe("asking: members ask only about their own unchecked roles and photos", () => {
  it("pins every answer field, keeps a snapshot of the item and stores only the hash", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { asker } = await people(db);
      const role = await addRole(db, asker);
      const link = await ask(db, asker, { experienceId: role }, "  Ravi, site supervisor  ");
      const row = await linkRow(db, link.hash);
      assert.equal(row.status, "pending");
      assert.equal(row.confirmer_id, null);
      assert.equal(row.shown, true);
      assert.equal(row.sent_to_label, "Ravi, site supervisor");
      assert.equal((row.item_snapshot as Json).title, "Site supervisor");
      assert.equal((row.item_snapshot as Json).organisation_name_text, "Shree Builders");
      assert.equal(row.token_hash, link.hash);
      assert.notEqual(row.token_hash, link.token);
      const days = ((row.expires_at as Date).getTime() - (row.created_at as Date).getTime()) / 86_400_000;
      assert.equal(days, 14);

      // Answer fields are not even writable through the API.
      await db.as(user(asker));
      const forged = await db.attempt(
        `insert into public.work_confirmations (requester_id, experience_id, token_hash, status) values ($1, $2, $3, 'confirmed')`,
        [asker, role, newToken().hash],
      );
      assert.equal(forged.error?.code, "42501");
    });
  });

  it("refuses someone else's role, a role an organisation confirmed and a checked photo", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { asker, stranger } = await people(db);
      const theirs = await addRole(db, stranger);
      const notMine = await tryAsk(db, asker, { experienceId: theirs });
      assert.equal(notMine.error?.code, "42501");

      // Asking in someone else's name fails the row policy.
      const mine = await addRole(db, asker);
      await db.as(user(stranger));
      const impersonated = await db.attempt(INSERT_LINK, [asker, mine, null, newToken().hash, null]);
      assert.equal(impersonated.error?.code, "42501");

      // A confirmed role names the organisation that confirmed it: without one,
      // crew_experience_guard (20261222170000_crew_invites.sql) keeps it self declared.
      const employer = await createOrganisation(db, stranger);
      await db.asOwner();
      await db.query(
        `update public.professional_experiences set source = 'organisation_verified', organisation_id = $2 where id = $1`,
        [mine, employer],
      );
      const stored = await db.one<{ source: string }>(`select source from public.professional_experiences where id = $1`, [mine]);
      assert.equal(stored.source, "organisation_verified");
      const checked = await tryAsk(db, asker, { experienceId: mine });
      assert.equal(checked.error?.code, "P0001");
      assert.match(checked.error?.message ?? "", /work_confirmation_item_checked/);

      const photo = await addPhoto(db, asker);
      await db.as(serviceRole);
      await db.query(`update public.work_portfolio_items set supervisor_verified = true where id = $1`, [photo]);
      const checkedPhoto = await tryAsk(db, asker, { photoId: photo });
      assert.equal(checkedPhoto.error?.code, "P0001");

      // Both kinds at once, or neither, is refused.
      const role = await addRole(db, asker, "Foreman");
      const photo2 = await addPhoto(db, asker, "Bathroom");
      await db.as(user(asker));
      const both = await db.attempt(INSERT_LINK, [asker, role, photo2, newToken().hash, null]);
      assert.ok(both.error, "a link for two items was accepted");
    });
  });

  it("caps open links at three per item and twenty per member; expired links stop counting", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { asker } = await people(db);
      const roles: string[] = [];
      for (let index = 0; index < 7; index += 1) roles.push(await addRole(db, asker, `Role ${index + 1}`));

      for (let index = 0; index < 3; index += 1) await ask(db, asker, { experienceId: roles[0] });
      const fourth = await tryAsk(db, asker, { experienceId: roles[0] });
      assert.equal(fourth.error?.code, "P0001");
      assert.match(fourth.error?.message ?? "", /work_confirmation_item_cap/);

      // 3 + 3 * 5 + 2 = 20 open links.
      for (let index = 1; index < 6; index += 1) {
        for (let count = 0; count < 3; count += 1) await ask(db, asker, { experienceId: roles[index] });
      }
      await ask(db, asker, { experienceId: roles[6] });
      await ask(db, asker, { experienceId: roles[6] });
      const twentyFirst = await tryAsk(db, asker, { experienceId: roles[6] });
      assert.equal(twentyFirst.error?.code, "P0001");
      assert.match(twentyFirst.error?.message ?? "", /work_confirmation_member_cap/);

      await db.asOwner();
      await db.query(
        `update public.work_confirmations set expires_at = now() - interval '1 minute'
         where id = (select id from public.work_confirmations where requester_id = $1 and experience_id = $2 limit 1)`,
        [asker, roles[6]],
      );
      const afterExpiry = await tryAsk(db, asker, { experienceId: roles[6] });
      assert.equal(afterExpiry.error, null);
    });
  });
});

describe("opening a link", () => {
  it("shows a visitor who asked and what kind of item, never the item itself", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { asker, stranger } = await people(db);
      const role = await addRole(db, asker);
      const link = await ask(db, asker, { experienceId: role });

      const visitor = await open(db, anon, link.hash);
      assert.equal(visitor.state, "open");
      assert.equal(visitor.kind, "experience");
      assert.equal(visitor.signed_in, false);
      assert.equal((visitor.requester as Json).full_name, "Asha Verma");
      assert.equal(visitor.item, undefined);

      const signedIn = await open(db, user(stranger), link.hash);
      assert.equal(signedIn.state, "open");
      assert.equal((signedIn.item as Json).title, "Site supervisor");

      const own = await open(db, user(asker), link.hash);
      assert.equal(own.state, "yours");
      assert.equal(own.link_status, "pending");

      assert.equal((await open(db, anon, newToken().hash)).state, "not_found");
      assert.equal((await open(db, anon, "not-a-hash")).state, "not_found");
    });
  });

  it("never exposes the token hash, the snapshot or the private label", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { asker } = await people(db);
      const role = await addRole(db, asker);
      await ask(db, asker, { experienceId: role });
      await db.as(user(asker));
      assert.equal((await db.attempt(`select token_hash from public.work_confirmations`)).error?.code, "42501");
      assert.equal((await db.attempt(`select item_snapshot from public.work_confirmations`)).error?.code, "42501");
      assert.equal((await db.attempt(`select sent_to_label from public.work_confirmations`)).error, null);
      await db.as(anon);
      assert.equal((await db.attempt(`select sent_to_label from public.work_confirmations`)).error?.code, "42501");
    });
  });
});

describe("answering a link", () => {
  it("records one named confirmation, notifies the asker and closes the link", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { asker, confirmer, stranger } = await people(db);
      const role = await addRole(db, asker);
      const link = await ask(db, asker, { experienceId: role });

      const result = await answer(db, confirmer, link.hash, { note: "  Ran the slab pour on Tower B.  " });
      assert.equal(result.ok, true);
      assert.equal(result.status, "confirmed");
      assert.equal(result.kind, "experience");
      assert.equal(result.requester_name, "Asha Verma");

      const row = await linkRow(db, link.hash);
      assert.equal(row.status, "confirmed");
      assert.equal(row.confirmer_id, confirmer);
      assert.equal(row.relationship, "supervisor");
      assert.equal(row.confirmer_role, "Site engineer");
      assert.equal(row.confirmer_organisation_text, "Shree Builders");
      assert.equal(row.note, "Ran the slab pour on Tower B.");
      assert.equal(row.sent_to_label, null);
      assert.ok(row.answered_at);

      await db.asOwner();
      const notes = await db.query<{ kind: string; title: string; href: string }>(
        `select kind, title, href from public.notifications where profile_id = $1 and kind = 'endorsement'`,
        [asker],
      );
      assert.deepEqual(notes, [{ kind: "endorsement", title: "Ravi Kumar confirmed your work", href: "/passport?section=employment" }]);

      assert.deepEqual(await answer(db, stranger, link.hash), { ok: false, reason: "answered" });
      assert.deepEqual(await answer(db, confirmer, link.hash), { ok: false, reason: "already_answered" });

      const mine = await open(db, user(confirmer), link.hash);
      assert.equal(mine.state, "answered_by_you");
      assert.equal((mine.answer as Json).role, "Site engineer");
      const theirs = await open(db, user(stranger), link.hash);
      assert.equal(theirs.state, "answered");
      assert.equal(theirs.item, undefined);
    });
  });

  it("a decline is recorded without a notification or public detail", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { asker, confirmer, stranger } = await people(db);
      const photo = await addPhoto(db, asker);
      const link = await ask(db, asker, { photoId: photo });
      const result = await answer(db, confirmer, link.hash, { confirm: false, note: "I was not on that site." });
      assert.equal(result.ok, true);
      assert.equal(result.status, "declined");
      const row = await linkRow(db, link.hash);
      assert.equal(row.relationship, null);
      assert.equal(row.confirmer_role, null);
      await db.asOwner();
      const notes = await db.query(`select 1 from public.notifications where profile_id = $1 and kind = 'endorsement'`, [asker]);
      assert.equal(notes.length, 0);
      assert.equal(await visibleIds(db, anon, link.hash), 0);
      assert.equal(await visibleIds(db, user(stranger), link.hash), 0);
      assert.equal(await visibleIds(db, user(asker), link.hash), 1);
      assert.equal(await visibleIds(db, user(confirmer), link.hash), 1);
    });
  });

  it("refuses the asker, unnamed accounts, expired links, blocked pairs and hidden askers", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { asker, confirmer } = await people(db);
      const role = await addRole(db, asker);
      const unnamed = await db.createUser();

      const link = await ask(db, asker, { experienceId: role });
      assert.deepEqual(await answer(db, asker, link.hash), { ok: false, reason: "yours" });
      assert.deepEqual(await answer(db, unnamed, link.hash), { ok: false, reason: "unnamed" });
      assert.deepEqual(await answer(db, confirmer, newToken().hash), { ok: false, reason: "not_found" });
      assert.deepEqual(await answer(db, confirmer, link.hash, { relationship: "boss" }), { ok: false, reason: "invalid" });
      assert.deepEqual(await answer(db, confirmer, link.hash, { role: " x " }), { ok: false, reason: "invalid" });
      assert.deepEqual(await answer(db, confirmer, link.hash, { note: "n".repeat(281) }), { ok: false, reason: "invalid" });

      await db.asOwner();
      await db.query(`insert into public.profile_blocks (blocker_id, blocked_id) values ($1, $2)`, [asker, confirmer]);
      assert.equal((await open(db, user(confirmer), link.hash)).state, "blocked");
      assert.equal((await open(db, user(confirmer), link.hash)).item, undefined);
      assert.deepEqual(await answer(db, confirmer, link.hash), { ok: false, reason: "blocked" });
      await db.asOwner();
      await db.query(`delete from public.profile_blocks where blocker_id = $1`, [asker]);
      await db.query(`insert into public.profile_blocks (blocker_id, blocked_id) values ($1, $2)`, [confirmer, asker]);
      assert.deepEqual(await answer(db, confirmer, link.hash), { ok: false, reason: "blocked" });
      await db.asOwner();
      await db.query(`delete from public.profile_blocks where blocker_id = $1`, [confirmer]);

      await db.query(`update public.profiles set admin_hidden = true where id = $1`, [asker]);
      assert.equal((await open(db, user(confirmer), link.hash)).state, "unavailable");
      assert.deepEqual(await answer(db, confirmer, link.hash), { ok: false, reason: "unavailable" });
      await db.asOwner();
      await db.query(`update public.profiles set admin_hidden = false where id = $1`, [asker]);

      await db.query(`update public.work_confirmations set expires_at = now() - interval '1 second' where token_hash = $1`, [link.hash]);
      assert.equal((await open(db, user(confirmer), link.hash)).state, "expired");
      assert.equal((await open(db, user(asker), link.hash)).link_status, "expired");
      assert.deepEqual(await answer(db, confirmer, link.hash), { ok: false, reason: "expired" });

      await db.as(anon);
      const signedOut = await db.attempt(`select public.answer_work_confirmation($1, true, 'client', 'Owner', null, null, null)`, [link.hash]);
      assert.equal(signedOut.error?.code, "42501");
    });
  });

  it("names an organisation only for its own members, and records a shared organisation or project", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { asker, confirmer, stranger } = await people(db);
      const foreign = await createOrganisation(db, stranger, "Someone Else Ltd");
      const own = await createOrganisation(db, confirmer, "Kumar Constructions");
      await db.asOwner();
      await db.query(
        `insert into public.organisation_members (organisation_id, profile_id, org_role, invite_status, member_kind, visibility)
         values ($1, $2, 'member', 'active', 'employee', 'public')`,
        [own, asker],
      );
      const project = await db.one<{ id: string }>(
        `insert into public.network_projects (name, slug) values ('Tower B', $1) returning id`,
        [`tower-${randomUUID().slice(0, 8)}`],
      );
      await db.query(
        `insert into public.project_contributors (project_id, profile_id, opted_in) values ($1, $2, true), ($1, $3, true)`,
        [project.id, asker, confirmer],
      );

      const role = await addRole(db, asker);
      const link = await ask(db, asker, { experienceId: role });
      assert.deepEqual(await answer(db, confirmer, link.hash, { organisationId: foreign }), { ok: false, reason: "organisation" });

      const result = await answer(db, confirmer, link.hash, { organisationId: own, organisationText: "ignored" });
      assert.equal(result.ok, true);
      const row = await linkRow(db, link.hash);
      assert.equal(row.confirmer_organisation_id, own);
      assert.equal(row.confirmer_organisation_text, null);
      assert.equal(row.shared_organisation_id, own);
      assert.equal(row.shared_project_id, project.id);

      // A demonstration organisation never counts as a basis.
      const photo = await addPhoto(db, asker);
      await db.asOwner();
      await db.query(`select public.mark_seed('organisation', $1)`, [own]);
      await db.query(`select public.mark_seed('project', $1)`, [project.id]);
      const second = await ask(db, asker, { photoId: photo });
      assert.deepEqual(await answer(db, confirmer, second.hash, { organisationId: own }), { ok: false, reason: "organisation" });
      assert.equal((await answer(db, confirmer, second.hash)).ok, true);
      const secondRow = await linkRow(db, second.hash);
      assert.equal(secondRow.shared_organisation_id, null);
      assert.equal(secondRow.shared_project_id, null);
    });
  });

  it("caps answers: one confirmation per item, five per pair, twenty answers a day", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { asker, confirmer, stranger } = await people(db);
      const roles: string[] = [];
      for (let index = 0; index < 7; index += 1) roles.push(await addRole(db, asker, `Role ${index + 1}`));

      const first = await ask(db, asker, { experienceId: roles[0] });
      const again = await ask(db, asker, { experienceId: roles[0] });
      assert.equal((await answer(db, confirmer, first.hash)).ok, true);
      assert.deepEqual(await answer(db, confirmer, again.hash), { ok: false, reason: "already_confirmed" });

      for (let index = 1; index < 5; index += 1) {
        const link = await ask(db, asker, { experienceId: roles[index] });
        assert.equal((await answer(db, confirmer, link.hash)).ok, true);
      }
      const sixth = await ask(db, asker, { experienceId: roles[5] });
      assert.deepEqual(await answer(db, confirmer, sixth.hash), { ok: false, reason: "pair_cap" });

      // Declines count toward the daily cap too. The confirmer has answered 5 so far.
      const others: string[] = [];
      for (let index = 0; index < 6; index += 1) others.push(await addRole(db, stranger, `Other ${index + 1}`));
      for (let count = 0; count < 15; count += 1) {
        const link = await ask(db, stranger, { experienceId: others[count % 6] });
        assert.equal((await answer(db, confirmer, link.hash, { confirm: false })).ok, true);
      }
      const late = await ask(db, stranger, { experienceId: others[0] });
      assert.deepEqual(await answer(db, confirmer, late.hash), { ok: false, reason: "daily_cap" });
    });
  });
});

describe("editing the item lapses its links and confirmations", () => {
  it("a changed role or photo lapses; an operator check or an unchanged save does not", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { asker, confirmer } = await people(db);
      const role = await addRole(db, asker);
      const confirmed = await ask(db, asker, { experienceId: role });
      assert.equal((await answer(db, confirmer, confirmed.hash)).ok, true);
      const pending = await ask(db, asker, { experienceId: role });

      await db.as(user(asker));
      await db.query(`update public.professional_experiences set responsibilities = '{"Slab work"}' where id = $1`, [role]);
      assert.equal((await linkRow(db, confirmed.hash)).status, "confirmed");

      await db.as(user(asker));
      await db.query(`update public.professional_experiences set title = 'Site supervisor' where id = $1`, [role]);
      assert.equal((await linkRow(db, confirmed.hash)).status, "confirmed");

      await db.as(user(asker));
      await db.query(`update public.professional_experiences set title = 'Senior site supervisor' where id = $1`, [role]);
      assert.equal((await linkRow(db, confirmed.hash)).status, "lapsed");
      const lapsedPending = await linkRow(db, pending.hash);
      assert.equal(lapsedPending.status, "lapsed");
      assert.equal(lapsedPending.sent_to_label, null);
      assert.equal((await open(db, user(confirmer), pending.hash)).state, "lapsed");

      // The same person may confirm the new wording.
      const fresh = await ask(db, asker, { experienceId: role });
      assert.equal((await answer(db, confirmer, fresh.hash)).ok, true);

      const photo = await addPhoto(db, asker);
      const photoLink = await ask(db, asker, { photoId: photo });
      assert.equal((await answer(db, confirmer, photoLink.hash)).ok, true);
      await db.as(serviceRole);
      await db.query(`update public.work_portfolio_items set brand_verified = true where id = $1`, [photo]);
      assert.equal((await linkRow(db, photoLink.hash)).status, "confirmed");
      await db.as(serviceRole);
      await db.query(`update public.work_portfolio_items set brand_verified = false where id = $1`, [photo]);
      await db.as(user(asker));
      await db.query(`update public.work_portfolio_items set caption = 'Kitchen and dado tiling' where id = $1`, [photo]);
      assert.equal((await linkRow(db, photoLink.hash)).status, "lapsed");
    });
  });
});

describe("who can read a confirmation", () => {
  it("follows the item's audience, the show switch and operator hiding", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { asker, confirmer, stranger } = await people(db);
      const role = await addRole(db, asker);
      const link = await ask(db, asker, { experienceId: role });
      assert.equal(await visibleIds(db, user(stranger), link.hash), 0, "a pending link is private to the asker");
      assert.equal((await answer(db, confirmer, link.hash)).ok, true);

      assert.equal(await visibleIds(db, anon, link.hash), 1);
      assert.equal(await visibleIds(db, user(stranger), link.hash), 1);
      await db.as(anon);
      const byHash = await db.attempt(`select id from public.work_confirmations where token_hash = $1`, [link.hash]);
      assert.equal(byHash.error?.code, "42501", "a visitor could look a link up by its hash");

      await db.asOwner();
      await db.query(`update public.profiles set experience_visible_to = 'connections' where id = $1`, [asker]);
      assert.equal(await visibleIds(db, anon, link.hash), 0);
      assert.equal(await visibleIds(db, user(stranger), link.hash), 0);
      await db.asOwner();
      await db.query(`insert into public.connections (requester_id, addressee_id, status) values ($1, $2, 'accepted')`, [stranger, asker]);
      assert.equal(await visibleIds(db, user(stranger), link.hash), 1);
      await db.asOwner();
      await db.query(`update public.profiles set experience_visible_to = 'private' where id = $1`, [asker]);
      assert.equal(await visibleIds(db, user(stranger), link.hash), 0);
      assert.equal(await visibleIds(db, user(confirmer), link.hash), 1, "the confirmer always sees their own answer");
      await db.asOwner();
      await db.query(`update public.profiles set experience_visible_to = 'public' where id = $1`, [asker]);

      const { id } = await linkRow(db, link.hash);
      await db.as(user(asker));
      const hide = await db.attempt(`update public.work_confirmations set shown = false where id = $1`, [id]);
      assert.equal(hide.error, null);
      assert.equal(hide.rowCount, 1);
      assert.equal(await visibleIds(db, anon, link.hash), 0);
      assert.equal(await visibleIds(db, user(asker), link.hash), 1);
      await db.as(user(asker));
      await db.query(`update public.work_confirmations set shown = true where id = $1`, [id]);
      assert.equal(await visibleIds(db, anon, link.hash), 1);

      await db.asOwner();
      await db.query(`insert into public.profile_blocks (blocker_id, blocked_id) values ($1, $2)`, [stranger, confirmer]);
      assert.equal(await visibleIds(db, user(stranger), link.hash), 0, "a confirmer the viewer blocked is never shown");
      await db.asOwner();
      await db.query(`delete from public.profile_blocks where blocker_id = $1`, [stranger]);
      await db.query(`insert into public.profile_blocks (blocker_id, blocked_id) values ($1, $2)`, [confirmer, stranger]);
      assert.equal(await visibleIds(db, user(stranger), link.hash), 0, "a confirmer who blocked the viewer is never shown");
      assert.equal(await visibleIds(db, anon, link.hash), 1);
      await db.asOwner();
      await db.query(`delete from public.profile_blocks where blocker_id = $1`, [confirmer]);
      assert.equal(await visibleIds(db, user(stranger), link.hash), 1);

      await db.asOwner();
      await db.query(`update public.profiles set admin_hidden = true where id = $1`, [confirmer]);
      assert.equal(await visibleIds(db, anon, link.hash), 0, "an operator-hidden confirmer is never shown");
      await db.asOwner();
      await db.query(`update public.profiles set admin_hidden = false where id = $1`, [confirmer]);
      await db.query(`update public.profiles set admin_hidden = true where id = $1`, [asker]);
      assert.equal(await visibleIds(db, anon, link.hash), 0, "an operator-hidden asker is never shown");
    });
  });

  it("a block between the two people takes it off the asker's pages until the block ends", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { asker, confirmer } = await people(db);
      const role = await addRole(db, asker);
      const link = await ask(db, asker, { experienceId: role });
      assert.equal((await answer(db, confirmer, link.hash)).ok, true);
      await db.asOwner();
      await db.query(`insert into public.profile_blocks (blocker_id, blocked_id) values ($1, $2)`, [confirmer, asker]);
      const { id, shown } = await linkRow(db, link.hash);
      assert.equal(shown, false);
      assert.equal(await visibleIds(db, anon, link.hash), 0);

      await db.as(user(asker));
      const blocked = await db.attempt(`update public.work_confirmations set shown = true where id = $1`, [id]);
      assert.equal(blocked.error?.code, "P0001");
      assert.match(blocked.error?.message ?? "", /work_confirmation_blocked/);

      await db.asOwner();
      await db.query(`delete from public.profile_blocks where blocker_id = $1`, [confirmer]);
      await db.as(user(asker));
      const shownAgain = await db.attempt(`update public.work_confirmations set shown = true where id = $1`, [id]);
      assert.equal(shownAgain.error, null);
      assert.equal(await visibleIds(db, anon, link.hash), 1);
    });
  });

  it("the asker changes only whether it shows; either person may delete it, nobody else", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { asker, confirmer, stranger } = await people(db);
      const role = await addRole(db, asker);
      const link = await ask(db, asker, { experienceId: role });
      assert.equal((await answer(db, confirmer, link.hash)).ok, true);
      const { id } = await linkRow(db, link.hash);

      await db.as(user(asker));
      assert.equal((await db.attempt(`update public.work_confirmations set note = 'Forged' where id = $1`, [id])).error?.code, "42501");
      assert.equal((await db.attempt(`update public.work_confirmations set status = 'pending' where id = $1`, [id])).error?.code, "42501");
      await db.as(user(confirmer));
      assert.ok(await db.isBlocked(`update public.work_confirmations set shown = false where id = $1`, [id]));
      await db.as(user(stranger));
      assert.ok(await db.isBlocked(`delete from public.work_confirmations where id = $1`, [id]));
      await db.as(user(confirmer));
      const removed = await db.attempt(`delete from public.work_confirmations where id = $1`, [id]);
      assert.equal(removed.rowCount, 1);

      const pending = await ask(db, asker, { experienceId: role });
      const pendingRow = await linkRow(db, pending.hash);
      await db.as(user(asker));
      assert.equal((await db.attempt(`delete from public.work_confirmations where id = $1`, [pendingRow.id])).rowCount, 1);
    });
  });
});

describe("privileges and re-running", () => {
  it("anyone may open a link; only a signed-in person may answer one", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      assert.equal(await canExecute(db, "anon", "work_confirmation_open"), true);
      assert.equal(await canExecute(db, "anon", "answer_work_confirmation"), false);
      assert.equal(await canExecute(db, "authenticated", "answer_work_confirmation"), true);
      assert.equal(await canExecute(db, "authenticated", "work_confirmation_guard"), false);
      assert.equal(await canExecute(db, "authenticated", "work_confirmation_lapse"), false);
    });
  });

  it("the migration can be applied again without changing what it enforces", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const sql = readFileSync(join(process.cwd(), "supabase/migrations/20261222200000_work_confirmations.sql"), "utf8");
      await db.asOwner();
      await db.query(sql);
      await db.query(sql);
      const { asker, confirmer } = await people(db);
      const role = await addRole(db, asker);
      const link = await ask(db, asker, { experienceId: role });
      assert.equal((await answer(db, confirmer, link.hash)).ok, true);
      await db.as(user(asker));
      assert.equal((await db.attempt(`select token_hash from public.work_confirmations`)).error?.code, "42501");
      assert.equal(await canExecute(db, "anon", "answer_work_confirmation"), false);
    });
  });
});
