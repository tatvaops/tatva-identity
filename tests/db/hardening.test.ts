import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, describe, it } from "node:test";
import {
  anon,
  databaseAvailable,
  SKIP_REASON,
  user,
  withConnections,
  withRollback,
  type Db,
} from "./harness";

/**
 * Regression tests for supabase/migrations/20261206090000_security_hardening.sql.
 * Each test reproduces a defect that existed before that migration (verified
 * against the baseline database) and asserts it is now refused.
 */

let available = false;
before(async () => {
  available = await databaseAvailable();
});

async function createOrganisation(db: Db, creator: string, name = "Test Works") {
  await db.asOwner();
  const id = randomUUID();
  await db.query(
    `insert into public.organisations (id, name, slug, organisation_type, created_by) values ($1, $2, $3, 'employer', $4)`,
    [id, name, `test-${id.slice(0, 8)}`, creator],
  );
  await db.query(
    `insert into public.organisation_members (organisation_id, profile_id, org_role, invite_status, member_kind, visibility)
     values ($1, $2, 'owner', 'active', 'leadership', 'public')`,
    [id, creator],
  );
  return id;
}

async function createJob(db: Db, organisationId: string) {
  await db.asOwner();
  const row = await db.one<{ id: string }>(
    `insert into public.job_posts (organisation_id, title) values ($1, 'Site engineer') returning id`,
    [organisationId],
  );
  return row.id;
}

async function createGig(db: Db, organisationId: string, seats: number) {
  await db.asOwner();
  const row = await db.one<{ id: string }>(
    `insert into public.gig_posts (organisation_id, title, seats) values ($1, 'Tiling crew', $2) returning id`,
    [organisationId, seats],
  );
  return row.id;
}

describe("public reads that were broken", () => {
  it("an anonymous visitor can list open jobs and gigs", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      await db.as(anon);
      const jobs = await db.query(`select id from public.job_posts limit 5`);
      const gigs = await db.query(`select id from public.gig_posts limit 5`);
      assert.ok(jobs.length > 0, "demo jobs should be visible");
      assert.ok(gigs.length > 0, "demo gigs should be visible");
    });
  });

  it("jobs of an operator-hidden organisation are not listed publicly but stay visible to its staff", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const org = await createOrganisation(db, owner);
      const job = await createJob(db, org);
      await db.query(`update public.organisations set admin_hidden = true where id = $1`, [org]);
      await db.as(anon);
      assert.equal((await db.query(`select 1 from public.job_posts where id = $1`, [job])).length, 0);
      await db.as(user(owner));
      assert.equal((await db.query(`select 1 from public.job_posts where id = $1`, [job])).length, 1);
    });
  });
});

describe("profile privacy", () => {
  it("private rates and audience-controlled fields cannot be read from the base table", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const stranger = await db.createUser();
      for (const persona of [anon, user(stranger)]) {
        await db.as(persona);
        for (const column of ["daily_rate_inr", "monthly_salary_inr", "about", "city", "locality", "availability_status"]) {
          const result = await db.attempt(`select ${column} from public.profiles limit 1`);
          assert.equal(result.error?.code, "42501", `${column} readable as ${persona.role}`);
        }
      }
    });
  });

  it("public_profiles masks sections by audience, and the owner still sees their own", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser({ fullName: "Private Person" });
      const stranger = await db.createUser();
      await db.query(
        `update public.profiles set about = 'Secret bio', about_visible_to = 'private', city = 'Pune',
           location_visible_to = 'connections' where id = $1`,
        [owner],
      );
      await db.as(user(stranger));
      const seen = await db.one<{ about: string | null; city: string | null }>(
        `select about, city from public.public_profiles where id = $1`,
        [owner],
      );
      assert.deepEqual(seen, { about: null, city: null });
      await db.as(user(owner));
      const own = await db.one<{ about: string | null; city: string | null }>(
        `select about, city from public.public_profiles where id = $1`,
        [owner],
      );
      assert.deepEqual(own, { about: "Secret bio", city: "Pune" });
    });
  });

  it("operator-hidden profiles disappear from public_profiles for everyone but themselves", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const hidden = await db.createUser();
      await db.query(`update public.profiles set admin_hidden = true where id = $1`, [hidden]);
      await db.as(anon);
      assert.equal((await db.query(`select 1 from public.public_profiles where id = $1`, [hidden])).length, 0);
      await db.as(user(hidden));
      assert.equal((await db.query(`select 1 from public.public_profiles where id = $1`, [hidden])).length, 1);
    });
  });

  it("a member can still update their own profile, including private rates and handle", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const me = await db.createUser();
      await db.as(user(me));
      const updated = await db.attempt(
        `update public.profiles set headline = 'Site engineer', daily_rate_inr = 1800, handle = 'new-handle-xyz' where id = $1`,
        [me],
      );
      assert.equal(updated.error, null);
      assert.equal(updated.rowCount, 1);
      await db.asOwner();
      const row = await db.one<{ handle: string; daily_rate_inr: number }>(
        `select p.handle, p.daily_rate_inr from public.profiles p join public.profile_handles h on h.profile_id = p.id
         where p.id = $1 and h.handle = 'new-handle-xyz'`,
        [me],
      );
      assert.equal(row.daily_rate_inr, 1800);
    });
  });
});

