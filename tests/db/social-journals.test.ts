import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, describe, it } from "node:test";
import { anon, canExecute, databaseAvailable, SKIP_REASON, serviceRole, user, withRollback, type Db } from "./harness";

/**
 * Regression tests for supabase/migrations/20261207091000_social_and_journals.sql.
 *
 * Each test fails on the migrations before that file (run it with
 * --through=20261206130000 and no --extra to see) and passes after it.
 */

let available = false;
before(async () => {
  available = await databaseAvailable();
});

const short = () => randomUUID().slice(0, 8);

async function block(db: Db, blocker: string, blocked: string) {
  await db.as(user(blocker));
  await db.query(`insert into public.profile_blocks (blocker_id, blocked_id) values ($1, $2)`, [blocker, blocked]);
}

async function postBy(db: Db, author: string, activity = "public") {
  await db.asOwner();
  await db.query(`update public.profiles set activity_visible_to = $2 where id = $1`, [author, activity]);
  return (await db.one<{ id: string }>(`insert into public.posts (author_profile_id, body) values ($1, 'Slab poured today') returning id`, [author])).id;
}

async function skillOf(db: Db, owner: string) {
  await db.asOwner();
  const skill = await db.one<{ id: string }>(`insert into public.skills (name) values ($1) returning id`, [`Shuttering ${short()}`]);
  return (
    await db.one<{ id: string }>(`insert into public.profile_skills (profile_id, skill_id) values ($1, $2) returning id`, [owner, skill.id])
  ).id;
}

async function threadBetween(db: Db, a: string, b: string) {
  await db.asOwner();
  const id = randomUUID();
  await db.query(`insert into public.conversations (id, kind, title) values ($1, 'person', 'Chat')`, [id]);
  await db.query(`insert into public.conversation_members (conversation_id, profile_id) values ($1, $2), ($1, $3)`, [id, a, b]);
  return id;
}

async function organisation(db: Db, creator: string) {
  await db.asOwner();
  const id = randomUUID();
  await db.query(
    `insert into public.organisations (id, name, slug, organisation_type, created_by) values ($1, 'Hidden Co', $2, 'employer', $3)`,
    [id, `hidden-co-${short()}`, creator],
  );
  return id;
}

// ---------------------------------------------------------------------------
// 1. Blocks
// ---------------------------------------------------------------------------
describe("blocks are enforced in both directions", () => {
  it("neither side can send a connection request, follow, or re-open a declined request", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const a = await db.createUser();
      const b = await db.createUser();
      await block(db, a, b);
      for (const [from, to] of [[a, b], [b, a]]) {
        await db.as(user(from));
        assert.equal(
          await db.isBlocked(`insert into public.connections (requester_id, addressee_id) values ($1, $2)`, [from, to]),
          true,
          "connection request across a block",
        );
        assert.equal(
          await db.isBlocked(`insert into public.follows (follower_id, person_id) values ($1, $2)`, [from, to]),
          true,
          "follow across a block",
        );
      }
    });
  });

  it("blocking removes the connection and follows in both directions", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const a = await db.createUser();
      const b = await db.createUser();
      await db.asOwner();
      await db.query(`insert into public.connections (requester_id, addressee_id, status) values ($1, $2, 'accepted')`, [a, b]);
      await db.query(`insert into public.follows (follower_id, person_id) values ($1, $2), ($2, $1)`, [a, b]);
      await block(db, a, b);
      await db.asOwner();
      const left = await db.one<{ c: string; f: string }>(
        `select (select count(*) from public.connections where (requester_id, addressee_id) in (($1, $2), ($2, $1))) as c,
                (select count(*) from public.follows where (follower_id, person_id) in (($1, $2), ($2, $1))) as f`,
        [a, b],
      );
      assert.deepEqual(left, { c: "0", f: "0" });
    });
  });

  it("neither side can comment on or react to the other's posts, even posts hidden from them", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const a = await db.createUser();
      const b = await db.createUser();
      const postOfA = await postBy(db, a, "connections");
      const postOfB = await postBy(db, b);
      await block(db, a, b);
      for (const [actor, post] of [[b, postOfA], [a, postOfB]]) {
        await db.as(user(actor));
        assert.equal(
          await db.isBlocked(`insert into public.comments (post_id, author_profile_id, body) values ($1, $2, 'Nice')`, [post, actor]),
          true,
          "comment across a block",
        );
        assert.equal(
          await db.isBlocked(`insert into public.post_reactions (post_id, profile_id) values ($1, $2)`, [post, actor]),
          true,
          "reaction across a block",
        );
      }
    });
  });

  it("neither side can recommend, ask for a recommendation, or endorse a skill", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const a = await db.createUser();
      const b = await db.createUser();
      const skillOfA = await skillOf(db, a);
      const skillOfB = await skillOf(db, b);
      await block(db, a, b);
      for (const [from, to, skill] of [[b, a, skillOfA], [a, b, skillOfB]]) {
        await db.as(user(from));
        assert.equal(
          await db.isBlocked(
            `insert into public.recommendations (from_profile_id, to_profile_id, body) values ($1, $2, 'Reliable site lead')`,
            [from, to],
          ),
          true,
        );
        assert.equal(
          await db.isBlocked(`insert into public.recommendation_requests (from_profile_id, to_profile_id) values ($1, $2)`, [from, to]),
          true,
        );
        assert.equal(
          await db.isBlocked(`insert into public.endorsements (profile_skill_id, endorser_id) values ($1, $2)`, [skill, from]),
          true,
        );
        assert.equal(
          await db.isBlocked(
            `insert into public.skill_verifications (profile_skill_id, kind, verifier_profile_id) values ($1, 'community', $2)`,
            [skill, from],
          ),
          true,
        );
      }
    });
  });

  it("an author cannot keep editing a recommendation about someone who then blocked them", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const a = await db.createUser();
      const b = await db.createUser();
      await db.as(user(b));
      await db.query(`insert into public.recommendations (from_profile_id, to_profile_id, body) values ($1, $2, 'Good work')`, [b, a]);
      await block(db, a, b);
      await db.as(user(b));
      assert.equal(
        await db.isBlocked(`update public.recommendations set body = 'Rewritten' where from_profile_id = $1`, [b]),
        true,
      );
    });
  });

  it("nobody writes into an existing thread across a block, in either direction", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const a = await db.createUser();
      const b = await db.createUser();
      const thread = await threadBetween(db, a, b);
      await db.as(user(b));
      assert.equal(
        (await db.attempt(`insert into public.messages (conversation_id, sender_id, body) values ($1, $2, 'Before the block')`, [thread, b]))
          .error,
        null,
      );
      await block(db, a, b);
      for (const sender of [a, b]) {
        await db.as(user(sender));
        assert.equal(
          await db.isBlocked(`insert into public.messages (conversation_id, sender_id, body) values ($1, $2, 'After')`, [thread, sender]),
          true,
        );
      }
    });
  });

  it("people who have not blocked each other are unaffected", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const a = await db.createUser();
      const b = await db.createUser();
      const c = await db.createUser();
      await block(db, a, c);
      const post = await postBy(db, a);
      const skill = await skillOf(db, a);
      const thread = await threadBetween(db, a, b);
      await db.as(user(b));
      for (const [sql, params] of [
        [`insert into public.connections (requester_id, addressee_id) values ($1, $2)`, [b, a]],
        [`insert into public.follows (follower_id, person_id) values ($1, $2)`, [b, a]],
        [`insert into public.comments (post_id, author_profile_id, body) values ($1, $2, 'Good')`, [post, b]],
        [`insert into public.post_reactions (post_id, profile_id) values ($1, $2)`, [post, b]],
        [`insert into public.recommendations (from_profile_id, to_profile_id, body) values ($1, $2, 'Solid')`, [b, a]],
        [`insert into public.endorsements (profile_skill_id, endorser_id) values ($1, $2)`, [skill, b]],
        [`insert into public.messages (conversation_id, sender_id, body) values ($1, $2, 'Hello')`, [thread, b]],
      ] as const) {
        const result = await db.attempt(sql, [...params]);
        assert.equal(result.error, null, `${sql}: ${result.error?.message}`);
      }
    });
  });

  it("social_blocked answers only for the two people involved", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const a = await db.createUser();
      const b = await db.createUser();
      const outsider = await db.createUser();
      await block(db, a, b);
      await db.as(user(b));
      assert.equal((await db.one<{ v: boolean }>(`select public.social_blocked($1, $2) as v`, [b, a])).v, true);
      await db.as(user(outsider));
      assert.equal((await db.one<{ v: boolean }>(`select public.social_blocked($1, $2) as v`, [a, b])).v, false);
      await db.as(anon);
      assert.equal((await db.one<{ v: boolean }>(`select public.social_blocked($1, $2) as v`, [a, b])).v, false);
    });
  });
});

