import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, describe, it } from "node:test";
import { anon, canExecute, databaseAvailable, serviceRole, SKIP_REASON, user, withRollback, type Db } from "./harness";

/**
 * Regression tests for supabase/migrations/20261207090000_trust_and_listings.sql.
 * Each test reproduces a defect that existed in the committed migrations
 * (rls-organisations-01/03/06/12/13/15, actions-content-08/17,
 * rls-opportunities-11/12) and asserts the fixed behaviour.
 */

let available = false;
before(async () => {
  available = await databaseAvailable();
});

const short = () => randomUUID().slice(0, 8);

async function createOrganisation(db: Db, creator: string, name = "Trust Works") {
  await db.asOwner();
  const id = randomUUID();
  await db.query(
    `insert into public.organisations (id, name, slug, organisation_type, created_by) values ($1, $2, $3, 'employer', $4)`,
    [id, name, `trust-${short()}`, creator],
  );
  await db.query(
    `insert into public.organisation_members (organisation_id, profile_id, org_role, invite_status, member_kind, visibility)
     values ($1, $2, 'owner', 'active', 'leadership', 'public')`,
    [id, creator],
  );
  return id;
}

async function addMember(db: Db, org: string, person: string, role: "owner" | "admin" | "recruiter" | "member", status = "active") {
  await db.asOwner();
  const row = await db.one<{ id: string }>(
    `insert into public.organisation_members (organisation_id, profile_id, org_role, invite_status, visibility)
     values ($1, $2, $3, $4, 'private') returning id`,
    [org, person, role, status],
  );
  return row.id;
}

async function createProject(db: Db, verified: boolean, name = "Lakeside tower") {
  await db.asOwner();
  const row = await db.one<{ id: string }>(
    `insert into public.network_projects (name, slug, verified) values ($1, $2, $3) returning id`,
    [name, `p-${short()}`, verified],
  );
  return row.id;
}

/** A project created through the API by a signed-in member (so they are its recorded creator). */
async function memberProject(db: Db, creator: string) {
  await db.as(user(creator));
  const row = await db.one<{ id: string }>(
    `insert into public.network_projects (name, slug) values ('Member villa', $1) returning id`,
    [`mv-${short()}`],
  );
  await db.query(`insert into public.project_contributors (project_id, profile_id, opted_in) values ($1, $2, true)`, [row.id, creator]);
  await db.asOwner();
  return row.id;
}

async function link(db: Db, project: string, org: string, role: string) {
  await db.asOwner();
  await db.query(
    `insert into public.project_organisations (project_id, organisation_id, role, status) values ($1, $2, $3, 'confirmed')`,
    [project, org, role],
  );
}

async function contributor(db: Db, project: string, person: string, org: string | null, optedIn = true) {
  await db.asOwner();
  await db.query(
    `insert into public.project_contributors (project_id, profile_id, organisation_id, role_title, opted_in) values ($1, $2, $3, 'Site engineer', $4)`,
    [project, person, org, optedIn],
  );
}

async function createJob(db: Db, organisationId: string) {
  await db.asOwner();
  return (await db.one<{ id: string }>(`insert into public.job_posts (organisation_id, title) values ($1, 'Site engineer') returning id`, [organisationId])).id;
}

async function createGig(db: Db, organisationId: string) {
  await db.asOwner();
  return (await db.one<{ id: string }>(`insert into public.gig_posts (organisation_id, title, seats) values ($1, 'Tiling crew', 3) returning id`, [organisationId])).id;
}

