import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, describe, it } from "node:test";
import { anon, canExecute, databaseAvailable, serviceRole, SKIP_REASON, user, withRollback, type Db } from "./harness";

/**
 * Operator console trust decisions (migration 20261206160000_operator_console_trust.sql):
 * evidence-backed organisation checks, honest verification review, AI review
 * provenance and operator-entered marks.
 */

let available = false;
before(async () => {
  available = await databaseAvailable();
});

const VALID_GSTIN = "27AAPFU0939F1ZV";

async function createOrganisation(db: Db, creator: string, name = "Console Test Interiors"): Promise<string> {
  await db.asOwner();
  const row = await db.one<{ id: string }>(
    `insert into public.organisations (slug, name, created_by, passport_kind) values ($1, $2, $3, 'service_brand') returning id`,
    [`console-test-${randomUUID().slice(0, 8)}`, name, creator],
  );
  return row.id;
}

async function operator(db: Db): Promise<string> {
  const id = await db.createUser({ fullName: "Ops Reviewer" });
  await db.asOwner();
  await db.query(`insert into public.platform_admins (profile_id, granted_by) values ($1, $1)`, [id]);
  return id;
}

describe("organisation GST / KYC checks", () => {
  it("are recorded with evidence, set the public flag, and keep the GSTIN operator-only", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const ops = await operator(db);
      const owner = await db.createUser();
      const org = await createOrganisation(db, owner);
      await db.as(serviceRole);
      const result = await db.one<{ r: { ok: boolean } }>(
        `select public.console_record_organisation_check($1, 'gst', true, 'GST certificate checked against the portal', $2, $3) as r`,
        [org, " 27aapfu0939f1zv ", ops],
      );
      assert.equal(result.r.ok, true);
      await db.asOwner();
      const flags = await db.one<{ gst_verified: boolean; kyc_verified: boolean }>(
        `select gst_verified, kyc_verified from public.organisations where id = $1`,
        [org],
      );
      assert.deepEqual(flags, { gst_verified: true, kyc_verified: false });
      const record = await db.one<{ gstin: string; verified: boolean; recorded_by: string }>(
        `select gstin, verified, recorded_by from public.organisation_verification_records where organisation_id = $1`,
        [org],
      );
      assert.deepEqual(record, { gstin: VALID_GSTIN, verified: true, recorded_by: ops });
      const audit = await db.one<{ action: string; evidence_note: string; detail: { check: string; gstin_recorded: boolean } }>(
        `select action, evidence_note, detail from public.audit_logs where entity_id = $1`,
        [org],
      );
      assert.equal(audit.action, "record_gst_verified");
      assert.equal(audit.evidence_note, "GST certificate checked against the portal");
      assert.equal(audit.detail.check, "gst");
      assert.equal(audit.detail.gstin_recorded, true);

      // Nobody outside the service role reads the history, the GSTIN or the evidence.
      await db.as(user(owner));
      assert.equal((await db.attempt(`select gstin from public.organisation_verification_records`)).error?.code, "42501");
      await db.as(anon);
      assert.equal((await db.attempt(`select gstin from public.organisation_verification_records`)).error?.code, "42501");
    });
  });

  it("refuse missing evidence, a malformed GSTIN, and a change that changes nothing; revoking works", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const ops = await operator(db);
      const owner = await db.createUser();
      const org = await createOrganisation(db, owner);
      await db.as(serviceRole);
      const call = async (check: string, verified: boolean, note: string, gstin: string | null) =>
        (
          await db.one<{ r: { ok: boolean; reason?: string } }>(
            `select public.console_record_organisation_check($1, $2, $3, $4, $5, $6) as r`,
            [org, check, verified, note, gstin, ops],
          )
        ).r;
      assert.equal((await call("kyc", true, "ok", null)).reason, "evidence_required");
      assert.equal((await call("gst", true, "Certificate seen and matched", "27AAPFU0939F1Z")).reason, "invalid_gstin");
      assert.equal((await call("kyc", true, "Directors matched to MCA record", VALID_GSTIN)).reason, "invalid_gstin");
      assert.equal((await call("pan", true, "Directors matched to MCA record", null)).reason, "unknown_check");
      assert.equal((await call("kyc", false, "Nothing to revoke here at all", null)).reason, "unchanged");
      assert.equal((await call("kyc", true, "Directors matched to MCA record", null)).ok, true);
      assert.equal((await call("kyc", true, "Directors matched to MCA record", null)).reason, "unchanged");
      assert.equal((await call("kyc", false, "Registration was struck off", null)).ok, true);
      await db.asOwner();
      const row = await db.one<{ kyc_verified: boolean }>(`select kyc_verified from public.organisations where id = $1`, [org]);
      assert.equal(row.kyc_verified, false);
      const history = await db.query<{ verified: boolean }>(
        `select verified from public.organisation_verification_records where organisation_id = $1 order by recorded_at, verified desc`,
        [org],
      );
      assert.equal(history.length, 2);
      const actions = await db.query<{ action: string }>(
        `select action from public.audit_logs where entity_id = $1 order by action`,
        [org],
      );
      assert.deepEqual(actions.map((a) => a.action), ["record_kyc_verified", "revoke_kyc_verified"]);
    });
  });

  it("cannot be recorded by signed-in members or anonymous callers", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      assert.equal(await canExecute(db, "anon", "console_record_organisation_check"), false);
      assert.equal(await canExecute(db, "authenticated", "console_record_organisation_check"), false);
      const owner = await db.createUser();
      const org = await createOrganisation(db, owner);
      await db.as(user(owner));
      const attempt = await db.attempt(
        `select public.console_record_organisation_check($1, 'gst', true, 'self-verifying my own company', null, $2)`,
        [org, owner],
      );
      assert.equal(attempt.error?.code, "42501");
    });
  });
});

