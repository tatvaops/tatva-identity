/**
 * Demonstration records.
 *
 * The labelled demo network (supabase seed functions) gives every person,
 * organisation, project, job, gig, post and catalogue skill a fixed id of the
 * form `a0000000-0000-4000-8000-000000000001`: one or two leading hex digits,
 * zeros, then a short counter. Live records use random v4 UUIDs, which have a
 * vanishingly small chance of matching this shape. That lets every surface,
 * including client components, label demo records without an extra query.
 *
 * tests/db/demo-ids.test.ts asserts every seeded record follows the pattern, so
 * a new seed that breaks the convention fails the test suite instead of
 * silently showing unlabelled demo data.
 */

const DEMO_ID = /^[0-9a-f]{1,2}0{6,7}-0000-4000-8000-0{6}[0-9]{6}$/;

/**
 * PostgREST `LIKE` / `ILIKE` pattern for demo UUIDs. Every labelled seed id
 * contains `-0000-4000-8000-`; live v4 ids almost never do. Operator list
 * filters use this so Live vs Demo tabs stay accurate without scanning every row.
 */
export const DEMO_RECORD_ID_LIKE = "%-0000-4000-8000-%";

export function isDemoRecordId(id: string | null | undefined): boolean {
  if (!id || id.length !== 36) return false;
  const [first] = id.split("-");
  return first.length === 8 && DEMO_ID.test(id.toLowerCase());
}

export const DEMO_LABEL = "Demo";
export const DEMO_DESCRIPTION =
  "Demonstration record. It shows how IDENTITI works and is not a real person, company, project or opening.";