describe("project milestones, media and skills (rls-organisations-06)", () => {
  it("a contributor on one project cannot write to another project", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const me = await db.createUser();
      const mine = await memberProject(db, me);
      const theirs = await createProject(db, true, "Someone else's verified tower");
      const skill = (await db.one<{ id: string }>(`select id from public.skills limit 1`)).id;
      await db.as(user(me));
      assert.equal(await db.isBlocked(`insert into public.project_media (project_id, storage_path) values ($1, 'x/y.jpg')`, [theirs]), true);
      assert.equal(await db.isBlocked(`insert into public.project_milestones (project_id, title) values ($1, 'Fake handover')`, [theirs]), true);
      assert.equal(await db.isBlocked(`insert into public.project_skills (project_id, skill_id) values ($1, $2)`, [theirs, skill]), true);
      // The same person can still document their own project.
      const media = await db.one<{ created_by: string }>(
        `insert into public.project_media (project_id, storage_path, created_by) values ($1, $2, $3) returning created_by`,
        [mine, `${me}/site.jpg`, randomUUID()],
      );
      assert.equal(media.created_by, me, "created_by is the caller, not a chosen value");
      await db.query(`insert into public.project_milestones (project_id, title) values ($1, 'Slab cast')`, [mine]);
      await db.query(`insert into public.project_skills (project_id, skill_id) values ($1, $2)`, [mine, skill]);
    });
  });

  it("a contributor who has not opted in, or whose project is verified, cannot add evidence; authors can remove their own", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const named = await db.createUser();
      const author = await db.createUser();
      const stranger = await db.createUser();
      const project = await createProject(db, false);
      await contributor(db, project, named, null, false);
      await contributor(db, project, author, null, true);
      await db.as(user(named));
      assert.equal(await db.isBlocked(`insert into public.project_media (project_id, storage_path) values ($1, 'a.jpg')`, [project]), true);
      await db.as(user(author));
      const row = await db.one<{ id: string }>(`insert into public.project_media (project_id, storage_path) values ($1, 'b.jpg') returning id`, [project]);
      await db.as(user(stranger));
      assert.equal(await db.isBlocked(`delete from public.project_media where id = $1`, [row.id]), true);
      await db.as(user(author));
      assert.equal((await db.attempt(`delete from public.project_media where id = $1`, [row.id])).rowCount, 1);
      await db.asOwner();
      await db.query(`update public.network_projects set verified = true where id = $1`, [project]);
      await db.as(user(author));
      assert.equal(await db.isBlocked(`insert into public.project_media (project_id, storage_path) values ($1, 'c.jpg')`, [project]), true);
    });
  });

  it("nobody but operators writes project services", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const me = await db.createUser();
      const mine = await memberProject(db, me);
      await db.as(user(me));
      assert.equal(await db.isBlocked(`insert into public.project_services (project_id) values ($1)`, [mine]), true);
    });
  });
});

describe("member-created projects (rls-organisations-03)", () => {
  it("cannot carry a testimonial, name a client or main contractor, or claim a Vertex site", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const me = await db.createUser();
      const victimOwner = await db.createUser();
      const victim = await createOrganisation(db, victimOwner, "Well-known Builders");
      await db.as(user(me));
      const row = await db.one<{ id: string; testimonial: string | null; client_organisation_id: string | null; main_contractor_id: string | null; vertex_site_id: string | null }>(
        `insert into public.network_projects (name, slug, testimonial, client_organisation_id, main_contractor_id, vertex_site_id)
         values ('Fake', $1, 'Best contractor ever', $2, $2, $3)
         returning id, testimonial, client_organisation_id, main_contractor_id, vertex_site_id`,
        [`fake-${short()}`, victim, randomUUID()],
      );
      assert.deepEqual(
        { ...row, id: undefined },
        { id: undefined, testimonial: null, client_organisation_id: null, main_contractor_id: null, vertex_site_id: null },
      );
      await db.asOwner();
      assert.equal((await db.query(`select 1 from public.project_organisations where project_id = $1`, [row.id])).length, 0);
      const creator = await db.one<{ profile_id: string }>(`select profile_id from public.project_creators where project_id = $1`, [row.id]);
      assert.equal(creator.profile_id, me);
      await db.as(user(victimOwner));
      assert.equal((await db.query(`select 1 from public.project_creators where project_id = $1`, [row.id])).length, 0, "creators are private");
    });
  });
});

