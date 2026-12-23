"use client";

import { useEffect, useEffectEvent, useId, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DemoBadge } from "@/components/identity/demo-badge";
import { InitialsAvatar } from "@/components/identity/visuals";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { COMMENT_MAX, commentPreview, isSendShortcut, viewAllCommentsLabel } from "@/features/feed/comment-preview";
import { exactPostTime, postAgo } from "@/features/feed/post-time";
import { addComment } from "@/lib/actions/network";
import { withoutDemoNote } from "@/lib/domain/demo";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import type { PostComment, PublicProfile } from "@/lib/types/identity";

/** `hit-area` gives the one-line name a 44px touch target without changing the layout. */
const NAME_LINK =
  "hit-area font-semibold text-foreground underline-offset-4 hover:text-brand hover:underline focus-visible:underline focus-visible:outline-none";

/**
 * One comment box open at a time on a page: opening one closes the others that are still empty
 * (a box with a draft in it stays open, so nothing typed is lost).
 */
const openComposers = new Set<(postId: string) => void>();

export type CommentViewer = Readonly<{ id: string; fullName: string; avatarPath: string | null }>;

/**
 * Comments under a post: the latest one, a button for the rest, and a comment box that opens
 * only when the reader asks for it (the Comment button on the card).
 */
export function PostComments({
  postId,
  comments,
  commentAuthors,
  hydrated,
  expanded,
  onExpand,
  composing,
  focusRequest,
  onComposerClose,
  viewer,
}: Readonly<{
  postId: string;
  comments: readonly PostComment[];
  commentAuthors: readonly PublicProfile[];
  /** Times render only after hydration (they depend on the clock and the viewer's zone). */
  hydrated: boolean;
  expanded: boolean;
  onExpand: () => void;
  composing: boolean;
  /** Bumped each time the reader taps Comment, to move focus back into an open box. */
  focusRequest: number;
  /** `returnFocus` when the reader closed the box themselves (Escape), so focus goes back to the card. */
  onComposerClose: (returnFocus: boolean) => void;
  viewer: CommentViewer | null;
}>) {
  const { shown, hiddenCount } = commentPreview(comments, expanded);
  const showComposer = composing && viewer !== null;
  if (shown.length === 0 && !showComposer) return null;
  const authors = new Map(commentAuthors.map((person) => [person.id, person] as const));

  return (
    <div className="mt-1 space-y-3 border-t border-border pt-3">
      {hiddenCount > 0 ? (
        <button
          type="button"
          onClick={onExpand}
          className="hit-area block rounded-sm text-[13px] font-semibold text-text-secondary underline-offset-4 hover:text-foreground hover:underline focus-visible:underline focus-visible:outline-none"
        >
          {viewAllCommentsLabel(comments.length)}
        </button>
      ) : null}
      {shown.length > 0 ? (
        <ul className="space-y-3" aria-label="Comments">
          {shown.map((comment) => (
            <CommentItem key={comment.id} comment={comment} author={authors.get(comment.authorId) ?? null} hydrated={hydrated} />
          ))}
        </ul>
      ) : null}
      {showComposer ? (
        <CommentComposer postId={postId} viewer={viewer} focusRequest={focusRequest} onClose={onComposerClose} />
      ) : null}
    </div>
  );
}

function CommentItem({
  comment,
  author,
  hydrated,
}: Readonly<{ comment: PostComment; author: PublicProfile | null; hydrated: boolean }>) {
  const name = author?.fullName ?? "Member";
  const when = hydrated ? postAgo(comment.createdAt) : null;
  // Seeded comments get random ids, so the Demo chip and the text go by the author. The chip is the
  // label, so the seeded "Demonstration comment." sentence is not repeated after it.
  const body = withoutDemoNote(comment.authorId, comment.body) ?? comment.body;
  return (
    <li className="flex gap-2.5">
      <InitialsAvatar initials={initialsFromName(name)} hue={hueFromId(comment.authorId)} size={32} src={author?.avatarPath} />
      <div className="min-w-0 flex-1 rounded-xl rounded-tl-sm bg-surface-muted/80 px-3 py-2">
        <p className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-sm">
          {author ? (
            <Link href={personPublicHref(author.handle, author.occupationMode)} className={NAME_LINK}>
              {author.fullName}
            </Link>
          ) : (
            <span className="font-semibold text-foreground">Member</span>
          )}
          <DemoBadge id={comment.authorId} />
          {when ? (
            <time dateTime={comment.createdAt} title={exactPostTime(comment.createdAt)} className="text-xs text-muted-foreground">
              {when}
            </time>
          ) : null}
        </p>
        <p className="mt-0.5 whitespace-pre-line break-words text-sm leading-6 text-text-secondary">{body}</p>
      </div>
    </li>
  );
}

function CommentComposer({
  postId,
  viewer,
  focusRequest,
  onClose,
}: Readonly<{
  postId: string;
  viewer: CommentViewer;
  focusRequest: number;
  onClose: (returnFocus: boolean) => void;
}>) {
  const router = useRouter();
  const fieldId = useId();
  const errorId = useId();
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const closeIfIdle = useEffectEvent((openedId: string) => {
    if (openedId !== postId && !pending && !draft.trim()) onClose(false);
  });

  // Tell the other boxes on the page that this one opened, then listen for the next one.
  useEffect(() => {
    for (const notify of openComposers) notify(postId);
    const listener = (openedId: string) => closeIfIdle(openedId);
    openComposers.add(listener);
    return () => {
      openComposers.delete(listener);
    };
  }, [postId]);

  // Focus when the box opens and each time the reader taps Comment again.
  useEffect(() => {
    fieldRef.current?.focus();
  }, [focusRequest]);

  const submit = () => {
    const text = draft.trim();
    if (!text || pending) return;
    setError(null);
    start(async () => {
      const result = await addComment(postId, text);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDraft("");
      router.refresh();
    });
  };

  return (
    <form
      className="flex items-start gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <InitialsAvatar
        initials={initialsFromName(viewer.fullName)}
        hue={hueFromId(viewer.id)}
        size={32}
        src={viewer.avatarPath}
        className="mt-1.5 max-sm:hidden"
      />
      <div className="min-w-0 flex-1">
        <label htmlFor={fieldId} className="sr-only">
          Write a comment
        </label>
        <Textarea
          id={fieldId}
          ref={fieldRef}
          value={draft}
          rows={1}
          maxLength={COMMENT_MAX}
          placeholder="Add a comment"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (isSendShortcut(event)) {
              event.preventDefault();
              submit();
            } else if (event.key === "Escape" && !draft.trim()) {
              event.preventDefault();
              onClose(true);
            }
          }}
          className="max-h-40 min-h-11 resize-none rounded-2xl px-3.5 py-2.5 text-[15px] leading-6 [field-sizing:content] sm:min-h-10 sm:py-2"
        />
        {error ? (
          <p id={errorId} className="mt-1.5 px-1 text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <Button
        type="submit"
        size="touch"
        className="shrink-0 rounded-full px-4 sm:h-10"
        disabled={pending || !draft.trim()}
        aria-busy={pending || undefined}
      >
        {pending ? "Posting…" : "Post"}
      </Button>
    </form>
  );
}
