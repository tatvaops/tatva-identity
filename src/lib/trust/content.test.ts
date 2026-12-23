import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { EVIDENCE_NOTE_MIN, verificationApproval } from "@/features/admin/admin-trust";
import { CREDENTIAL_STATE_LABEL } from "@/lib/domain/credentials";
import { DEMO_DESCRIPTION, DEMO_LABEL } from "@/lib/domain/demo";
import { evidenceTrustLabel } from "@/lib/domain/evidence";
import { passportEditHref } from "@/lib/domain/passport-links";
import { REPORT_ENTITY_KINDS, REPORT_REASON_MAX, REPORT_REASON_MIN } from "@/lib/domain/reports";
import { trustEvidenceChecks } from "@/lib/domain/trust-score";
import { SKILL_LEVEL_HELP, SKILL_LEVEL_LABEL, flagsFromEvidence } from "@/lib/domain/verification";
import { CONFIRMATION_LINK_DAYS } from "@/lib/domain/work-confirmation";
import type { NetworkProject, ProfileCertification, ProfileSkill, PublicProfile } from "@/lib/types/identity";
import {
  CREDENTIAL_STATES,
  DEMONSTRATION,
  DOCUMENTS_HREF,
  EVIDENCE_STATES,
  FAQS,
  GET_VERIFIED_LEAD,
  NEVER_DOES,
  OPERATOR_NAME,
  OPERATOR_NAME_SOURCES,
  OPERATOR_NAME_START,
  PASSPORT_CHECKS,
  PASSPORT_HREF,
  PEER_CONFIRMATION_RULE,
  PRIVACY_POINTS,
  RECORD_LABELS,
  RECORD_LABEL_SOURCES,
  RECORD_RULES,
  REPORTING,
  REQUEST_FORM_SOURCE,
  REQUEST_KINDS,
  SKILL_LADDER,
  SKILL_LADDER_ORDER,
  SKILL_ORDER_SOURCES,
  TRUST_SECTIONS,
  VERIFY_STEPS,
  recordRules,
  trustFaqJsonLd,
} from "@/lib/trust/content";

/** A passport with every check in place, so flagsFromEvidence returns every verified label. */
function verifiedFlags() {
  return flagsFromEvidence({
    profile: { identityVerified: true, employmentVerified: true, tradeVerified: true } as unknown as PublicProfile,
    skills: [{ verificationLevel: "employer_verified" }] as unknown as ProfileSkill[],
    certifications: [{ verificationState: "verified" }] as unknown as ProfileCertification[],
    projects: [{ verified: true }] as unknown as NetworkProject[],
  });
}

describe("skill ladder", () => {
  it("covers every verification level exactly once, weakest first", () => {
    const levels = Object.keys(SKILL_LEVEL_LABEL).sort();
    assert.deepEqual([...SKILL_LADDER_ORDER].sort(), levels);
    assert.deepEqual(
      SKILL_LADDER.map((step) => step.id),
      [...SKILL_LADDER_ORDER],
    );
    assert.deepEqual(
      SKILL_LADDER.map((step) => step.rank),
      [1, 2, 3, 4, 5],
    );
  });

  it("ranks the levels in the order passports group skills, reversed", () => {
    const strongestFirst = [...SKILL_LADDER_ORDER].reverse();
    const levelPattern = new RegExp(`"(${Object.keys(SKILL_LEVEL_LABEL).join("|")})"`, "g");
    for (const file of SKILL_ORDER_SOURCES) {
      const source = readFileSync(join(process.cwd(), file), "utf8");
      const start = source.search(/const (TIERS|SKILL_ORDER)\b/);
      assert.ok(start >= 0, `${file} no longer declares its skill order`);
      const open = source.indexOf("= [", start) + 3;
      const declaration = source.slice(open, source.indexOf("]", open));
      const found = [...declaration.matchAll(levelPattern)].map((match) => match[1]);
      assert.deepEqual(found, strongestFirst, `${file} orders skill levels differently from the trust page ladder`);
    }
  });

  it("names no grant route for the levels no member-facing action can set", () => {
    for (const id of ["certification_verified", "employer_verified", "tatva_verified"] as const) {
      const step = SKILL_LADDER.find((item) => item.id === id);
      assert.match(step?.grantedBy ?? "", /no self-service route/i, `${id} must not promise a route`);
      assert.doesNotMatch(step?.grantedBy ?? "", /automatic/i);
    }
  });

  it("uses the product's own label and help text for each level", () => {
    for (const step of SKILL_LADDER) {
      assert.equal(step.label, SKILL_LEVEL_LABEL[step.id]);
      assert.equal(step.help, SKILL_LEVEL_HELP[step.id]);
      assert.ok(step.grantedBy.length > 20, `${step.id} says who grants it`);
      assert.ok(step.notMean.length > 20, `${step.id} says what it does not mean`);
    }
  });
});