describe("project <-> organisation links (rls-organisations-12)", () => {
  it("an organisation asks, the project creator confirms, and only then is the link public", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const creator = await db.createUser();
      const owner = await db.createUser();
      const org = await createOrganisation(db, owner);
      const project = await memberProject(db, creator);
      await db.as(user(owner));
      const request = await db.one<{ id: string; status: string; requested_by: string }>(
        `insert into public.project_organisations (project_id, organisation_id, role, status, initiated_by)
         values ($1, $2, 'main_contractor', 'confirmed', 'organisation') returning id, status, requested_by`,
        [project, org],
      );
      assert.equal(request.status, "pending");
      assert.equal(request.requested_by, owner);
      // The asking side cannot confirm its own request.
      assert.equal(await db.isBlocked(`update public.project_organisations set status = 'confirmed' where id = $1`, [request.id]), true);
      await db.as(anon);
      assert.equal((await db.query(`select 1 from public.project_organisations where id = $1`, [request.id])).length, 0);
      await db.as(user(creator));
      const confirmed = await db.one<{ status: string; confirmed_by: string; role: string }>(
        `update public.project_organisations set status = 'confirmed', role = 'client' where id = $1 returning status, confirmed_by, role`,
        [request.id],
      );
      assert.deepEqual(confirmed, { status: "confirmed", confirmed_by: creator, role: "main_contractor" });
      await db.as(anon);
      assert.equal((await db.query(`select 1 from public.project_organisations where id = $1`, [request.id])).length, 1);
      await db.as(user(creator));
      assert.equal(await db.isBlocked(`update public.project_organisations set status = 'pending' where id = $1`, [request.id]), true);
    });
  });

  it("a project creator names an organisation and only that organisation's owner or admin confirms", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const creator = await db.createUser();
      const owner = await db.createUser();
      const recruiter = await db.createUser();
      const org = await createOrganisation(db, owner);
      await addMember(db, org, recruiter, "recruiter");
      const project = await memberProject(db, creator);
      await db.as(user(creator));
      const request = await db.one<{ id: string }>(
        `insert into public.project_organisations (project_id, organisation_id, role, initiated_by) values ($1, $2, 'client', 'project') returning id`,
        [project, org],
      );
      assert.equal(await db.isBlocked(`update public.project_organisations set status = 'confirmed' where id = $1`, [request.id]), true);
      await db.as(user(recruiter));
      assert.equal(await db.isBlocked(`update public.project_organisations set status = 'confirmed' where id = $1`, [request.id]), true);
      await db.as(user(owner));
      assert.equal((await db.attempt(`update public.project_organisations set status = 'confirmed' where id = $1`, [request.id])).rowCount, 1);
      // The organisation can withdraw its name from an unverified project.
      assert.equal((await db.attempt(`delete from public.project_organisations where id = $1`, [request.id])).rowCount, 1);
    });
  });

  it("outsiders, recruiters and non-creators cannot ask for links", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const creator = await db.createUser();
      const owner = await db.createUser();
      const recruiter = await db.createUser();
      const stranger = await db.createUser();
      const org = await createOrganisation(db, owner);
      await addMember(db, org, recruiter, "recruiter");
      const project = await memberProject(db, creator);
      const insert = `insert into public.project_organisations (project_id, organisation_id, role, initiated_by) values ($1, $2, 'vendor', $3)`;
      await db.as(user(recruiter));
      assert.equal(await db.isBlocked(insert, [project, org, "organisation"]), true);
      await db.as(user(stranger));
      assert.equal(await db.isBlocked(insert, [project, org, "organisation"]), true);
      assert.equal(await db.isBlocked(insert, [project, org, "project"]), true);
      await db.as(user(creator));
      assert.equal(await db.isBlocked(insert, [project, org, "organisation"]), true);
      assert.equal(await db.isBlocked(`insert into public.project_organisations (project_id, organisation_id, role) values ($1, $2, 'vendor')`, [project, org]), true);
    });
  });

  it("on a verified project only an operator confirms a new link", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const creator = await db.createUser();
      const owner = await db.createUser();
      const org = await createOrganisation(db, owner);
      const project = await memberProject(db, creator);
      await db.query(`update public.network_projects set verified = true where id = $1`, [project]);
      await db.as(user(owner));
      const request = await db.one<{ id: string }>(
        `insert into public.project_organisations (project_id, organisation_id, role, initiated_by) values ($1, $2, 'vendor', 'organisation') returning id`,
        [project, org],
      );
      await db.as(user(creator));
      assert.equal(await db.isBlocked(`update public.project_organisations set status = 'confirmed' where id = $1`, [request.id]), true);
      await db.as(serviceRole);
      const confirmed = await db.one<{ status: string; confirmed_at: string | null }>(
        `update public.project_organisations set status = 'confirmed' where id = $1 returning status, confirmed_at`,
        [request.id],
      );
      assert.equal(confirmed.status, "confirmed");
      assert.notEqual(confirmed.confirmed_at, null);
      await db.as(user(owner));
      assert.equal(await db.isBlocked(`delete from public.project_organisations where id = $1`, [request.id]), true, "verified links are operator-managed");
    });
  });

  it("an operator naming a client or main contractor produces confirmed links", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const client = await createOrganisation(db, owner, "Client Co");
      const builder = await createOrganisation(db, owner, "Builder Co");
      await db.as(serviceRole);
      const project = await db.one<{ id: string }>(
        `insert into public.network_projects (name, slug, client_organisation_id, main_contractor_id) values ('Operator project', $1, $2, $3) returning id`,
        [`op-${short()}`, client, builder],
      );
      await db.as(anon);
      const rows = await db.query<{ organisation_id: string; role: string }>(
        `select organisation_id, role from public.project_organisations where project_id = $1 order by role`,
        [project.id],
      );
      assert.deepEqual(rows, [
        { organisation_id: client, role: "client" },
        { organisation_id: builder, role: "main_contractor" },
      ]);
    });
  });
});

