/**
 * Which read errors mean "this database is older than the code" rather than
 * "the read failed".
 *
 * The organisation badge first asks for the full granted column list and, on an
 * older database without the brand columns, retries with the base list, which
 * has no verification flags. That retry is only correct when the first read
 * failed because a column is missing or not granted. A timeout or any other
 * transient failure must surface as "unavailable" (503, not cached): retrying
 * with fewer columns would publish a verified organisation as unverified.
 */

type ReadError = { code?: string | null; message?: string | null } | null | undefined;

/** 42703 undefined column, 42501 insufficient privilege, PGRST204 column not in the schema cache. */
const SCHEMA_ERROR_CODES = new Set(["42703", "42501", "PGRST204"]);

export function isMissingColumnError(error: ReadError): boolean {
  if (!error) return false;
  return typeof error.code === "string" && SCHEMA_ERROR_CODES.has(error.code);
}
