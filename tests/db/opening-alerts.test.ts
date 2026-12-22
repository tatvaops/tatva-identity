import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, describe, it } from "node:test";
import { anon, canExecute, databaseAvailable, type Db, SKIP_REASON, user, withRollback } from "./harness";
import {
  ALERT_TEXT_ALIASES,
  alertKeywordText,
  alertMatchesListing,
  alertPlaceText,
  listingAlertTexts,
  parseOpeningAlertInput,
  type AlertListing,
  type OpeningAlertKeys,
} from "../../src/lib/domain/opening-alerts";
import { CITY_ALIASES } from "../../src/lib/domain/opening-fit";

/**
 * Job and gig alerts (supabase/migrations/20261223090000_opening_alerts.sql).
 * What the database itself enforces, whatever the app does: who owns an
 * alert, the caps, who a new opening may reach, what is never sent, and that
 * its word rules are the app's word rules.
 */

let available = false;
before(async () => {
  available = await databaseAvailable();
});

function short() {
  return randomUUID().slice(0, 8);
}

type AlertInput = { kind?: "job" | "gig" | "any"; keyword?: string | null; place?: string | null; employmentType?: string | null };

function keysFor(input: AlertInput): OpeningAlertKeys {
  const parsed = parseOpeningAlertInput({ kind: input.kind ?? "any", ...input });
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.value;
}

const INSERT_ALERT = `insert into public.opening_alerts (profile_id, kind, keyword, keyword_stems, place, place_norm, employment_type)
                      values ($1, $2, $3, $4, $5, $6, $7) returning id`;

function alertParams(owner: string, keys: OpeningAlertKeys) {
  return [owner, keys.kind, keys.keyword, keys.keywordStems, keys.place, keys.placeNorm, keys.employmentType];
}

/** Saves an alert as its owner, through RLS and the guard. */
async function saveAlert(db: Db, owner: string, input: AlertInput): Promise<string> {
  await db.as(user(owner));
  return (await db.one<{ id: string }>(INSERT_ALERT, alertParams(owner, keysFor(input)))).id;
}

async function trySaveAlert(db: Db, owner: string, input: AlertInput) {
  await db.as(user(owner));
  return db.attempt(INSERT_ALERT, alertParams(owner, keysFor(input)));
}

async function person(db: Db, name: string) {
  return db.createUser({ fullName: `${name} ${short()}` });
}

/** An organisation its creator owns. Unchecked ones are two days old unless told otherwise. */
async function organisation(db: Db, creator: string, options: { checked?: boolean; ageDays?: number; name?: string } = {}) {
  await db.asOwner();
  const id = randomUUID();
  await db.query(
    `insert into public.organisations (id, name, slug, organisation_type, created_by, gst_verified, created_at)
     values ($1, $2, $3, 'employer', $4, $5, now() - make_interval(days => $6))`,
    [id, options.name ?? "Shree Interiors", `alerts-${short()}`, creator, options.checked ?? false, options.ageDays ?? 2],
  );
  await db.query(
    `insert into public.organisation_members (organisation_id, profile_id, org_role, invite_status) values ($1, $2, 'owner', 'active')`,
    [id, creator],
  );
  return id;
}

type JobFields = { title?: string; skills?: string[]; city?: string | null; locality?: string | null; employmentType?: string };

/** Publishes a job as a member of staff, the way the app does. */
async function postJob(db: Db, poster: string, org: string, fields: JobFields = {}) {
  await db.as(user(poster));
  const row = await db.one<{ id: string }>(
    `insert into public.job_posts (organisation_id, title, skills, city, locality, employment_type, recruiter_profile_id)
     values ($1, $2, $3, $4, $5, $6, $7) returning id`,
    [
      org,
      fields.title ?? "Carpenter",
      fields.skills ?? [],
      fields.city === undefined ? "Pune" : fields.city,
      fields.locality ?? null,
      fields.employmentType ?? "contract",
      poster,
    ],
  );
  return row.id;
}

type GigFields = { title?: string; trade?: string | null; siteName?: string | null; seats?: number | null };

