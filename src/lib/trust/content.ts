/**
 * Content model for the public "How verification works" page (/trust).
 *
 * Every label a member sees in the product is either imported from its source
 * of truth (src/lib/domain/*) or pinned by src/lib/trust/content.test.ts, which
 * fails when the product's wording changes. Statements here describe rules the
 * code and migrations enforce; nothing is aspirational. Where a label exists but
 * no action in the product can grant it yet, the copy says so instead of naming
 * a grantor.
 */
import { CREDENTIAL_STATE_LABEL } from "@/lib/domain/credentials";
import { DEMO_DESCRIPTION, DEMO_LABEL } from "@/lib/domain/demo";
import { evidenceTrustLabel, type EvidenceTrustId } from "@/lib/domain/evidence";
import { passportEditHref } from "@/lib/domain/passport-links";
import { REPORT_ENTITY_KINDS, REPORT_REASON_MAX, REPORT_REASON_MIN } from "@/lib/domain/reports";
import { SKILL_LEVEL_HELP, SKILL_LEVEL_LABEL, type VerificationFlag } from "@/lib/domain/verification";
import { CONFIRMATION_LINK_DAYS } from "@/lib/domain/work-confirmation";
import type { SkillVerificationLevel, VerificationState } from "@/lib/types/identity";

export const TRUST_PATH = "/trust";
export const TRUST_TITLE = "How verification works";
export const TRUST_DESCRIPTION =
  "What every verification label on IDENTITI means, who can grant it, what it does not prove, and how to get your own passport verified.";

/**
 * The one member-facing name for the team that records checks and reviews reports
 * and journals. Mid-sentence; OPERATOR_NAME_START opens a sentence or a field.
 */
export const OPERATOR_NAME = "the Tatva team";
export const OPERATOR_NAME_START = "The Tatva team";

/**
 * Client components that spell OPERATOR_NAME out, so this module's copy stays out
 * of their bundles. The test reads each file and fails when one names the team
 * any other way.
 */
export const OPERATOR_NAME_SOURCES = [
  "src/features/identiti/strength-evidence.ts",
  "src/features/identiti/service-brand-view.tsx",
  "src/features/identiti/product-brand-view.tsx",
  "src/features/journals/journal-forms.tsx",
  "src/features/journals/journal-create-preview.tsx",
  "src/features/journals/journal-manage.tsx",
  "src/features/journals/journals-feed.tsx",
  "src/features/settings/settings-workspace.tsx",
  "src/components/identity/safety-actions.tsx",
  "src/features/feed/post-menu.tsx",
  "src/features/messaging/thread-header.tsx",
  "src/features/passport/verification-tracker.tsx",
  "src/lib/domain/evidence.ts",
  "src/lib/actions/organisation.ts",
] as const;

export const PASSPORT_HREF = "/passport";
export const DOCUMENTS_HREF = "/passport/documents";
/** Opens the request window itself. */
export const REQUEST_HREF = passportEditHref("verification");

/* -------------------------------------------------------------------------- */
/* Skill evidence ladder                                                      */
/* -------------------------------------------------------------------------- */

export type SkillLadderStep = {
  id: SkillVerificationLevel;
  /** Rung number, 1 = weakest evidence. */
  rank: number;
  /** Exact label on skill chips (SKILL_LEVEL_LABEL). */
  label: string;
  /** Exact tooltip text (SKILL_LEVEL_HELP). */
  help: string;
  grantedBy: string;
  notMean: string;
};

/**
 * Weakest to strongest. This is the reverse of the "strongest evidence first"
 * order passports use to group skills (TIERS in profile-skills-grouped.tsx and
 * SKILL_ORDER in profile-print-sheet.tsx); the test reads both files.
 */
export const SKILL_LADDER_ORDER: readonly SkillVerificationLevel[] = [
  "self_declared",
  "community_endorsed",
  "certification_verified",
  "employer_verified",
  "tatva_verified",
];

/** Files whose skill grouping order the ladder must mirror (repo-relative). */
export const SKILL_ORDER_SOURCES = [
  "src/features/profile/profile-skills-grouped.tsx",
  "src/features/profile/profile-print-sheet.tsx",
] as const;

