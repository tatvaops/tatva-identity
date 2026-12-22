import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { before, describe, it } from "node:test";
import { anon, canExecute, databaseAvailable, type Db, SKIP_REASON, user, withRollback } from "./harness";

/**
 * Enquiries (supabase/migrations/20261223100000_enquiries.sql): callback,
 * site-visit and details requests. These tests pin what the database enforces
 * whatever the app does: who may create a request and to whom, who reads it,
 * that closing is the only change a member makes, that replies and blocks
 * update it, and that the public reply time gives nothing away and is honest.
 */

let available = false;
before(async () => {
  available = await databaseAvailable();
});

const short = () => randomUUID().slice(0, 8);

type EnquiryRow = {
  id: string;
  status: string;
  sender_id: string;
  recipient_id: string;
  need: string;
  callback_phone: string | null;
  first_reply_at: Date | null;
  closed_at: Date | null;
  closed_by: string | null;
  service_id: string | null;
  product_id: string | null;
};

async function person(db: Db, name = "Rohan Mehta") {
  return db.createUser({ fullName: `${name} ${short()}` });
}

async function createOrganisation(db: Db, creator: string | null, options: { name?: string; hidden?: boolean } = {}) {
  await db.asOwner();
  const id = randomUUID();
  await db.query(
    `insert into public.organisations (id, name, slug, organisation_type, created_by, admin_hidden)
     values ($1, $2, $3, 'service_provider', $4, $5)`,
    [id, options.name ?? "Aurum Habitat", `enq-${short()}`, creator, options.hidden ?? false],
  );
  return id;
}

async function addMember(db: Db, org: string, profile: string, role: "owner" | "admin" | "recruiter" | "member") {
  await db.asOwner();
  await db.query(
    `insert into public.organisation_members (organisation_id, profile_id, org_role, invite_status, visibility)
     values ($1, $2, $3, 'active', 'private')`,
    [org, profile, role],
  );
}

/** A two-person thread, made by the buyer the way the app does it (through RLS). */
async function thread(db: Db, buyer: string, peer: string, organisationId: string | null = null) {
  const id = randomUUID();
  await db.as(user(buyer));
  await db.query(`insert into public.conversations (id, kind, title, organisation_id) values ($1, $2, 'Thread', $3)`, [
    id,
    organisationId ? "enquiry" : "person",
    organisationId,
  ]);
  await db.query(`insert into public.conversation_members (conversation_id, profile_id) values ($1, $2)`, [id, buyer]);
  await db.query(`insert into public.conversation_members (conversation_id, profile_id) values ($1, $2)`, [id, peer]);
  await db.asOwner();
  return id;
}

type Target = { organisation?: string | null; profile?: string | null };

const CREATE = `select public.create_enquiry($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) as id`;

function createArgs(conversation: string, target: Target, overrides: Partial<Record<string, unknown>> = {}) {
  const values = {
    service: null,
    product: null,
    profileService: null,
    ask: "callback",
    need: "Modular kitchen",
    city: "Whitefield, Bengaluru",
    timing: "this_month",
    budget: "2l_10l",
    replyVia: "call",
    phone: "+919845012345",
    note: null,
    ...overrides,
  };
  return [
    conversation,
    target.organisation ?? null,
    target.profile ?? null,
    values.service,
    values.product,
    values.profileService,
    values.ask,
    values.need,
    values.city,
    values.timing,
    values.budget,
    values.replyVia,
    values.phone,
    values.note,
  ];
}

/** Calls create_enquiry as `buyer`; returns the new id or the error. */
async function enquire(db: Db, buyer: string, conversation: string, target: Target, overrides: Partial<Record<string, unknown>> = {}) {
  await db.as(user(buyer));
  const result = await db.attempt(CREATE, createArgs(conversation, target, overrides));
  await db.asOwner();
  return { id: (result.rows[0]?.id as string | undefined) ?? null, error: result.error };
}