describe("people named on projects (rls-organisations-15)", () => {
  it("an operator-named person stays hidden until they opt in, and can remove themselves", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const person = await db.createUser();
      const project = await createProject(db, true);
      await db.as(serviceRole);
      const row = await db.one<{ id: string; opted_in: boolean }>(
        `insert into public.project_contributors (project_id, profile_id, role_title, opted_in) values ($1, $2, 'Contributor', true) returning id, opted_in`,
        [project, person],
      );
      assert.equal(row.opted_in, false);
      const forced = await db.one<{ opted_in: boolean }>(`update public.project_contributors set opted_in = true where id = $1 returning opted_in`, [row.id]);
      assert.equal(forced.opted_in, false, "operators cannot opt someone in");
      await db.as(anon);
      assert.equal((await db.query(`select 1 from public.project_contributors where id = $1`, [row.id])).length, 0);
      await db.as(user(person));
      assert.equal((await db.query(`select 1 from public.project_contributors where id = $1`, [row.id])).length, 1, "the person sees the pending mention");
      const accepted = await db.one<{ opted_in: boolean }>(`update public.project_contributors set opted_in = true where id = $1 returning opted_in`, [row.id]);
      assert.equal(accepted.opted_in, true);
      assert.equal((await db.attempt(`delete from public.project_contributors where id = $1`, [row.id])).rowCount, 1);
    });
  });

  it("on a verified project the person can opt in or out but not rewrite the operator's evidence", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const person = await db.createUser();
      const owner = await db.createUser();
      const org = await createOrganisation(db, owner);
      const project = await createProject(db, true);
      const other = await createProject(db, true, "Other verified");
      await contributor(db, project, person, null, true);
      await db.as(user(person));
      await db.query(
        `update public.project_contributors set role_title = 'Project director', organisation_id = $2, project_id = $3, opted_in = false where profile_id = $1`,
        [person, org, other],
      );
      await db.asOwner();
      const row = await db.one(`select project_id, organisation_id, role_title, opted_in from public.project_contributors where profile_id = $1`, [person]);
      assert.deepEqual(row, { project_id: project, organisation_id: null, role_title: "Site engineer", opted_in: false });
    });
  });

  it("organisation admins can name their own active members on a linked project, hidden until they accept", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const teammate = await db.createUser();
      const outsider = await db.createUser();
      const recruiter = await db.createUser();
      const org = await createOrganisation(db, owner);
      await addMember(db, org, teammate, "member");
      await addMember(db, org, recruiter, "recruiter");
      const project = await createProject(db, false);
      const unlinked = await createProject(db, false, "Unlinked");
      await link(db, project, org, "main_contractor");
      const name = `insert into public.project_contributors (project_id, profile_id, organisation_id, opted_in) values ($1, $2, $3, false)`;
      await db.as(user(owner));
      await db.query(name, [project, teammate, org]);
      assert.equal(await db.isBlocked(name, [project, outsider, org]), true, "not a member");
      assert.equal(await db.isBlocked(name, [unlinked, teammate, org]), true, "organisation not on the project");
      await db.as(user(recruiter));
      assert.equal(await db.isBlocked(name, [project, outsider, org]), true);
      await db.asOwner();
      const row = await db.one<{ opted_in: boolean }>(`select opted_in from public.project_contributors where project_id = $1 and profile_id = $2`, [project, teammate]);
      assert.equal(row.opted_in, false);
    });
  });
});