const SKILL_LADDER_DETAIL: Record<SkillVerificationLevel, { grantedBy: string; notMean: string }> = {
  self_declared: {
    grantedBy: "You. Every skill you add to your passport starts here, and you cannot choose a higher level yourself.",
    notMean: "Nobody else has checked it. Read it as a claim.",
  },
  community_endorsed: {
    grantedBy:
      "Another signed-in member who endorses the skill. You cannot endorse your own skill, and people you have blocked or who have blocked you cannot endorse you.",
    notMean: "It is not employer verification. An endorsement is a peer's opinion, not a checked record.",
  },
  employer_verified: {
    grantedBy:
      "Not the member, and it cannot be requested. There is no self-service route to this level today: opting in to a project or having an employer on your passport does not raise a skill by itself.",
    notMean: "It does not rate how well the work was done, and it is not a reference from the employer.",
  },
  certification_verified: {
    grantedBy: "Not the member. There is no self-service route to this level: adding a credential does not raise a skill by itself.",
    notMean: "It does not show the certificate. Credential files and document numbers stay private.",
  },
  tatva_verified: {
    grantedBy: "Not the member, and it cannot be requested. There is no self-service route to this level today.",
    notMean: "It is not a guarantee of future work quality, and it is not a score.",
  },
};

export const SKILL_LADDER: readonly SkillLadderStep[] = SKILL_LADDER_ORDER.map((id, index) => ({
  id,
  rank: index + 1,
  label: SKILL_LEVEL_LABEL[id],
  help: SKILL_LEVEL_HELP[id],
  ...SKILL_LADDER_DETAIL[id],
}));

/* -------------------------------------------------------------------------- */
/* Passport checks (header badges)                                            */
/* -------------------------------------------------------------------------- */

export type PassportCheck = {
  kind: VerificationFlag["kind"];
  /** Exact badge label; pinned against flagsFromEvidence() by the test. */
  label: string;
  means: string;
  notMean: string;
  grantedBy: string;
};

export const PASSPORT_CHECKS: readonly PassportCheck[] = [
  {
    kind: "identity",
    label: "Identity verified",
    means: "An identity check was completed for this person.",
    notMean: "It says nothing about skill or work quality. Document numbers are never shown on the network.",
    grantedBy: `${OPERATOR_NAME_START}, after reviewing a verification request. Approval is refused without a written evidence note.`,
  },
  {
    kind: "employment",
    label: "Employment verified",
    // profiles.employment_verified is set only by an operator approval with an evidence note.
    // No organisation takes part, so this must never read as the employer's confirmation.
    means: `${OPERATOR_NAME_START} recorded an employment check for this person, with a written evidence note.`,
    notMean: "It does not name an organisation or confirm current employment. Pay and rates stay private.",
    grantedBy: `${OPERATOR_NAME_START}, after reviewing a verification request, with an evidence note.`,
  },
  {
    kind: "trade",
    label: "Trade verified",
    means: "The primary trade is confirmed from verified work, not only a self-declared title.",
    notMean: "It does not cover every skill on the passport. Each skill carries its own level.",
    grantedBy: `${OPERATOR_NAME_START}, after reviewing a verification request, with an evidence note.`,
  },
  {
    kind: "project",
    label: "Project verified",
    means: "At least one project this person opted in to is marked verified.",
    notMean: "It does not mean every project on the passport is verified. Each project shows its own state.",
    grantedBy: `${OPERATOR_NAME_START} marks a project verified, with an evidence note. Being named on a project is not enough: you have to opt in.`,
  },
  {
    kind: "skill",
    label: "Skill verified",
    means: "At least one skill has employer, certification or Tatva verification, not only self-declaration.",
    notMean: "Other skills on the same passport may still be self declared. Check the label on each one.",
    grantedBy:
      "Nobody grants this badge directly. It follows from the skill levels above, and none of the three levels that count can be set or requested by a member today.",
  },
  {
    kind: "credential",
    label: "Credential verified",
    means: "At least one public credential is in the verified state.",
    notMean: "The file is not public. Only the state is shown; files and document numbers stay private.",
    grantedBy: `${OPERATOR_NAME_START} sets a credential to verified, with an evidence note.`,
  },
  {
    kind: "tatva",
    label: "Tatva verified",
    means: "Identity, employment, and at least one verified skill or project are in place.",
    notMean: "It is a combination of the checks above, not a separate inspection and not a score.",
    grantedBy: "Nobody. It appears on its own when the three conditions are met and disappears if one is removed.",
  },
];