async function row(db: Db, id: string) {
  await db.asOwner();
  return db.one<EnquiryRow>(`select * from public.enquiries where id = $1`, [id]);
}

async function block(db: Db, blocker: string, blocked: string) {
  await db.asOwner();
  await db.query(`insert into public.profile_blocks (blocker_id, blocked_id) values ($1, $2)`, [blocker, blocked]);
}

/** An organisation, its creator and a buyer already in a thread with the creator. */
async function scene(db: Db) {
  const owner = await person(db, "Asha Rao");
  const buyer = await person(db);
  const org = await createOrganisation(db, owner);
  const conversation = await thread(db, buyer, owner, org);
  return { owner, buyer, org, conversation };
}

describe("creating a request", () => {
  it("a buyer in a thread with the organisation's creator creates a new request", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { owner, buyer, org, conversation } = await scene(db);
      const created = await enquire(db, buyer, conversation, { organisation: org });
      assert.equal(created.error, null, created.error?.message);
      const stored = await row(db, created.id!);
      assert.equal(stored.status, "new");
      assert.equal(stored.sender_id, buyer);
      assert.equal(stored.recipient_id, owner);
      assert.equal(stored.callback_phone, "+919845012345");
      assert.equal(stored.first_reply_at, null);
    });
  });

  it("without a creator goes to an active owner in the thread (either of two), never to a plain member", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const first = await person(db, "First Owner");
      const second = await person(db, "Second Owner");
      const member = await person(db, "Plain Member");
      const org = await createOrganisation(db, null);
      await addMember(db, org, first, "owner");
      await addMember(db, org, second, "owner");
      await addMember(db, org, member, "member");
      for (const owner of [first, second]) {
        const buyer = await person(db);
        const conversation = await thread(db, buyer, owner, org);
        const created = await enquire(db, buyer, conversation, { organisation: org });
        assert.equal(created.error, null, created.error?.message);
        assert.equal((await row(db, created.id!)).recipient_id, owner);
      }
      const buyer = await person(db);
      const withMember = await thread(db, buyer, member, org);
      const refused = await enquire(db, buyer, withMember, { organisation: org });
      assert.match(refused.error?.message ?? "", /enquiry_no_recipient/);
    });
  });

  it("keeps no number when the buyer asked for a message on IDENTITI", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { buyer, org, conversation } = await scene(db);
      const created = await enquire(db, buyer, conversation, { organisation: org }, { replyVia: "identiti", phone: "+919845012345" });
      assert.equal(created.error, null, created.error?.message);
      assert.equal((await row(db, created.id!)).callback_phone, null);
    });
  });

  it("refuses a call request without a valid number, and bad values", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { buyer, org, conversation } = await scene(db);
      for (const overrides of [
        { replyVia: "call", phone: null },
        { replyVia: "call", phone: "98450" },
        { need: "x" },
        { ask: "quote" },
        { timing: "yesterday" },
        { budget: "lots" },
      ]) {
        const result = await enquire(db, buyer, conversation, { organisation: org }, overrides);
        assert.equal(result.error?.code, "23514", JSON.stringify(overrides));
      }
    });
  });

  it("drops a service or product that belongs to another organisation", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { owner, buyer, org, conversation } = await scene(db);
      const other = await createOrganisation(db, owner, { name: "Other" });
      const own = await db.one<{ id: string }>(
        `insert into public.organisation_services (organisation_id, name) values ($1, 'Modular kitchens') returning id`,
        [org],
      );
      const foreign = await db.one<{ id: string }>(
        `insert into public.organisation_services (organisation_id, name) values ($1, 'Roofing') returning id`,
        [other],
      );
      const kept = await enquire(db, buyer, conversation, { organisation: org }, { service: own.id });
      assert.equal((await row(db, kept.id!)).service_id, own.id);
      await db.query(`update public.enquiries set status = 'closed', closed_at = now() where id = $1`, [kept.id]);
      const dropped = await enquire(db, buyer, conversation, { organisation: org }, { service: foreign.id });
      assert.equal(dropped.error, null, dropped.error?.message);
      assert.equal((await row(db, dropped.id!)).service_id, null);
    });
  });

  it("works for a person's own page in a direct thread", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const worker = await person(db, "Imran Shaikh");
      const buyer = await person(db);
      const conversation = await thread(db, buyer, worker);
      const created = await enquire(db, buyer, conversation, { profile: worker }, { ask: "site_visit" });
      assert.equal(created.error, null, created.error?.message);
      assert.equal((await row(db, created.id!)).recipient_id, worker);
      const self = await thread(db, worker, buyer);
      const own = await enquire(db, worker, self, { profile: worker });
      assert.match(own.error?.message ?? "", /enquiry_self/);
    });
  });
});