describe("verification review", () => {
  async function request(db: Db, profileId: string, kind: string): Promise<string> {
    // The member files the request (members may insert but, without default
    // grants, not read it back), then the id is looked up as the owner.
    await db.as(user(profileId));
    await db.query(`insert into public.verification_requests (profile_id, kind) values ($1, $2)`, [profileId, kind]);
    await db.asOwner();
    const row = await db.one<{ id: string }>(
      `select id from public.verification_requests where profile_id = $1 and kind = $2 order by created_at desc limit 1`,
      [profileId, kind],
    );
    return row.id;
  }

  async function review(db: Db, id: string, approve: boolean, note: string | null, actor: string) {
    await db.as(serviceRole);
    return (
      await db.one<{ r: { ok: boolean; reason?: string; flag_set?: string | null } }>(
        `select public.console_review_verification_request($1, $2, $3, $4) as r`,
        [id, approve, note, actor],
      )
    ).r;
  }

  it("approving an identity request sets only the identity flag, stores the note and tells the member", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const ops = await operator(db);
      const member = await db.createUser();
      const id = await request(db, member, "identity");
      const result = await review(db, id, true, "Matched name and photo on a video call", ops);
      assert.equal(result.ok, true);
      assert.equal(result.flag_set, "identity_verified");
      await db.asOwner();
      const profile = await db.one<{ identity_verified: boolean; employment_verified: boolean; trade_verified: boolean }>(
        `select identity_verified, employment_verified, trade_verified from public.profiles where id = $1`,
        [member],
      );
      assert.deepEqual(profile, { identity_verified: true, employment_verified: false, trade_verified: false });
      const req = await db.one<{ status: string; reviewer_note: string; reviewed_by: string }>(
        `select status, reviewer_note, reviewed_by from public.verification_requests where id = $1`,
        [id],
      );
      assert.deepEqual(req, { status: "approved", reviewer_note: "Matched name and photo on a video call", reviewed_by: ops });
      const notice = await db.one<{ title: string; body: string; kind: string }>(
        `select title, body, kind from public.notifications where profile_id = $1`,
        [member],
      );
      assert.equal(notice.kind, "verification");
      assert.equal(notice.title, "Identity check approved");
      assert.match(notice.body, /Identity verified mark now shows/);
      const audit = await db.one<{ action: string; evidence_note: string }>(
        `select action, evidence_note from public.audit_logs where entity_id = $1`,
        [id],
      );
      assert.deepEqual(audit, { action: "verification_approved", evidence_note: "Matched name and photo on a video call" });
    });
  });

  it("refuses to approve kinds that map to no passport flag, and leaves them pending", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const ops = await operator(db);
      const member = await db.createUser();
      for (const kind of ["skill", "credential", "project", "tatva"]) {
        const id = await request(db, member, kind);
        const result = await review(db, id, true, "Looked at the uploaded certificate", ops);
        assert.equal(result.ok, false, kind);
        assert.equal(result.reason, "unsupported_kind", kind);
        await db.asOwner();
        const row = await db.one<{ status: string }>(`select status from public.verification_requests where id = $1`, [id]);
        assert.equal(row.status, "pending", kind);
      }
      await db.asOwner();
      const notices = await db.query(`select 1 from public.notifications where profile_id = $1`, [member]);
      assert.equal(notices.length, 0);
    });
  });

  it("declining works for any kind and says nothing changed; reviewed requests cannot be reviewed again", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const ops = await operator(db);
      const member = await db.createUser();
      const id = await request(db, member, "credential");
      const declined = await review(db, id, false, "Certificate image was unreadable", ops);
      assert.equal(declined.ok, true);
      const again = await review(db, id, true, "Changed my mind about this one", ops);
      assert.equal(again.reason, "not_pending");
      const trade = await request(db, member, "trade");
      assert.equal((await review(db, trade, true, null, ops)).reason, "evidence_required");
      assert.equal((await review(db, trade, true, "short", ops)).reason, "evidence_required");
      await db.asOwner();
      const notice = await db.one<{ title: string; body: string }>(
        `select title, body from public.notifications where profile_id = $1`,
        [member],
      );
      assert.equal(notice.title, "Credential verification request declined");
      assert.match(notice.body, /Nothing on your passport changed\. Reviewer note: Certificate image was unreadable/);
      const profile = await db.one<{ trade_verified: boolean }>(`select trade_verified from public.profiles where id = $1`, [member]);
      assert.equal(profile.trade_verified, false);
    });
  });

  it("organisation-only requests can be declined but not approved", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const ops = await operator(db);
      const owner = await db.createUser();
      const org = await createOrganisation(db, owner);
      await db.asOwner();
      const row = await db.one<{ id: string }>(
        `insert into public.verification_requests (organisation_id, kind) values ($1, 'identity') returning id`,
        [org],
      );
      assert.equal((await review(db, row.id, true, "Company documents look fine", ops)).reason, "no_profile");
      assert.equal((await review(db, row.id, false, null, ops)).ok, true);
    });
  });

  it("is not callable by members, who also cannot approve their own request directly", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      assert.equal(await canExecute(db, "anon", "console_review_verification_request"), false);
      assert.equal(await canExecute(db, "authenticated", "console_review_verification_request"), false);
      const member = await db.createUser();
      const id = await request(db, member, "identity");
      await db.as(user(member));
      const attempt = await db.attempt(`select public.console_review_verification_request($1, true, 'approving myself today', $2)`, [id, member]);
      assert.equal(attempt.error?.code, "42501");
    });
  });
});