// ---------------------------------------------------------------------------
// 2. Who viewed me / who searched
// ---------------------------------------------------------------------------
describe("profile owners see counts, never viewer or searcher identities", () => {
  it("profile_views and search_appearances rows are not readable by API roles", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const viewer = await db.createUser();
      await db.asOwner();
      await db.query(`insert into public.profile_views (viewed_profile_id, viewer_profile_id) values ($1, $2)`, [owner, viewer]);
      await db.query(
        `insert into public.search_appearances (profile_id, query, searcher_profile_id) values ($1, 'site engineer pune', $2)`,
        [owner, viewer],
      );
      for (const persona of [user(owner), anon]) {
        await db.as(persona);
        assert.equal((await db.attempt(`select viewer_profile_id from public.profile_views`)).error?.code, "42501");
        assert.equal((await db.attempt(`select searcher_profile_id, query from public.search_appearances`)).error?.code, "42501");
      }
      await db.as(serviceRole);
      assert.equal((await db.query(`select 1 from public.profile_views where viewed_profile_id = $1`, [owner])).length, 1);
    });
  });

  it("the stats functions return the caller's own counts", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const v1 = await db.createUser();
      const v2 = await db.createUser();
      const other = await db.createUser();
      await db.asOwner();
      await db.query(
        `insert into public.profile_views (viewed_profile_id, viewer_profile_id, created_at)
         values ($1, $2, now()), ($1, $3, now()), ($1, $2, now() - interval '40 days'), ($1, null, now()), ($4, $2, now())`,
        [owner, v1, v2, other],
      );
      await db.query(
        `insert into public.search_appearances (profile_id, query, searcher_profile_id, created_at)
         values ($1, 'mason', $2, now()), ($1, 'mason', $3, now() - interval '10 days'), ($4, 'x', $2, now())`,
        [owner, v1, v2, other],
      );
      // A signed-in viewer can still record a view.
      await db.as(user(v2));
      assert.equal(
        (await db.attempt(`insert into public.profile_views (viewed_profile_id, viewer_profile_id) values ($1, $2)`, [other, v2])).error,
        null,
      );
      await db.as(user(owner));
      assert.deepEqual(await db.one(`select * from public.social_profile_view_stats()`), {
        total_views: 4,
        unique_viewers: 2,
        views_last_30_days: 3,
      });
      assert.deepEqual(await db.one(`select * from public.social_search_appearance_stats()`), {
        total_appearances: 2,
        appearances_last_7_days: 1,
        appearances_last_30_days: 2,
      });
      assert.equal(await canExecute(db, "anon", "social_profile_view_stats"), false);
      assert.equal(await canExecute(db, "anon", "social_search_appearance_stats"), false);
    });
  });
});

