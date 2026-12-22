/** The name every new account carries until the person enters their own (set by the sign-up trigger). */
export const UNNAMED_PROFILE = "New professional";

/** PostgREST `not.in` list that leaves unnamed accounts out of a public list. */
export const UNNAMED_PROFILE_FILTER = `("${UNNAMED_PROFILE}","")`;

export function isNamedProfile(fullName: string | null | undefined): boolean {
  const name = fullName?.trim();
  return Boolean(name) && name !== UNNAMED_PROFILE;
}