describe("verification is operator-set", () => {
  it("a member cannot verify their own profile or undo an operator hide", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const me = await db.createUser();
      await db.query(`update public.profiles set admin_hidden = true where id = $1`, [me]);
      await db.as(user(me));
      // Refused outright (no column grant) or silently pinned (trigger): both are fine.
      await db.attempt(
        `update public.profiles set identity_verified = true, employment_verified = true, trade_verified = true,
           admin_hidden = false where id = $1`,
        [me],
      );
      await db.asOwner();
      const row = await db.one(
        `select identity_verified, employment_verified, trade_verified, admin_hidden from public.profiles where id = $1`,
        [me],
      );
      assert.deepEqual(row, { identity_verified: false, employment_verified: false, trade_verified: false, admin_hidden: true });
    });
  });

  it("self-added skills and certifications start unverified and cannot be promoted", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const me = await db.createUser();
      const skill = await db.one<{ id: string }>(`insert into public.skills (name) values ('Waterproofing test') returning id`);
      await db.as(user(me));
      await db.query(
        `insert into public.profile_skills (profile_id, skill_id, verification_level) values ($1, $2, 'verified')`,
        [me, skill.id],
      );
      await db.query(
        `insert into public.profile_certifications (profile_id, name, verification_state) values ($1, 'Safety', 'verified')`,
        [me],
      );
      await db.query(`update public.profile_certifications set verification_state = 'verified' where profile_id = $1`, [me]);
      await db.asOwner();
      const level = await db.one<{ verification_level: string }>(
        `select verification_level from public.profile_skills where profile_id = $1`,
        [me],
      );
      const state = await db.one<{ verification_state: string }>(
        `select verification_state from public.profile_certifications where profile_id = $1`,
        [me],
      );
      assert.equal(level.verification_level, "self_declared");
      assert.equal(state.verification_state, "self_declared");
    });
  });

  it("evidence can be marked evidence-backed by its owner but never verified", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const me = await db.createUser();
      await db.as(user(me));
      const backed = await db.one<{ id: string; verification_state: string }>(
        `insert into public.evidence_items (profile_id, claim_kind, verification_state) values ($1, 'experience', 'evidence_backed') returning id, verification_state`,
        [me],
      );
      assert.equal(backed.verification_state, "evidence_backed");
      await db.query(`update public.evidence_items set verification_state = 'verified' where id = $1`, [backed.id]);
      const forged = await db.one<{ verification_state: string }>(
        `insert into public.evidence_items (profile_id, claim_kind, verification_state) values ($1, 'experience', 'verified') returning verification_state`,
        [me],
      );
      assert.equal(forged.verification_state, "self_declared");
      await db.asOwner();
      const row = await db.one<{ verification_state: string }>(`select verification_state from public.evidence_items where id = $1`, [backed.id]);
      assert.equal(row.verification_state, "evidence_backed");
    });
  });

  it("organisation staff can add a credential, which starts not submitted", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const org = await createOrganisation(db, owner);
      await db.as(user(owner));
      const row = await db.one<{ verification_state: string }>(
        `insert into public.organisation_credentials (organisation_id, name, category, verification_state)
         values ($1, 'Trade licence', 'licence', 'verified') returning verification_state`,
        [org],
      );
      assert.equal(row.verification_state, "not_submitted");
    });
  });

  it("an organisation's staff cannot mark it GST / KYC verified or unhide it", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const org = await createOrganisation(db, owner);
      await db.query(`update public.organisations set admin_hidden = true where id = $1`, [org]);
      await db.as(user(owner));
      await db.query(
        `update public.organisations set gst_verified = true, kyc_verified = true, admin_hidden = false,
           verified_review_count = 99, about = 'We build' where id = $1`,
        [org],
      );
      await db.asOwner();
      const row = await db.one(
        `select gst_verified, kyc_verified, admin_hidden, verified_review_count, about from public.organisations where id = $1`,
        [org],
      );
      assert.deepEqual(row, { gst_verified: false, kyc_verified: false, admin_hidden: true, verified_review_count: 0, about: "We build" });
    });
  });

  it("a project inserted by a member is not verified, and nobody self-attaches to a verified project", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const me = await db.createUser();
      await db.as(user(me));
      const mine = await db.one<{ id: string; verified: boolean }>(
        `insert into public.network_projects (name, slug, verified) values ('My villa', 'my-villa-${randomUUID().slice(0, 8)}', true)
         returning id, verified`,
      );
      assert.equal(mine.verified, false);
      await db.asOwner();
      const verified = await db.one<{ id: string }>(
        `insert into public.network_projects (name, slug, verified) values ('Verified tower', 'tower-${randomUUID().slice(0, 8)}', true) returning id`,
      );
      await db.as(user(me));
      assert.equal(
        await db.isBlocked(
          `insert into public.project_contributors (project_id, profile_id, opted_in) values ($1, $2, true)`,
          [verified.id, me],
        ),
        true,
      );
    });
  });
});