// ---------------------------------------------------------------------------
// 3. Operator-hidden profiles and organisations
// ---------------------------------------------------------------------------
describe("operator-hidden profiles and organisations hide their dependent rows", () => {
  it("a hidden profile's records, recommendations, comments and reactions are readable only by its owner", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const hidden = await db.createUser();
      const friend = await db.createUser();
      const stranger = await db.createUser();
      const skill = await skillOf(db, hidden);
      const friendPost = await postBy(db, friend);
      await db.asOwner();
      await db.query(`insert into public.profile_certifications (profile_id, name, public_visible) values ($1, 'Scaffold safety', true)`, [hidden]);
      await db.query(`insert into public.profile_education (profile_id, institution) values ($1, 'ITI Pune')`, [hidden]);
      await db.query(`insert into public.profile_services (profile_id, name) values ($1, 'Tiling')`, [hidden]);
      await db.query(`insert into public.evidence_items (profile_id, claim_kind, is_public) values ($1, 'skill', true)`, [hidden]);
      await db.query(`insert into public.work_portfolio_items (profile_id, kind, image_url) values ($1, 'photo', 'a/b.jpg')`, [hidden]);
      await db.query(`insert into public.supervisor_reviews (profile_id, reviewer_name) values ($1, 'R. Shah')`, [hidden]);
      await db.query(`insert into public.skill_passport_facts (profile_id, skill_name) values ($1, 'Tiling')`, [hidden]);
      await db.query(`insert into public.professional_experiences (profile_id, title) values ($1, 'Mason')`, [hidden]);
      await db.query(
        `insert into public.recommendations (from_profile_id, to_profile_id, body) values ($1, $2, 'Given'), ($2, $1, 'Received')`,
        [hidden, friend],
      );
      await db.query(`insert into public.comments (post_id, author_profile_id, body) values ($1, $2, 'From hidden')`, [friendPost, hidden]);
      await db.query(`insert into public.post_reactions (post_id, profile_id) values ($1, $2)`, [friendPost, hidden]);
      await db.query(`insert into public.endorsements (profile_skill_id, endorser_id) values ($1, $2)`, [skill, friend]);
      const friendSkill = await skillOf(db, friend);
      await db.query(`insert into public.endorsements (profile_skill_id, endorser_id) values ($1, $2)`, [friendSkill, hidden]);
      await db.query(`update public.profiles set admin_hidden = true where id = $1`, [hidden]);

      const counts = async () =>
        db.one<Record<string, string>>(
          `select
             (select count(*) from public.profile_skills where profile_id = $1) as skills,
             (select count(*) from public.profile_certifications where profile_id = $1) as certs,
             (select count(*) from public.profile_education where profile_id = $1) as education,
             (select count(*) from public.profile_services where profile_id = $1) as services,
             (select count(*) from public.evidence_items where profile_id = $1) as evidence,
             (select count(*) from public.work_portfolio_items where profile_id = $1) as portfolio,
             (select count(*) from public.supervisor_reviews where profile_id = $1) as supervisor,
             (select count(*) from public.skill_passport_facts where profile_id = $1) as facts,
             (select count(*) from public.professional_experiences where profile_id = $1) as experiences,
             (select count(*) from public.recommendations where from_profile_id = $1 or to_profile_id = $1) as recommendations,
             (select count(*) from public.comments where author_profile_id = $1) as comments,
             (select count(*) from public.post_reactions where profile_id = $1) as reactions,
             (select count(*) from public.endorsements where endorser_id = $1) as endorsements`,
          [hidden],
        );
      const none = {
        skills: "0", certs: "0", education: "0", services: "0", evidence: "0", portfolio: "0", supervisor: "0",
        facts: "0", experiences: "0", recommendations: "0", comments: "0", reactions: "0", endorsements: "0",
      };
      for (const persona of [anon, user(stranger), user(friend)]) {
        await db.as(persona);
        assert.deepEqual(await counts(), none);
      }
      await db.as(user(hidden));
      assert.deepEqual(await counts(), {
        skills: "1", certs: "1", education: "1", services: "1", evidence: "1", portfolio: "1", supervisor: "1",
        facts: "1", experiences: "1", recommendations: "2", comments: "1", reactions: "1", endorsements: "1",
      });
    });
  });

  it("a hidden organisation's services, credentials, products, videos, posts, members and reviews stay with its staff", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const creator = await db.createUser();
      const member = await db.createUser();
      const stranger = await db.createUser();
      const org = await organisation(db, creator);
      await db.asOwner();
      await db.query(`insert into public.organisation_services (organisation_id, name) values ($1, 'Facade work')`, [org]);
      await db.query(
        `insert into public.organisation_credentials (organisation_id, name, category, public_visible) values ($1, 'ISO 9001', 'quality', true)`,
        [org],
      );
      await db.query(
        `insert into public.brand_products (organisation_id, slug, name, application_family) values ($1, $2, 'Tile adhesive', 'adhesives')`,
        [org, `adhesive-${short()}`],
      );
      await db.query(
        `insert into public.organisation_videos (organisation_id, kind, title, youtube_url) values ($1, 'intro', 'Intro', 'https://youtu.be/abc')`,
        [org],
      );
      await db.query(`insert into public.posts (author_organisation_id, body) values ($1, 'Company update')`, [org]);
      await db.query(
        `insert into public.organisation_members (organisation_id, profile_id, org_role, invite_status, member_kind, visibility)
         values ($1, $2, 'member', 'active', 'employee', 'public')`,
        [org, member],
      );
      await db.query(`insert into public.reviews (organisation_id, relationship, rating, body) values ($1, 'verified_client', 4, 'Good')`, [org]);
      await db.query(`update public.organisations set admin_hidden = true where id = $1`, [org]);

      const counts = async () =>
        db.one<Record<string, string>>(
          `select
             (select count(*) from public.organisation_services where organisation_id = $1) as services,
             (select count(*) from public.organisation_credentials where organisation_id = $1) as credentials,
             (select count(*) from public.brand_products where organisation_id = $1) as products,
             (select count(*) from public.organisation_videos where organisation_id = $1) as videos,
             (select count(*) from public.posts where author_organisation_id = $1) as posts,
             (select count(*) from public.organisation_members where organisation_id = $1) as members,
             (select count(*) from public.reviews where organisation_id = $1) as reviews`,
          [org],
        );
      for (const persona of [anon, user(stranger)]) {
        await db.as(persona);
        assert.deepEqual(await counts(), { services: "0", credentials: "0", products: "0", videos: "0", posts: "0", members: "0", reviews: "0" });
      }
      await db.as(user(creator));
      assert.deepEqual(await counts(), { services: "1", credentials: "1", products: "1", videos: "1", posts: "1", members: "1", reviews: "1" });
      // A plain member still sees their own membership row.
      await db.as(user(member));
      assert.equal((await db.query(`select 1 from public.organisation_members where profile_id = $1`, [member])).length, 1);
    });
  });
});

