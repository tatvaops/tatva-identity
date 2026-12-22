import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, describe, it } from "node:test";
import type { Client } from "pg";
import {
  anon,
  canExecute,
  databaseAvailable,
  type Db,
  type Persona,
  SKIP_REASON,
  user,
  withConnections,
  withRollback,
} from "./harness";

/**
 * Crew invites (supabase/migrations/20261222170000_crew_invites.sql): join links
 * an organisation shares over WhatsApp or a QR code, its team roster, and
 * "Employer confirmed" roles. These tests pin what the database enforces
 * whatever the app does: who may create, read and use a link, what a link
 * shows, the caps, who may confirm a role, and what leaving a team does.
 */

let available = false;
before(async () => {
  available = await databaseAvailable();
});

const short = () => randomUUID().slice(0, 8);

type CreateRow = { status: string; invite_id: string | null; token: string | null; expires_at: Date | null };
type AcceptRow = {
  status: string;
  organisation_id: string | null;
  slug: string | null;
  org_name: string | null;
  role_title: string | null;
  membership_id: string | null;
  experience_id: string | null;
  notify_profile_id: string | null;
};
type PreviewRow = {
  status: string;
  organisation_id: string | null;
  slug: string | null;
  name: string | null;
  logo_path: string | null;
  cover_path: string | null;
  city: string | null;
  organisation_type: string | null;
  passport_kind: string | null;
  gst_verified: boolean | null;
  kyc_verified: boolean | null;
  role_title: string | null;
  member_kind: string | null;
  expires_at: Date | null;
  viewer_state: string | null;
};
type ConfirmRow = {
  status: string;
  profile_id: string | null;
  organisation_id: string | null;
  slug: string | null;
  org_name: string | null;
  title: string | null;
};
type RoleRow = {
  title: string;
  organisation_id: string | null;
  source: string;
  confirmed_at: Date | null;
  start_date: string | null;
  end_date: string | null;
  is_current: boolean;
};

/** A signed-up person with a real name (a link join needs one). */
async function person(db: Db, name = "Ravi Kumar") {
  return db.createUser({ fullName: `${name} ${short()}` });
}

async function createOrganisation(db: Db, creator: string, options: { verified?: boolean; name?: string } = {}) {
  await db.asOwner();
  const id = randomUUID();
  await db.query(
    `insert into public.organisations (id, name, slug, organisation_type, created_by, gst_verified)
     values ($1, $2, $3, 'employer', $4, $5)`,
    [id, options.name ?? "Shree Interiors", `crew-${short()}`, creator, options.verified ?? false],
  );
  await db.query(
    `insert into public.organisation_members (organisation_id, profile_id, org_role, invite_status, member_kind, visibility)
     values ($1, $2, 'owner', 'active', 'leadership', 'public')`,
    [id, creator],
  );
  return id;
}

async function addMember(
  db: Db,
  org: string,
  profile: string,
  role: "owner" | "admin" | "recruiter" | "member",
  status: "active" | "invited" | "left" = "active",
) {
  await db.asOwner();
  const row = await db.one<{ id: string }>(
    `insert into public.organisation_members (organisation_id, profile_id, org_role, invite_status, visibility)
     values ($1, $2, $3, $4, 'public') returning id`,
    [org, profile, role, status],
  );
  return row.id;
}

/** A role written as the migration owner (so a confirmed one can be set up directly). */
async function addRole(
  db: Db,
  profile: string,
  org: string | null,
  options: { title?: string; start?: string | null; end?: string | null; confirmed?: boolean } = {},
) {
  await db.asOwner();
  const row = await db.one<{ id: string }>(
    `insert into public.professional_experiences
       (profile_id, title, organisation_id, organisation_name_text, start_date, end_date, is_current, source, confirmed_at)
     values ($1, $2, $3, 'Shree Interiors', $4::date, $5::date, $5::date is null, $6::text,
             case when $6::text = 'organisation_verified' then now() end)
     returning id`,
    [
      profile,
      options.title ?? "Tile helper",
      org,
      options.start === undefined ? "2024-01-01" : options.start,
      options.end ?? null,
      options.confirmed ? "organisation_verified" : "self_declared",
    ],
  );
  return row.id;
}

async function readRole(db: Db, id: string) {
  await db.asOwner();
  return db.one<RoleRow>(
    `select title, organisation_id, source, confirmed_at, start_date::text, end_date::text, is_current
       from public.professional_experiences where id = $1`,
    [id],
  );
}

async function createInvite(
  db: Db,
  actor: string,
  org: string,
  options: { role?: string; kind?: string; label?: string | null; maxUses?: number; days?: number } = {},
) {
  await db.as(user(actor));
  return db.one<CreateRow>(`select * from public.crew_invite_create($1, $2, $3, $4, $5, $6)`, [
    org,
    options.role ?? "Tile helper",
    options.kind ?? "employee",
    options.label ?? null,
    options.maxUses ?? 1,
    options.days ?? 14,
  ]);
}

async function openInvite(db: Db, actor: string, org: string, options: Parameters<typeof createInvite>[3] = {}) {
  const row = await createInvite(db, actor, org, options);
  assert.equal(row.status, "ok");
  assert.ok(row.invite_id && row.token);
  return { id: row.invite_id, token: row.token };
}

async function revoke(db: Db, actor: string, inviteId: string) {
  await db.as(user(actor));
  return (await db.one<{ status: string }>(`select public.crew_invite_revoke($1) as status`, [inviteId])).status;
}

async function accept(
  db: Db,
  actor: string,
  token: string,
  options: { startMonth?: string | null; show?: boolean; makeCurrent?: boolean } = {},
) {
  await db.as(user(actor));
  return db.one<AcceptRow>(`select * from public.crew_invite_accept($1, $2::date, $3, $4)`, [
    token,
    options.startMonth ?? null,
    options.show ?? true,
    options.makeCurrent ?? false,
  ]);
}