describe("organisation membership", () => {
  it("an invited member cannot promote themselves; they can only accept", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const invitee = await db.createUser();
      const org = await createOrganisation(db, owner);
      await db.as(user(owner));
      await db.query(
        `insert into public.organisation_members (organisation_id, profile_id, org_role, invite_status, member_kind, visibility)
         values ($1, $2, 'member', 'active', 'employee', 'public')`,
        [org, invitee],
      );
      await db.asOwner();
      const invited = await db.one<{ invite_status: string }>(
        `select invite_status from public.organisation_members where organisation_id = $1 and profile_id = $2`,
        [org, invitee],
      );
      assert.equal(invited.invite_status, "invited", "staff cannot activate someone else's membership");

      await db.as(user(invitee));
      await db.query(
        `update public.organisation_members set org_role = 'owner', invite_status = 'active' where organisation_id = $1 and profile_id = $2`,
        [org, invitee],
      );
      await db.asOwner();
      const row = await db.one(
        `select org_role, invite_status from public.organisation_members where organisation_id = $1 and profile_id = $2`,
        [org, invitee],
      );
      assert.deepEqual(row, { org_role: "member", invite_status: "active" });
      await db.as(user(invitee));
      assert.equal((await db.one<{ staff: boolean }>(`select public.is_org_staff($1) as staff`, [org])).staff, false);
    });
  });

  it("an outsider cannot add themselves to an organisation", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const outsider = await db.createUser();
      const org = await createOrganisation(db, owner);
      await db.as(user(outsider));
      assert.equal(
        await db.isBlocked(
          `insert into public.organisation_members (organisation_id, profile_id, org_role, invite_status) values ($1, $2, 'owner', 'active')`,
          [org, outsider],
        ),
        true,
      );
    });
  });

  it("an admin cannot hand out owner rights", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const admin = await db.createUser();
      const friend = await db.createUser();
      const org = await createOrganisation(db, owner);
      await db.query(
        `insert into public.organisation_members (organisation_id, profile_id, org_role, invite_status) values ($1, $2, 'admin', 'active')`,
        [org, admin],
      );
      await db.as(user(admin));
      assert.equal(
        await db.isBlocked(
          `insert into public.organisation_members (organisation_id, profile_id, org_role) values ($1, $2, 'owner')`,
          [org, friend],
        ),
        true,
      );
    });
  });

  it("creating an organisation does not unlock recruiter-only profile sections", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const me = await db.createUser();
      await createOrganisation(db, me);
      await db.as(user(me));
      assert.equal((await db.one<{ r: boolean }>(`select public.viewer_is_recruiter() as r`)).r, false);
    });
  });
});