// ---------------------------------------------------------------------------
// 4. Recommendations
// ---------------------------------------------------------------------------
describe("recommendations", () => {
  it("one per author per recipient", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const a = await db.createUser();
      const b = await db.createUser();
      await db.as(user(a));
      await db.query(`insert into public.recommendations (from_profile_id, to_profile_id, body) values ($1, $2, 'First')`, [a, b]);
      const second = await db.attempt(
        `insert into public.recommendations (from_profile_id, to_profile_id, body) values ($1, $2, 'Second')`,
        [a, b],
      );
      assert.equal(second.error?.code, "23505");
    });
  });

  it("the author edits the words, the recipient hides it, and neither can do the other's part", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const author = await db.createUser();
      const recipient = await db.createUser();
      const stranger = await db.createUser();
      await db.as(user(author));
      const rec = await db.one<{ id: string }>(
        `insert into public.recommendations (from_profile_id, to_profile_id, body) values ($1, $2, 'Careful with formwork') returning id`,
        [author, recipient],
      );
      // Author: may edit body, may not hide (status pinned) nor re-point it.
      await db.query(`update public.recommendations set body = 'Careful and quick with formwork', status = 'hidden' where id = $1`, [rec.id]);
      assert.equal(
        (await db.attempt(`update public.recommendations set to_profile_id = $2 where id = $1`, [rec.id, stranger])).error?.code,
        "42501",
      );
      await db.asOwner();
      let row = await db.one<{ body: string; status: string; edited: boolean }>(
        `select body, status, updated_at is not null as edited from public.recommendations where id = $1`,
        [rec.id],
      );
      assert.deepEqual(row, { body: "Careful and quick with formwork", status: "published", edited: true });

      // Recipient: may hide, may not rewrite.
      await db.as(user(recipient));
      await db.query(`update public.recommendations set status = 'hidden', body = 'Forged words' where id = $1`, [rec.id]);
      await db.asOwner();
      row = await db.one(`select body, status, updated_at is not null as edited from public.recommendations where id = $1`, [rec.id]);
      assert.deepEqual(row, { body: "Careful and quick with formwork", status: "hidden", edited: true });

      // Hidden: only the two people see it.
      for (const persona of [anon, user(stranger)]) {
        await db.as(persona);
        assert.equal((await db.query(`select 1 from public.recommendations where id = $1`, [rec.id])).length, 0);
      }
      for (const person of [author, recipient]) {
        await db.as(user(person));
        assert.equal((await db.query(`select 1 from public.recommendations where id = $1`, [rec.id])).length, 1);
      }

      // A stranger can neither edit nor delete it.
      await db.as(user(stranger));
      assert.equal(await db.isBlocked(`update public.recommendations set body = 'x' where id = $1`, [rec.id]), true);
      assert.equal(await db.isBlocked(`delete from public.recommendations where id = $1`, [rec.id]), true);
      // The recipient removes it.
      await db.as(user(recipient));
      assert.equal(await db.isBlocked(`delete from public.recommendations where id = $1`, [rec.id]), false);
    });
  });

  it("the author can delete their own, and cannot insert one already hidden", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const author = await db.createUser();
      const recipient = await db.createUser();
      await db.as(user(author));
      assert.equal(
        (
          await db.attempt(
            `insert into public.recommendations (from_profile_id, to_profile_id, body, status) values ($1, $2, 'x', 'hidden')`,
            [author, recipient],
          )
        ).error?.code,
        "42501",
      );
      const rec = await db.one<{ id: string }>(
        `insert into public.recommendations (from_profile_id, to_profile_id, body) values ($1, $2, 'Punctual') returning id`,
        [author, recipient],
      );
      assert.equal(await db.isBlocked(`delete from public.recommendations where id = $1`, [rec.id]), false);
    });
  });
});