describe("refusals", () => {
  it("refuses a conversation the recipient is not in, or that is about another organisation", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { owner, buyer, org } = await scene(db);
      const stranger = await person(db, "Stranger");
      const elsewhere = await thread(db, buyer, stranger, org);
      const wrongPeer = await enquire(db, buyer, elsewhere, { organisation: org });
      assert.match(wrongPeer.error?.message ?? "", /enquiry_wrong_conversation/);

      const other = await createOrganisation(db, owner, { name: "Other" });
      const aboutOther = await thread(db, buyer, owner, other);
      const wrongOrg = await enquire(db, buyer, aboutOther, { organisation: org });
      assert.match(wrongOrg.error?.message ?? "", /enquiry_wrong_conversation/);

      const outsider = await person(db, "Outsider");
      const notMine = await thread(db, buyer, owner, org);
      const intruder = await enquire(db, outsider, notMine, { organisation: org });
      assert.match(intruder.error?.message ?? "", /enquiry_not_member/);
    });
  });

  it("refuses demonstration organisations and people", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { buyer, org, conversation } = await scene(db);
      await db.query(`insert into public.seed_manifest (entity_kind, entity_id) values ('organisation', $1)`, [org]);
      const demoOrg = await enquire(db, buyer, conversation, { organisation: org });
      assert.match(demoOrg.error?.message ?? "", /enquiry_demo/);

      const seeded = await person(db, "Seed Person");
      await db.query(`insert into public.seed_manifest (entity_kind, entity_id) values ('profile', $1)`, [seeded]);
      const direct = await thread(db, buyer, seeded);
      const demoPerson = await enquire(db, buyer, direct, { profile: seeded });
      assert.match(demoPerson.error?.message ?? "", /enquiry_demo/);
    });
  });

  it("refuses a hidden organisation", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Asha Rao");
      const buyer = await person(db);
      const org = await createOrganisation(db, owner, { hidden: true });
      const conversation = await thread(db, buyer, owner, org);
      const result = await enquire(db, buyer, conversation, { organisation: org });
      assert.match(result.error?.message ?? "", /enquiry_unavailable/);
    });
  });

  it("refuses anyone on the organisation's own team", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { owner, org } = await scene(db);
      for (const role of ["admin", "recruiter", "member"] as const) {
        const staff = await person(db, `Staff ${role}`);
        await addMember(db, org, staff, role);
        const conversation = await thread(db, staff, owner, org);
        const result = await enquire(db, staff, conversation, { organisation: org });
        assert.match(result.error?.message ?? "", /enquiry_own_organisation/, role);
      }
    });
  });

  it("refuses a blocked pair in either direction", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { owner, buyer, org, conversation } = await scene(db);
      await block(db, owner, buyer);
      const blockedByOwner = await enquire(db, buyer, conversation, { organisation: org });
      assert.match(blockedByOwner.error?.message ?? "", /enquiry_blocked/);
      await db.query(`delete from public.profile_blocks where blocker_id = $1`, [owner]);
      await block(db, buyer, owner);
      const blockedByBuyer = await enquire(db, buyer, conversation, { organisation: org });
      assert.match(blockedByBuyer.error?.message ?? "", /enquiry_blocked/);
    });
  });

  it("allows one open request per buyer and target, and a new one once it is closed", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { buyer, org, conversation } = await scene(db);
      const first = await enquire(db, buyer, conversation, { organisation: org });
      assert.equal(first.error, null, first.error?.message);
      const second = await enquire(db, buyer, conversation, { organisation: org });
      assert.equal(second.error?.code, "23505");
      await db.as(user(buyer));
      await db.query(`update public.enquiries set status = 'closed' where id = $1`, [first.id]);
      const third = await enquire(db, buyer, conversation, { organisation: org });
      assert.equal(third.error, null, third.error?.message);
    });
  });

  it("refuses signed-out callers and direct inserts", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { owner, buyer, org, conversation } = await scene(db);
      await db.as(anon);
      const signedOut = await db.attempt(CREATE, createArgs(conversation, { organisation: org }));
      assert.equal(signedOut.error?.code, "42501");
      await db.as(user(buyer));
      const insert = await db.attempt(
        `insert into public.enquiries (conversation_id, sender_id, recipient_id, organisation_id, ask, need)
         values ($1, $2, $3, $4, 'details', 'Anything')`,
        [conversation, buyer, owner, org],
      );
      assert.equal(insert.error?.code, "42501");
    });
  });
});