describe("organisation reviews (rls-organisations-13, actions-content-17)", () => {
  async function reviewFixture(db: Db) {
    const reviewer = await db.createUser({ fullName: "Asha Client" });
    const builderOwner = await db.createUser();
    const clientOwner = await db.createUser();
    const builder = await createOrganisation(db, builderOwner, "Builder");
    const client = await createOrganisation(db, clientOwner, "Client");
    const project = await createProject(db, true);
    await link(db, project, client, "client");
    await link(db, project, builder, "main_contractor");
    await contributor(db, project, reviewer, client, true);
    return { reviewer, builderOwner, builder, client, project };
  }

  it("the relationship label is derived from the evidence, one review per organisation, editable and removable by its author", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { reviewer, builder, project } = await reviewFixture(db);
      await db.as(user(reviewer));
      assert.equal((await db.one<{ ok: boolean }>(`select public.can_review_organisation($1) as ok`, [builder])).ok, true);
      const review = await db.one<{ id: string; relationship: string; reviewer_name: string; project_id: string }>(
        `insert into public.reviews (organisation_id, reviewer_profile_id, reviewer_name, relationship, rating, body)
         values ($1, $2, 'Chairman of L&T', 'verified_employer', 5, 'Handed over on time.') returning id, relationship, reviewer_name, project_id`,
        [builder, reviewer],
      );
      assert.equal(review.relationship, "verified_client");
      assert.equal(review.reviewer_name, "Asha Client");
      assert.equal(review.project_id, project);
      const duplicate = await db.attempt(
        `insert into public.reviews (organisation_id, reviewer_profile_id, relationship, rating, body) values ($1, $2, 'verified_client', 1, 'Second opinion')`,
        [builder, reviewer],
      );
      assert.equal(duplicate.error?.code, "23505");
      const edited = await db.one<{ rating: string; relationship: string; edited_at: string | null }>(
        `update public.reviews set rating = 4, relationship = 'verified_employer', body = 'Handed over a week late.' where id = $1 returning rating, relationship, edited_at`,
        [review.id],
      );
      assert.equal(Number(edited.rating), 4);
      assert.equal(edited.relationship, "verified_client");
      assert.notEqual(edited.edited_at, null);
      const half = await db.attempt(`update public.reviews set rating = 3.5 where id = $1`, [review.id]);
      assert.equal(half.error?.code, "23514");
      assert.equal((await db.attempt(`delete from public.reviews where id = $1`, [review.id])).rowCount, 1);
    });
  });

  it("other people cannot edit or delete someone's review", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { reviewer, builder, builderOwner } = await reviewFixture(db);
      await db.as(user(reviewer));
      const review = await db.one<{ id: string }>(
        `insert into public.reviews (organisation_id, reviewer_profile_id, relationship, rating, body) values ($1, $2, 'verified_client', 2, 'Snag list ignored.') returning id`,
        [builder, reviewer],
      );
      await db.as(user(builderOwner));
      assert.equal(await db.isBlocked(`update public.reviews set rating = 5 where id = $1`, [review.id]), true);
      assert.equal(await db.isBlocked(`delete from public.reviews where id = $1`, [review.id]), true);
    });
  });

  it("an organisation's own people cannot review it", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { builder, project } = await reviewFixture(db);
      const staff = await db.createUser();
      await addMember(db, builder, staff, "member");
      await contributor(db, project, staff, null, true);
      await db.as(user(staff));
      assert.equal((await db.one<{ ok: boolean }>(`select public.can_review_organisation($1) as ok`, [builder])).ok, false);
      assert.equal(
        await db.isBlocked(
          `insert into public.reviews (organisation_id, reviewer_profile_id, relationship, rating, body) values ($1, $2, 'verified_client', 5, 'We are great.')`,
          [builder, staff],
        ),
        true,
      );
    });
  });

  it("a former worker of the organisation gets an employer label; a peer down the chain cannot review", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { builder, project } = await reviewFixture(db);
      const former = await db.createUser();
      await contributor(db, project, former, builder, true);
      const subOwner = await db.createUser();
      const sub = await createOrganisation(db, subOwner, "Sub");
      await link(db, project, sub, "subcontractor");
      const subWorker = await db.createUser();
      await contributor(db, project, subWorker, sub, true);
      await db.as(user(former));
      const row = await db.one<{ relationship: string }>(
        `insert into public.reviews (organisation_id, reviewer_profile_id, relationship, rating, body) values ($1, $2, 'verified_client', 4, 'Fair employer.') returning relationship`,
        [builder, former],
      );
      assert.equal(row.relationship, "verified_employer");
      await db.as(user(subWorker));
      assert.equal((await db.one<{ ok: boolean }>(`select public.can_review_organisation($1) as ok`, [builder])).ok, false);
    });
  });

  it("an unverified project, an unconfirmed link or a hidden contributor row gives no review right", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { reviewer, builder, client, project } = await reviewFixture(db);
      const check = async () => {
        await db.as(user(reviewer));
        return (await db.one<{ ok: boolean }>(`select public.can_review_organisation($1) as ok`, [builder])).ok;
      };
      await db.asOwner();
      await db.query(`update public.project_contributors set opted_in = false where profile_id = $1`, [reviewer]);
      assert.equal(await check(), false);
      await db.asOwner();
      await db.query(`update public.project_contributors set opted_in = true where profile_id = $1`, [reviewer]);
      await db.query(`update public.project_organisations set status = 'pending' where project_id = $1 and organisation_id = $2`, [project, builder]);
      assert.equal(await check(), false);
      await db.asOwner();
      await db.query(`update public.project_organisations set status = 'confirmed' where project_id = $1`, [project]);
      await db.query(`update public.network_projects set verified = false where id = $1`, [project]);
      assert.equal(await check(), false);
      void client;
    });
  });
});

