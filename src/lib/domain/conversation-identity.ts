/**
 * Who a conversation is with, as the viewer should see it.
 *
 * A thread with an organisation has two people in it: the buyer and the
 * person who receives for the organisation (its creator or an owner). The
 * buyer is talking to the business, so they see its name, logo and page, not
 * the owner's personal account. The organisation side sees the buyer, with
 * the organisation named underneath. Person threads are unchanged.
 *
 * Pure: the loader reads the rows and passes them in.
 */

export type ConversationOrganisation = Readonly<{
  id: string;
  name: string;
  slug: string;
  logoPath: string | null;
  /** The organisation's public page. */
  href: string;
}>;

export type ConversationPeer = Readonly<{
  id: string;
  name: string | null;
  avatarPath: string | null;
  href: string | null;
}>;

export type ConversationIdentityInput = Readonly<{
  kind: string;
  /** The title stored on the conversation when it began (the organisation's name for organisation threads). */
  storedTitle: string | null;
  organisationId: string | null;
  /** People in the conversation, the viewer included. */
  memberCount: number;
  /** The other person, when their public profile is readable. */
  peer: ConversationPeer | null;
  /** The organisation, when the viewer can read it (hidden ones are not). */
  organisation: ConversationOrganisation | null;
  /** The viewer created the organisation or is on its team. */
  viewerOnOrganisationSide: boolean;
}>;

export type ConversationIdentity = Readonly<{
  title: string | null;
  /** "Enquiry · Aurum Habitat" for the organisation side. */
  subtitle: string | null;
  avatarPath: string | null;
  avatarShape: "round" | "square";
  /** Where the name leads: the person's page, or the organisation's for the buyer. */
  href: string | null;
  viewerSide: "buyer" | "organisation" | null;
  organisation: ConversationOrganisation | null;
  /** Nobody on the organisation's side is in the conversation, so replies cannot arrive. */
  undeliverable: boolean;
}>;

/** Threads about an organisation: the kinds a business page starts. */
export function isOrganisationThread(kind: string, organisationId: string | null | undefined): boolean {
  return Boolean(organisationId) && (kind === "organisation" || kind === "enquiry");
}

function cleanName(value: string | null | undefined): string | null {
  const name = (value ?? "").replace(/\s+/g, " ").trim();
  return name || null;
}

export function conversationIdentity(input: ConversationIdentityInput): ConversationIdentity {
  const peerName = cleanName(input.peer?.name);
  if (!isOrganisationThread(input.kind, input.organisationId)) {
    return {
      title: peerName ?? cleanName(input.storedTitle),
      subtitle: null,
      avatarPath: input.peer?.avatarPath ?? null,
      avatarShape: "round",
      href: input.peer?.href ?? null,
      viewerSide: null,
      organisation: null,
      undeliverable: false,
    };
  }
  const organisationName = cleanName(input.organisation?.name) ?? cleanName(input.storedTitle);
  const undeliverable = input.memberCount < 2;
  if (input.viewerOnOrganisationSide) {
    const word = input.kind === "enquiry" ? "Enquiry" : "Organisation";
    return {
      title: peerName ?? cleanName(input.storedTitle),
      subtitle: organisationName ? `${word} · ${organisationName}` : null,
      avatarPath: input.peer?.avatarPath ?? null,
      avatarShape: "round",
      href: input.peer?.href ?? null,
      viewerSide: "organisation",
      organisation: input.organisation,
      undeliverable,
    };
  }
  return {
    title: organisationName ?? peerName,
    subtitle: null,
    avatarPath: input.organisation?.logoPath ?? null,
    avatarShape: "square",
    href: input.organisation?.href ?? null,
    viewerSide: "buyer",
    organisation: input.organisation,
    undeliverable,
  };
}

/** The banner on a thread nobody at the organisation can read. */
export function undeliverableNotice(name: string | null): string {
  const who = name ? `Nobody at ${name}` : "Nobody at this organisation";
  return `${who} can read this conversation yet, so replies cannot arrive here. Use the phone or email on their page.`;
}

/**
 * The name Block and Report go by on the buyer's side of a business thread.
 * The heading shows the business, but both act on the person who replies for
 * it, so that person is named, with the business: "Asha Rao (Aurum Habitat)".
 */
export function buyerSidePeerName(peerName: string | null | undefined, businessName: string | null | undefined): string {
  const person = cleanName(peerName);
  const business = cleanName(businessName);
  if (!person) return business ? `the person who replies for ${business}` : "this person";
  return business ? `${person} (${business})` : person;
}