describe("reading and closing", () => {
  it("only the two people involved read a request", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { owner, buyer, org, conversation } = await scene(db);
      const created = await enquire(db, buyer, conversation, { organisation: org });
      const stranger = await person(db, "Stranger");
      await db.as(user(stranger));
      assert.equal((await db.query(`select id from public.enquiries where id = $1`, [created.id])).length, 0);
      await db.as(anon);
      assert.equal((await db.attempt(`select id from public.enquiries`)).error?.code, "42501");
      for (const party of [buyer, owner]) {
        await db.as(user(party));
        assert.equal((await db.query(`select id from public.enquiries where id = $1`, [created.id])).length, 1);
      }
    });
  });

  it("closing is the only change, it is stamped, and a closed request is never reopened", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { owner, buyer, org, conversation } = await scene(db);
      const created = await enquire(db, buyer, conversation, { organisation: org });
      await db.as(user(owner));
      for (const statement of [
        `update public.enquiries set need = 'Changed' where id = $1`,
        `update public.enquiries set callback_phone = '+919999999999' where id = $1`,
        `update public.enquiries set first_reply_at = now() where id = $1`,
      ]) {
        assert.equal((await db.attempt(statement, [created.id])).error?.code, "42501", statement);
      }
      assert.equal((await db.attempt(`update public.enquiries set status = 'replied' where id = $1`, [created.id])).error?.code, "42501");
      const closed = await db.attempt(`update public.enquiries set status = 'closed' where id = $1`, [created.id]);
      assert.equal(closed.error, null);
      assert.equal(closed.rowCount, 1);
      const stored = await row(db, created.id!);
      assert.equal(stored.status, "closed");
      assert.equal(stored.closed_by, owner);
      assert.ok(stored.closed_at);
      assert.equal(stored.need, "Modular kitchen");
      await db.as(user(buyer));
      assert.equal((await db.attempt(`update public.enquiries set status = 'new' where id = $1`, [created.id])).error?.code, "42501");
      const again = await db.attempt(`update public.enquiries set status = 'closed' where id = $1`, [created.id]);
      assert.equal(again.error, null, "closing twice is harmless");
      assert.equal((await row(db, created.id!)).closed_by, owner);
    });
  });

  it("a stranger cannot close someone else's request", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { buyer, org, conversation } = await scene(db);
      const created = await enquire(db, buyer, conversation, { organisation: org });
      const stranger = await person(db, "Stranger");
      await db.as(user(stranger));
      assert.equal(await db.isBlocked(`update public.enquiries set status = 'closed' where id = $1`, [created.id]), true);
      assert.equal((await row(db, created.id!)).status, "new");
    });
  });
});