async function preview(db: Db, persona: Persona, token: string) {
  await db.as(persona);
  return db.one<PreviewRow>(`select * from public.crew_invite_preview($1)`, [token]);
}

async function confirm(
  db: Db,
  actor: string,
  experienceId: string,
  yes: boolean,
  expected: { title?: string | null; start?: string | null } = {},
) {
  await db.as(user(actor));
  return db.one<ConfirmRow>(`select * from public.crew_confirm_role($1, $2, $3, $4::date)`, [
    experienceId,
    yes,
    expected.title ?? null,
    expected.start ?? null,
  ]);
}

async function useCount(db: Db, inviteId: string) {
  await db.asOwner();
  return (await db.one<{ use_count: number }>(`select use_count from public.organisation_invites where id = $1`, [inviteId]))
    .use_count;
}

async function todayInIndia(db: Db) {
  await db.asOwner();
  return (await db.one<{ today: string }>(`select ((now() at time zone 'Asia/Kolkata')::date)::text as today`)).today;
}

async function seededId(db: Db, kind: "organisation" | "profile") {
  await db.asOwner();
  const table = kind === "organisation" ? "public.organisations" : "public.profiles";
  const rows = await db.query<{ id: string }>(
    `select s.entity_id as id from public.seed_manifest s join ${table} t on t.id = s.entity_id
      where s.entity_kind = $1 order by s.entity_id limit 1`,
    [kind],
  );
  return rows[0]?.id ?? null;
}

function carriesNoOrganisation(row: PreviewRow) {
  return [
    row.organisation_id,
    row.slug,
    row.name,
    row.logo_path,
    row.cover_path,
    row.city,
    row.organisation_type,
    row.passport_kind,
    row.gst_verified,
    row.kyc_verified,
    row.role_title,
    row.member_kind,
    row.expires_at,
    row.viewer_state,
  ].every((value) => value === null);
}

describe("crew invites: role source", () => {
  it("stores a member's own organisation_verified insert or update as self declared", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Owner");
      const member = await person(db, "Member");
      const org = await createOrganisation(db, owner, { verified: true });
      await addMember(db, org, member, "member");

      await db.as(user(member));
      const inserted = await db.one<{ id: string; source: string; confirmed_at: Date | null }>(
        `insert into public.professional_experiences (profile_id, title, organisation_id, organisation_name_text, source, confirmed_at)
         values ($1, 'Site engineer', $2, 'Shree Interiors', 'organisation_verified', now())
         returning id, source, confirmed_at`,
        [member, org],
      );
      assert.equal(inserted.source, "self_declared");
      assert.equal(inserted.confirmed_at, null);

      await db.as(user(member));
      await db.query(
        `update public.professional_experiences set source = 'organisation_verified', confirmed_at = now() where id = $1`,
        [inserted.id],
      );
      const after = await readRole(db, inserted.id);
      assert.equal(after.source, "self_declared");
      assert.equal(after.confirmed_at, null);
    });
  });

  it("drops a confirmation when the confirmed facts change or an ended role reopens, and keeps it when the role ends", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Owner");
      const member = await person(db, "Member");
      const org = await createOrganisation(db, owner, { verified: true });
      await addMember(db, org, member, "member");

      const role = await addRole(db, member, org, { title: "Site engineer", start: "2024-01-01", confirmed: true });
      await db.as(user(member));
      await db.query(
        `update public.professional_experiences set responsibilities = array['Tiling and waterproofing'], location_label = 'Pune' where id = $1`,
        [role],
      );
      assert.equal((await readRole(db, role)).source, "organisation_verified", "details outside the confirmation keep it");

      await db.as(user(member));
      await db.query(`update public.professional_experiences set end_date = '2025-06-30', is_current = false where id = $1`, [role]);
      const ended = await readRole(db, role);
      assert.equal(ended.source, "organisation_verified", "ending the role keeps the label for the period worked");
      assert.ok(ended.confirmed_at);

      await db.as(user(member));
      await db.query(`update public.professional_experiences set end_date = '2026-01-31' where id = $1`, [role]);
      assert.equal((await readRole(db, role)).source, "self_declared", "extending an ended role drops the label");

      const reopened = await addRole(db, member, org, { start: "2023-01-01", end: "2024-01-01", confirmed: true });
      await db.as(user(member));
      await db.query(`update public.professional_experiences set end_date = null, is_current = true where id = $1`, [reopened]);
      const reopenedRow = await readRole(db, reopened);
      assert.equal(reopenedRow.source, "self_declared", "reopening an ended role drops the label");
      assert.equal(reopenedRow.confirmed_at, null);

      const changes: Array<[string, string]> = [
        ["title", "title = 'Project manager'"],
        ["start date", "start_date = '2023-01-01'"],
        ["organisation", "organisation_id = null"],
        ["organisation name", "organisation_name_text = 'Another Builders'"],
      ];
      for (const [label, change] of changes) {
        const confirmed = await addRole(db, member, org, { start: "2024-01-01", confirmed: true });
        await db.as(user(member));
        await db.query(`update public.professional_experiences set ${change} where id = $1`, [confirmed]);
        const row = await readRole(db, confirmed);
        assert.equal(row.source, "self_declared", `changing the ${label} drops the label`);
        assert.equal(row.confirmed_at, null, `changing the ${label} clears the confirmation time`);
      }
    });
  });
});