/* -------------------------------------------------------------------------- */
/* Labels on individual records                                               */
/* -------------------------------------------------------------------------- */

const CREDENTIAL_STATE_ORDER: readonly VerificationState[] = [
  "self_declared",
  "not_submitted",
  "pending",
  "verified",
  "expired",
  "revoked",
];

const CREDENTIAL_STATE_NOTE: Record<VerificationState, string> = {
  self_declared: "Added by the member. Not checked.",
  not_submitted: "Listed without anything to check yet.",
  pending: "Waiting for a check.",
  verified: `Set by ${OPERATOR_NAME} with an evidence note.`,
  expired: "Past its expiry date, or set as expired. A dated credential shows this automatically.",
  revoked: "Withdrawn. It stays labelled rather than silently disappearing.",
};

export const CREDENTIAL_STATES: readonly { id: VerificationState; label: string; note: string }[] = CREDENTIAL_STATE_ORDER.map((id) => ({
  id,
  label: CREDENTIAL_STATE_LABEL[id],
  note: CREDENTIAL_STATE_NOTE[id],
}));

const EVIDENCE_INPUT: Record<EvidenceTrustId, Parameters<typeof evidenceTrustLabel>[0]> = {
  claimed: {},
  evidence_backed: { hasMedia: true },
  verified: { operatorVerified: true },
};

/** Claimed → Evidence-backed → Verified, with the product's own wording. */
export const EVIDENCE_STATES: readonly { id: EvidenceTrustId; label: string; detail: string }[] = (
  ["claimed", "evidence_backed", "verified"] as const
).map((id) => {
  const trust = evidenceTrustLabel(EVIDENCE_INPUT[id]);
  return { id, label: trust.label, detail: trust.detail };
});

/**
 * Labels rendered by feature components. They are string literals there, so
 * the test reads those files and fails when a label is renamed.
 */
export const RECORD_LABELS = {
  experienceSelf: "Self declared",
  experienceConfirmed: "Employer confirmed",
  photoClaimed: "Claimed work photo",
  photoSupervisor: "Supervisor verified",
  photoBrand: "Brand verified",
  reviewRelationship: "Verified relationship",
  organisationGst: "GST verified",
  organisationKyc: "KYC verified",
  insufficientEvidence: "Not enough labelled evidence yet",
  /** Work confirmations by link: a named person's statement, never a check. */
  peerConfirmed: "Confirmed by",
} as const;

/** Where each RECORD_LABELS literal lives in the product (repo-relative). */
export const RECORD_LABEL_SOURCES: Record<keyof typeof RECORD_LABELS, string> = {
  experienceSelf: "src/features/profile/profile-print-sheet.tsx",
  experienceConfirmed: "src/features/profile/profile-experience-timeline.tsx",
  photoClaimed: "src/features/identiti/pro-work-gallery.tsx",
  photoSupervisor: "src/features/identiti/pro-work-gallery.tsx",
  photoBrand: "src/features/identiti/pro-work-gallery.tsx",
  reviewRelationship: "src/features/identiti/gig-worker-view.tsx",
  organisationGst: "src/lib/domain/trust-score.ts",
  organisationKyc: "src/lib/domain/trust-score.ts",
  insufficientEvidence: "src/features/identiti/service-brand-view.tsx",
  peerConfirmed: "src/features/confirmations/confirmation-lines.tsx",
};

export type RecordRule = {
  id: string;
  title: string;
  labels: readonly string[];
  body: string;
  grantedBy: string;
};