// ---------------------------------------------------------------------------
// 5. Site journals
// ---------------------------------------------------------------------------
type Journal = { id: string; slug: string; owner: string };

async function memberJournal(db: Db, owner: string): Promise<Journal> {
  await db.as(user(owner));
  const slug = `journal-${short()}`;
  const row = await db.one<{ id: string }>(
    `insert into public.site_journals (slug, title, timeline_start_date, owner_id, status, visibility)
     values ($1, 'Villa build', '2026-01-05', $2, 'draft', 'public') returning id`,
    [slug, owner],
  );
  return { id: row.id, slug, owner };
}

async function setJournal(db: Db, id: string, patch: { status?: string; moderation?: string }) {
  await db.asOwner();
  if (patch.status) await db.query(`update public.site_journals set status = $2 where id = $1`, [id, patch.status]);
  if (patch.moderation) await db.query(`update public.site_journals set moderation_status = $2 where id = $1`, [id, patch.moderation]);
}

async function invite(db: Db, journal: Journal, person: string) {
  await db.as(user(journal.owner));
  await db.query(`insert into public.site_journal_contributors (journal_id, profile_id, role) values ($1, $2, 'Site engineer')`, [
    journal.id,
    person,
  ]);
}

async function accept(db: Db, journal: Journal, person: string) {
  await db.as(user(person));
  await db.query(`update public.site_journal_contributors set status = 'accepted' where journal_id = $1 and profile_id = $2`, [
    journal.id,
    person,
  ]);
}

const ENTRY_SQL = `insert into public.site_journal_entries (journal_id, week_number, entry_type, title, content, created_by)
                   values ($1, 1, 'Execution Update', 'Footings', 'Footings poured.', $2) returning id`;

describe("site journals: operator-only columns and status", () => {
  it("a member's new journal is a clean draft with an owner row, whatever was sent", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      await db.as(user(owner));
      for (const column of ["featured", "moderation_status", "health_status", "ai_summary"]) {
        const value = column === "featured" ? "true" : column === "ai_summary" ? "'Forged AI text'" : "'clean'";
        const result = await db.attempt(
          `insert into public.site_journals (slug, title, timeline_start_date, owner_id, status, ${column})
           values ($1, 'T', '2026-01-01', $2, 'draft', ${value})`,
          [`j-${short()}`, owner],
        );
        assert.equal(result.error?.code, "42501", column);
      }
      // Asking for "published" on insert still yields a draft.
      const forced = await db.one<{ status: string }>(
        `insert into public.site_journals (slug, title, timeline_start_date, owner_id, status)
         values ($1, 'T', '2026-01-01', $2, 'published') returning status`,
        [`j-${short()}`, owner],
      );
      assert.equal(forced.status, "draft");
      const journal = await memberJournal(db, owner);
      await db.asOwner();
      const row = await db.one(
        `select status, featured, moderation_status, health_status, ai_summary from public.site_journals where id = $1`,
        [journal.id],
      );
      assert.deepEqual(row, { status: "draft", featured: false, moderation_status: "clean", health_status: "stable", ai_summary: null });
      const owners = await db.query(`select status, badge from public.site_journal_contributors where journal_id = $1`, [journal.id]);
      assert.deepEqual(owners, [{ status: "accepted", badge: "Owner" }]);
    });
  });

  it("the owner cannot write operator columns, the slug or the owner", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const other = await db.createUser();
      const journal = await memberJournal(db, owner);
      await db.as(user(owner));
      for (const [column, value] of [
        ["featured", true],
        ["moderation_status", "clean"],
        ["health_status", "delay_risk"],
        ["ai_summary", "Forged"],
        ["slug", "taken-over"],
        ["owner_id", other],
        ["created_at", "2020-01-01"],
      ] as const) {
        const result = await db.attempt(`update public.site_journals set ${column} = $2 where id = $1`, [journal.id, value]);
        assert.equal(result.error?.code, "42501", column);
      }
    });
  });

  it("the only owner status change is draft to pending_review", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const journal = await memberJournal(db, owner);
      await db.as(user(owner));
      assert.equal(await db.isBlocked(`update public.site_journals set status = 'published' where id = $1`, [journal.id]), true);
      assert.equal(await db.isBlocked(`update public.site_journals set status = 'pending_review' where id = $1`, [journal.id]), false);
      assert.equal(await db.isBlocked(`update public.site_journals set status = 'draft' where id = $1`, [journal.id]), true);
      assert.equal(await db.isBlocked(`update public.site_journals set status = 'published' where id = $1`, [journal.id]), true);
      for (const status of ["published", "archived"]) {
        await setJournal(db, journal.id, { status });
        await db.as(user(owner));
        for (const target of ["draft", "pending_review"]) {
          assert.equal(
            await db.isBlocked(`update public.site_journals set status = $2 where id = $1`, [journal.id, target]),
            true,
            `${status} -> ${target}`,
          );
        }
        assert.equal(await db.isBlocked(`update public.site_journals set title = 'Renamed' where id = $1`, [journal.id]), true);
      }
    });
  });

  it("the owner edits descriptive fields while draft or in review, and deletes only a draft", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const stranger = await db.createUser();
      const journal = await memberJournal(db, owner);
      await db.as(user(owner));
      await db.query(
        `update public.site_journals set title = 'Villa fit-out', city = 'Pune', visibility = 'unlisted', tags = '{tiles}' where id = $1`,
        [journal.id],
      );
      await db.query(`update public.site_journals set status = 'pending_review' where id = $1`, [journal.id]);
      assert.equal(await db.isBlocked(`update public.site_journals set description = 'Scope' where id = $1`, [journal.id]), false);
      assert.equal(await db.isBlocked(`delete from public.site_journals where id = $1`, [journal.id]), true, "pending_review is not deletable");

      const draft = await memberJournal(db, owner);
      await db.as(user(draft.owner));
      await db.query(ENTRY_SQL, [draft.id, owner]);
      await db.as(user(stranger));
      assert.equal(await db.isBlocked(`delete from public.site_journals where id = $1`, [draft.id]), true);
      await db.as(user(owner));
      assert.equal(await db.isBlocked(`delete from public.site_journals where id = $1`, [draft.id]), false);
      await db.asOwner();
      assert.equal((await db.query(`select 1 from public.site_journal_entries where journal_id = $1`, [draft.id])).length, 0);
      assert.equal((await db.query(`select 1 from public.site_journal_contributors where journal_id = $1`, [draft.id])).length, 0);
    });
  });

  it("operators (service role) still publish, feature and summarise", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const journal = await memberJournal(db, owner);
      await db.as(serviceRole);
      await db.query(
        `update public.site_journals set status = 'published', featured = true, ai_summary = 'AI-assisted, evidence-only summary.' where id = $1`,
        [journal.id],
      );
      await db.asOwner();
      const row = await db.one(`select status, featured from public.site_journals where id = $1`, [journal.id]);
      assert.deepEqual(row, { status: "published", featured: true });
    });
  });
});

