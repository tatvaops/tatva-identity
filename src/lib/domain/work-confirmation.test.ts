import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  aboutConfirmationLines,
  answerFromForm,
  ANSWER_REFUSALS,
  answerRefusalMessage,
  askErrorMessage,
  CHECKS_RECORDED_BY,
  CONFIRMATION_LIMITS,
  confirmationAnswerSchema,
  confirmationAskSchema,
  confirmationDetail,
  confirmationShareText,
  confirmationState,
  confirmFormSchema,
  dayMonthYear,
  experienceTarget,
  greetingName,
  groupByItem,
  isConfirmationToken,
  itemQuestion,
  markReciprocal,
  monthYear,
  OTHER_ORGANISATION,
  parseSnapshot,
  PASSPORT_CONFIRMATION_COPY,
  photoTarget,
  type PublicConfirmation,
  RELATIONSHIP_CHOICE,
  RELATIONSHIP_LINE,
  RELATIONSHIPS,
  whatsappShareHref,
} from "./work-confirmation";

const NOW = new Date("2026-12-22T06:00:00.000Z");
const TOKEN = "a".repeat(43);

function publicConfirmation(overrides: Partial<PublicConfirmation> = {}): PublicConfirmation {
  return {
    id: "c1",
    itemKind: "experience",
    confirmer: {
      id: "p2",
      name: "Ravi Kumar",
      handle: "ravi",
      href: "/professionals/ravi",
      avatarPath: null,
      headline: null,
      identityChecked: false,
    },
    relationship: "supervisor",
    role: "Site engineer",
    organisation: { name: "Shree Builders", href: null },
    note: null,
    answeredAt: "2026-12-12T10:00:00.000Z",
    answeredMonth: "Dec 2026",
    answeredDay: "12 Dec 2026",
    basis: null,
    reciprocal: false,
    requesterFirstName: "Asha",
    ...overrides,
  };
}

describe("confirmationState", () => {
  it("counts whole days left, rounding up, and expires exactly at the deadline", () => {
    const pending = { status: "pending", shown: true, confirmerId: null };
    assert.deepEqual(confirmationState({ ...pending, expiresAt: "2027-01-05T06:00:00.000Z" }, NOW), { kind: "waiting", daysLeft: 14 });
    assert.deepEqual(confirmationState({ ...pending, expiresAt: "2026-12-22T07:00:00.000Z" }, NOW), { kind: "waiting", daysLeft: 1 });
    assert.deepEqual(confirmationState({ ...pending, expiresAt: NOW.toISOString() }, NOW), { kind: "expired" });
    assert.deepEqual(confirmationState({ ...pending, expiresAt: "not a date" }, NOW), { kind: "expired" });
  });

  it("passes answered states through", () => {
    const base = { expiresAt: NOW.toISOString(), shown: false, confirmerId: "p2" };
    assert.deepEqual(confirmationState({ ...base, status: "confirmed" }, NOW), { kind: "confirmed", shown: false });
    assert.deepEqual(confirmationState({ ...base, status: "declined" }, NOW), { kind: "declined" });
    assert.deepEqual(confirmationState({ ...base, status: "lapsed" }, NOW), { kind: "lapsed", wasAnswered: true });
    assert.deepEqual(confirmationState({ ...base, status: "lapsed", confirmerId: null }, NOW), { kind: "lapsed", wasAnswered: false });
  });
});

describe("dates", () => {
  it("prints India dates with fixed month names", () => {
    assert.equal(monthYear("2026-12-31T20:00:00.000Z"), "Jan 2027");
    assert.equal(dayMonthYear("2026-12-12T10:00:00.000Z"), "12 Dec 2026");
    assert.equal(monthYear(null), "");
    assert.equal(dayMonthYear("garbage"), "");
  });
});

describe("the link and the message", () => {
  it("accepts only 43-character base64url tokens", () => {
    assert.equal(isConfirmationToken(TOKEN), true);
    assert.equal(isConfirmationToken(`${TOKEN}a`), false);
    assert.equal(isConfirmationToken("a".repeat(42) + "+"), false);
    assert.equal(isConfirmationToken(null), false);
  });

  it("greets with one word of the private label and nothing else", () => {
    assert.equal(greetingName("Ravi, site supervisor at Shree Builders"), "Ravi");
    assert.equal(greetingName("  Mrs. Iyer (client)"), "Mrs.");
    assert.equal(greetingName("9876543210"), null);
    assert.equal(greetingName(""), null);
    assert.equal(greetingName(null), null);
  });

  it("carries the link and the item, never a phone number or the private label", () => {
    const message = confirmationShareText({
      greeting: greetingName("Ravi, 98765 43210"),
      kind: "experience",
      itemLabel: "Site supervisor at Shree Builders",
      url: `https://example.test/confirm/${TOKEN}`,
    });
    assert.match(message, /^Hi Ravi, could you confirm my role as Site supervisor at Shree Builders on IDENTITI\?/);
    assert.ok(message.includes(`https://example.test/confirm/${TOKEN}`));
    assert.ok(!/\d{5}/.test(message.replace(TOKEN, "")), "a phone number leaked into the message");
    assert.ok(message.includes("14 days"));
    const href = whatsappShareHref(message);
    assert.ok(href.startsWith("https://wa.me/?text="));
    assert.equal(decodeURIComponent(href.slice("https://wa.me/?text=".length)), message);
  });
});