describe("crew invites: creating links", () => {
  it("lets only owners and admins create or turn off links", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Owner");
      const admin = await person(db, "Admin");
      const recruiter = await person(db, "Recruiter");
      const member = await person(db, "Member");
      const pendingAdmin = await person(db, "Pending admin");
      const outsider = await person(db, "Outsider");
      const org = await createOrganisation(db, owner);
      await addMember(db, org, admin, "admin");
      await addMember(db, org, recruiter, "recruiter");
      await addMember(db, org, member, "member");
      await addMember(db, org, pendingAdmin, "admin", "invited");

      for (const actor of [owner, admin]) {
        const row = await createInvite(db, actor, org);
        assert.equal(row.status, "ok");
        assert.match(row.token ?? "", /^[A-Za-z0-9_-]{32}$/);
        assert.ok(row.expires_at instanceof Date);
      }
      for (const actor of [recruiter, member, pendingAdmin, outsider]) {
        const row = await createInvite(db, actor, org);
        assert.deepEqual({ status: row.status, token: row.token, id: row.invite_id }, { status: "not_allowed", token: null, id: null });
      }

      const link = await openInvite(db, owner, org);
      for (const actor of [recruiter, member, outsider]) {
        assert.equal(await revoke(db, actor, link.id), "not_allowed");
      }
      assert.equal(await revoke(db, admin, link.id), "revoked");
      assert.equal(await revoke(db, admin, link.id), "unchanged");
      assert.equal(await revoke(db, owner, randomUUID()), "not_found");

      await db.asOwner();
      const audit = await db.one<{ created: number; revoked: number }>(
        `select count(*) filter (where action = 'crew_invite_created')::int as created,
                count(*) filter (where action = 'crew_invite_revoked')::int as revoked
           from public.audit_logs where entity_kind = 'organisation_invite' and detail ->> 'organisation_id' = $1`,
        [org],
      );
      assert.deepEqual(audit, { created: 3, revoked: 1 });
    });
  });

  it("refuses demonstration and hidden organisations", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Owner");
      const demo = await seededId(db, "organisation");
      if (demo) {
        await addMember(db, demo, owner, "owner");
        assert.equal((await createInvite(db, owner, demo)).status, "demo");
      }
      const org = await createOrganisation(db, owner);
      await db.asOwner();
      await db.query(`update public.organisations set admin_hidden = true where id = $1`, [org]);
      assert.equal((await createInvite(db, owner, org)).status, "unavailable");
    });
  });

  it("refuses more than 50 joins, more than 30 days, a 21st open link and a 41st link in a day", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Owner");
      const org = await createOrganisation(db, owner);
      const invalid: Array<Parameters<typeof createInvite>[3]> = [
        { maxUses: 51 },
        { maxUses: 0 },
        { days: 31 },
        { days: 0 },
        { role: "A" },
        { role: "x".repeat(81) },
        { kind: "leadership" },
        { label: "l".repeat(81) },
      ];
      for (const options of invalid) {
        assert.equal((await createInvite(db, owner, org, options)).status, "invalid", JSON.stringify(options));
      }

      assert.equal((await createInvite(db, owner, org, { maxUses: 50, days: 30 })).status, "ok");
      for (let index = 1; index < 20; index += 1) {
        assert.equal((await createInvite(db, owner, org)).status, "ok");
      }
      assert.equal((await createInvite(db, owner, org)).status, "too_many_open");

      // A link that is turned off no longer counts as open.
      await db.asOwner();
      const first = await db.one<{ id: string }>(
        `select id from public.organisation_invites where organisation_id = $1 order by created_at limit 1`,
        [org],
      );
      assert.equal(await revoke(db, owner, first.id), "revoked");
      assert.equal((await createInvite(db, owner, org)).status, "ok");

      // 21 links made today; 19 more (turned off) reach the daily cap of 40.
      await db.asOwner();
      await db.query(
        `insert into public.organisation_invites (organisation_id, created_by, token_hash, role_title, expires_at, revoked_at)
         select $1, $2, extensions.digest(gen_random_uuid()::text, 'sha256'), 'Helper', now() + interval '1 day', now()
           from generate_series(1, 19)`,
        [org, owner],
      );
      await db.query(`update public.organisation_invites set revoked_at = now() where organisation_id = $1`, [org]);
      assert.equal((await createInvite(db, owner, org)).status, "daily_cap");
    });
  });
});

describe("crew invites: reading links", () => {
  it("never exposes token_hash, and shows links only to owners and admins", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Owner");
      const admin = await person(db, "Admin");
      const member = await person(db, "Member");
      const outsider = await person(db, "Outsider");
      const org = await createOrganisation(db, owner);
      await addMember(db, org, admin, "admin");
      await addMember(db, org, member, "member");
      await openInvite(db, owner, org, { label: "Andheri site helpers" });

      for (const sql of [`select token_hash from public.organisation_invites`, `select * from public.organisation_invites`]) {
        await db.as(user(owner));
        const attempt = await db.attempt(sql);
        assert.equal(attempt.error?.code, "42501", sql);
      }

      for (const actor of [owner, admin]) {
        await db.as(user(actor));
        const rows = await db.query<{ label: string }>(
          `select id, label, role_title, use_count from public.organisation_invites where organisation_id = $1`,
          [org],
        );
        assert.deepEqual(
          rows.map((row) => row.label),
          ["Andheri site helpers"],
        );
      }
      for (const actor of [member, outsider]) {
        await db.as(user(actor));
        assert.equal((await db.query(`select id from public.organisation_invites where organisation_id = $1`, [org])).length, 0);
      }
      await db.as(anon);
      const anonRead = await db.attempt(`select id from public.organisation_invites`);
      assert.ok(anonRead.error?.code === "42501" || anonRead.rows.length === 0);

      // Nobody writes links through the table API.
      await db.as(user(owner));
      assert.equal(
        await db.isBlocked(
          `insert into public.organisation_invites (organisation_id, created_by, token_hash, role_title, expires_at)
           values ($1, $2, decode(repeat('ab', 32), 'hex'), 'Helper', now() + interval '1 day')`,
          [org, owner],
        ),
        true,
      );
      await db.as(user(owner));
      assert.equal(await db.isBlocked(`update public.organisation_invites set max_uses = 50 where organisation_id = $1`, [org]), true);
      await db.as(user(owner));
      assert.equal(await db.isBlocked(`delete from public.organisation_invites where organisation_id = $1`, [org]), true);
    });
  });
});

