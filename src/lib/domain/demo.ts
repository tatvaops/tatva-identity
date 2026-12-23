import type { VerificationState } from "@/lib/types/identity";

/**
 * Demonstration records.
 *
 * The labelled demo seeds give every person, organisation, project, job, gig,
 * post and catalogue skill a fixed id of one of two shapes:
 *   - the platform seed: `a0000000-0000-4000-8000-000000000001`, one or two
 *     leading hex digits, zeros, then a short decimal counter;
 *   - the network seed (20261208120000_identiti_network_seed.sql):
 *     `b2100000-0000-4000-8000-00000000001e`, three leading hex digits, five
 *     zeros, then `lpad(to_hex(i), 12, '0')`, a hex counter.
 * Live records use random v4 UUIDs, which have a vanishingly small chance of
 * matching either shape. That lets every surface, including client
 * components, label demo records without an extra query.
 *
 * tests/db/demo-ids.test.ts asserts every seeded record follows the pattern, so
 * a new seed that breaks the convention fails the test suite instead of
 * silently showing unlabelled demo data.
 */

const DEMO_ID = /^(?:[0-9a-f]{1,2}0{6,7}-0000-4000-8000-0{6}[0-9]{6}|[0-9a-f]{3}0{5}-0000-4000-8000-0{6}[0-9a-f]{6})$/;

/**
 * LIKE pattern for demo ids held as text. Every labelled seed id contains
 * `-0000-4000-8000-`; live v4 ids almost never do.
 *
 * It does not work on uuid columns: Postgres has no LIKE for uuid, so
 * `.like("id", …)` or `.not("id", "like", …)` fails with error 42883 ("operator
 * does not exist: uuid ~~ unknown"). Filter uuid columns by range with
 * seedIdExclusionFilters / seedIdOnlyFilter in src/lib/domain/sample-records.ts.
 */
export const DEMO_RECORD_ID_LIKE = "%-0000-4000-8000-%";

export function isDemoRecordId(id: string | null | undefined): boolean {
  if (!id || id.length !== 36) return false;
  const [first] = id.split("-");
  return first.length === 8 && DEMO_ID.test(id.toLowerCase());
}

/**
 * A completed check (identity, employment, trade, GST, KYC, project, work photo)
 * says that somebody did the checking. Nobody does that for a demonstration
 * record, so loaders pass every stored check through this before a page, card,
 * share image, badge or gate check can print it. Operators still see the stored
 * value in /admin, which reads the columns directly.
 */
export function completedCheck(ownerId: string | null | undefined, value: unknown): boolean {
  return value === true && !isDemoRecordId(ownerId);
}

/**
 * The state a credential may show. On a demonstration record nobody reviewed the
 * credential, so "verified" and "pending" both read as what they are: self declared.
 */
export function credentialState(ownerId: string | null | undefined, state: VerificationState): VerificationState {
  return isDemoRecordId(ownerId) && (state === "verified" || state === "pending") ? "self_declared" : state;
}

export const DEMO_LABEL = "Demo";
export const DEMO_DESCRIPTION =
  "Demonstration record. It shows how IDENTITI works and is not a real person, company, project or opening.";

/** Stands where a live passport lists its completed checks. */
export const DEMO_CHECKS_NOTE = "Demonstration record, so no checks are shown. Live passports list completed checks here.";

/** The line shown when a record has no completed check: the demonstration note, or the caller's own wording. */
export function noChecksLabel(ownerId: string | null | undefined, live: string): string {
  return isDemoRecordId(ownerId) ? DEMO_CHECKS_NOTE : live;
}

/**
 * The label sentence that closes seeded demonstration text ("… Demonstration post.", "… Demonstration
 * post — not a real update.", "… Labelled sample data."), when it is a sentence of its own at the very
 * end. The capture keeps the full stop of the sentence before it. No lookbehind: client components
 * import this file, and older Safari cannot parse one.
 */
const DEMO_NOTE =
  /(^|[.!?])\s*(?:Demonstration (?:post|comment|project|QC note|testimonial)(?:\s*[—–-][^.]*)?|Labelled sample data)\.\s*$/;

/** The label sentence that opens a seeded note on how a product was used ("Demonstration use. Kota laid …"). */
const LEADING_DEMO_NOTE = /^\s*Demonstration use\.\s*/;

/**
 * Demonstration text without its label sentence: the closing one above, or the opening "Demonstration
 * use." of a product-use note. Use it only where the record already shows the Demo chip (DemoBadge keyed
 * on the same id), which then carries the label; everywhere else the sentence stays. Live records come
 * back unchanged. Null when nothing is left.
 */
export function withoutDemoNote(id: string | null | undefined, text: string | null | undefined): string | null {
  if (!text || !isDemoRecordId(id)) return text ?? null;
  return text.replace(LEADING_DEMO_NOTE, "").replace(DEMO_NOTE, "$1").trim() || null;
}