describe("the item snapshot", () => {
  it("reads a role and asks one plain question", () => {
    const item = parseSnapshot("experience", {
      title: " Site supervisor ",
      organisation_name_text: "Shree Builders",
      start_date: "2023-01-01",
      end_date: null,
      is_current: true,
      location_label: "Pune",
    });
    assert.ok(item && item.kind === "experience");
    assert.equal(item.experience.title, "Site supervisor");
    assert.equal(itemQuestion(item, "Asha Verma"), "Did Asha Verma work as Site supervisor at Shree Builders?");
  });

  it("reads a photo, and anything malformed as nothing", () => {
    const photo = parseSnapshot("photo", { image_url: "portfolio/a.jpg", caption: "", work_category: "Tiling" });
    assert.ok(photo && photo.kind === "photo");
    assert.equal(photo.photo.caption, null);
    assert.equal(itemQuestion(photo, "Asha Verma"), "Did Asha Verma do the work in this photo?");
    assert.equal(parseSnapshot("experience", { title: "" }), null);
    assert.equal(parseSnapshot("experience", null), null);
    assert.equal(parseSnapshot("experience", ["x"]), null);
    assert.equal(parseSnapshot("other", { title: "x" }), null);
  });
});

describe("what the passport hands to the ask button", () => {
  it("labels a role with its dates and place, and a photo with its caption", () => {
    const role = experienceTarget({
      id: "e1",
      title: "Site supervisor",
      organisationNameText: "Shree Builders",
      locationLabel: "Pune",
      startDate: "2023-01-01",
      endDate: null,
      isCurrent: true,
    });
    assert.equal(role.kind, "experience");
    assert.equal(role.label, "Site supervisor at Shree Builders");
    assert.ok(role.meta?.includes("2023") && role.meta.endsWith("Present · Pune"), role.meta ?? "no meta");
    const bare = experienceTarget({
      id: "e2",
      title: "Mason",
      organisationNameText: null,
      locationLabel: null,
      startDate: null,
      endDate: null,
      isCurrent: false,
    });
    assert.equal(bare.label, "Mason");
    assert.equal(bare.meta, null);
    assert.deepEqual(photoTarget({ id: "w1", image_url: "portfolio/a.jpg", caption: null, work_category: "Tiling", location: "Pune" }), {
      kind: "photo",
      id: "w1",
      label: "Tiling",
      meta: "Pune",
      imageUrl: "portfolio/a.jpg",
    });
  });

  it("keeps the live passport wording honest about labels", () => {
    for (const text of Object.values(PASSPORT_CONFIRMATION_COPY)) {
      assert.doesNotMatch(text, /verif/i, text);
      assert.match(text, /claimed/, text);
    }
  });
});

describe("how an answer reads", () => {
  it("names the person, their role and marks a typed company as stated", () => {
    assert.equal(
      confirmationDetail(publicConfirmation()),
      "Site engineer at Shree Builders (as stated) · Supervised this work · Dec 2026",
    );
    assert.equal(
      confirmationDetail(publicConfirmation({ organisation: { name: "Shree Builders", href: "/companies/shree" } })),
      "Site engineer at Shree Builders · Supervised this work · Dec 2026",
    );
    assert.equal(confirmationDetail(publicConfirmation({ organisation: null })), "Site engineer · Supervised this work · Dec 2026");
  });

  it("explains itself without claiming a check that did not happen", () => {
    const lines = aboutConfirmationLines(
      publicConfirmation({
        basis: { kind: "organisation", name: "Shree Builders", href: "/companies/shree" },
        reciprocal: true,
      }),
    );
    assert.equal(lines[0], "Ravi Kumar signed in to IDENTITI and confirmed this role on 12 Dec 2026.");
    assert.equal(lines[1], `Ravi's identity has not been checked by ${CHECKS_RECORDED_BY}.`);
    assert.ok(lines.includes("Both are members of Shree Builders on IDENTITI."));
    assert.ok(lines.includes("Asha has also confirmed Ravi's work."));
    const checked = aboutConfirmationLines(
      publicConfirmation({ confirmer: { ...publicConfirmation().confirmer, identityChecked: true } }),
    );
    assert.equal(checked[1], `Ravi's identity was checked by ${CHECKS_RECORDED_BY}.`);
    // With no shared record the line says so, instead of staying silent.
    assert.ok(checked.includes("IDENTITI shows no shared company or project for the two of them."));
    assert.ok(!lines.includes("IDENTITI shows no shared company or project for the two of them."));
  });

  it("never uses the word verified in anything a peer confirmation prints", () => {
    const words = [
      ...Object.values(RELATIONSHIP_CHOICE).flatMap((choice) => [choice.label, choice.hint]),
      ...Object.values(RELATIONSHIP_LINE),
      ...ANSWER_REFUSALS.map(answerRefusalMessage),
      ...aboutConfirmationLines(publicConfirmation({ basis: { kind: "project", name: "Tower B", href: null }, reciprocal: true })),
      ...["work_confirmation_item_cap", "work_confirmation_member_cap", "work_confirmation_item_checked", "x"].map(askErrorMessage),
    ];
    for (const word of words) assert.doesNotMatch(word, /verif/i, word);
  });

  it("uses the operator name the trust page uses", () => {
    const content = readFileSync(join(process.cwd(), "src/lib/trust/content.ts"), "utf8");
    assert.ok(content.includes(`export const OPERATOR_NAME = "${CHECKS_RECORDED_BY}";`));
  });

  it("groups by item newest first and marks mutual confirmations", () => {
    const older = publicConfirmation({ id: "old", answeredAt: "2026-11-01T00:00:00.000Z" });
    const newer = publicConfirmation({ id: "new", answeredAt: "2026-12-01T00:00:00.000Z", confirmer: { ...older.confirmer, id: "p3" } });
    const grouped = groupByItem([
      { itemId: "role", row: older },
      { itemId: "role", row: newer },
    ]);
    assert.deepEqual(grouped.role.map((row) => row.id), ["new", "old"]);
    const marked = markReciprocal(grouped.role, new Set(["p3"]));
    assert.deepEqual(marked.map((row) => row.reciprocal), [true, false]);
  });
});