describe("replies and blocks", () => {
  it("the recipient's message marks the request replied; the buyer's own does not", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { owner, buyer, org, conversation } = await scene(db);
      const created = await enquire(db, buyer, conversation, { organisation: org });
      await db.as(user(buyer));
      await db.query(`insert into public.messages (conversation_id, sender_id, body) values ($1, $2, 'Any update?')`, [
        conversation,
        buyer,
      ]);
      assert.equal((await row(db, created.id!)).status, "new");
      await db.as(user(owner));
      await db.query(`insert into public.messages (conversation_id, sender_id, body) values ($1, $2, 'Calling you today')`, [
        conversation,
        owner,
      ]);
      const stored = await row(db, created.id!);
      assert.equal(stored.status, "replied");
      assert.ok(stored.first_reply_at);
    });
  });

  it("a closed request is not touched by a later reply", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { owner, buyer, org, conversation } = await scene(db);
      const created = await enquire(db, buyer, conversation, { organisation: org });
      await db.as(user(buyer));
      await db.query(`update public.enquiries set status = 'closed' where id = $1`, [created.id]);
      await db.as(user(owner));
      await db.query(`insert into public.messages (conversation_id, sender_id, body) values ($1, $2, 'Sorry, late')`, [
        conversation,
        owner,
      ]);
      const stored = await row(db, created.id!);
      assert.equal(stored.status, "closed");
      assert.equal(stored.first_reply_at, null);
    });
  });

  it("a block closes open requests between the two people", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const { owner, buyer, org, conversation } = await scene(db);
      const created = await enquire(db, buyer, conversation, { organisation: org });
      await db.as(user(owner));
      await db.query(`insert into public.profile_blocks (blocker_id, blocked_id) values ($1, $2)`, [owner, buyer]);
      const stored = await row(db, created.id!);
      assert.equal(stored.status, "closed");
      assert.equal(stored.closed_by, owner);
    });
  });
});

