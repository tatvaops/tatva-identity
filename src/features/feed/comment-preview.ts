import { formatCount } from "@/lib/domain/count-line";

/**
 * Which comments a post card shows. Pure.
 *
 * Comments arrive oldest first. A card shows only the latest one until the reader asks for the
 * rest, so ten posts never read as ten conversations.
 */
export function commentPreview<T>(comments: readonly T[], expanded: boolean): { shown: T[]; hiddenCount: number } {
  if (expanded || comments.length <= 1) return { shown: [...comments], hiddenCount: 0 };
  return { shown: comments.slice(-1), hiddenCount: comments.length - 1 };
}

/** "View all 3 comments" for the button that expands the list. */
export function viewAllCommentsLabel(total: number): string {
  const whole = Math.max(0, Math.trunc(total));
  return whole === 2 ? "View both comments" : `View all ${formatCount(whole)} comments`;
}

/** Comments are capped at 2,000 characters on the server (addComment). */
export const COMMENT_MAX = 2000;

/** True when a key press should send the comment: Ctrl+Enter or Cmd+Enter. Plain Enter adds a line. */
export function isSendShortcut(event: Readonly<{ key: string; ctrlKey?: boolean; metaKey?: boolean }>): boolean {
  return event.key === "Enter" && Boolean(event.ctrlKey || event.metaKey);
}
