/**
 * Invite wording for the /hire pages. Kept apart from the taxonomy so the
 * invite buttons (a client component) ship only these few lines to the phone.
 * An invite invites; it never claims who is hiring, how many, or how often.
 */

/** The line on the invite card. `audience` comes from hireAudience ("welders", "Revit specialists"). */
export function hireInviteLine(audience: string | null, city: string | null): string {
  const where = city ? ` in ${city}` : "";
  return audience
    ? `Know ${audience}${where} who are not on IDENTITI yet? Send them an invite to make a free work passport.`
    : `Know people${where} who should be listed here? Send them an invite to make a free work passport.`;
}

/** The message an invite sends, ending with the link to start a passport. */
export function hireInviteMessage(
  input: Readonly<{ audience: string | null; city: string | null; url: string; productName: string }>,
): string {
  const where = input.city ? ` in ${input.city}` : "";
  const who = input.audience ? `people hiring ${input.audience}${where}` : `people hiring${where}`;
  return `Make your free work passport on ${input.productName}, so ${who} can find your work: ${input.url}`;
}

export function whatsappShareHref(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}