export const RECORD_RULES: readonly RecordRule[] = [
  {
    id: "experience",
    title: "Work history",
    labels: [RECORD_LABELS.experienceSelf, RECORD_LABELS.experienceConfirmed],
    body: "Every role you add is saved as self declared, and editing it keeps it that way. The confirmed label is reserved for a role whose record is marked as verified by the organisation.",
    grantedBy:
      "Never the member. There is also no screen today where an employer can confirm a role, so a role you add stays self declared. The Employment verified badge is a separate check.",
  },
  {
    id: "photos",
    title: "Work photos",
    labels: [RECORD_LABELS.photoClaimed, RECORD_LABELS.photoSupervisor, RECORD_LABELS.photoBrand],
    body: "A photo you upload is a claim and is labelled as one. The two verified labels are reserved for photos checked on site or by the brand whose product was used.",
    grantedBy:
      "Never the member: every upload is saved as a claimed work photo. There is no action today that lets a supervisor or a brand confirm a photo, so asking one to verify it here will not change the label.",
  },
  {
    id: "evidence",
    title: "Evidence items",
    labels: EVIDENCE_STATES.map((state) => state.label),
    body: "Attaching a photo moves a claim to evidence-backed. That shows a supporting file exists; it is not independent verification.",
    grantedBy:
      "You attach the file. You cannot mark an item verified yourself, and attaching more files never does it. There is no request route for verifying a single evidence item today.",
  },
  {
    id: "reviews",
    title: "Supervisor reviews",
    labels: [RECORD_LABELS.reviewRelationship],
    body: `A supervisor review is entered by ${OPERATOR_NAME} from what a named supervisor said. The relationship label appears only when the working relationship itself was confirmed.`,
    grantedBy: `${OPERATOR_NAME_START}, with an evidence note saying how the review was heard and how the relationship was confirmed.`,
  },
  {
    id: "projects",
    title: "Projects and the organisations on them",
    labels: ["Verified"],
    body: "A project can name a client or contractor only when the other side confirms the link. People named on a project by someone else stay hidden until they opt in, and anyone can remove themselves. Site journals are a separate record and are not verified projects.",
    grantedBy: `The organisation or project owner who did not ask confirms a link. Only ${OPERATOR_NAME} marks a project verified; after that, its evidence changes only through the team.`,
  },
  {
    id: "organisations",
    title: "Organisations",
    labels: [RECORD_LABELS.organisationGst, RECORD_LABELS.organisationKyc, RECORD_LABELS.insufficientEvidence],
    body: "GST and KYC checks are recorded one at a time. A brand's trust panel lists each check as present or not yet. Reviews of an organisation need a shared, opted-in project with it, are limited to one per reviewer, and cannot be edited by the organisation's own people.",
    grantedBy: `${OPERATOR_NAME_START}, with an evidence note for each check. A GSTIN, when recorded, is kept in a history only the team can see and is never shown on a public page.`,
  },
];

/**
 * "Confirmed by <name>" lines from work confirmations by link
 * (passport-work-confirmations). The trust page shows this rule, and the
 * wording below for the two rules it touches, only while that feature is live:
 * switch on and supabase/migrations/20261222200000_work_confirmations.sql
 * applied. A confirmation is one person's statement. It never borrows the
 * checks' wording and never changes a record's own label.
 */
export const PEER_CONFIRMATION_RULE: RecordRule = {
  id: "confirmations",
  title: "Confirmations by people who saw the work",
  labels: [`${RECORD_LABELS.peerConfirmed} …`],
  body: `A member can ask a supervisor, client or colleague to confirm one role or one work photo through a single-use link that lasts ${CONFIRMATION_LINK_DAYS} days. That person signs in, says how they know the work, and confirms or declines. A confirmation shows their name and the role and company they gave. It is their own statement, not a check by ${OPERATOR_NAME}.`,
  grantedBy: `Only the signed-in person who opened the link; the member who asked cannot answer it. ${OPERATOR_NAME_START} can remove a confirmation but never add one. It never changes the role's or the photo's own label. Declines are never shown on public pages, the member can hide a confirmation, and either person can remove it.`,
};

const PEER_CONFIRMATION_GRANTED_BY: Readonly<Record<string, string>> = {
  experience:
    "Never the member. There is also no screen today where an employer can set the confirmed label, so a role you add stays self declared, even after someone confirms it by link. The Employment verified badge is a separate check.",
  photos:
    "Never the member: every upload is saved as a claimed work photo. There is no action today that lets a supervisor or a brand set a verified label, and a confirmation by link leaves the photo labelled as claimed.",
};

/**
 * Work history wording once employer confirmations exist
 * (supabase/migrations/20261222170000_crew_invites.sql applied): the
 * organisation named on a role can confirm it, so "no screen today" is no
 * longer true, whether or not the company-crew-invites switch is on.
 */
const EMPLOYER_CONFIRMED_BODY =
  "Every role you add is saved as self declared, and editing it keeps it that way. The confirmed label appears only when the organisation named on the role confirms it.";