describe("organisation roles (actions-content-08, rls-organisations-01)", () => {
  it("a recruiter runs listings but cannot edit the organisation, its credentials, services or members", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const recruiter = await db.createUser();
      const friend = await db.createUser();
      const org = await createOrganisation(db, owner);
      await addMember(db, org, recruiter, "recruiter");
      const ownerRow = (await db.one<{ id: string }>(`select id from public.organisation_members where organisation_id = $1 and profile_id = $2`, [org, owner])).id;
      await db.as(user(recruiter));
      assert.equal(await db.isBlocked(`update public.organisations set name = 'Renamed' where id = $1`, [org]), true);
      assert.equal(await db.isBlocked(`insert into public.organisation_credentials (organisation_id, name, category) values ($1, 'ISO', 'iso')`, [org]), true);
      assert.equal(await db.isBlocked(`insert into public.organisation_services (organisation_id, name) values ($1, 'Fit-out')`, [org]), true);
      assert.equal(await db.isBlocked(`insert into public.organisation_members (organisation_id, profile_id, org_role) values ($1, $2, 'admin')`, [org, friend]), true);
      assert.equal(await db.isBlocked(`delete from public.organisation_members where id = $1`, [ownerRow]), true);
      // Listings remain theirs to run.
      const job = await db.one<{ id: string }>(`insert into public.job_posts (organisation_id, title) values ($1, 'Foreman') returning id`, [org]);
      assert.equal((await db.attempt(`update public.job_posts set closed_at = now() where id = $1`, [job.id])).rowCount, 1);
    });
  });

  it("an admin manages details and non-owner members, but not owners or roles", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const admin = await db.createUser();
      const member = await db.createUser();
      const friend = await db.createUser();
      const org = await createOrganisation(db, owner);
      await addMember(db, org, admin, "admin");
      const memberRow = await addMember(db, org, member, "member");
      const ownerRow = (await db.one<{ id: string }>(`select id from public.organisation_members where organisation_id = $1 and profile_id = $2`, [org, owner])).id;
      await db.as(user(admin));
      assert.equal((await db.attempt(`update public.organisations set tagline = 'Interiors' where id = $1`, [org])).rowCount, 1);
      await db.query(`insert into public.organisation_services (organisation_id, name) values ($1, 'Fit-out')`, [org]);
      await db.query(`insert into public.organisation_members (organisation_id, profile_id, org_role) values ($1, $2, 'recruiter')`, [org, friend]);
      assert.ok((await db.query(`select 1 from public.organisation_members where organisation_id = $1`, [org])).length >= 4, "admins see private and invited rows");
      const promote = await db.attempt(`update public.organisation_members set org_role = 'recruiter' where id = $1`, [memberRow]);
      assert.equal(promote.error?.code, "42501");
      const touchOwner = await db.attempt(`update public.organisation_members set role_title = 'Ex-owner' where id = $1`, [ownerRow]);
      assert.equal(touchOwner.error?.code, "42501");
      const removeOwner = await db.attempt(`delete from public.organisation_members where id = $1`, [ownerRow]);
      assert.equal(removeOwner.error?.code, "42501");
      assert.equal((await db.attempt(`delete from public.organisation_members where id = $1`, [memberRow])).rowCount, 1);
    });
  });

  it("only owners change roles, and the last active owner cannot be removed, demoted or leave", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const second = await db.createUser();
      const org = await createOrganisation(db, owner);
      const secondRow = await addMember(db, org, second, "member");
      const ownerRow = (await db.one<{ id: string }>(`select id from public.organisation_members where organisation_id = $1 and profile_id = $2`, [org, owner])).id;
      await db.as(user(owner));
      const demote = await db.attempt(`update public.organisation_members set org_role = 'admin' where id = $1`, [ownerRow]);
      assert.equal(demote.error?.code, "42501");
      const leave = await db.attempt(`delete from public.organisation_members where id = $1`, [ownerRow]);
      assert.equal(leave.error?.code, "42501");
      assert.equal((await db.attempt(`update public.organisation_members set org_role = 'owner' where id = $1`, [secondRow])).rowCount, 1);
      // With a second active owner the first can step down and leave.
      assert.equal((await db.attempt(`delete from public.organisation_members where id = $1`, [ownerRow])).rowCount, 1);
      await db.as(user(second));
      const last = await db.attempt(`delete from public.organisation_members where id = $1`, [secondRow]);
      assert.equal(last.error?.code, "42501");
    });
  });

  it("a member can leave, and can step down but not up", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const admin = await db.createUser();
      const member = await db.createUser();
      const org = await createOrganisation(db, owner);
      const adminRow = await addMember(db, org, admin, "admin");
      const memberRow = await addMember(db, org, member, "member");
      await db.as(user(admin));
      assert.equal((await db.attempt(`update public.organisation_members set org_role = 'recruiter' where id = $1`, [adminRow])).rowCount, 1);
      await db.as(user(member));
      await db.query(`update public.organisation_members set org_role = 'admin' where id = $1`, [memberRow]);
      await db.asOwner();
      assert.equal((await db.one<{ org_role: string }>(`select org_role from public.organisation_members where id = $1`, [memberRow])).org_role, "member");
      await db.as(user(member));
      assert.equal((await db.attempt(`delete from public.organisation_members where id = $1`, [memberRow])).rowCount, 1);
    });
  });
});