describe("passport checks", () => {
  it("lists exactly the badges a fully verified passport shows, with the same labels", () => {
    const flags = verifiedFlags();
    assert.ok(flags.every((flag) => flag.state === "verified"));
    assert.deepEqual(
      PASSPORT_CHECKS.map((check) => [check.kind, check.label]),
      flags.map((flag) => [flag.kind, flag.label]),
    );
  });

  it("describes Tatva Verified with the rule the code applies", () => {
    const without = flagsFromEvidence({
      profile: { identityVerified: true, employmentVerified: false, tradeVerified: false } as unknown as PublicProfile,
      skills: [{ verificationLevel: "employer_verified" }] as unknown as ProfileSkill[],
      certifications: [],
      projects: [],
    });
    assert.equal(
      without.some((flag) => flag.kind === "tatva"),
      false,
    );
    const tatva = verifiedFlags().find((flag) => flag.kind === "tatva");
    assert.equal(PASSPORT_CHECKS.find((check) => check.kind === "tatva")?.means, tatva?.explanation);
  });

  it("describes Employment verified as the operator check it is, naming no organisation", () => {
    // profiles.employment_verified is set by an operator approval with an evidence note; no organisation takes part.
    const check = PASSPORT_CHECKS.find((item) => item.kind === "employment");
    assert.ok(check);
    const copy = `${check.means} ${check.notMean}`;
    assert.match(copy, /does not name an organisation/);
    assert.match(copy, /current employment/);
    assert.doesNotMatch(copy, /with the organisation|by the organisation|employer confirmed/i);
    assert.ok(check.means.startsWith(OPERATOR_NAME_START));
    // The badge's own explanation says the same, so /trust and the badge cannot drift apart.
    const flag = verifiedFlags().find((item) => item.kind === "employment");
    assert.match(flag?.explanation ?? "", /does not name an organisation/);
  });
});

describe("record labels", () => {
  it("uses the credential state labels from the credential rules", () => {
    assert.deepEqual(CREDENTIAL_STATES.map((state) => state.id).sort(), Object.keys(CREDENTIAL_STATE_LABEL).sort());
    for (const state of CREDENTIAL_STATES) assert.equal(state.label, CREDENTIAL_STATE_LABEL[state.id]);
  });

  it("uses the evidence labels from the evidence rules", () => {
    assert.deepEqual(
      EVIDENCE_STATES.map((state) => state.id),
      ["claimed", "evidence_backed", "verified"],
    );
    assert.equal(EVIDENCE_STATES[0].label, evidenceTrustLabel({}).label);
    assert.equal(EVIDENCE_STATES[1].label, evidenceTrustLabel({ hasDocument: true }).label);
    assert.equal(EVIDENCE_STATES[2].label, evidenceTrustLabel({ verificationState: "verified" }).label);
  });

  it("matches the organisation trust panel wording", () => {
    const thin = trustEvidenceChecks({
      gstVerified: true,
      kycVerified: true,
      verifiedProjects: 0,
      verifiedReviews: 0,
      hasQcNotes: false,
    });
    assert.equal(thin.breakdown[0].label, RECORD_LABELS.organisationGst);
    assert.equal(thin.breakdown[1].label, RECORD_LABELS.organisationKyc);
    assert.equal(thin.insufficient, true);
  });

  it("finds every component label in the file that renders it", () => {
    for (const key of Object.keys(RECORD_LABELS) as (keyof typeof RECORD_LABELS)[]) {
      const source = readFileSync(join(process.cwd(), RECORD_LABEL_SOURCES[key]), "utf8");
      assert.ok(source.includes(RECORD_LABELS[key]), `"${RECORD_LABELS[key]}" is no longer in ${RECORD_LABEL_SOURCES[key]}`);
    }
  });

  it("gives every record rule labels, a body and a grantor", () => {
    assert.equal(new Set(RECORD_RULES.map((rule) => rule.id)).size, RECORD_RULES.length);
    for (const rule of RECORD_RULES) {
      assert.ok(rule.labels.length > 0 && rule.labels.every(Boolean));
      assert.ok(rule.body && rule.grantedBy);
    }
  });
});