describe("site journals: contributors join by invitation", () => {
  it("only the owner invites; an invitation is not membership until accepted", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const invitee = await db.createUser();
      const third = await db.createUser();
      const journal = await memberJournal(db, owner);
      await invite(db, journal, invitee);

      // The invitee cannot add others, cannot read the draft and cannot write yet.
      await db.as(user(invitee));
      assert.equal(
        await db.isBlocked(`insert into public.site_journal_contributors (journal_id, profile_id) values ($1, $2)`, [journal.id, third]),
        true,
      );
      assert.equal((await db.query(`select 1 from public.site_journals where id = $1`, [journal.id])).length, 0);
      assert.equal(await db.isBlocked(ENTRY_SQL, [journal.id, invitee]), true);
      const invitations = await db.query<{ journal_id: string; slug: string; title: string }>(
        `select journal_id, slug, title from public.journal_my_invitations()`,
      );
      assert.deepEqual(invitations, [{ journal_id: journal.id, slug: journal.slug, title: "Villa build" }]);

      // The owner cannot accept on the invitee's behalf.
      await db.as(user(owner));
      assert.equal(
        await db.isBlocked(`update public.site_journal_contributors set status = 'accepted' where profile_id = $1`, [invitee]),
        true,
      );

      await accept(db, journal, invitee);
      await db.as(user(invitee));
      assert.equal((await db.query(`select 1 from public.site_journals where id = $1`, [journal.id])).length, 1);
      assert.equal((await db.attempt(ENTRY_SQL, [journal.id, invitee])).error, null);
      // An accepted contributor still cannot invite.
      assert.equal(
        await db.isBlocked(`insert into public.site_journal_contributors (journal_id, profile_id) values ($1, $2)`, [journal.id, third]),
        true,
      );
      await db.asOwner();
      const row = await db.one(
        `select status, badge, invited_by = $2 as by_owner, accepted_at is not null as accepted
         from public.site_journal_contributors where journal_id = $1 and profile_id = $3`,
        [journal.id, owner, invitee],
      );
      assert.deepEqual(row, { status: "accepted", badge: "Contributor", by_owner: true, accepted: true });
    });
  });

  it("invitations are refused across a block and for hidden profiles, and are not public", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const blocker = await db.createUser();
      const hidden = await db.createUser();
      const invitee = await db.createUser();
      const journal = await memberJournal(db, owner);
      await block(db, blocker, owner);
      await db.asOwner();
      await db.query(`update public.profiles set admin_hidden = true where id = $1`, [hidden]);
      await db.as(user(owner));
      for (const person of [blocker, hidden]) {
        assert.equal(
          await db.isBlocked(`insert into public.site_journal_contributors (journal_id, profile_id) values ($1, $2)`, [journal.id, person]),
          true,
        );
      }
      await invite(db, journal, invitee);
      await setJournal(db, journal.id, { status: "published" });
      await db.as(anon);
      const visible = await db.query<{ profile_id: string }>(
        `select profile_id from public.site_journal_contributors where journal_id = $1`,
        [journal.id],
      );
      assert.deepEqual(visible.map((row) => row.profile_id), [owner], "pending invitations are not listed publicly");
    });
  });

  it("the owner removes a contributor, a contributor leaves, an invitee declines, and the owner row stays", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const removed = await db.createUser();
      const leaver = await db.createUser();
      const decliner = await db.createUser();
      const journal = await memberJournal(db, owner);
      for (const person of [removed, leaver, decliner]) await invite(db, journal, person);
      await accept(db, journal, removed);
      await accept(db, journal, leaver);

      // A contributor cannot remove someone else or the owner.
      await db.as(user(leaver));
      assert.equal(
        await db.isBlocked(`delete from public.site_journal_contributors where journal_id = $1 and profile_id = $2`, [journal.id, removed]),
        true,
      );
      assert.equal(
        await db.isBlocked(`delete from public.site_journal_contributors where journal_id = $1 and profile_id = $2`, [journal.id, owner]),
        true,
      );
      assert.equal(
        await db.isBlocked(`delete from public.site_journal_contributors where journal_id = $1 and profile_id = $2`, [journal.id, leaver]),
        false,
      );
      await db.as(user(decliner));
      assert.equal(
        await db.isBlocked(`delete from public.site_journal_contributors where journal_id = $1 and profile_id = $2`, [journal.id, decliner]),
        false,
      );
      await db.as(user(owner));
      assert.equal(
        await db.isBlocked(`delete from public.site_journal_contributors where journal_id = $1 and profile_id = $2`, [journal.id, removed]),
        false,
      );
      assert.equal(
        await db.isBlocked(`delete from public.site_journal_contributors where journal_id = $1 and profile_id = $2`, [journal.id, owner]),
        true,
      );
      await db.as(user(removed));
      assert.equal(await db.isBlocked(ENTRY_SQL, [journal.id, removed]), true, "a removed contributor cannot post");
      await db.asOwner();
      const left = await db.query<{ profile_id: string }>(`select profile_id from public.site_journal_contributors where journal_id = $1`, [
        journal.id,
      ]);
      assert.deepEqual(left.map((row) => row.profile_id), [owner]);
    });
  });
});

