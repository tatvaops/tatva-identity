import type { EnquiryListRow } from "@/lib/data/enquiries";
import { telHref, whatsappHref } from "@/lib/domain/company-ui-profile";
import { ASK_COPY, BUDGET_LABELS, formatMobile, replyDelayLabel, STATUS_LABELS, TIMING_LABELS, type EnquiryStatus } from "@/lib/domain/enquiry";

/**
 * Words for one request, shared by the request card in Messages and the
 * /enquiries list. Plain functions, no clock: server and browser agree.
 */

export const STATUS_BADGE: Readonly<Record<EnquiryStatus, "primary" | "success" | "muted">> = {
  new: "primary",
  replied: "success",
  closed: "muted",
};

/**
 * The status chip's word. A request the viewer sent that has no reply yet reads "Sent", not
 * "New": New would say something had arrived for them. So the sender sees Sent, Replied, Closed.
 */
export function enquiryStatusLabel(row: Pick<EnquiryListRow, "side" | "status">): string {
  return row.side === "sent" && row.status === "new" ? "Sent" : STATUS_LABELS[row.status];
}

/** "Waiting for your reply", "Replied in 3 h", "Closed by you". */
export function enquiryProgress(row: EnquiryListRow): string {
  if (row.status === "closed") {
    if (row.closedBy === "you") return "Closed by you";
    return row.party.href ? `Closed by ${row.party.name}` : "Closed by the other person";
  }
  const replied = replyDelayLabel(row.createdAt, row.firstReplyAt);
  if (replied) return replied;
  return row.side === "received" ? "Waiting for your reply" : "Waiting for a reply";
}

/** "Callback request", "Site visit request", "Request for details". */
export function askTitle(row: Pick<EnquiryListRow, "ask">): string {
  const noun = ASK_COPY[row.ask].noun;
  return noun.charAt(0).toUpperCase() + noun.slice(1);
}

/** Where · When · Budget, as plain facts. */
export function enquiryFacts(row: EnquiryListRow): string[] {
  return [
    row.city ? `Where: ${row.city}` : null,
    `When: ${TIMING_LABELS[row.timing]}`,
    row.budget ? `Budget: ${BUDGET_LABELS[row.budget]}` : null,
  ].filter((fact): fact is string => Boolean(fact));
}

/** How the person who asked wants to be reached, for the recipient. */
export function enquiryReachNote(row: EnquiryListRow): string | null {
  if (row.side !== "received") return null;
  if (row.replyVia === "identiti") return "Wants a reply in Messages";
  return row.replyVia === "call" ? "Wants a phone call" : "Wants a WhatsApp message";
}

export type EnquiryReach = Readonly<{ kind: "call" | "whatsapp"; href: string; label: string }>;

/** The Call or WhatsApp link for the recipient of an open request, when the person chose one and left a number. */
export function enquiryReach(row: EnquiryListRow): EnquiryReach | null {
  if (row.side !== "received" || row.status === "closed" || !row.phone) return null;
  if (row.replyVia === "call") {
    const href = telHref(row.phone);
    return href ? { kind: "call", href, label: `Call ${formatMobile(row.phone)}` } : null;
  }
  if (row.replyVia === "whatsapp") {
    const href = whatsappHref(row.phone, null, `Hello, about your request on IDENTITI: ${row.need}`);
    return href ? { kind: "whatsapp", href, label: "WhatsApp" } : null;
  }
  return null;
}
