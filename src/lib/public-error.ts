const DATABASE_PATTERN =
  /PGRST|postgres|permission denied|row-level|violates|duplicate key|column |relation |JWT|syntax error|undefined column|failed to fetch/i;

/**
 * SQL / PostgREST vocabulary that never belongs in user-facing copy, e.g.
 * "function public.x(uuid) does not exist", "Could not find the function ... in
 * the schema cache", "violates check constraint", "invalid input syntax for type uuid".
 */
const SQL_PATTERN = /\bfunction\b|\bschema\b|\bconstraint\b|invalid input syntax|\bsqlstate\b|\bON CONFLICT\b/i;

// Postgres writes type names in lower case; product copy such as "Enter the entity UUID." stays visible.
const SQL_TYPE_PATTERN = /\buuid\b/;

const GENERIC_ACTION_ERROR = "Couldn't complete that action. Try again.";

export function publicErrorMessage(message?: string | null): string {
  void message;
  return "This information is unavailable right now. Try again in a moment.";
}

export function publicActionError(error?: string | null): string {
  if (!error) return GENERIC_ACTION_ERROR;
  if (DATABASE_PATTERN.test(error) || SQL_PATTERN.test(error) || SQL_TYPE_PATTERN.test(error) || error.length > 140) {
    return GENERIC_ACTION_ERROR;
  }
  return error;
}