async function postGig(db: Db, poster: string, org: string, fields: GigFields = {}) {
  await db.as(user(poster));
  const row = await db.one<{ id: string }>(
    `insert into public.gig_posts (organisation_id, title, trade, site_name, seats) values ($1, $2, $3, $4, $5) returning id`,
    [org, fields.title ?? "Shuttering team", fields.trade ?? "Carpentry", fields.siteName ?? "Skyline Towers, Pune", fields.seats ?? 4],
  );
  return row.id;
}

type Notice = { title: string; body: string | null; href: string | null; read_at: string | null };

async function notices(db: Db, profile: string): Promise<Notice[]> {
  await db.asOwner();
  return db.query<Notice>(
    `select title, body, href, read_at from public.notifications
     where profile_id = $1 and kind = 'opening_alert' order by title, href`,
    [profile],
  );
}

async function deliveries(db: Db, profile: string) {
  await db.asOwner();
  return db.query<{ listing_kind: string; listing_id: string; notified: boolean }>(
    `select listing_kind, listing_id, notified from public.opening_alert_deliveries where profile_id = $1 order by listing_id`,
    [profile],
  );
}

async function deliveredFor(db: Db, listingId: string) {
  await db.asOwner();
  return db.query<{ profile_id: string }>(`select profile_id from public.opening_alert_deliveries where listing_id = $1`, [listingId]);
}

describe("opening alerts: saving", () => {
  it("keeps an alert private to its owner, with its key words in a fixed order", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Ravi");
      const other = await person(db, "Imran");
      await db.as(user(owner));
      const id = (
        await db.one<{ id: string }>(INSERT_ALERT, [owner, "gig", "Shuttering carpenter", ["shutter", "carpent", "shutter"], "Pune", "pune", null])
      ).id;
      const mine = await db.one<{ keyword_stems: string[] }>(`select keyword_stems from public.opening_alerts where id = $1`, [id]);
      assert.deepEqual(mine.keyword_stems, ["carpent", "shutter"]);

      await db.as(user(other));
      assert.equal((await db.query(`select id from public.opening_alerts where id = $1`, [id])).length, 0);
      assert.equal(await db.isBlocked(`update public.opening_alerts set paused = true where id = $1`, [id]), true);
      assert.equal(await db.isBlocked(`delete from public.opening_alerts where id = $1`, [id]), true);
      assert.equal(
        await db.isBlocked(INSERT_ALERT, [owner, "gig", "Carpenter", ["carpent"], null, null, null]),
        true,
        "a member cannot save an alert for someone else",
      );

      await db.as(anon);
      assert.equal((await db.attempt(`select id from public.opening_alerts`)).error?.code, "42501");

      await db.as(user(owner));
      assert.equal(await db.isBlocked(`update public.opening_alerts set profile_id = $2 where id = $1`, [id, other]), true);
      assert.equal(await db.isBlocked(`update public.opening_alerts set created_at = now() - interval '9 days' where id = $1`, [id]), true);
      assert.equal((await db.attempt(`update public.opening_alerts set paused = true where id = $1`, [id])).rowCount, 1);
      assert.equal((await db.attempt(`delete from public.opening_alerts where id = $1`, [id])).rowCount, 1);
    });
  });

  it("refuses a sixth alert and the same search twice", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Sunita");
      for (const keyword of ["Carpenter", "Electrician", "Plumber", "Mason", "Painter"]) {
        await saveAlert(db, owner, { keyword, place: "Pune" });
      }
      const sixth = await trySaveAlert(db, owner, { keyword: "Welder", place: "Pune" });
      assert.equal(sixth.error?.code, "P0001");
      assert.match(sixth.error?.message ?? "", /opening_alerts_limit/);

      const other = await person(db, "Kiran");
      await saveAlert(db, other, { kind: "gig", keyword: "Shuttering carpenter", place: "Pune" });
      const again = await trySaveAlert(db, other, { kind: "gig", keyword: "carpenter shuttering", place: "Poona" });
      assert.equal(again.error?.code, "23505");
      // A different kind or job type is a different search.
      assert.equal((await trySaveAlert(db, other, { kind: "job", keyword: "Shuttering carpenter", place: "Pune" })).error, null);
    });
  });

  it("refuses keys the app would never write", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Asha");
      await db.as(user(owner));
      const refused = [
        [owner, "gig", "Carpenter", ["Carpent"], null, null, null],
        [owner, "gig", "Carpenter", ["carpent"], null, null, "contract"],
        [owner, "gig", "Carpenter", [], null, null, null],
        [owner, "gig", null, ["carpent"], null, null, null],
        [owner, "gig", null, [], "Pune", null, null],
        [owner, "gig", null, [], null, null, null],
        [owner, "any", "a b c d e", ["aa", "bb", "cc", "dd", "ee"], null, null, null],
        [owner, "gig", "Carpenter", [""], null, null, null],
        [owner, "both", "Carpenter", ["carpent"], null, null, null],
        [owner, "gig", null, [], "Pune", "pune%", null],
      ];
      for (const params of refused) {
        const result = await db.attempt(INSERT_ALERT, params);
        assert.equal(result.error?.code, "23514", JSON.stringify(params));
      }
    });
  });
});