describe("crew invites: preview", () => {
  it("returns the right status and who is looking, without using the link", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Owner");
      const member = await person(db, "Member");
      const pending = await person(db, "Pending");
      const outsider = await person(db, "Outsider");
      const org = await createOrganisation(db, owner, { verified: true, name: "Shree Interiors" });
      await addMember(db, org, member, "member");
      await addMember(db, org, pending, "member", "invited");
      const link = await openInvite(db, owner, org, { role: "Tile helper", kind: "contract_professional", maxUses: 5 });

      const signedOut = await preview(db, anon, link.token);
      assert.equal(signedOut.status, "ok");
      assert.equal(signedOut.organisation_id, org);
      assert.equal(signedOut.name, "Shree Interiors");
      assert.equal(signedOut.role_title, "Tile helper");
      assert.equal(signedOut.member_kind, "contract_professional");
      assert.equal(signedOut.gst_verified, true);
      assert.equal(signedOut.kyc_verified, false);
      assert.equal(signedOut.viewer_state, "signed_out");
      assert.equal((await preview(db, user(owner), link.token)).viewer_state, "staff");
      assert.equal((await preview(db, user(member), link.token)).viewer_state, "member");
      assert.equal((await preview(db, user(pending), link.token)).viewer_state, "pending");
      assert.equal((await preview(db, user(outsider), link.token)).viewer_state, "can_join");
      assert.equal(await useCount(db, link.id), 0, "opening a link never uses it up");

      for (const token of ["short", "A".repeat(32), `${link.token}x`, `${link.token.slice(0, 31)}=`, ""]) {
        const row = await preview(db, anon, token);
        assert.equal(row.status, "invalid", token);
        assert.ok(carriesNoOrganisation(row), `an invalid link names no organisation (${token})`);
      }

      const expired = await openInvite(db, owner, org);
      await db.asOwner();
      await db.query(
        `update public.organisation_invites set created_at = now() - interval '10 days', expires_at = now() - interval '1 minute' where id = $1`,
        [expired.id],
      );
      assert.equal((await preview(db, anon, expired.token)).status, "expired");

      const revoked = await openInvite(db, owner, org);
      assert.equal(await revoke(db, owner, revoked.id), "revoked");
      assert.equal((await preview(db, anon, revoked.token)).status, "revoked");

      const used = await openInvite(db, owner, org, { maxUses: 5 });
      await db.asOwner();
      await db.query(`update public.organisation_invites set use_count = 5 where id = $1`, [used.id]);
      assert.equal((await preview(db, anon, used.token)).status, "used_up");

      await db.asOwner();
      await db.query(`update public.organisations set admin_hidden = true where id = $1`, [org]);
      const hidden = await preview(db, anon, link.token);
      assert.equal(hidden.status, "unavailable");
      assert.ok(carriesNoOrganisation(hidden), "a hidden organisation is not named");
    });
  });

  it("shows nothing about a demonstration organisation, and lets signed-out visitors call it", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      assert.equal(await canExecute(db, "anon", "crew_invite_preview"), true);
      const demo = await seededId(db, "organisation");
      if (!demo) return;
      const owner = await person(db, "Owner");
      const token = "D".repeat(16) + short() + "abcdefgh";
      await db.asOwner();
      await db.query(
        `insert into public.organisation_invites (organisation_id, created_by, token_hash, role_title, expires_at)
         values ($1, $2, extensions.digest($3, 'sha256'), 'Helper', now() + interval '1 day')`,
        [demo, owner, token],
      );
      const row = await preview(db, anon, token);
      assert.equal(row.status, "unavailable");
      assert.ok(carriesNoOrganisation(row));
      assert.equal((await accept(db, await person(db, "Joiner"), token)).status, "unavailable");
    });
  });
});