const EMPLOYER_CONFIRMED_GRANTED_BY = `Never the member. Only the organisation named on the role can confirm it, and only after ${OPERATOR_NAME} has verified its GST or KYC. Changing the title, organisation or start date removes the label, and so does the organisation losing its verification. The Employment verified badge is a separate check.`;
const EMPLOYER_AND_PEER_GRANTED_BY = `Never the member. Only the organisation named on the role can confirm it, and only after ${OPERATOR_NAME} has verified its GST or KYC; a confirmation by link from someone else leaves the label as it is. Changing the title, organisation or start date removes the label, and so does the organisation losing its verification. The Employment verified badge is a separate check.`;

/**
 * The record rules the trust page shows. Both off: exactly RECORD_RULES.
 * Confirmations by link live: the role and photo rules say what a confirmation
 * by link does and does not do, and the confirmation rule follows the photo
 * rule. Employer confirmations installed: the work history rule says who can
 * confirm a role.
 */
export function recordRules(peerConfirmations: boolean, employerConfirmations = false): readonly RecordRule[] {
  if (!peerConfirmations && !employerConfirmations) return RECORD_RULES;
  const rules = RECORD_RULES.map((rule) => {
    if (employerConfirmations && rule.id === "experience") {
      return { ...rule, body: EMPLOYER_CONFIRMED_BODY, grantedBy: peerConfirmations ? EMPLOYER_AND_PEER_GRANTED_BY : EMPLOYER_CONFIRMED_GRANTED_BY };
    }
    const grantedBy = peerConfirmations ? PEER_CONFIRMATION_GRANTED_BY[rule.id] : undefined;
    return grantedBy ? { ...rule, grantedBy } : rule;
  });
  if (!peerConfirmations) return rules;
  const after = rules.findIndex((rule) => rule.id === "photos") + 1;
  return [...rules.slice(0, after), PEER_CONFIRMATION_RULE, ...rules.slice(after)];
}

/* -------------------------------------------------------------------------- */
/* Getting verified                                                           */
/* -------------------------------------------------------------------------- */

export type VerifyStep = { id: string; title: string; body: string; href?: string; cta?: string };

/** Lead for the "Get verified" section. Kept here so the claims test covers it. */
export const GET_VERIFIED_LEAD = "Verification follows evidence. You cannot give yourself a label.";

/** What the passport's "Request a check" window offers, in order. Operators can approve each one (both pinned by the test). */
export const REQUEST_KINDS = ["Identity", "Employment", "Trade"] as const;

/** Where the request form lives (repo-relative). */
export const REQUEST_FORM_SOURCE = "src/features/profile/profile-edit.tsx";

export const VERIFY_STEPS: readonly VerifyStep[] = [
  {
    // The trust page renders this step's link with the viewer's own start link (passportStartLink), as its hero
    // button does: "Build your passport" for a visitor or a member without one. href and cta are what a member
    // with a passport sees.
    id: "build",
    title: "Fill in your passport",
    body: "Add your roles, skills, credentials and projects. Everything starts as self declared and is labelled that way, which is fine: an honest claim is the first rung.",
    href: PASSPORT_HREF,
    cta: "Open your passport",
  },
  {
    id: "documents",
    title: "Keep your documents in your private vault",
    body: `Upload JPEG, PNG, WebP or PDF files up to 10 MB. The vault is private storage, visible only to you. Files in it are not sent to ${OPERATOR_NAME}, and uploading one does not start or satisfy a check.`,
    href: DOCUMENTS_HREF,
    cta: "Open your documents",
  },
  {
    id: "request",
    title: "Request a check",
    body: `Choose ${REQUEST_KINDS.slice(0, -1).join(", ")} or ${REQUEST_KINDS.at(-1)} from "Request a check" on your passport. The request carries no files; ${OPERATOR_NAME} reviews it and you get a notice with the outcome.`,
    href: REQUEST_HREF,
    cta: "Request a check",
  },
  {
    id: "work",
    title: "Add real work and ask for endorsements",
    body: "Opt in to projects you worked on, attach photos of finished work, and ask people who worked with you to endorse skills. An endorsement moves a skill to community endorsed, and a verified project you opted in to earns the Project Verified badge. Neither raises a skill above community endorsed.",
  },
];