describe("operator takedown of listings (rls-opportunities-12)", () => {
  it("a hidden job is gone for the public, visible to its staff, closed to applications, and staff cannot undo it", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const applicant = await db.createUser();
      const org = await createOrganisation(db, owner);
      const job = await createJob(db, org);
      const gig = await createGig(db, org);
      await db.as(serviceRole);
      await db.query(`update public.job_posts set admin_hidden = true where id = $1`, [job]);
      await db.query(`update public.gig_posts set admin_hidden = true where id = $1`, [gig]);
      await db.as(anon);
      assert.equal((await db.query(`select 1 from public.job_posts where id = $1`, [job])).length, 0);
      assert.equal((await db.query(`select 1 from public.gig_posts where id = $1`, [gig])).length, 0);
      await db.as(user(applicant));
      assert.equal((await db.query(`select 1 from public.job_posts where id = $1`, [job])).length, 0);
      const apply = await db.attempt(`insert into public.job_applications (job_id, profile_id) values ($1, $2)`, [job, applicant]);
      assert.equal(apply.error?.code, "42501");
      assert.match(apply.error?.message ?? "", /removed by the platform/);
      const applyGig = await db.attempt(`insert into public.gig_applications (gig_id, profile_id) values ($1, $2)`, [gig, applicant]);
      assert.equal(applyGig.error?.code, "42501");
      await db.as(user(owner));
      assert.equal((await db.query(`select 1 from public.job_posts where id = $1`, [job])).length, 1);
      await db.query(`update public.job_posts set admin_hidden = false, closed_at = null where id = $1`, [job]);
      await db.asOwner();
      assert.equal((await db.one<{ admin_hidden: boolean }>(`select admin_hidden from public.job_posts where id = $1`, [job])).admin_hidden, true);
    });
  });

  it("staff cannot publish a listing already hidden", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const org = await createOrganisation(db, owner);
      await db.as(user(owner));
      const row = await db.one<{ admin_hidden: boolean }>(
        `insert into public.job_posts (organisation_id, title, admin_hidden) values ($1, 'Carpenter', true) returning admin_hidden`,
        [org],
      );
      assert.equal(row.admin_hidden, false);
    });
  });

  it("re-applying after a withdrawal is refused once the listing is taken down", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const applicant = await db.createUser();
      const org = await createOrganisation(db, owner);
      const job = await createJob(db, org);
      await db.as(user(applicant));
      await db.query(`insert into public.job_applications (job_id, profile_id) values ($1, $2)`, [job, applicant]);
      await db.query(`update public.job_applications set status = 'withdrawn' where job_id = $1`, [job]);
      await db.as(serviceRole);
      await db.query(`update public.job_posts set admin_hidden = true where id = $1`, [job]);
      await db.as(user(applicant));
      assert.equal(await db.isBlocked(`update public.job_applications set status = 'submitted' where job_id = $1`, [job]), true);
    });
  });
});