describe("opening alerts: a new opening", () => {
  it("notifies each matching member once, in the opening's own words", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const poster = await person(db, "Mehta");
      const org = await organisation(db, poster, { checked: true, name: "Shree Interiors" });
      const match = await person(db, "Ravi");
      const electrician = await person(db, "Imran");
      const paused = await person(db, "Kiran");
      const gigsOnly = await person(db, "Asha");
      const elsewhere = await person(db, "Joseph");
      await saveAlert(db, match, { keyword: "Carpentry", place: "Pune" });
      await saveAlert(db, match, { keyword: "Carpenter" });
      await saveAlert(db, electrician, { keyword: "Electrician", place: "Pune" });
      const pausedId = await saveAlert(db, paused, { keyword: "Carpenter" });
      await db.query(`update public.opening_alerts set paused = true where id = $1`, [pausedId]);
      await saveAlert(db, gigsOnly, { kind: "gig", keyword: "Carpenter" });
      await saveAlert(db, elsewhere, { keyword: "Carpenter", place: "Navi Mumbai" });

      const job = await postJob(db, poster, org, { title: "Carpenter", skills: ["Shuttering"], city: "Pune", locality: "Kharadi" });

      assert.deepEqual(await notices(db, match), [
        {
          title: "New job: Carpenter",
          body: "Shree Interiors · Pune. Matches your alert “Carpentry in Pune”.",
          href: `/jobs/${job}`,
          read_at: null,
        },
      ]);
      assert.deepEqual(await deliveries(db, match), [{ listing_kind: "job", listing_id: job, notified: true }]);
      for (const nobody of [electrician, paused, gigsOnly, elsewhere]) {
        assert.deepEqual(await notices(db, nobody), []);
        assert.deepEqual(await deliveries(db, nobody), []);
      }

      // Each member reads only their own deliveries, and cannot write one.
      await db.as(user(match));
      assert.equal((await db.query(`select listing_id from public.opening_alert_deliveries`)).length, 1);
      await db.as(user(electrician));
      assert.equal((await db.query(`select listing_id from public.opening_alert_deliveries`)).length, 0);
      assert.equal(
        await db.isBlocked(
          `insert into public.opening_alert_deliveries (profile_id, listing_kind, listing_id, organisation_id, notified)
           values ($1, 'job', $2, $3, true)`,
          [electrician, job, org],
        ),
        true,
      );
    });
  });

  it("finds a trade's work and a city inside a gig's site, and keeps Navi Mumbai apart", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const poster = await person(db, "Mehta");
      const org = await organisation(db, poster, { checked: true });
      const tiler = await person(db, "Ravi");
      const mumbai = await person(db, "Imran");
      const plumber = await person(db, "Kiran");
      await saveAlert(db, tiler, { kind: "gig", keyword: "Tiler", place: "Pune" });
      await saveAlert(db, mumbai, { keyword: "Tiling", place: "Mumbai" });
      await saveAlert(db, plumber, { keyword: "Plumber" });

      const pune = await postGig(db, poster, org, { title: "Bathroom floors", trade: "Floor tiling", siteName: "Skyline Towers, Kharadi, Pune 411014" });
      const navi = await postGig(db, poster, org, { title: "Lobby floors", trade: "Tiling", siteName: "Sector 15, Vashi, Navi Mumbai" });
      const plumbing = await postJob(db, poster, org, { title: "Plumbing supervisor", city: "Thane" });

      assert.deepEqual((await deliveries(db, tiler)).map((row) => row.listing_id), [pune]);
      assert.deepEqual(await deliveries(db, mumbai), []);
      assert.deepEqual((await deliveries(db, plumber)).map((row) => row.listing_id), [plumbing]);
      assert.equal((await notices(db, tiler))[0]?.title, "New gig: Bathroom floors");
      assert.equal((await deliveredFor(db, navi)).length, 0);
    });
  });

  it("never reaches the poster, the organisation's own people, or people with a block or mute", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const poster = await person(db, "Mehta");
      const org = await organisation(db, poster, { checked: true });
      const staff = await person(db, "Staff");
      const blocker = await person(db, "Blocker");
      const blocked = await person(db, "Blocked");
      const muter = await person(db, "Muter");
      const hidden = await person(db, "Hidden");
      const reader = await person(db, "Reader");
      for (const id of [poster, staff, blocker, blocked, muter, hidden, reader]) {
        await saveAlert(db, id, { keyword: "Carpenter" });
      }
      await db.asOwner();
      await db.query(
        `insert into public.organisation_members (organisation_id, profile_id, org_role, invite_status) values ($1, $2, 'recruiter', 'active')`,
        [org, staff],
      );
      await db.query(`insert into public.profile_blocks (blocker_id, blocked_id) values ($1, $2)`, [blocker, poster]);
      await db.query(`insert into public.profile_blocks (blocker_id, blocked_id) values ($1, $2)`, [poster, blocked]);
      await db.query(`insert into public.profile_mutes (muter_id, muted_id) values ($1, $2)`, [muter, poster]);
      await db.query(`update public.profiles set admin_hidden = true where id = $1`, [hidden]);

      const job = await postJob(db, poster, org);
      assert.deepEqual(
        (await deliveredFor(db, job)).map((row) => row.profile_id),
        [reader],
      );
    });
  });

  it("caps alert notifications at five a day, then sends one summary", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const poster = await person(db, "Mehta");
      const org = await organisation(db, poster, { checked: true });
      const member = await person(db, "Ravi");
      await saveAlert(db, member, { keyword: "Carpenter" });
      for (let index = 0; index < 7; index += 1) {
        await postJob(db, poster, org, { title: `Carpenter ${index + 1}` });
      }
      const rows = await deliveries(db, member);
      assert.equal(rows.length, 7);
      assert.equal(rows.filter((row) => row.notified).length, 5);
      const sent = await notices(db, member);
      assert.equal(sent.length, 6);
      assert.deepEqual(
        sent.filter((notice) => notice.href === "/jobs/alerts").map((notice) => notice.title),
        ["More new openings match your alerts"],
      );
    });
  });

  it("keeps a new unchecked organisation quiet on its first day, then to three openings a day", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const poster = await person(db, "Mehta");
      const member = await person(db, "Ravi");
      await saveAlert(db, member, { keyword: "Carpenter" });

      const brandNew = await organisation(db, poster, { ageDays: 0 });
      assert.equal((await deliveredFor(db, await postJob(db, poster, brandNew))).length, 0);

      const unchecked = await organisation(db, poster, { ageDays: 2 });
      const reached: number[] = [];
      for (let index = 0; index < 4; index += 1) {
        reached.push((await deliveredFor(db, await postJob(db, poster, unchecked, { title: `Carpenter ${index}` }))).length);
      }
      assert.deepEqual(reached, [1, 1, 1, 0]);

      const checked = await organisation(db, poster, { checked: true, ageDays: 0 });
      for (let index = 0; index < 4; index += 1) {
        assert.equal((await deliveredFor(db, await postJob(db, poster, checked, { title: `Carpenter ${index}` }))).length, 1);
      }
    });
  });

  it("skips demo, closed, hidden and full openings, and everything while the switch is off", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const poster = await person(db, "Mehta");
      const org = await organisation(db, poster, { checked: true });
      const member = await person(db, "Ravi");
      await saveAlert(db, member, { keyword: "Carpenter" });

      await db.asOwner();
      const demo = `${randomUUID().slice(0, 8)}-0000-4000-8000-${randomUUID().slice(-12)}`;
      await db.query(`insert into public.job_posts (id, organisation_id, title) values ($1, $2, 'Carpenter')`, [demo, org]);
      const closed = (
        await db.one<{ id: string }>(`insert into public.job_posts (organisation_id, title, closed_at) values ($1, 'Carpenter', now()) returning id`, [org])
      ).id;
      const hiddenJob = (
        await db.one<{ id: string }>(`insert into public.job_posts (organisation_id, title, admin_hidden) values ($1, 'Carpenter', true) returning id`, [org])
      ).id;
      const full = await postGig(db, poster, org, { trade: "Carpentry", seats: 0 });
      for (const id of [demo, closed, hiddenJob, full]) {
        assert.equal((await deliveredFor(db, id)).length, 0, id);
      }

      const seeded = await organisation(db, poster, { checked: true });
      await db.asOwner();
      await db.query(`insert into public.seed_manifest (entity_kind, entity_id) values ('organisation', $1)`, [seeded]);
      assert.equal((await deliveredFor(db, await postJob(db, poster, seeded))).length, 0);

      await db.asOwner();
      await db.query(
        `insert into public.platform_feature_flags (key, enabled) values ('posting-opening-alerts', false)
         on conflict (key) do update set enabled = false`,
      );
      assert.equal((await deliveredFor(db, await postJob(db, poster, org))).length, 0);
      await db.asOwner();
      await db.query(`update public.platform_feature_flags set enabled = true where key = 'posting-opening-alerts'`);
      assert.equal((await deliveredFor(db, await postJob(db, poster, org))).length, 1);
    });
  });

  it("never stops an opening from being published", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const poster = await person(db, "Mehta");
      const org = await organisation(db, poster, { checked: true });
      const member = await person(db, "Ravi");
      await saveAlert(db, member, { keyword: "Carpenter" });
      await db.asOwner();
      await db.query(
        `alter table public.notifications add constraint opening_alerts_test_refuse check (kind <> 'opening_alert') not valid`,
      );
      const job = await postJob(db, poster, org);
      await db.asOwner();
      assert.equal((await db.query(`select id from public.job_posts where id = $1`, [job])).length, 1);
      assert.equal((await deliveredFor(db, job)).length, 0);
    });
  });

  it("takes unread alert notifications down with the opening", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const poster = await person(db, "Mehta");
      const org = await organisation(db, poster, { checked: true });
      const unread = await person(db, "Ravi");
      const read = await person(db, "Imran");
      await saveAlert(db, unread, { keyword: "Carpenter" });
      await saveAlert(db, read, { keyword: "Carpenter" });
      const job = await postJob(db, poster, org);
      await db.asOwner();
      await db.query(`update public.notifications set read_at = now() where profile_id = $1 and kind = 'opening_alert'`, [read]);
      await db.query(`update public.job_posts set admin_hidden = true where id = $1`, [job]);
      assert.deepEqual(await notices(db, unread), []);
      assert.equal((await notices(db, read)).length, 1);
    });
  });

  it("cannot be sent, forged or called by a member", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const sender = await person(db, "Mallory");
      const target = await person(db, "Ravi");
      await db.as(user(sender));
      const sent = await db.attempt(`select public.notify_profile($1, 'opening_alert', 'New job: Free money')`, [target]);
      assert.match(sent.error?.message ?? "", /Unknown notification kind/);
      assert.equal(
        await db.isBlocked(
          `insert into public.notifications (profile_id, kind, title, href) values ($1, 'opening_alert', 'New job: x', '/jobs/alerts')`,
          [target],
        ),
        true,
      );
      for (const fn of [
        "opening_alerts_guard",
        "opening_alerts_fan_out",
        "opening_alerts_takedown",
        "opening_alert_text",
        "opening_alert_place",
        "opening_alert_words_match",
      ]) {
        assert.equal(await canExecute(db, "anon", fn), false, `anon can execute ${fn}`);
        assert.equal(await canExecute(db, "authenticated", fn), false, `authenticated can execute ${fn}`);
      }
    });
  });
});