describe("refusals", () => {
  it("has a plain sentence for every reason the database gives", () => {
    for (const reason of ANSWER_REFUSALS) {
      const message = answerRefusalMessage(reason);
      assert.notEqual(message, answerRefusalMessage("something new"), reason);
      assert.ok(message.length <= 140, reason);
    }
    assert.match(answerRefusalMessage("daily_cap"), new RegExp(String(CONFIRMATION_LIMITS.answersPerDay)));
    assert.match(askErrorMessage("work_confirmation_item_cap"), /3 open links/);
  });
});

describe("input schemas", () => {
  it("asks for a role or a photo by id, with a short private label", () => {
    const id = "1b4e28ba-2fa1-41d2-883f-0016d3cca427";
    assert.equal(confirmationAskSchema.safeParse({ itemKind: "experience", itemId: id, sentTo: "Ravi" }).success, true);
    assert.equal(confirmationAskSchema.safeParse({ itemKind: "skill", itemId: id }).success, false);
    assert.equal(confirmationAskSchema.safeParse({ itemKind: "photo", itemId: "x" }).success, false);
    assert.equal(confirmationAskSchema.safeParse({ itemKind: "photo", itemId: id, sentTo: "x".repeat(81) }).success, false);
  });

  it("a confirmation needs a relationship, a role and the first-hand tick; a decline needs neither", () => {
    const confirm = { answer: "confirm", token: TOKEN, relationship: "client", role: "Owner", firstHand: true };
    assert.equal(confirmationAnswerSchema.safeParse(confirm).success, true);
    assert.equal(confirmationAnswerSchema.safeParse({ ...confirm, firstHand: false }).success, false);
    assert.equal(confirmationAnswerSchema.safeParse({ ...confirm, relationship: "boss" }).success, false);
    assert.equal(confirmationAnswerSchema.safeParse({ ...confirm, role: " x " }).success, false);
    assert.equal(confirmationAnswerSchema.safeParse({ ...confirm, note: "n".repeat(281) }).success, false);
    assert.equal(confirmationAnswerSchema.safeParse({ answer: "decline", token: TOKEN }).success, true);
    assert.equal(confirmationAnswerSchema.safeParse({ answer: "decline", token: "short" }).success, false);
  });

  it("turns the form into an answer, sending a typed company only when none was chosen", () => {
    const base = { relationship: RELATIONSHIPS[0], role: "Site engineer", organisationText: "Typed Ltd", note: "", firstHand: true };
    const chosen = answerFromForm(TOKEN, { ...base, organisationChoice: "1b4e28ba-2fa1-41d2-883f-0016d3cca427" });
    assert.equal(chosen.answer, "confirm");
    assert.ok(chosen.answer === "confirm" && chosen.organisationId === "1b4e28ba-2fa1-41d2-883f-0016d3cca427");
    assert.ok(chosen.answer === "confirm" && chosen.organisationText === undefined);
    const typed = answerFromForm(TOKEN, { ...base, organisationChoice: OTHER_ORGANISATION });
    assert.ok(typed.answer === "confirm" && typed.organisationId === null && typed.organisationText === "Typed Ltd");
    assert.equal(confirmationAnswerSchema.safeParse(typed).success, true);
    const none = answerFromForm(TOKEN, { ...base, organisationChoice: "" });
    assert.ok(none.answer === "confirm" && none.organisationId === null && none.organisationText === undefined);
    assert.equal(confirmFormSchema.safeParse({ ...base, organisationChoice: "", firstHand: false }).success, false);
    assert.equal(confirmFormSchema.safeParse({ ...base, organisationChoice: "", relationship: "" }).success, false);
  });
});