describe("public reply time", () => {
  /**
   * A request from a new buyer (or `sender`), written as the migration owner
   * with the given age and reply delay. `closedBySender` closes it as the buyer.
   */
  async function sample(
    db: Db,
    owner: string,
    org: string,
    options: { ageDays: number; replyHours?: number | null; closedBySender?: boolean; sender?: string },
  ) {
    const sender = options.sender ?? (await person(db, "Buyer"));
    await db.asOwner();
    const conversation = randomUUID();
    await db.query(`insert into public.conversations (id, kind, title, organisation_id) values ($1, 'enquiry', 'T', $2)`, [
      conversation,
      org,
    ]);
    await db.query(`insert into public.conversation_members (conversation_id, profile_id) values ($1, $2), ($1, $3)`, [
      conversation,
      sender,
      owner,
    ]);
    const replied = options.replyHours != null;
    const status = options.closedBySender ? "closed" : replied ? "replied" : "new";
    await db.query(
      `insert into public.enquiries (conversation_id, sender_id, recipient_id, organisation_id, ask, need, status,
                                     created_at, first_reply_at, closed_at, closed_by)
       values ($1, $2, $3, $4, 'details', 'Wardrobes', $5,
               now() - make_interval(days => $6),
               case when $7::float8 is null then null else now() - make_interval(days => $6) + make_interval(secs => $7::float8 * 3600) end,
               case when $8 then now() else null end,
               case when $8 then $2::uuid else null end)`,
      [conversation, sender, owner, org, status, options.ageDays, replied ? options.replyHours : null, Boolean(options.closedBySender)],
    );
    return sender;
  }

  async function median(db: Db, org: string) {
    await db.as(anon);
    const result = await db.one<{ seconds: number | null }>(`select public.enquiry_reply_median('organisation', $1) as seconds`, [org]);
    await db.asOwner();
    return result.seconds;
  }

  it("says nothing with 4 eligible requests and gives the median with 5", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Asha Rao");
      const org = await createOrganisation(db, owner);
      for (const hours of [1, 2, 3, 30]) await sample(db, owner, org, { ageDays: 10, replyHours: hours });
      assert.equal(await median(db, org), null);
      await sample(db, owner, org, { ageDays: 10, replyHours: 4 });
      assert.equal(await median(db, org), 3 * 3600);
    });
  });

  it("counts unanswered requests as no reply, and says nothing when more than half went unanswered", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Asha Rao");
      const org = await createOrganisation(db, owner);
      for (const hours of [1, 2, 5]) await sample(db, owner, org, { ageDays: 10, replyHours: hours });
      for (let i = 0; i < 2; i += 1) await sample(db, owner, org, { ageDays: 10, replyHours: null });
      assert.equal(await median(db, org), 5 * 3600, "3 of 5 answered: the middle one is the slowest reply");

      const other = await createOrganisation(db, owner, { name: "Quiet" });
      for (const hours of [1, 2]) await sample(db, owner, other, { ageDays: 10, replyHours: hours });
      for (let i = 0; i < 3; i += 1) await sample(db, owner, other, { ageDays: 10, replyHours: null });
      assert.equal(await median(db, other), null);
    });
  });

  it("leaves out fresh unanswered requests, sender-closed ones, repeat buyers and old ones", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      const owner = await person(db, "Asha Rao");
      const org = await createOrganisation(db, owner);
      // Answered, then closed by the buyer: still counts.
      const regular = await sample(db, owner, org, { ageDays: 20, replyHours: 1, closedBySender: true });
      for (const hours of [2, 3, 4]) await sample(db, owner, org, { ageDays: 10, replyHours: hours });
      // None of these make a fifth eligible request.
      await sample(db, owner, org, { ageDays: 2, replyHours: null });
      await sample(db, owner, org, { ageDays: 12, replyHours: null, closedBySender: true });
      await sample(db, owner, org, { ageDays: 5, replyHours: 100, sender: regular });
      await sample(db, owner, org, { ageDays: 120, replyHours: 1 });
      assert.equal(await median(db, org), null);
      // An unanswered request over 7 days old counts, as no reply.
      await sample(db, owner, org, { ageDays: 9, replyHours: null });
      assert.equal(await median(db, org), 3 * 3600);
    });
  });

  it("is callable without signing in, returns one number only, and nothing for a hidden organisation", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      assert.equal(await canExecute(db, "anon", "enquiry_reply_median"), true);
      const owner = await person(db, "Asha Rao");
      const org = await createOrganisation(db, owner);
      for (const hours of [1, 1, 2, 2, 3]) await sample(db, owner, org, { ageDays: 10, replyHours: hours });
      await db.as(anon);
      const result = await db.query(`select public.enquiry_reply_median('organisation', $1) as seconds`, [org]);
      assert.deepEqual(Object.keys(result[0]), ["seconds"]);
      assert.equal(result[0].seconds, 2 * 3600);
      await db.asOwner();
      await db.query(`update public.organisations set admin_hidden = true where id = $1`, [org]);
      assert.equal(await median(db, org), null);
    });
  });
});

describe("function privileges", () => {
  it("trigger bodies are not RPCs, and create_enquiry needs a session", async (t) => {
    if (!available) return t.skip(SKIP_REASON);
    await withRollback(async (db) => {
      for (const fn of ["enquiry_guard", "enquiry_note_reply", "enquiry_close_on_block"]) {
        assert.equal(await canExecute(db, "anon", fn), false, fn);
        assert.equal(await canExecute(db, "authenticated", fn), false, fn);
      }
      assert.equal(await canExecute(db, "anon", "create_enquiry"), false);
      assert.equal(await canExecute(db, "authenticated", "create_enquiry"), true);
    });
  });
});