describe("connections", () => {
  it("a connection cannot be created already accepted", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const a = await db.createUser();
      const b = await db.createUser();
      await db.as(user(a));
      assert.equal(
        await db.isBlocked(`insert into public.connections (requester_id, addressee_id, status) values ($1, $2, 'accepted')`, [a, b]),
        true,
      );
      const ok = await db.attempt(`insert into public.connections (requester_id, addressee_id, status) values ($1, $2, 'pending')`, [a, b]);
      assert.equal(ok.error, null);
    });
  });

  it("only the addressee answers, and the pair cannot be rewritten", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const a = await db.createUser();
      const b = await db.createUser();
      const c = await db.createUser();
      await db.as(user(a));
      await db.query(`insert into public.connections (requester_id, addressee_id) values ($1, $2)`, [a, b]);
      const selfAccept = await db.attempt(`update public.connections set status = 'accepted' where requester_id = $1`, [a]);
      assert.equal(selfAccept.error?.code, "42501");
      await db.as(user(b));
      await db.query(`update public.connections set requester_id = $1, status = 'accepted' where addressee_id = $2`, [c, b]);
      await db.asOwner();
      const row = await db.one(`select requester_id, status from public.connections where addressee_id = $1`, [b]);
      assert.deepEqual(row, { requester_id: a, status: "accepted" });
    });
  });

  it("after a decline either person can ask again", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const a = await db.createUser();
      const b = await db.createUser();
      await db.asOwner();
      await db.query(`insert into public.connections (requester_id, addressee_id, status) values ($1, $2, 'declined')`, [a, b]);
      await db.as(user(a));
      const again = await db.attempt(
        `update public.connections set status = 'pending', requester_id = $1, addressee_id = $2 where requester_id = $1 and addressee_id = $2`,
        [a, b],
      );
      assert.equal(again.error, null);
      assert.equal(again.rowCount, 1);
    });
  });
});

describe("applications", () => {
  it("an applicant cannot submit an application already accepted, nor accept it later", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const applicant = await db.createUser();
      const job = await createJob(db, await createOrganisation(db, owner));
      await db.as(user(applicant));
      const row = await db.one<{ status: string }>(
        `insert into public.job_applications (job_id, profile_id, status) values ($1, $2, 'accepted') returning status`,
        [job, applicant],
      );
      assert.equal(row.status, "submitted");
      const promote = await db.attempt(`update public.job_applications set status = 'accepted' where job_id = $1`, [job]);
      assert.equal(promote.error?.code, "42501");
      const withdraw = await db.attempt(`update public.job_applications set status = 'withdrawn' where job_id = $1`, [job]);
      assert.equal(withdraw.error, null);
      assert.equal(withdraw.rowCount, 1);
    });
  });

  it("staff move applications forward, but a decision is final and never re-pointed", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const applicant = await db.createUser();
      const other = await db.createUser();
      const job = await createJob(db, await createOrganisation(db, owner));
      await db.as(user(applicant));
      await db.query(`insert into public.job_applications (job_id, profile_id) values ($1, $2)`, [job, applicant]);
      await db.as(user(owner));
      await db.query(`update public.job_applications set status = 'shortlisted', profile_id = $2 where job_id = $1`, [job, other]);
      await db.query(`update public.job_applications set status = 'rejected' where job_id = $1`, [job]);
      const reverse = await db.attempt(`update public.job_applications set status = 'accepted' where job_id = $1`, [job]);
      assert.equal(reverse.error?.code, "42501");
      await db.asOwner();
      const row = await db.one(`select profile_id, status from public.job_applications where job_id = $1`, [job]);
      assert.deepEqual(row, { profile_id: applicant, status: "rejected" });
    });
  });

  it("staff of another organisation cannot see or change the application", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const rival = await db.createUser();
      const applicant = await db.createUser();
      const job = await createJob(db, await createOrganisation(db, owner));
      await createOrganisation(db, rival, "Rival Works");
      await db.as(user(applicant));
      await db.query(`insert into public.job_applications (job_id, profile_id) values ($1, $2)`, [job, applicant]);
      await db.as(user(rival));
      assert.equal((await db.query(`select 1 from public.job_applications where job_id = $1`, [job])).length, 0);
      assert.equal(await db.isBlocked(`update public.job_applications set status = 'rejected' where job_id = $1`, [job]), true);
    });
  });

  it("nobody can apply to a gig with no seats left or to a closed gig", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const applicant = await db.createUser();
      const org = await createOrganisation(db, owner);
      const full = await createGig(db, org, 0);
      const closed = await createGig(db, org, 3);
      await db.query(`update public.gig_posts set closed_at = now() where id = $1`, [closed]);
      await db.as(user(applicant));
      for (const gig of [full, closed]) {
        assert.equal(
          await db.isBlocked(`insert into public.gig_applications (gig_id, profile_id) values ($1, $2)`, [gig, applicant]),
          true,
        );
      }
    });
  });

  it("the last gig seat cannot be oversold by two concurrent accepts", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    // Committed fixtures (real concurrency needs separate transactions); cleaned up in finally.
    const ids = { owner: "", one: "", two: "", org: "", gig: "" };
    await withConnections(3, async ([setup, first, second]) => {
      try {
        const make = async () => {
          const id = randomUUID();
          await setup.query(
            `insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
             values ('00000000-0000-0000-0000-000000000000', $1, 'authenticated', 'authenticated', $2, '{"auth_provider":"whatsapp-otp"}'::jsonb, now(), now())`,
            [id, `seat-${id}@test.local`],
          );
          return id;
        };
        ids.owner = await make();
        ids.one = await make();
        ids.two = await make();
        ids.org = randomUUID();
        await setup.query(
          `insert into public.organisations (id, name, slug, organisation_type, created_by) values ($1, 'Seat Co', $2, 'employer', $3)`,
          [ids.org, `seat-${ids.org.slice(0, 8)}`, ids.owner],
        );
        ids.gig = (await setup.query(`insert into public.gig_posts (organisation_id, title, seats) values ($1, 'One seat', 1) returning id`, [ids.org])).rows[0].id;
        await setup.query(`insert into public.gig_applications (gig_id, profile_id) values ($1, $2), ($1, $3)`, [ids.gig, ids.one, ids.two]);

        const accept = async (client: typeof first, applicant: string) => {
          await client.query("begin");
          await client.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: ids.owner, role: "authenticated" })]);
          await client.query("set local role authenticated");
          try {
            await client.query(`update public.gig_applications set status = 'accepted' where gig_id = $1 and profile_id = $2`, [ids.gig, applicant]);
            await client.query("commit");
            return "ok";
          } catch (error) {
            await client.query("rollback");
            return (error as Error).message;
          }
        };
        const results = await Promise.all([accept(first, ids.one), accept(second, ids.two)]);
        assert.equal(results.filter((r) => r === "ok").length, 1, `exactly one accept should win: ${JSON.stringify(results)}`);
        const seats = (await setup.query(`select seats from public.gig_posts where id = $1`, [ids.gig])).rows[0].seats;
        assert.equal(seats, 0);
      } finally {
        if (ids.org) await setup.query(`delete from public.organisations where id = $1`, [ids.org]);
        for (const id of [ids.owner, ids.one, ids.two].filter(Boolean)) {
          await setup.query(`delete from auth.users where id = $1`, [id]);
        }
      }
    });
  });
});