/* -------------------------------------------------------------------------- */
/* Demonstration data, privacy, reporting                                     */
/* -------------------------------------------------------------------------- */

export const DEMONSTRATION = {
  label: DEMO_LABEL,
  /** The section's own opening line. `description` is the note the chip itself carries, quoted on the page. */
  lead: "Some records are samples that show how IDENTITI works. They are not real people, companies, projects or openings.",
  description: DEMO_DESCRIPTION,
  points: [
    `Demonstration records carry a "${DEMO_LABEL}" label wherever they appear.`,
    "Demonstration job and gig listings do not accept real applications.",
    "Demonstration records are kept out of the sitemap and are not offered to search engines.",
    `${OPERATOR_NAME_START} can hide the demonstration network without deleting anything.`,
  ],
} as const;

export const PRIVACY_POINTS: readonly { title: string; body: string }[] = [
  {
    title: "Documents never become public",
    body: "Files in your vault are stored privately under your own account. Public pages show a credential's state only, never the file or its number.",
  },
  {
    title: "Viewers stay private",
    body: "Profile owners see how many times they were viewed or appeared in search, as counts. They are not shown who viewed them or who searched.",
  },
  {
    title: "You choose each section's audience",
    body: "Parts of your passport can be set to public, connections, recruiters or private. Search previews and link cards use only what a signed-out visitor may see.",
  },
  {
    title: "Some things have no place here at all",
    body: "Passport records have no fields for Aadhaar, bank, payroll, PF/ESI, medical details or home address. Phone numbers are not stored on the public profile, and private rates are not part of it.",
  },
  {
    title: "Evidence notes are never public",
    body: `The note ${OPERATOR_NAME} writes when recording a check is kept in an audit log that only the team can read. On a check you asked for, the reviewer's note is also shown to you, on your passport and in the notification about the decision, and to nobody else outside the team. It records who acted and what they checked, not the contents of your documents.`,
  },
];

export const REPORTING = {
  kinds: REPORT_ENTITY_KINDS,
  reasonMin: REPORT_REASON_MIN,
  reasonMax: REPORT_REASON_MAX,
  points: [
    "Signed-in members can report a post, profile, organisation, job, gig or project and must say why.",
    "You cannot report your own content, and reports are rate limited so the queue cannot be flooded.",
    `${OPERATOR_NAME_START} closes each report with action taken or with no action. Acting can mean hiding a profile, organisation or post, or taking down a single listing.`,
    "A hidden profile or organisation hides its dependent records too: skills, credentials, evidence, reviews and posts.",
    "Blocking works in both directions and removes the connection and follows between the two people. Muting is private to you.",
  ],
} as const;

/* -------------------------------------------------------------------------- */
/* What IDENTITI never does                                                   */
/* -------------------------------------------------------------------------- */

/** Each line is backed by a hard product rule in README.md or docs/professional-network-security.md. */
export const NEVER_DOES: readonly { title: string; body: string }[] = [
  {
    title: "Never keeps a hidden reputation score",
    body: "Passport progress is the share of passport sections you have filled in. Trust panels list labelled evidence, each check present or not yet, and say so when there is not enough evidence.",
  },
  {
    title: "Never upgrades a claim on its own say-so",
    body: "Adding a skill, role, credential or photo always saves it as self declared or claimed. Members cannot set a verified mark on their own records.",
  },
  {
    title: "Never records a check without evidence",
    body: `${OPERATOR_NAME_START} cannot approve a verification, verify a credential or project, or record a GST or KYC check without a written evidence note that says what was checked.`,
  },
  {
    title: "Never publishes your documents or their numbers",
    body: "Vault files are private to you. A GSTIN recorded during a check never appears on a public page.",
  },
  {
    title: "Never tells someone who looked at their profile",
    body: "View and search insights are aggregate counts only.",
  },
  {
    title: "Never passes demonstration records off as real",
    body: "They are labelled wherever they appear and refuse real applications.",
  },
  {
    title: "Never presents AI text as fact",
    body: "AI-assisted summaries are always labelled, built only from recorded evidence, and are not shown when there are too few sources.",
  },
  {
    title: "Never sends your activity to an analytics vendor",
    body: "Product measurement is first-party only.",
  },
];

/* -------------------------------------------------------------------------- */
/* FAQ                                                                        */
/* -------------------------------------------------------------------------- */

