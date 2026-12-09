"use client";

import { useId, useRef, useState, useTransition } from "react";
import { Award, Briefcase, Flag, FolderKanban, ImageIcon, MessageSquare, ThumbsUp, Trash2, Video } from "lucide-react";
import { InitialsAvatar } from "@/components/identity/visuals";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useSession } from "@/components/providers/session-provider";
import { addComment, createPost, deleteOwnPost, reportPost, togglePostReaction } from "@/lib/actions/network";
import { uploadPublicMedia } from "@/lib/media/client-upload";
import { PhotoFrame } from "@/components/identity/media-photo";
import { YoutubeEmbed } from "@/components/identity/youtube-embed";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import type { Post, PostComment, PublicProfile } from "@/lib/types/identity";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatDistanceToNow } from "date-fns";
import { DemoBadge } from "@/components/identity/demo-badge";
import { POST_TYPE_LABEL } from "@/lib/domain/post-types";
import { cn } from "@/lib/utils";

const POST_TYPES = [
  ["update", "Professional update"],
  ["project_completion", "Project completion"],
  ["before_after", "Before / after"],
  ["hiring", "Hiring"],
  ["gig_requirement", "Gig"],
  ["job_vacancy", "Job"],
  ["certification", "Credential"],
  ["case_study", "Case study"],
  ["product_service", "Service announcement"],
  ["site_progress", "Site progress"],
  ["skill_achievement", "Achievement"],
  ["project_milestone", "Project update"],
] as const;

const SELECT_CLASS =
  "h-11 w-full rounded-md border border-input bg-white px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10";

function relativeTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : formatDistanceToNow(date, { addSuffix: true });
}