describe("messaging", () => {
  it("members read and write their thread; an outsider can neither read, write nor join it", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const a = await db.createUser();
      const b = await db.createUser();
      const c = await db.createUser();
      await db.as(user(a));
      const thread = (await db.one<{ id: string }>(`select public.start_direct_conversation($1) as id`, [b])).id;
      await db.query(`insert into public.messages (conversation_id, sender_id, body) values ($1, $2, 'Hello')`, [thread, a]);
      await db.as(user(b));
      assert.equal((await db.query(`select 1 from public.messages where conversation_id = $1`, [thread])).length, 1);
      await db.query(`update public.messages set read_at = now() where conversation_id = $1`, [thread]);

      await db.as(user(c));
      assert.equal((await db.query(`select 1 from public.conversations where id = $1`, [thread])).length, 0);
      assert.equal((await db.query(`select 1 from public.messages where conversation_id = $1`, [thread])).length, 0);
      assert.equal(
        await db.isBlocked(`insert into public.messages (conversation_id, sender_id, body) values ($1, $2, 'Hi')`, [thread, c]),
        true,
      );
      assert.equal(
        await db.isBlocked(`insert into public.conversation_members (conversation_id, profile_id) values ($1, $2)`, [thread, c]),
        true,
      );
    });
  });

  it("the app's three-step thread creation still works and cannot add a third person", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const a = await db.createUser();
      const b = await db.createUser();
      const c = await db.createUser();
      const thread = randomUUID();
      await db.as(user(a));
      await db.query(`insert into public.conversations (id, kind, title) values ($1, 'organisation', 'Enquiry')`, [thread]);
      await db.query(`insert into public.conversation_members (conversation_id, profile_id) values ($1, $2)`, [thread, a]);
      await db.query(`insert into public.conversation_members (conversation_id, profile_id) values ($1, $2)`, [thread, b]);
      assert.equal(
        await db.isBlocked(`insert into public.conversation_members (conversation_id, profile_id) values ($1, $2)`, [thread, c]),
        true,
      );
      await db.query(`update public.conversations set kind = 'enquiry' where id = $1`, [thread]);
      await db.query(`update public.conversations set kind = 'person' where id = $1`, [thread]);
      await db.asOwner();
      assert.equal((await db.one<{ kind: string }>(`select kind from public.conversations where id = $1`, [thread])).kind, "enquiry");
    });
  });

  it("a member cannot rewrite a message body", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const a = await db.createUser();
      const b = await db.createUser();
      await db.as(user(a));
      const thread = (await db.one<{ id: string }>(`select public.start_direct_conversation($1) as id`, [b])).id;
      await db.query(`insert into public.messages (conversation_id, sender_id, body) values ($1, $2, 'Original')`, [thread, a]);
      await db.as(user(b));
      const result = await db.attempt(`update public.messages set body = 'Forged' where conversation_id = $1`, [thread]);
      assert.equal(result.error?.code, "42501");
    });
  });
});