describe("site journals: entries", () => {
  it("members cannot write AI-labelled or moderation columns, nor post AI observations", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const journal = await memberJournal(db, owner);
      await db.as(user(owner));
      for (const [column, value] of [
        ["ai_insight", "'Forged insight'"],
        ["moderation_status", "'clean'"],
        ["related_discussion_ids", "'{thread-1}'"],
      ]) {
        const result = await db.attempt(
          `insert into public.site_journal_entries (journal_id, week_number, entry_type, title, content, created_by, ${column})
           values ($1, 1, 'Execution Update', 'T', 'C', $2, ${value})`,
          [journal.id, owner],
        );
        assert.equal(result.error?.code, "42501", column);
      }
      assert.equal(
        await db.isBlocked(
          `insert into public.site_journal_entries (journal_id, week_number, entry_type, title, content, created_by)
           values ($1, 1, 'AI Observation', 'T', 'C', $2)`,
          [journal.id, owner],
        ),
        true,
      );
      const entry = await db.one<{ id: string }>(ENTRY_SQL, [journal.id, owner]);
      for (const [column, value] of [["ai_insight", "Forged"], ["moderation_status", "clean"], ["created_by", owner]] as const) {
        const result = await db.attempt(`update public.site_journal_entries set ${column} = $2 where id = $1`, [entry.id, value]);
        assert.equal(result.error?.code, "42501", column);
      }
    });
  });

  it("no entries in an archived or restricted journal", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const archived = await memberJournal(db, owner);
      await setJournal(db, archived.id, { status: "archived" });
      const restricted = await memberJournal(db, owner);
      await setJournal(db, restricted.id, { moderation: "restricted" });
      await db.as(user(owner));
      assert.equal(await db.isBlocked(ENTRY_SQL, [archived.id, owner]), true);
      assert.equal(await db.isBlocked(ENTRY_SQL, [restricted.id, owner]), true);
    });
  });

  it("authors edit and delete their own entries while the journal is open; the owner may delete any", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const contributor = await db.createUser();
      const journal = await memberJournal(db, owner);
      await invite(db, journal, contributor);
      await accept(db, journal, contributor);
      await db.as(user(contributor));
      const theirs = await db.one<{ id: string }>(ENTRY_SQL, [journal.id, contributor]);
      await db.as(user(owner));
      const ownersEntry = await db.one<{ id: string }>(ENTRY_SQL, [journal.id, owner]);

      // An operator wrote an AI note on the contributor's entry.
      await db.as(serviceRole);
      await db.query(`update public.site_journal_entries set ai_insight = 'AI-assisted note' where id = $1`, [theirs.id]);

      await db.as(user(owner));
      assert.equal(
        await db.isBlocked(`update public.site_journal_entries set content = 'Owner rewrites it' where id = $1`, [theirs.id]),
        true,
        "the owner cannot rewrite a contributor's words",
      );
      await db.as(user(contributor));
      assert.equal(await db.isBlocked(`update public.site_journal_entries set title = 'x' where id = $1`, [ownersEntry.id]), true);
      assert.equal(await db.isBlocked(`delete from public.site_journal_entries where id = $1`, [ownersEntry.id]), true);
      await db.query(`update public.site_journal_entries set content = 'Footings poured and cured.', week_number = 2 where id = $1`, [
        theirs.id,
      ]);
      await db.asOwner();
      const edited = await db.one(`select content, week_number, ai_insight from public.site_journal_entries where id = $1`, [theirs.id]);
      assert.deepEqual(edited, { content: "Footings poured and cured.", week_number: 2, ai_insight: null });

      await db.as(user(owner));
      assert.equal(await db.isBlocked(`delete from public.site_journal_entries where id = $1`, [theirs.id]), false);

      await setJournal(db, journal.id, { status: "archived" });
      await db.as(user(owner));
      assert.equal(await db.isBlocked(`update public.site_journal_entries set title = 'Late fix' where id = $1`, [ownersEntry.id]), true);
      assert.equal(await db.isBlocked(`delete from public.site_journal_entries where id = $1`, [ownersEntry.id]), true);
    });
  });
});