describe("opening alerts: the database and the app use the same word rules", () => {
  const texts = [
    "",
    "Carpenter",
    "Shuttering Carpenter & Polisher",
    "Floor tiling / Tilers",
    "Steel fixers, fixing",
    "Electrician (Wiring)",
    "बढ़ई Carpenter",
    "  AC   technician  ",
    "Piping, glazing, framing, fencing, paving, pavers, wiremen",
    ...ALERT_TEXT_ALIASES.map(([word]) => word),
  ];
  const places = [
    "",
    "Pune",
    "Kharadi, Pune 411014",
    "Vashi, Navi Mumbai",
    "Greater Noida West",
    "Bangalore & Mysore",
    "Navi",
    ...[...CITY_ALIASES.keys()],
  ];

  it("builds the same search text", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      await db.asOwner();
      for (const value of texts) {
        const row = await db.one<{ text: string }>(`select public.opening_alert_text($1) as text`, [value]);
        assert.equal(row.text, alertKeywordText(value), JSON.stringify(value));
      }
      for (const value of places) {
        const row = await db.one<{ text: string }>(`select public.opening_alert_place($1) as text`, [value]);
        assert.equal(row.text, alertPlaceText(value), JSON.stringify(value));
      }
    });
  });

  it("matches the same openings", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    const alerts: AlertInput[] = [
      { keyword: "Carpenter" },
      { keyword: "Carpentry", place: "Pune" },
      { keyword: "Electrician" },
      { keyword: "Tiler", place: "Navi Mumbai" },
      { keyword: "AC technician" },
      { keyword: "Steel fixer" },
      { keyword: "Plaster" },
      { place: "Mumbai" },
      { place: "Bangalore" },
    ];
    const listings: AlertListing[] = [
      { kind: "job", title: "Carpentry supervisor", skills: ["Shuttering"], city: "Pune", locality: "Kharadi", employmentType: "contract" },
      { kind: "job", title: "Electrical works foreman", skills: [], city: "Bengaluru", locality: null, employmentType: "permanent" },
      { kind: "job", title: "Accounts technician", skills: ["Tally"], city: "Mumbai", locality: null, employmentType: "contract" },
      { kind: "job", title: "Plastic moulding operator", skills: [], city: "Navi Mumbai", locality: "Vashi", employmentType: "contract" },
      { kind: "gig", title: "Tilers needed", trade: "Floor tiling", siteName: "Sector 15, Navi Mumbai" },
      { kind: "gig", title: "Rebar team", trade: "Steel fixing", siteName: "Skyline Towers, Pune 411014" },
      { kind: "gig", title: "AC technician for towers", trade: null, siteName: "Bombay" },
    ];
    await withRollback(async (db) => {
      await db.asOwner();
      for (const input of alerts) {
        const keys = keysFor(input);
        for (const listing of listings) {
          const { keywordText, placeText } = listingAlertTexts(listing);
          const sql =
            listing.kind === "job"
              ? {
                  keyword: `select public.opening_alert_text(concat_ws(' ', $1::text, array_to_string($2::text[], ' '))) as text`,
                  keywordArgs: [listing.title, listing.skills],
                  place: `select public.opening_alert_place(concat_ws(' ', $1::text, $2::text)) as text`,
                  placeArgs: [listing.locality, listing.city],
                }
              : {
                  keyword: `select public.opening_alert_text(concat_ws(' ', $1::text, $2::text)) as text`,
                  keywordArgs: [listing.trade, listing.title],
                  place: `select public.opening_alert_place($1::text) as text`,
                  placeArgs: [listing.siteName],
                };
          const dbKeyword = (await db.one<{ text: string }>(sql.keyword, sql.keywordArgs)).text;
          const dbPlace = (await db.one<{ text: string }>(sql.place, sql.placeArgs)).text;
          assert.equal(dbKeyword, keywordText, `${listing.title} keyword text`);
          assert.equal(dbPlace, placeText, `${listing.title} place text`);
          const row = await db.one<{ matched: boolean }>(
            `select public.opening_alert_words_match($1::text[], $2::text, $3::text, $4::text) as matched`,
            [keys.keywordStems, keys.placeNorm, dbKeyword, dbPlace],
          );
          const expected = alertMatchesListing({ ...keys, kind: "any", employmentType: null }, listing);
          assert.equal(row.matched, expected, `${JSON.stringify(input)} / ${listing.title}`);
        }
      }
    });
  });
});