describe("crew invites: accept", () => {
  it("adds an active member with a self-declared open role and uses the link once", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Owner");
      const joiner = await person(db, "Sunil Patil");
      const org = await createOrganisation(db, owner, { name: "Shree Interiors" });
      const link = await openInvite(db, owner, org, { role: "Tile helper", kind: "contract_professional" });

      const row = await accept(db, joiner, link.token, { startMonth: "2024-03-15", makeCurrent: true });
      assert.equal(row.status, "joined");
      assert.equal(row.organisation_id, org);
      assert.equal(row.org_name, "Shree Interiors");
      assert.equal(row.role_title, "Tile helper");
      assert.equal(row.notify_profile_id, owner);

      await db.asOwner();
      const membership = await db.one(
        `select id, org_role, invite_status, member_kind, visibility, role_title
           from public.organisation_members where organisation_id = $1 and profile_id = $2`,
        [org, joiner],
      );
      assert.deepEqual(membership, {
        id: row.membership_id,
        org_role: "member",
        invite_status: "active",
        member_kind: "contract_professional",
        visibility: "public",
        role_title: "Tile helper",
      });
      assert.ok(row.experience_id);
      const role = await readRole(db, row.experience_id);
      assert.deepEqual(
        { ...role, confirmed_at: undefined },
        {
          title: "Tile helper",
          organisation_id: org,
          source: "self_declared",
          confirmed_at: undefined,
          start_date: "2024-03-01",
          end_date: null,
          is_current: true,
        },
      );
      assert.equal(await useCount(db, link.id), 1);
      await db.asOwner();
      const profile = await db.one<{ current_organisation_id: string | null }>(
        `select current_organisation_id from public.profiles where id = $1`,
        [joiner],
      );
      assert.equal(profile.current_organisation_id, org);
      const audit = await db.one<{ n: number }>(
        `select count(*)::int as n from public.audit_logs where actor_id = $1 and action = 'crew_joined' and entity_id = $2`,
        [joiner, org],
      );
      assert.equal(audit.n, 1);

      // A start month in the future becomes this month; "not on the page" keeps the membership private.
      const later = await person(db, "Later");
      const second = await openInvite(db, owner, org);
      const laterRow = await accept(db, later, second.token, { startMonth: "2999-01-01", show: false });
      assert.equal(laterRow.status, "joined");
      assert.ok(laterRow.experience_id);
      const today = await todayInIndia(db);
      assert.equal((await readRole(db, laterRow.experience_id)).start_date, `${today.slice(0, 7)}-01`);
      await db.asOwner();
      assert.equal(
        (await db.one<{ visibility: string }>(`select visibility from public.organisation_members where id = $1`, [laterRow.membership_id]))
          .visibility,
        "private",
      );

      // An open role at this organisation is reused, not duplicated.
      const painter = await person(db, "Painter");
      const existing = await addRole(db, painter, org, { title: "Painter", start: "2022-01-01" });
      const third = await openInvite(db, owner, org);
      const painterRow = await accept(db, painter, third.token);
      assert.equal(painterRow.status, "joined");
      assert.equal(painterRow.experience_id, existing);
      await db.asOwner();
      assert.equal(
        (
          await db.one<{ n: number }>(
            `select count(*)::int as n from public.professional_experiences where profile_id = $1 and organisation_id = $2`,
            [painter, org],
          )
        ).n,
        1,
      );
    });
  });

  it("refuses a second use of a one-person link, and turned-off, expired or unknown links", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Owner");
      const first = await person(db, "First");
      const second = await person(db, "Second");
      const org = await createOrganisation(db, owner);
      const link = await openInvite(db, owner, org);

      assert.equal((await accept(db, first, link.token)).status, "joined");
      const again = await accept(db, second, link.token);
      assert.equal(again.status, "used_up");
      assert.equal(again.membership_id, null);
      assert.equal(await useCount(db, link.id), 1);
      await db.asOwner();
      assert.equal(
        (await db.query(`select id from public.organisation_members where organisation_id = $1 and profile_id = $2`, [org, second]))
          .length,
        0,
      );

      const revoked = await openInvite(db, owner, org);
      assert.equal(await revoke(db, owner, revoked.id), "revoked");
      assert.equal((await accept(db, second, revoked.token)).status, "revoked");

      const expired = await openInvite(db, owner, org);
      await db.asOwner();
      await db.query(
        `update public.organisation_invites set created_at = now() - interval '10 days', expires_at = now() - interval '1 minute' where id = $1`,
        [expired.id],
      );
      assert.equal((await accept(db, second, expired.token)).status, "expired");

      for (const token of ["nope", "Z".repeat(32)]) {
        const row = await accept(db, second, token);
        assert.equal(row.status, "invalid");
        assert.equal(row.organisation_id, null);
        assert.equal(row.org_name, null);
      }
    });
  });

  it("lets exactly one of two people who arrive together use a one-person link", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    // Real concurrency needs committed fixtures in separate connections; cleaned up in finally.
    const ids = { owner: randomUUID(), one: randomUUID(), two: randomUUID(), org: randomUUID() };
    const claims = (id: string) => JSON.stringify({ sub: id, role: "authenticated", aud: "authenticated" });
    await withConnections(3, async ([setup, first, second]) => {
      try {
        for (const [id, name] of [
          [ids.owner, "Owner"],
          [ids.one, "Asha"],
          [ids.two, "Bilal"],
        ]) {
          await setup.query(
            `insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
             values ('00000000-0000-0000-0000-000000000000', $1, 'authenticated', 'authenticated', $2, '{"auth_provider":"whatsapp-otp"}'::jsonb, now(), now())`,
            [id, `crew-${id}@test.local`],
          );
          await setup.query(`update public.profiles set full_name = $2 where id = $1`, [id, `${name} ${short()}`]);
        }
        await setup.query(
          `insert into public.organisations (id, name, slug, organisation_type, created_by) values ($1, 'Race Interiors', $2, 'employer', $3)`,
          [ids.org, `race-${short()}`, ids.owner],
        );
        await setup.query(
          `insert into public.organisation_members (organisation_id, profile_id, org_role, invite_status, member_kind, visibility)
           values ($1, $2, 'owner', 'active', 'leadership', 'public')`,
          [ids.org, ids.owner],
        );
        await setup.query("begin");
        await setup.query(`select set_config('request.jwt.claims', $1, true)`, [claims(ids.owner)]);
        await setup.query("set local role authenticated");
        const created = await setup.query<{ status: string; token: string }>(
          `select status, token from public.crew_invite_create($1, 'Tile helper', 'employee', null, 1, 7)`,
          [ids.org],
        );
        await setup.query("commit");
        assert.equal(created.rows[0].status, "ok");
        const token = created.rows[0].token;

        const join = async (client: Client, id: string) => {
          await client.query("begin");
          await client.query(`select set_config('request.jwt.claims', $1, true)`, [claims(id)]);
          await client.query("set local role authenticated");
          try {
            const result = await client.query<{ status: string }>(`select status from public.crew_invite_accept($1)`, [token]);
            await client.query("commit");
            return result.rows[0].status;
          } catch (error) {
            await client.query("rollback");
            return (error as Error).message;
          }
        };
        const statuses = await Promise.all([join(first, ids.one), join(second, ids.two)]);
        assert.deepEqual([...statuses].sort(), ["joined", "used_up"], JSON.stringify(statuses));
        const members = await setup.query<{ n: number }>(
          `select count(*)::int as n from public.organisation_members where organisation_id = $1 and profile_id in ($2, $3)`,
          [ids.org, ids.one, ids.two],
        );
        assert.equal(members.rows[0].n, 1);
        const uses = await setup.query<{ use_count: number }>(
          `select use_count from public.organisation_invites where organisation_id = $1`,
          [ids.org],
        );
        assert.equal(uses.rows[0].use_count, 1);
      } finally {
        await setup.query("rollback").catch(() => undefined);
        await setup.query("reset role").catch(() => undefined);
        await setup.query(`delete from public.organisations where id = $1`, [ids.org]);
        await setup.query(`delete from public.audit_logs where actor_id = any($1::uuid[])`, [[ids.owner, ids.one, ids.two]]);
        await setup.query(`delete from auth.users where id = any($1::uuid[])`, [[ids.owner, ids.one, ids.two]]);
      }
    });
  });

  it("uses nothing when the person is already on the team", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Owner");
      const member = await person(db, "Member");
      const org = await createOrganisation(db, owner);
      await addMember(db, org, member, "member");
      const link = await openInvite(db, owner, org);

      const row = await accept(db, member, link.token);
      assert.equal(row.status, "already_member");
      assert.equal(row.experience_id, null);
      assert.equal((await accept(db, owner, link.token)).status, "already_member");
      assert.equal(await useCount(db, link.id), 0);
    });
  });

  it("accepts a pending invitation in place and keeps the access it gave", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Owner");
      const invitee = await person(db, "Invitee");
      const org = await createOrganisation(db, owner);
      const pendingId = await addMember(db, org, invitee, "recruiter", "invited");
      const link = await openInvite(db, owner, org, { role: "Tile helper" });

      const row = await accept(db, invitee, link.token);
      assert.equal(row.status, "joined");
      assert.equal(row.membership_id, pendingId);
      await db.asOwner();
      const rows = await db.query<{ id: string; org_role: string; invite_status: string }>(
        `select id, org_role, invite_status from public.organisation_members where organisation_id = $1 and profile_id = $2`,
        [org, invitee],
      );
      assert.deepEqual(rows, [{ id: pendingId, org_role: "recruiter", invite_status: "active" }]);
    });
  });

  it("never gives admin or recruiter access through a link", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Owner");
      const returning = await person(db, "Returning");
      const fresh = await person(db, "Fresh");
      const org = await createOrganisation(db, owner);
      // A legacy row from someone who left while an admin.
      await addMember(db, org, returning, "admin", "left");
      const link = await openInvite(db, owner, org, { maxUses: 5 });

      for (const actor of [returning, fresh]) {
        assert.equal((await accept(db, actor, link.token)).status, "joined");
        await db.asOwner();
        const row = await db.one<{ org_role: string; invite_status: string }>(
          `select org_role, invite_status from public.organisation_members where organisation_id = $1 and profile_id = $2`,
          [org, actor],
        );
        assert.deepEqual(row, { org_role: "member", invite_status: "active" });
      }
    });
  });

  it("refuses a sixth join in a day, and demonstration, hidden or unnamed callers", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Owner");
      const joiner = await person(db, "Joiner");
      const links: Array<{ id: string; token: string }> = [];
      for (let index = 0; index < 6; index += 1) {
        const org = await createOrganisation(db, owner, { name: `Crew ${index}` });
        links.push(await openInvite(db, owner, org));
      }
      for (const link of links.slice(0, 5)) {
        assert.equal((await accept(db, joiner, link.token)).status, "joined");
      }
      assert.equal((await accept(db, joiner, links[5].token)).status, "daily_cap");
      assert.equal(await useCount(db, links[5].id), 0);

      const org = await createOrganisation(db, owner);
      const link = await openInvite(db, owner, org, { maxUses: 10 });
      const demoPerson = await seededId(db, "profile");
      if (demoPerson) {
        assert.equal((await accept(db, demoPerson, link.token)).status, "caller_hidden");
      }
      const hidden = await person(db, "Hidden");
      await db.asOwner();
      await db.query(`update public.profiles set admin_hidden = true where id = $1`, [hidden]);
      assert.equal((await accept(db, hidden, link.token)).status, "caller_hidden");
      const unnamed = await db.createUser();
      assert.equal((await accept(db, unnamed, link.token)).status, "unnamed");
      assert.equal(await useCount(db, link.id), 0);
      assert.equal(await canExecute(db, "anon", "crew_invite_accept"), false);

      await db.asOwner();
      await db.query(`update public.organisations set admin_hidden = true where id = $1`, [org]);
      const blocked = await accept(db, await person(db, "Late"), link.token);
      assert.equal(blocked.status, "unavailable");
      assert.equal(blocked.organisation_id, null);
    });
  });

  it("tells the link's creator only while they still manage the team", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Owner");
      const admin = await person(db, "Admin");
      const org = await createOrganisation(db, owner);
      const adminMembership = await addMember(db, org, admin, "admin");
      const link = await openInvite(db, admin, org, { maxUses: 5 });

      assert.equal((await accept(db, await person(db, "One"), link.token)).notify_profile_id, admin);
      await db.asOwner();
      await db.query(`update public.organisation_members set org_role = 'member' where id = $1`, [adminMembership]);
      assert.equal((await accept(db, await person(db, "Two"), link.token)).notify_profile_id, owner);
    });
  });
});

