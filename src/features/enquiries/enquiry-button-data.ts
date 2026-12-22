import type { EnquiryPageContext } from "@/lib/data/enquiries";

/**
 * What a request button needs from the server, as plain data a server page
 * can hand to client components (no functions).
 */

/** What the page knows about this viewer and this page's requests. */
export type EnquiryCtaState = Readonly<{
  /** The viewer's open request to this page. */
  open?: Readonly<{ conversationId: string }> | null;
  /** The viewer and the recipient have blocked each other. */
  blocked?: boolean;
  /** Nobody receives this page's requests yet. */
  noRecipient?: boolean;
  /** The viewer is the recipient, or on the organisation's team: they get no button. */
  own?: boolean;
  viewerCity?: string | null;
}>;

export type EnquiryButtonData = Readonly<{
  /** The signed-in member, or null. */
  viewerId: string | null;
  /** The page's path: signing in comes back here. */
  path: string;
  state: EnquiryCtaState;
  /** "Usually replies within a day", or null. */
  replyTime: string | null;
}>;

/** Null while requests are off for the page (switch off or table missing): callers then render the earlier controls. */
export function enquiryButtonData(
  context: EnquiryPageContext,
  input: Readonly<{ viewerId: string | null; path: string; staff?: boolean }>,
): EnquiryButtonData | null {
  if (!context.enabled) return null;
  return {
    viewerId: input.viewerId,
    path: input.path,
    replyTime: context.replyTime,
    state: {
      open: context.open ? { conversationId: context.open.conversationId } : null,
      blocked: context.blocked,
      noRecipient: context.noRecipient,
      own: Boolean(input.staff) || context.onTeam || context.isRecipient,
      viewerCity: context.viewerCity,
    },
  };
}