describe("work confirmations by link", () => {
  it("leaves the record rules exactly as they are while the feature is off", () => {
    assert.equal(recordRules(false), RECORD_RULES);
  });

  it("adds the confirmation rule after work photos and keeps the role and photo labels honest", () => {
    const rules = recordRules(true);
    assert.equal(rules.length, RECORD_RULES.length + 1);
    assert.equal(new Set(rules.map((rule) => rule.id)).size, rules.length);
    assert.equal(rules[rules.findIndex((rule) => rule.id === "photos") + 1], PEER_CONFIRMATION_RULE);
    for (const rule of rules.filter((item) => item.id === "experience" || item.id === "photos")) {
      assert.match(rule.grantedBy, /^Never the member/);
      assert.match(rule.grantedBy, /\b(no screen|no action) today\b/);
      assert.match(rule.grantedBy, /confirm(s it|ation) by link/);
    }
    for (const rule of rules.filter((item) => item.id !== "experience" && item.id !== "photos" && item.id !== "confirmations")) {
      assert.equal(rule, RECORD_RULES.find((item) => item.id === rule.id));
    }
  });

  it("describes a confirmation as a person's statement, never as a check", () => {
    const rule = PEER_CONFIRMATION_RULE;
    assert.ok(rule.labels.length > 0 && rule.body && rule.grantedBy);
    assert.doesNotMatch([rule.title, ...rule.labels, rule.body, rule.grantedBy].join(" "), /verif/i);
    assert.ok(rule.body.includes(`${CONFIRMATION_LINK_DAYS} days`));
    assert.ok(rule.body.includes(`not a check by ${OPERATOR_NAME}`));
    assert.equal(rule.labels[0].startsWith(RECORD_LABELS.peerConfirmed), true);
    assert.match(rule.grantedBy, /never changes the role's or the photo's own label/);
  });
});

describe("employer confirmations", () => {
  it("leaves the rules as they are without the crew migration", () => {
    assert.equal(recordRules(false, false), RECORD_RULES);
  });
  it("says who confirms a role once the migration is applied", () => {
    for (const peer of [false, true]) {
      const rule = recordRules(peer, true).find((item) => item.id === "experience");
      assert.ok(rule);
      assert.match(rule.grantedBy, /^Never the member/);
      assert.match(rule.grantedBy, /Only the organisation named on the role can confirm it/);
      assert.match(rule.grantedBy, /GST or KYC/);
      assert.doesNotMatch(rule.grantedBy, /no screen today/);
    }
  });
});

describe("demonstration, reporting and limits", () => {
  it("uses the demo label and description from the demo rules", () => {
    assert.equal(DEMONSTRATION.label, DEMO_LABEL);
    assert.equal(DEMONSTRATION.description, DEMO_DESCRIPTION);
    assert.ok(DEMONSTRATION.points[0].includes(DEMO_LABEL));
  });

  it("opens the demonstration section with its own lead, not the chip's note", () => {
    assert.notEqual(DEMONSTRATION.lead, DEMONSTRATION.description);
    assert.match(DEMONSTRATION.lead, /not real people, companies, projects or openings/);
  });

  it("uses the report kinds and reason limits from the report rules", () => {
    assert.deepEqual(REPORTING.kinds, REPORT_ENTITY_KINDS);
    assert.equal(REPORTING.reasonMin, REPORT_REASON_MIN);
    assert.equal(REPORTING.reasonMax, REPORT_REASON_MAX);
    for (const kind of REPORT_ENTITY_KINDS) assert.ok(REPORTING.points[0].includes(kind), `reporting copy names ${kind}`);
    const faq = FAQS.find((item) => item.id === "wrong");
    assert.ok(faq?.answer.includes(`${REPORT_REASON_MIN} to ${REPORT_REASON_MAX} characters`));
  });

  it("says every check needs a written evidence note, without quoting the console's length limit", () => {
    const rule = NEVER_DOES.find((item) => item.title === "Never records a check without evidence");
    assert.match(rule?.body ?? "", /without a written evidence note that says what was checked/);
    assert.doesNotMatch(rule?.body ?? "", new RegExp(`\\b${EVIDENCE_NOTE_MIN} characters`));
  });
});