describe("AI review provenance", () => {
  async function setup(db: Db, minimum = 3) {
    const owner = await db.createUser();
    const org = await createOrganisation(db, owner);
    await db.asOwner();
    await db.query(
      `insert into public.organisation_ai_review_settings (organisation_id, ai_review_source, ai_review_enabled, minimum_source_count)
       values ($1, 'vantage_forum', true, $2)`,
      [org, minimum],
    );
    return org;
  }

  it("an operator row has no source count whatever is typed, and is readable as an operator note", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const org = await setup(db);
      await db.as(serviceRole);
      await db.query(
        `insert into public.organisation_ai_reviews (organisation_id, source_label, source_kind, summary, source_count, source_refs)
         values ($1, 'Operator note', 'vantage_forum', 'Typed by an operator', 500, array['a','b'])`,
        [org],
      );
      await db.asOwner();
      const row = await db.one<{ origin: string; source_count: number; source_refs: string[] }>(
        `select origin, source_count, source_refs from public.organisation_ai_reviews where organisation_id = $1`,
        [org],
      );
      assert.deepEqual(row, { origin: "operator", source_count: 0, source_refs: [] });
      await db.as(anon);
      assert.equal((await db.query(`select 1 from public.organisation_ai_reviews where organisation_id = $1`, [org])).length, 1);
    });
  });

  it("a model row counts its distinct linked sources and stays unreadable below the threshold", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const org = await setup(db, 3);
      await db.as(serviceRole);
      await db.query(
        `insert into public.organisation_ai_reviews (organisation_id, source_label, source_kind, summary, origin, source_count, source_refs)
         values ($1, 'Source: Vantage Forum discussions', 'vantage_forum', 'Model summary', 'model', 99, array['t1', 't1', ' t2 ', ''])`,
        [org],
      );
      await db.asOwner();
      const row = await db.one<{ source_count: number; source_refs: string[] }>(
        `select source_count, source_refs from public.organisation_ai_reviews where organisation_id = $1`,
        [org],
      );
      assert.deepEqual(row, { source_count: 2, source_refs: ["t1", "t2"] });
      for (const persona of [anon, user(await db.createUser())]) {
        await db.as(persona);
        assert.equal((await db.query(`select summary from public.organisation_ai_reviews where organisation_id = $1`, [org])).length, 0);
      }
      await db.as(serviceRole);
      await db.query(`update public.organisation_ai_reviews set source_refs = array['t1','t2','t3'] where organisation_id = $1`, [org]);
      await db.as(anon);
      assert.equal((await db.query(`select 1 from public.organisation_ai_reviews where organisation_id = $1`, [org])).length, 1);
      await db.asOwner();
      await db.query(`update public.organisation_ai_review_settings set ai_review_enabled = false where organisation_id = $1`, [org]);
      await db.as(anon);
      assert.equal((await db.query(`select 1 from public.organisation_ai_reviews where organisation_id = $1`, [org])).length, 0);
    });
  });

  it("members and visitors cannot write AI review rows", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const org = await setup(db);
      const member = await db.createUser();
      for (const persona of [anon, user(member)]) {
        await db.as(persona);
        assert.equal(
          await db.isBlocked(
            `insert into public.organisation_ai_reviews (organisation_id, source_label, source_kind, summary, origin)
             values ($1, 'x', 'vantage_forum', 'forged', 'model')`,
            [org],
          ),
          true,
        );
      }
    });
  });
});