export function PostComposer({ openOnMount = false }: { openOnMount?: boolean }) {
  const { profile } = useSession();
  const router = useRouter();
  const [open, setOpen] = useState(openOnMount);
  const [body, setBody] = useState("");
  const [postType, setPostType] = useState("update");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [uploading, setUploading] = useState<"photo" | "video" | null>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const [photoPath, setPhotoPath] = useState<string | null>(null);
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const bodyId = useId();

  if (!profile) {
    return (
      <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:p-4">
        <div className="min-w-0">
          <p className="type-card">Share your work with the network</p>
          <p className="mt-1 text-sm leading-6 text-text-secondary">
            Sign in to post an update, project, achievement, or opportunity.
          </p>
        </div>
        <Button asChild className="h-11 shrink-0 sm:h-9">
          <Link href="/auth/sign-in?next=/feed">Sign in</Link>
        </Button>
      </div>
    );
  }

  const quick = [
    ["Photo", ImageIcon],
    ["Video", Video],
    ["Project", FolderKanban],
    ["Job", Briefcase],
    ["Credential", Award],
  ] as const;

  return (
    <>
      <div className="rounded-lg border border-border bg-white p-2.5 sm:p-3.5">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <InitialsAvatar initials={initialsFromName(profile.fullName)} hue={hueFromId(profile.id)} size={36} src={profile.avatarPath} />
          <button
            type="button"
            className="pressable flex h-11 min-w-0 flex-1 items-center rounded-md border border-border bg-surface-muted px-3 text-left text-sm text-muted-foreground hover:border-border-strong hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-3.5"
            onClick={() => setOpen(true)}
          >
            <span className="truncate">Share an update, project or opportunity…</span>
          </button>
        </div>
        <div className="mt-1.5 grid grid-cols-5 gap-0.5 border-t border-border pt-1.5 sm:mt-2 sm:flex sm:flex-wrap sm:gap-1 sm:pt-2">
          {quick.map(([label, Icon]) => (
            <Button
              key={label}
              type="button"
              variant="ghost"
              size="sm"
              disabled={pending && (label === "Photo" || label === "Video")}
              className="h-12 flex-col gap-0.5 px-1 text-[11px] sm:h-9 sm:flex-row sm:gap-2 sm:px-2.5 sm:text-xs"
              onClick={() => {
                if (label === "Photo") photoInput.current?.click();
                else if (label === "Video") videoInput.current?.click();
                else if (label === "Project") {
                  setPostType("project_completion");
                  setOpen(true);
                } else if (label === "Job") {
                  setPostType("job_vacancy");
                  setOpen(true);
                } else if (label === "Credential") {
                  setPostType("certification");
                  setOpen(true);
                } else setOpen(true);
              }}
            >
              <Icon aria-hidden />
              {label}
            </Button>
          ))}
          <input
            ref={photoInput}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            aria-label="Upload a photo"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              setUploading("photo");
              start(async () => {
                const data = new FormData();
                data.set("file", file);
                data.set("kind", "post");
                const result = await uploadPublicMedia(data);
                setUploading(null);
                if (!result.ok) {
                  setError(result.error);
                  return;
                }
                setPhotoPath(result.id ?? null);
                setOpen(true);
              });
            }}
          />
          <input
            ref={videoInput}
            type="file"
            accept="video/mp4,video/webm"
            className="hidden"
            aria-label="Upload a video"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              setUploading("video");
              start(async () => {
                const data = new FormData();
                data.set("file", file);
                data.set("kind", "video");
                const result = await uploadPublicMedia(data);
                setUploading(null);
                if (!result.ok) {
                  setError(result.error);
                  return;
                }
                setYoutubeUrl(result.id ?? "");
                setPostType("site_progress");
                setOpen(true);
              });
            }}
          />
        </div>
        {uploading ? (
          <p className="mt-2 px-1 text-xs text-muted-foreground" role="status">
            Uploading {uploading}…
          </p>
        ) : null}
        {error && !open ? (
          <p className="mt-2 px-1 text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>Share with the work network</DialogTitle>
          <div className="mt-3 space-y-3 sm:mt-4 sm:space-y-4">
            <div>
              <label className="block text-sm font-medium text-foreground" htmlFor="post-type">
                Type
              </label>
              <select
                id="post-type"
                className={cn(SELECT_CLASS, "mt-1.5")}
                value={postType}
                onChange={(e) => setPostType(e.target.value)}
              >
                {POST_TYPES.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground" htmlFor={bodyId}>
                Post
              </label>
              <Textarea
                id={bodyId}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="What did you complete, hire for, or verify?"
                className="mt-1.5 min-h-32 text-[15px] leading-6"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground" htmlFor="post-video">
                Video <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <Input
                id="post-video"
                value={youtubeUrl}
                onChange={(event) => setYoutubeUrl(event.target.value)}
                placeholder="https://www.youtube.com/watch?v=…"
                aria-describedby="post-video-hint"
                className="mt-1.5 h-11 sm:h-10"
              />
              <input
                type="file"
                accept="video/mp4,video/webm"
                aria-label="Upload a video from this device"
                className="mt-2 block w-full min-w-0 text-sm text-text-secondary file:mr-3 file:h-11 file:cursor-pointer file:rounded-md file:border file:border-border file:bg-white file:px-3 file:text-sm file:font-medium file:text-foreground hover:file:bg-surface-muted sm:file:h-9"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  setUploading("video");
                  start(async () => {
                    const data = new FormData();
                    data.set("file", file);
                    data.set("kind", "video");
                    const result = await uploadPublicMedia(data);
                    setUploading(null);
                    if (!result.ok) {
                      setError(result.error);
                      return;
                    }
                    setYoutubeUrl(result.id ?? "");
                  });
                }}
              />
              <p id="post-video-hint" className="mt-1.5 text-xs text-muted-foreground">
                Paste a YouTube link, or upload from this device (MP4 or WebM, under 50 MB).
              </p>
            </div>
            {photoPath || (youtubeUrl && !youtubeUrl.startsWith("http")) || uploading ? (
              <ul className="space-y-1 rounded-md bg-surface-muted px-3 py-2 text-xs text-text-secondary" aria-live="polite">
                {uploading ? <li>Uploading {uploading}…</li> : null}
                {photoPath ? <li>Photo attached and will publish with this update.</li> : null}
                {youtubeUrl && !youtubeUrl.startsWith("http") ? <li>Video attached and will publish with this update.</li> : null}
              </ul>
            ) : null}
            {error ? (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            ) : null}
          </div>
          <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" className="h-11 sm:h-9" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              className="h-11 sm:h-9 sm:px-5"
              disabled={pending}
              aria-busy={pending}
              onClick={() =>
                start(async () => {
                  const result = await createPost(body, postType, photoPath, youtubeUrl);
                  if (!result.ok) {
                    setError(result.error);
                    return;
                  }
                  setBody("");
                  setPhotoPath(null);
                  setYoutubeUrl("");
                  setError(null);
                  setOpen(false);
                  router.refresh();
                })
              }
            >
              {pending ? (uploading ? "Uploading…" : "Posting…") : "Post"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

const ACTION = "h-11 flex-1 gap-1.5 px-2 text-text-secondary sm:h-9 sm:flex-none sm:px-3";

export function PostCard({
  post,
  author,
  organisationName,
  comments = [],
  commentAuthors = [],
  liked = false,
  likeCount = 0,
}: {
  post: Post;
  author?: PublicProfile | null;
  organisationName?: string | null;
  comments?: PostComment[];
  commentAuthors?: PublicProfile[];
  liked?: boolean;
  likeCount?: number;
}) {
  const name = author?.fullName ?? organisationName ?? "Member";
  const href = author ? personPublicHref(author.handle, author.occupationMode) : "#";
  const router = useRouter();
  const { userId } = useSession();
  const [comment, setComment] = useState("");
  const [likedState, setLiked] = useState(liked);
  const [count, setCount] = useState(likeCount);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const commentRef = useRef<HTMLTextAreaElement>(null);
  const when = relativeTime(post.createdAt);
  const subtitle = [author?.headline, author?.classification].filter(Boolean).join(" · ");
  return (
    <article className="rounded-lg border border-border bg-white px-3 py-3 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-400 sm:px-4 sm:py-3.5">
      <header className="flex gap-2.5 sm:gap-3">
        <InitialsAvatar
          initials={initialsFromName(name)}
          hue={author ? hueFromId(author.id) : 250}
          size={36}
          src={author?.avatarPath}
          className={!author ? "rounded-md" : undefined}
        />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            {author ? (
              <Link
                href={href}
                className="truncate text-sm font-semibold text-foreground underline-offset-4 hover:text-brand hover:underline focus-visible:underline focus-visible:outline-none"
              >
                {name}
              </Link>
            ) : (
              <p className="truncate text-sm font-semibold text-foreground">{name}</p>
            )}
            <DemoBadge id={post.id} />
          </div>
          {subtitle ? <p className="line-clamp-1 text-xs text-muted-foreground">{subtitle}</p> : null}
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
            <span className="font-medium text-text-secondary">
              {POST_TYPE_LABEL[post.postType] ?? post.postType.replaceAll("_", " ")}
            </span>
            {when ? (
              <>
                <span aria-hidden>·</span>
                <time dateTime={post.createdAt}>{when}</time>
              </>
            ) : null}
          </p>
        </div>
      </header>

      {post.body ? (
        <p className="mt-2 whitespace-pre-line break-words text-[15px] leading-6 text-foreground sm:mt-2.5 sm:leading-7">{post.body}</p>
      ) : null}
      {post.mediaPath ? (
        <PhotoFrame
          src={post.mediaPath}
          alt={`Photo shared by ${name}`}
          className="mt-2.5 aspect-[4/3] w-full rounded-md sm:mt-3 sm:aspect-[16/10]"
          fallbackLabel="Photo"
        />
      ) : null}
      <YoutubeEmbed url={post.youtubeUrl} title={`${name} video`} />

      {count > 0 || comments.length > 0 ? (
        <p className="mt-3 flex gap-3 text-xs text-muted-foreground">
          {count > 0 ? (
            <span>
              {count} {count === 1 ? "like" : "likes"}
            </span>
          ) : null}
          {comments.length > 0 ? (
            <span>
              {comments.length} {comments.length === 1 ? "comment" : "comments"}
            </span>
          ) : null}
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-1 border-t border-border pt-2">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className={cn(ACTION, likedState && "text-brand hover:text-brand")}
          aria-pressed={likedState}
          disabled={!userId || pending}
          title={userId ? undefined : "Sign in to like posts"}
          onClick={() =>
            start(async () => {
              const result = await togglePostReaction(post.id, likedState);
              if (!result.ok) {
                setError(result.error);
                return;
              }
              setLiked(!likedState);
              setCount((value) => Math.max(0, value + (likedState ? -1 : 1)));
              router.refresh();
            })
          }
        >
          <ThumbsUp className={likedState ? "fill-current" : undefined} aria-hidden />
          {likedState ? "Liked" : "Like"}
        </Button>
        {userId ? (
          <Button type="button" size="sm" variant="ghost" className={ACTION} onClick={() => commentRef.current?.focus()}>
            <MessageSquare aria-hidden />
            Comment
          </Button>
        ) : null}
        {userId === post.authorProfileId ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className={ACTION}
            disabled={pending}
            onClick={() =>
              start(async () => {
                const result = await deleteOwnPost(post.id);
                if (!result.ok) setError(result.error);
                else router.refresh();
              })
            }
          >
            <Trash2 aria-hidden />
            Delete
          </Button>
        ) : null}
        {userId ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className={ACTION}
            disabled={pending}
            onClick={() => {
              if (!window.confirm("Report this post to platform operators?")) return;
              start(async () => {
                const result = await reportPost(post.id, "inappropriate");
                if (!result.ok) {
                  setError(result.error);
                  return;
                }
                setError(null);
                router.refresh();
              });
            }}
          >
            <Flag aria-hidden />
            Report
          </Button>
        ) : null}
      </div>

      {comments.length > 0 ? (
        <ul className="mt-3 space-y-3 border-t border-border pt-3" aria-label="Comments">
          {comments.map((comment) => {
            const commentAuthor = commentAuthors.find((person) => person.id === comment.authorId);
            const commentName = commentAuthor?.fullName ?? "Member";
            return (
              <li key={comment.id} className="flex gap-2.5">
                <InitialsAvatar
                  initials={initialsFromName(commentName)}
                  hue={hueFromId(comment.authorId)}
                  size={32}
                  src={commentAuthor?.avatarPath}
                />
                <div className="min-w-0 flex-1 rounded-lg bg-surface-muted px-3 py-2 text-sm">
                  {commentAuthor ? (
                    <Link
                      href={personPublicHref(commentAuthor.handle, commentAuthor.occupationMode)}
                      className="font-semibold text-foreground underline-offset-4 hover:text-brand hover:underline focus-visible:underline focus-visible:outline-none"
                    >
                      {commentAuthor.fullName}
                    </Link>
                  ) : (
                    <span className="font-semibold text-foreground">Member</span>
                  )}
                  <p className="mt-0.5 whitespace-pre-line break-words leading-6 text-text-secondary">{comment.body}</p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      {userId ? (
        <form
          className="mt-3 flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            start(async () => {
              const result = await addComment(post.id, comment);
              if (!result.ok) {
                setError(result.error);
                return;
              }
              setComment("");
              router.refresh();
            });
          }}
        >
          <label className="sr-only" htmlFor={`comment-${post.id}`}>
            Comment
          </label>
          <Textarea
            id={`comment-${post.id}`}
            ref={commentRef}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            placeholder="Write a comment"
            rows={1}
            className="min-h-11 flex-1 resize-none py-2.5"
          />
          <Button
            type="submit"
            size="sm"
            variant="outline"
            className="h-11 shrink-0 px-3.5"
            disabled={pending || !comment.trim()}
            aria-busy={pending}
          >
            {pending ? "Posting…" : "Post"}
          </Button>
        </form>
      ) : null}
      {error ? (
        <p className="mt-2 text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </article>
  );
}