describe("site journals: field notes", () => {
  async function publishedWithEntries(db: Db) {
    const owner = await db.createUser();
    const reader = await db.createUser();
    const journal = await memberJournal(db, owner);
    await db.as(user(owner));
    const first = await db.one<{ id: string }>(ENTRY_SQL, [journal.id, owner]);
    const second = await db.one<{ id: string }>(ENTRY_SQL, [journal.id, owner]);
    await setJournal(db, journal.id, { status: "published" });
    return { owner, reader, journal, first: first.id, second: second.id };
  }

  it("replies stay one level deep and on the same entry", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const fx = await publishedWithEntries(db);
      await db.as(user(fx.reader));
      const root = await db.one<{ id: string }>(
        `insert into public.site_journal_field_notes (entry_id, author_id, content) values ($1, $2, 'Root') returning id`,
        [fx.first, fx.reader],
      );
      const reply = await db.one<{ id: string }>(
        `insert into public.site_journal_field_notes (entry_id, parent_id, author_id, content) values ($1, $2, $3, 'Reply') returning id`,
        [fx.first, root.id, fx.reader],
      );
      assert.equal(
        await db.isBlocked(
          `insert into public.site_journal_field_notes (entry_id, parent_id, author_id, content) values ($1, $2, $3, 'Deeper')`,
          [fx.first, reply.id, fx.reader],
        ),
        true,
      );
      assert.equal(
        await db.isBlocked(
          `insert into public.site_journal_field_notes (entry_id, parent_id, author_id, content) values ($1, $2, $3, 'Other entry')`,
          [fx.second, root.id, fx.reader],
        ),
        true,
      );
    });
  });

  it("the only edit is removal, which scrubs the text and cannot be undone", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const fx = await publishedWithEntries(db);
      await db.as(user(fx.reader));
      const note = await db.one<{ id: string }>(
        `insert into public.site_journal_field_notes (entry_id, author_id, content) values ($1, $2, 'Call me on 98xxxxxx') returning id`,
        [fx.first, fx.reader],
      );
      assert.equal(await db.isBlocked(`update public.site_journal_field_notes set content = 'Edited' where id = $1`, [note.id]), true);
      assert.equal(
        (await db.attempt(`update public.site_journal_field_notes set entry_id = $2 where id = $1`, [note.id, fx.second])).error?.code,
        "42501",
      );
      await db.query(`update public.site_journal_field_notes set deleted_at = now() where id = $1`, [note.id]);
      await db.asOwner();
      assert.deepEqual(await db.one(`select content, deleted_at is not null as removed from public.site_journal_field_notes where id = $1`, [note.id]), {
        content: "Removed",
        removed: true,
      });
      await db.as(user(fx.reader));
      assert.equal(await db.isBlocked(`update public.site_journal_field_notes set deleted_at = null where id = $1`, [note.id]), true);
    });
  });
});

describe("site journals: link-only readers", () => {
  it("a reader of an unlisted journal can remove the note they wrote", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const reader = await db.createUser();
      const journal = await memberJournal(db, owner);
      await db.as(user(owner));
      await db.query(`update public.site_journals set visibility = 'unlisted' where id = $1`, [journal.id]);
      const entry = await db.one<{ id: string }>(ENTRY_SQL, [journal.id, owner]);
      await setJournal(db, journal.id, { status: "published" });
      await db.as(user(reader));
      const note = await db.one<{ id: string }>(
        `insert into public.site_journal_field_notes (entry_id, author_id, content) values ($1, $2, 'Seen this too') returning id`,
        [entry.id, reader],
      );
      assert.equal(
        await db.isBlocked(`update public.site_journal_field_notes set deleted_at = now() where id = $1 and author_id = $2`, [note.id, reader]),
        false,
      );
      // Other people's notes on that journal stay unlisted for them.
      const other = await db.createUser();
      await db.as(user(other));
      assert.equal((await db.query(`select 1 from public.site_journal_field_notes where id = $1`, [note.id])).length, 0);
    });
  });
});

describe("site journals of an operator-hidden owner", () => {
  it("are not readable by outsiders, through the tables or by slug", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await db.createUser();
      const journal = await memberJournal(db, owner);
      await setJournal(db, journal.id, { status: "published" });
      await db.as(anon);
      assert.equal((await db.query(`select 1 from public.journal_get_by_slug($1)`, [journal.slug])).length, 1);
      await db.asOwner();
      await db.query(`update public.profiles set admin_hidden = true where id = $1`, [owner]);
      await db.as(anon);
      assert.equal((await db.query(`select 1 from public.site_journals where id = $1`, [journal.id])).length, 0);
      assert.equal((await db.query(`select 1 from public.journal_get_by_slug($1)`, [journal.slug])).length, 0);
      await db.as(user(owner));
      assert.equal((await db.query(`select 1 from public.site_journals where id = $1`, [journal.id])).length, 1);
    });
  });
});

describe("new function privileges", () => {
  const TRIGGERS = [
    "social_block_cascade",
    "social_recommendation_guard",
    "journal_site_journal_guard",
    "journal_owner_row",
    "journal_contributor_guard",
    "journal_entry_guard",
    "journal_field_note_guard",
  ];
  for (const fn of TRIGGERS) {
    it(`trigger function ${fn} is not exposed as an RPC`, async (t) => {
      if (!available) return t.skip(SKIP_REASON);
      await withRollback(async (db) => {
        assert.equal(await canExecute(db, "anon", fn), false);
        assert.equal(await canExecute(db, "authenticated", fn), false);
      });
    });
  }

  it("journal_my_invitations and journal_note_parent_ok are signed-in only", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      assert.equal(await canExecute(db, "anon", "journal_my_invitations"), false);
      assert.equal(await canExecute(db, "anon", "journal_note_parent_ok"), false);
      assert.equal(await canExecute(db, "authenticated", "journal_my_invitations"), true);
    });
  });
});