describe("the team's name", () => {
  it("has one spelling, capitalised only where it opens a sentence or a field", () => {
    assert.equal(OPERATOR_NAME_START, OPERATOR_NAME.charAt(0).toUpperCase() + OPERATOR_NAME.slice(1));
    const copy = [
      ...PASSPORT_CHECKS.flatMap((check) => [check.means, check.notMean, check.grantedBy]),
      ...[recordRules(false), recordRules(true, true)].flatMap((rules) => rules.flatMap((rule) => [rule.body, rule.grantedBy])),
      ...CREDENTIAL_STATES.map((state) => state.note),
      ...VERIFY_STEPS.map((step) => step.body),
      ...DEMONSTRATION.points,
      ...PRIVACY_POINTS.map((point) => point.body),
      ...REPORTING.points,
      ...NEVER_DOES.map((item) => item.body),
      ...FAQS.map((faq) => faq.answer),
    ];
    assert.ok(copy.some((text) => text.includes(OPERATOR_NAME)) && copy.some((text) => text.includes(OPERATOR_NAME_START)));
    for (const text of copy) {
      assert.doesNotMatch(text, new RegExp(`(^|[.!?]\\s+)${OPERATOR_NAME}`), text);
      // "Operators" was a second name for the same team on this page.
      assert.doesNotMatch(text, /\boperators?\b/i, text);
    }
  });

  it("is spelled the same in the client components that write it out", () => {
    for (const file of OPERATOR_NAME_SOURCES) {
      const source = readFileSync(join(process.cwd(), file), "utf8");
      assert.ok(source.includes(OPERATOR_NAME) || source.includes(OPERATOR_NAME_START), `${file} no longer names ${OPERATOR_NAME}`);
      assert.doesNotMatch(source, /TatvaOps operations|the operations team|IDENTITI operators/, `${file} uses an old name for ${OPERATOR_NAME}`);
    }
  });
});

describe("page structure", () => {
  it("has unique anchors and unique FAQ ids", () => {
    assert.equal(new Set(TRUST_SECTIONS.map((section) => section.id)).size, TRUST_SECTIONS.length);
    assert.equal(new Set(FAQS.map((faq) => faq.id)).size, FAQS.length);
    assert.ok(FAQS.length >= 8);
  });

  it("links the steps to the passport and the document vault only", () => {
    const hrefs = VERIFY_STEPS.flatMap((step) => (step.href ? [step.href] : []));
    assert.ok(hrefs.includes(PASSPORT_HREF) && hrefs.includes(DOCUMENTS_HREF));
    assert.ok(hrefs.includes(passportEditHref("verification")));
    assert.ok(hrefs.every((href) => href === PASSPORT_HREF || href === DOCUMENTS_HREF || href === passportEditHref("verification")));
  });

  it("lists the request kinds the form offers, all of which the console can approve", () => {
    const form = readFileSync(join(process.cwd(), REQUEST_FORM_SOURCE), "utf8");
    const options = [...form.matchAll(/\{ value: "(identity|employment|trade|skill|credential|project|tatva)", label: "([^"]+)"/g)];
    assert.deepEqual(
      options.map((match) => match[2]),
      [...REQUEST_KINDS],
    );
    assert.ok(options.every((match) => verificationApproval({ kind: match[1], profile_id: "p" }).approvable));
    const step = VERIFY_STEPS.find((item) => item.id === "request");
    for (const kind of REQUEST_KINDS) assert.ok(step?.body.includes(kind), `request step names ${kind}`);
  });

  it("does not present the vault or project opt-in as a route to a higher label", () => {
    const vault = VERIFY_STEPS.find((item) => item.id === "documents");
    assert.ok(vault?.body.includes(`not sent to ${OPERATOR_NAME}`));
    assert.match(vault?.body ?? "", /does not start or satisfy a check/);
    const answers = FAQS.map((faq) => faq.answer).join(" ");
    assert.doesNotMatch(answers, /verified project you opted in to,/);
    assert.doesNotMatch(answers, /You do not apply for it/);
    for (const rule of RECORD_RULES.filter((item) => item.id === "experience" || item.id === "photos")) {
      assert.match(rule.grantedBy, /^Never the member/);
      assert.match(rule.grantedBy, /\b(no screen|no action) today\b/);
    }
  });

  it("makes no claim about scores, ratings, pricing or selling data that the product cannot back", () => {
    const all = [
      GET_VERIFIED_LEAD,
      ...VERIFY_STEPS.flatMap((item) => [item.title, item.body]),
      ...NEVER_DOES.flatMap((item) => [item.title, item.body]),
      ...PRIVACY_POINTS.flatMap((item) => [item.title, item.body]),
      ...FAQS.flatMap((item) => [item.question, item.answer]),
    ].join(" ");
    assert.equal(/\bsell|\bsold\b|advertis/i.test(all), false);
    assert.equal(/\bfees?\b|\bfree\b|\bpric|\bbuy\b|\bcharge/i.test(all), false);
    assert.equal(/\d+\s?%|\b\d+\/100\b|\bstars?\b/i.test(all), false);
  });

  it("builds FAQ structured data from the same answers", () => {
    const data = trustFaqJsonLd();
    assert.equal(data["@type"], "FAQPage");
    assert.equal((data.mainEntity as unknown[]).length, FAQS.length);
  });
});