export type Faq = { id: string; question: string; answer: string };

export const FAQS: readonly Faq[] = [
  {
    id: "self-declared-bad",
    question: `Is "${SKILL_LEVEL_LABEL.self_declared}" a bad sign?`,
    answer:
      "No. It is the honest starting point for everything on a passport. It tells a reader that the information comes from the person and has not been confirmed by anyone else yet, nothing more.",
  },
  {
    id: "verify-own",
    question: "Can I verify my own skill, role or photo?",
    answer:
      `No. Whatever you add is saved as self declared or claimed, and you cannot set a higher level yourself. A label moves up only when another party confirms it: another member's endorsement for a skill, or a check recorded by ${OPERATOR_NAME}.`,
  },
  {
    id: "request-kinds",
    question: "Which checks can I request?",
    answer:
      "Identity, employment and trade. Each one maps to a single mark on your passport. Skills, credentials and projects have no request: they are checked on the specific record instead.",
  },
  {
    id: "documents-public",
    question: "Will the documents I upload be visible to anyone?",
    answer:
      `No. The vault is private to you, even from ${OPERATOR_NAME}: files in it are not attached to a verification request. Public pages show the state of a credential, such as verified or expired, and never the file or a document number.`,
  },
  {
    id: "endorsement-vs-employer",
    question: `What is the difference between "${SKILL_LEVEL_LABEL.community_endorsed}" and "${SKILL_LEVEL_LABEL.employer_verified}"?`,
    answer:
      "An endorsement comes from another member who vouches for the skill, and any signed-in member other than you can give one. Employer verified is reserved for a skill confirmed by an organisation the person worked with. Members cannot set it and there is no route to request it today, so endorsement is the only level above self declared that you can reach yourself.",
  },
  {
    id: "lose-badge",
    question: "Can a verified mark be removed?",
    answer:
      `Yes. ${OPERATOR_NAME_START} can remove a mark, and you are notified when that happens. Credentials show as expired once their expiry date passes, and can be revoked. Tatva verified disappears if one of its conditions no longer holds.`,
  },
  {
    id: "tatva-verified",
    question: "How do I get Tatva verified?",
    answer:
      "You cannot request it, because the badge is derived rather than granted. It appears when your passport has identity verified, employment verified, and at least one verified skill or verified project.",
  },
  {
    id: "who-viewed",
    question: "Can someone see that I viewed their profile?",
    answer: "No. Owners see counts of views and search appearances. Who viewed or searched is not shown to them.",
  },
  {
    id: "demo",
    question: `Why do some profiles and listings say "${DEMO_LABEL}"?`,
    answer: `${DEMO_DESCRIPTION} Demonstration listings cannot receive real applications.`,
  },
  {
    id: "wrong",
    question: "What if something on a page looks false?",
    answer: `Use the report action on the post, profile, organisation, job, gig or project and give a short reason (${REPORT_REASON_MIN} to ${REPORT_REASON_MAX} characters). ${OPERATOR_NAME_START} reviews each report and either acts on it or closes it with no action.`,
  },
  {
    id: "guarantee",
    question: "Does a verified badge guarantee good work?",
    answer:
      "No. A badge says a specific fact was checked: an identity, an employment record, a credential, a project. It is evidence to weigh alongside photos, reviews and your own conversation, not a promise about a future job.",
  },
];

/* -------------------------------------------------------------------------- */
/* Page sections (anchor navigation)                                          */
/* -------------------------------------------------------------------------- */

export const TRUST_SECTIONS = [
  { id: "ladder", label: "Skill levels" },
  { id: "badges", label: "Passport badges" },
  { id: "records", label: "Record labels" },
  { id: "get-verified", label: "Get verified" },
  { id: "demonstration", label: "Demonstration data" },
  { id: "privacy", label: "Privacy" },
  { id: "reporting", label: "Reporting" },
  { id: "never", label: "What we never do" },
  { id: "faq", label: "Questions" },
] as const;

export type TrustSectionId = (typeof TRUST_SECTIONS)[number]["id"];

/** schema.org FAQPage built from the same answers the page renders. */
export function trustFaqJsonLd(): { [key: string]: string | { [key: string]: string | { [key: string]: string } }[] } {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQS.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: { "@type": "Answer", text: faq.answer },
    })),
  };
}