describe("operator-entered marks", () => {
  it("members cannot mark their own rows operator-entered, and editing an operator row makes it theirs", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const member = await db.createUser();
      await db.as(user(member));
      const own = await db.one<{ id: string; operator_entered: boolean }>(
        `insert into public.skill_passport_facts (profile_id, skill_name, operator_entered) values ($1, 'Tiling', true)
         returning id, operator_entered`,
        [member],
      );
      assert.equal(own.operator_entered, false);
      await db.as(serviceRole);
      const entered = await db.one<{ id: string; operator_entered: boolean }>(
        `insert into public.skill_passport_facts (profile_id, skill_name, operator_entered) values ($1, 'Waterproofing', true)
         returning id, operator_entered`,
        [member],
      );
      assert.equal(entered.operator_entered, true);
      await db.as(user(member));
      await db.query(`update public.skill_passport_facts set years_experience = 4 where id = $1`, [entered.id]);
      await db.asOwner();
      const after = await db.one<{ operator_entered: boolean }>(`select operator_entered from public.skill_passport_facts where id = $1`, [entered.id]);
      assert.equal(after.operator_entered, false);
    });
  });

  it("a member's own project client note is never marked operator-entered", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const member = await db.createUser();
      await db.as(user(member));
      const row = await db.one<{ testimonial_operator_entered: boolean }>(
        `insert into public.network_projects (slug, name, testimonial, testimonial_operator_entered)
         values ($1, 'Villa', 'Great work', true) returning testimonial_operator_entered`,
        [`villa-${randomUUID().slice(0, 8)}`],
      );
      assert.equal(row.testimonial_operator_entered, false);
    });
  });

  it("supervisor reviews and strengths carry the mark only when the service role writes it", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const member = await db.createUser();
      const owner = await db.createUser();
      const org = await createOrganisation(db, owner);
      await db.as(serviceRole);
      const review = await db.one<{ operator_entered: boolean; verified_relationship: boolean }>(
        `insert into public.supervisor_reviews (profile_id, reviewer_name, body, operator_entered)
         values ($1, 'Site lead', 'Reliable on site', true) returning operator_entered, verified_relationship`,
        [member],
      );
      assert.deepEqual(review, { operator_entered: true, verified_relationship: false });
      const strength = await db.one<{ operator_entered: boolean }>(
        `insert into public.organisation_strengths (organisation_id, title, operator_entered) values ($1, 'Joinery', true)
         returning operator_entered`,
        [org],
      );
      assert.equal(strength.operator_entered, true);
      await db.as(anon);
      const visible = await db.one<{ operator_entered: boolean }>(
        `select operator_entered from public.organisation_strengths where organisation_id = $1`,
        [org],
      );
      assert.equal(visible.operator_entered, true);
    });
  });
});