describe("crew invites: roster and confirmation", () => {
  it("lists a team's roles at that organisation to its owners and admins only", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Owner");
      const admin = await person(db, "Admin");
      const recruiter = await person(db, "Recruiter");
      const member = await person(db, "Member");
      const pending = await person(db, "Pending");
      const outsider = await person(db, "Outsider");
      const org = await createOrganisation(db, owner);
      const other = await createOrganisation(db, outsider);
      await addMember(db, org, admin, "admin");
      await addMember(db, org, recruiter, "recruiter");
      await addMember(db, org, member, "member");
      await addMember(db, org, pending, "member", "invited");
      await addMember(db, other, member, "member");
      const atOrg = await addRole(db, member, org, { title: "Tile helper" });
      await addRole(db, member, other, { title: "Painter" });
      await addRole(db, member, null, { title: "Mason" });
      await addRole(db, pending, org, { title: "Carpenter" });

      for (const actor of [owner, admin]) {
        await db.as(user(actor));
        const rows = await db.query<{ experience_id: string; confirmed: boolean }>(`select * from public.crew_team_roles($1)`, [org]);
        assert.deepEqual(
          rows.map((row) => [row.experience_id, row.confirmed]),
          [[atOrg, false]],
        );
      }
      for (const actor of [recruiter, member, pending, outsider]) {
        await db.as(user(actor));
        assert.equal((await db.query(`select * from public.crew_team_roles($1)`, [org])).length, 0);
      }
      assert.equal(await canExecute(db, "anon", "crew_team_roles"), false);
    });
  });

  it("confirms only for owners and admins of a checked business, never one's own, inactive or changed role", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Owner");
      const admin = await person(db, "Admin");
      const recruiter = await person(db, "Recruiter");
      const member = await person(db, "Member");
      const invitee = await person(db, "Invitee");
      const outsider = await person(db, "Outsider");
      const org = await createOrganisation(db, owner);
      await addMember(db, org, admin, "admin");
      await addMember(db, org, recruiter, "recruiter");
      await addMember(db, org, member, "member");
      await addMember(db, org, invitee, "member", "invited");
      const role = await addRole(db, member, org, { title: "Tile helper", start: "2024-01-01" });
      const expected = { title: "Tile helper", start: "2024-01-01" };

      assert.equal((await confirm(db, owner, role, true, expected)).status, "not_verified");
      await db.asOwner();
      await db.query(`update public.organisations set kyc_verified = true where id = $1`, [org]);

      for (const actor of [recruiter, member, outsider]) {
        assert.equal((await confirm(db, actor, role, true, expected)).status, "not_allowed");
      }
      const adminRole = await addRole(db, admin, org, { title: "Supervisor" });
      assert.equal((await confirm(db, admin, adminRole, true, { title: "Supervisor", start: "2024-01-01" })).status, "own_role");
      assert.equal((await confirm(db, owner, role, true, { title: "Helper", start: "2024-01-01" })).status, "changed");
      assert.equal((await confirm(db, owner, role, true, { title: "Tile helper", start: "2024-02-01" })).status, "changed");
      const inviteeRole = await addRole(db, invitee, org, { title: "Carpenter" });
      assert.equal((await confirm(db, owner, inviteeRole, true, { title: "Carpenter", start: "2024-01-01" })).status, "not_member");
      const ended = await addRole(db, member, org, { title: "Painter", start: "2020-01-01", end: "2021-01-01" });
      assert.equal((await confirm(db, owner, ended, true, { title: "Painter", start: "2020-01-01" })).status, "role_ended");
      assert.equal((await confirm(db, owner, randomUUID(), true)).status, "not_found");
      const unlinked = await addRole(db, member, null, { title: "Mason" });
      assert.equal((await confirm(db, owner, unlinked, true, { title: "Mason", start: "2024-01-01" })).status, "not_found");

      const confirmed = await confirm(db, admin, role, true, expected);
      assert.equal(confirmed.status, "confirmed");
      assert.equal(confirmed.profile_id, member);
      assert.equal(confirmed.organisation_id, org);
      const row = await readRole(db, role);
      assert.equal(row.source, "organisation_verified");
      assert.ok(row.confirmed_at instanceof Date);
      assert.equal((await confirm(db, owner, role, true, expected)).status, "unchanged");
      await db.asOwner();
      assert.equal(
        (
          await db.one<{ n: number }>(
            `select count(*)::int as n from public.audit_logs where action = 'crew_role_confirmed' and entity_id = $1 and actor_id = $2`,
            [org, admin],
          )
        ).n,
        1,
      );

      // Withdrawing resets the label.
      assert.equal((await confirm(db, owner, role, false)).status, "withdrawn");
      const withdrawn = await readRole(db, role);
      assert.equal(withdrawn.source, "self_declared");
      assert.equal(withdrawn.confirmed_at, null);
      assert.equal((await confirm(db, owner, role, false)).status, "unchanged");

      await db.asOwner();
      await db.query(`update public.organisations set admin_hidden = true where id = $1`, [org]);
      assert.equal((await confirm(db, owner, role, true, expected)).status, "unavailable");
    });
  });

  it("withdraws an organisation's confirmations when an operator clears its last business check", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Owner");
      const member = await person(db, "Member");
      const org = await createOrganisation(db, owner, { verified: true });
      await db.asOwner();
      await db.query(`update public.organisations set kyc_verified = true where id = $1`, [org]);
      await addMember(db, org, member, "member");
      const role = await addRole(db, member, org, { title: "Tile helper", start: "2024-01-01" });
      assert.equal((await confirm(db, owner, role, true, { title: "Tile helper", start: "2024-01-01" })).status, "confirmed");

      await db.asOwner();
      await db.query(`update public.organisations set gst_verified = false where id = $1`, [org]);
      assert.equal((await readRole(db, role)).source, "organisation_verified", "KYC still recorded");

      await db.asOwner();
      await db.query(`update public.organisations set kyc_verified = false where id = $1`, [org]);
      const row = await readRole(db, role);
      assert.equal(row.source, "self_declared");
      assert.equal(row.confirmed_at, null);
      await db.asOwner();
      const audit = await db.one<{ roles: string }>(
        `select detail ->> 'roles' as roles from public.audit_logs where action = 'crew_confirmations_withdrawn' and entity_id = $1`,
        [org],
      );
      assert.equal(audit.roles, "1");
    });
  });
});