describe("demonstration listings (rls-opportunities-11)", () => {
  it("a real person cannot apply to a seeded job or gig", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const applicant = await db.createUser();
      await db.asOwner();
      const job = await db.query<{ id: string }>(
        `select j.id from public.job_posts j join public.seed_manifest s on s.entity_kind = 'job' and s.entity_id = j.id where j.closed_at is null limit 1`,
      );
      const gig = await db.query<{ id: string }>(
        `select g.id from public.gig_posts g join public.seed_manifest s on s.entity_kind = 'gig' and s.entity_id = g.id where g.closed_at is null limit 1`,
      );
      if (job.length === 0 || gig.length === 0) return t.skip("no open seeded listing in this database");
      await db.as(user(applicant));
      const apply = await db.attempt(`insert into public.job_applications (job_id, profile_id) values ($1, $2)`, [job[0].id, applicant]);
      assert.equal(apply.error?.code, "42501");
      assert.match(apply.error?.message ?? "", /demonstration listing/);
      const applyGig = await db.attempt(`insert into public.gig_applications (gig_id, profile_id) values ($1, $2)`, [gig[0].id, applicant]);
      assert.equal(applyGig.error?.code, "42501");
    });
  });

  it("a real organisation's listing still accepts applications", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const applicant = await db.createUser();
      const org = await createOrganisation(db, owner);
      const job = await createJob(db, org);
      await db.as(user(applicant));
      const row = await db.one<{ status: string }>(`insert into public.job_applications (job_id, profile_id) values ($1, $2) returning status`, [job, applicant]);
      assert.equal(row.status, "submitted");
    });
  });
});

describe("trust_ function privileges", () => {
  const TRIGGER_FUNCTIONS = [
    "trust_record_project_creator",
    "trust_set_created_by",
    "trust_project_org_guard",
    "trust_project_org_notify",
    "trust_mirror_project_organisations",
    "trust_contributor_guard",
    "trust_review_guard",
    "trust_org_member_roles",
    "trust_org_member_delete_guard",
    "trust_application_listing_guard",
  ];
  for (const fn of TRIGGER_FUNCTIONS) {
    it(`trigger function ${fn} is not exposed as an RPC`, async (t) => {
      if (!available) return t.skip(SKIP_REASON);
      await withRollback(async (db) => {
        assert.equal(await canExecute(db, "anon", fn), false);
        assert.equal(await canExecute(db, "authenticated", fn), false);
      });
    });
  }

  for (const fn of ["trust_review_basis", "trust_listing_refusal", "trust_reviewer_details", "trust_can_name_contributor"]) {
    it(`${fn} is not callable by anon`, async (t) => {
      if (!available) return t.skip(SKIP_REASON);
      await withRollback(async (db) => {
        assert.equal(await canExecute(db, "anon", fn), false);
      });
    });
  }
});
