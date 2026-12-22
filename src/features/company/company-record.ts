import { BUSINESS_CREDENTIAL_CATEGORIES, standardCategoryId } from "@/lib/domain/org-config";

// Shared with the hero trust badges in src/lib/domain/company-ui-profile.ts, so both name a check the same way.
export { standardCategoryId };
import type { OrgCredential, VerificationState } from "@/lib/types/identity";

/*
 * Pure helpers for the organisation detail page: which secondary reads failed, and how
 * the verification ledger is summarised. Derived only from what the loaders returned.
 */

/* ------------------------------------------------------------------ load state */

export type OrgSectionKey =
  | "people"
  | "services"
  | "projects"
  | "jobs"
  | "gigs"
  | "reviews"
  | "credentials"
  | "posts"
  | "similar";

/** Sections whose read failed. A failed read returns an empty list, which is not an empty record. */
export type OrgSectionFailures = Partial<Record<OrgSectionKey, boolean>>;

type LoadMeta = { configured: boolean; error: string | null };

export function loadFailed(meta: LoadMeta): boolean {
  return Boolean(meta.error) || !meta.configured;
}

export function sectionFailures(results: Partial<Record<OrgSectionKey, { meta: LoadMeta }>>): OrgSectionFailures {
  const failures: OrgSectionFailures = {};
  for (const [key, result] of Object.entries(results) as [OrgSectionKey, { meta: LoadMeta } | undefined][]) {
    if (result && loadFailed(result.meta)) failures[key] = true;
  }
  return failures;
}

export function anySectionFailed(failures: OrgSectionFailures | undefined, keys: readonly OrgSectionKey[]): boolean {
  return keys.some((key) => Boolean(failures?.[key]));
}

/* ------------------------------------------------------------------ verification ledger */

/** Id of the ledger heading on the overview tab: the target of every "Verification ledger" link. */
export function businessPassportAnchor(organisationId: string): string {
  return `business-passport-${organisationId}`;
}

export type LedgerRow = {
  key: string;
  label: string;
  /** What the standard check covers; null for credentials outside the standard list. */
  explanation: string | null;
  state: VerificationState;
  expiryLabel: string | null;
  standard: boolean;
};

export type VerificationLedger = {
  /** Every submitted credential, standard checks first in ledger order. Never filtered by state. */
  onRecord: LedgerRow[];
  /**
   * Standard checks with nothing submitted. `listedAs` names the records the organisation
   * has added for that check without submitting them for verification.
   */
  notSubmitted: { id: string; label: string; explanation: string; listedAs: string[] }[];
  /** Credentials outside the standard list that the organisation added but has not submitted. */
  listedOther: { key: string; label: string }[];
  /** Every record the organisation added but has not submitted, standard or not. */
  listed: number;
  standardOnRecord: number;
  standardTotal: number;
  otherOnRecord: number;
  verified: number;
  /** Expired or revoked: a real negative that stays visible. */
  lapsed: number;
};

export function verificationLedger(credentials: OrgCredential[]): VerificationLedger {
  const isSubmitted = (credential: OrgCredential) => credential.verificationState !== "not_submitted";
  const onRecord: LedgerRow[] = [];
  const notSubmitted: VerificationLedger["notSubmitted"] = [];
  let standardOnRecord = 0;

  for (const category of BUSINESS_CREDENTIAL_CATEGORIES) {
    const inCategory = credentials.filter((credential) => standardCategoryId(credential.category) === category.id);
    const records = inCategory.filter(isSubmitted);
    if (records.length === 0) {
      notSubmitted.push({
        id: category.id,
        label: category.label,
        explanation: category.explanation,
        listedAs: inCategory.map((record) => record.name.trim() || category.label),
      });
      continue;
    }
    standardOnRecord += 1;
    for (const record of records) {
      onRecord.push({
        key: record.id,
        label: record.name.trim() || category.label,
        explanation: category.explanation,
        state: record.verificationState,
        expiryLabel: record.expiryLabel,
        standard: true,
      });
    }
  }

  const others = credentials.filter((credential) => standardCategoryId(credential.category) === null);
  const otherSubmitted = others.filter(isSubmitted);
  for (const record of otherSubmitted) {
    onRecord.push({
      key: record.id,
      label: record.name.trim() || "Credential",
      explanation: null,
      state: record.verificationState,
      expiryLabel: record.expiryLabel,
      standard: false,
    });
  }
  const listedOther = others
    .filter((credential) => !isSubmitted(credential))
    .map((record) => ({ key: record.id, label: record.name.trim() || "Credential" }));

  return {
    onRecord,
    notSubmitted,
    listedOther,
    listed: credentials.filter((credential) => !isSubmitted(credential)).length,
    standardOnRecord,
    standardTotal: BUSINESS_CREDENTIAL_CATEGORIES.length,
    otherOnRecord: otherSubmitted.length,
    verified: onRecord.filter((row) => row.state === "verified").length,
    lapsed: onRecord.filter((row) => row.state === "expired" || row.state === "revoked").length,
  };
}

/** One quiet line for the whole ledger, e.g. "4 of 11 standard checks on record · 3 verified". */
export function ledgerSummaryLine(ledger: VerificationLedger): string {
  // Listed-only records are named, never counted as on record or verified.
  const listed = ledger.listed > 0 ? `${ledger.listed} listed, not yet submitted` : null;
  if (ledger.onRecord.length === 0) {
    return ["No business checks on record yet", listed].filter(Boolean).join(" · ");
  }
  const parts: string[] = [];
  if (ledger.standardOnRecord > 0) {
    parts.push(`${ledger.standardOnRecord} of ${ledger.standardTotal} standard checks on record`);
    if (ledger.otherOnRecord > 0) {
      parts.push(ledger.otherOnRecord === 1 ? "1 other credential" : `${ledger.otherOnRecord} other credentials`);
    }
  } else {
    // Only credentials outside the standard list: lead with them, not with "0 of 11".
    parts.push(ledger.otherOnRecord === 1 ? "1 credential on record" : `${ledger.otherOnRecord} credentials on record`);
  }
  if (ledger.verified > 0) parts.push(`${ledger.verified} verified`);
  if (ledger.lapsed > 0) parts.push(`${ledger.lapsed} lapsed`);
  if (listed) parts.push(listed);
  return parts.join(" · ");
}

const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*";
/** A bare date: "2027", "Mar 2027", "31 March 2027", "03/2027", "2027-03-31". */
const BARE_DATE = new RegExp(`^(?:\\d{1,2}\\s+)?(?:${MONTH}\\s+)?\\d{4}$|^\\d{1,4}[/.-]\\d{1,4}(?:[/.-]\\d{1,4})?$`, "i");

/**
 * Expiry text for a credential row. The stored label is free text: a bare date gets the
 * context it lacks ("Valid to 2027" when verified, otherwise "Expiry: 2027"); a label
 * that already reads as a sentence ("Expired Mar 2026") is shown as written.
 */
export function expiryText(expiryLabel: string | null | undefined, state: VerificationState): string | null {
  const label = expiryLabel?.trim();
  if (!label) return null;
  if (!BARE_DATE.test(label)) return label;
  return state === "verified" ? `Valid to ${label}` : `Expiry: ${label}`;
}