describe("crew invites: membership side effects", () => {
  it("ends the open role when someone leaves or is removed, but not when an invitation is declined", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Owner");
      const joiner = await person(db, "Joiner");
      const invitee = await person(db, "Invitee");
      const removed = await person(db, "Removed");
      const org = await createOrganisation(db, owner);
      const other = await createOrganisation(db, owner, { name: "Other Works" });
      const link = await openInvite(db, owner, org);
      const today = await todayInIndia(db);

      const joined = await accept(db, joiner, link.token, { startMonth: "2024-01-01", makeCurrent: true });
      assert.equal(joined.status, "joined");
      assert.ok(joined.experience_id && joined.membership_id);
      const elsewhere = await addRole(db, joiner, other, { title: "Painter" });
      await db.as(user(joiner));
      const left = await db.attempt(`delete from public.organisation_members where id = $1`, [joined.membership_id]);
      assert.equal(left.error, null);
      assert.equal(left.rowCount, 1);
      const closed = await readRole(db, joined.experience_id);
      assert.equal(closed.end_date, today);
      assert.equal(closed.is_current, false);
      assert.equal((await readRole(db, elsewhere)).end_date, null, "roles at other organisations stay open");
      await db.asOwner();
      assert.equal(
        (await db.one<{ id: string | null }>(`select current_organisation_id as id from public.profiles where id = $1`, [joiner])).id,
        null,
      );

      const pendingId = await addMember(db, org, invitee, "member", "invited");
      const inviteeRole = await addRole(db, invitee, org, { title: "Carpenter", start: "2023-01-01" });
      await db.as(user(invitee));
      assert.equal((await db.attempt(`delete from public.organisation_members where id = $1`, [pendingId])).rowCount, 1);
      const declined = await readRole(db, inviteeRole);
      assert.equal(declined.end_date, null, "declining an invitation leaves the role open");
      assert.equal(declined.is_current, true);

      await addMember(db, org, removed, "member");
      const removedRole = await addRole(db, removed, org, { title: "Mason", start: "2023-05-01" });
      await db.as(user(owner));
      assert.equal(
        (await db.attempt(`delete from public.organisation_members where organisation_id = $1 and profile_id = $2`, [org, removed]))
          .rowCount,
        1,
      );
      assert.equal((await readRole(db, removedRole)).end_date, today);
    });
  });

  it("hides pending invitations from the public but not from the invitee", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Owner");
      const invitee = await person(db, "Invitee");
      const active = await person(db, "Active");
      const outsider = await person(db, "Outsider");
      const org = await createOrganisation(db, owner);
      const pendingId = await addMember(db, org, invitee, "member", "invited");
      const activeId = await addMember(db, org, active, "member");
      const ids = [pendingId, activeId];
      const visible = async (persona: Persona) => {
        await db.as(persona);
        const rows = await db.query<{ id: string }>(`select id from public.organisation_members where id = any($1::uuid[])`, [ids]);
        return rows.map((row) => row.id).sort();
      };

      assert.deepEqual(await visible(anon), [activeId]);
      assert.deepEqual(await visible(user(outsider)), [activeId]);
      assert.deepEqual(await visible(user(invitee)), [...ids].sort());
      assert.deepEqual(await visible(user(owner)), [...ids].sort());
    });
  });

  it("leaves seeded demonstration roles as they were", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      await db.asOwner();
      // Every role labelled organisation_verified outside the seed carries a confirmation time.
      const stray = await db.one<{ n: number }>(
        `select count(*)::int as n from public.professional_experiences e
          where e.source = 'organisation_verified' and e.confirmed_at is null
            and not exists (select 1 from public.seed_manifest s where s.entity_kind = 'experience' and s.entity_id = e.id)`,
      );
      assert.equal(stray.n, 0);
      // The seed ships organisation_verified roles; the cleanup must not have touched them.
      const seeded = await db.query<{ source: string }>(
        `select e.source from public.professional_experiences e
           join public.seed_manifest s on s.entity_kind = 'experience' and s.entity_id = e.id`,
      );
      if (seeded.length > 0) {
        assert.ok(seeded.some((row) => row.source === "organisation_verified"));
      }
    });
  });

  it("survives deleting a member's account or the organisation", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Owner");
      const joiner = await person(db, "Joiner");
      const org = await createOrganisation(db, owner);
      const link = await openInvite(db, owner, org, { maxUses: 5 });
      assert.equal((await accept(db, joiner, link.token)).status, "joined");

      await db.asOwner();
      await db.query(`delete from auth.users where id = $1`, [joiner]);
      assert.equal((await db.query(`select id from public.organisation_members where profile_id = $1`, [joiner])).length, 0);
      assert.equal(await useCount(db, link.id), 1);

      await db.asOwner();
      await db.query(`delete from public.organisations where id = $1`, [org]);
      assert.equal((await db.query(`select id from public.organisation_invites where organisation_id = $1`, [org])).length, 0);
    });
  });
});

describe("crew invites: function privileges", () => {
  it("lets signed-out visitors preview a link and run nothing else", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const signedIn = ["crew_invite_create", "crew_invite_revoke", "crew_invite_accept", "crew_team_roles", "crew_confirm_role"];
      const internal = ["crew_org_is_demo", "crew_experience_guard", "crew_close_role_on_leave", "crew_org_unverified_withdraw"];
      assert.equal(await canExecute(db, "anon", "crew_invite_preview"), true);
      assert.equal(await canExecute(db, "authenticated", "crew_invite_preview"), true);
      for (const fn of signedIn) {
        assert.equal(await canExecute(db, "anon", fn), false, `anon can run ${fn}`);
        assert.equal(await canExecute(db, "authenticated", fn), true, `members cannot run ${fn}`);
      }
      for (const fn of internal) {
        assert.equal(await canExecute(db, "anon", fn), false, `anon can run ${fn}`);
        assert.equal(await canExecute(db, "authenticated", fn), false, `members can run ${fn}`);
      }
    });
  });
});