describe("notifications", () => {
  it("links are same-site only, kinds are known, and operator notices cannot be forged", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const a = await db.createUser();
      const b = await db.createUser();
      await db.as(user(a));
      await db.query(`select public.notify_profile($1, 'message', 'Hi', null, 'https://evil.example/login')`, [b]);
      await db.query(`select public.notify_profile($1, 'message', 'Hi again', null, '//evil.example')`, [b]);
      await db.query(`select public.notify_profile($1, 'message', 'Ok', null, '/messages?c=1')`, [b]);
      assert.equal((await db.attempt(`select public.notify_profile($1, 'operator', 'Your account is suspended')`, [b])).error !== null, true);
      assert.equal((await db.attempt(`select public.notify_profile($1, 'made_up', 'x')`, [b])).error !== null, true);
      await db.asOwner();
      const rows = await db.query<{ href: string | null; actor_profile_id: string }>(
        `select href, actor_profile_id from public.notifications where profile_id = $1 order by created_at`,
        [b],
      );
      assert.deepEqual(rows.map((row) => row.href).sort(), ["/messages?c=1", null, null].sort());
      assert.ok(rows.every((row) => row.actor_profile_id === a));
    });
  });

  it("nobody receives notifications from someone they blocked", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const a = await db.createUser();
      const b = await db.createUser();
      await db.query(`insert into public.profile_blocks (blocker_id, blocked_id) values ($1, $2)`, [b, a]);
      await db.as(user(a));
      await db.query(`select public.notify_profile($1, 'follow', 'New follower')`, [b]);
      await db.asOwner();
      assert.equal((await db.query(`select 1 from public.notifications where profile_id = $1`, [b])).length, 0);
    });
  });

  it("members cannot insert notifications directly", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const a = await db.createUser();
      const b = await db.createUser();
      await db.as(user(a));
      assert.equal(
        await db.isBlocked(`insert into public.notifications (profile_id, kind, title) values ($1, 'operator', 'Forged')`, [b]),
        true,
      );
    });
  });
});

describe("demo data maintenance", () => {
  it("an operator can delete demo data without touching real records", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const real = await db.createUser({ fullName: "Real Person" });
      await db.asOwner();
      await db.query(`select public.unseed_platform()`);
      assert.equal((await db.query(`select 1 from public.seed_manifest`)).length, 0);
      assert.equal((await db.query(`select 1 from public.profiles where id = $1`, [real])).length, 1);
      assert.equal(
        (await db.query(`select 1 from auth.users where raw_user_meta_data ->> 'auth_provider' = 'seed'`)).length,
        0,
      );
    });
  });
});

describe("signup scope", () => {
  it("creates IDENTITI profiles only for IDENTITI accounts", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const identiti = await db.createUser();
      const other = randomUUID();
      await db.asOwner();
      await db.query(
        `insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data, created_at, updated_at)
         values ('00000000-0000-0000-0000-000000000000', $1, 'authenticated', 'authenticated', 'someone@gmail.com',
                 '{"full_name":"Estimator User"}'::jsonb, now(), now())`,
        [other],
      );
      assert.equal((await db.query(`select 1 from public.profiles where id = $1`, [identiti])).length, 1);
      assert.equal((await db.query(`select 1 from public.profiles where id = $1`, [other])).length, 0);
    });
  });
});
