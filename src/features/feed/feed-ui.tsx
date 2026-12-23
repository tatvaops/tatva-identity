"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Award,
  BookOpen,
  Briefcase,
  CalendarCheck2,
  Columns2,
  Flag,
  FolderCheck,
  FolderKanban,
  HardHat,
  ImageIcon,
  Megaphone,
  MessageSquare,
  PackageCheck,
  PenLine,
  Store,
  ThumbsUp,
  Trash2,
  Trophy,
  Upload,
  UserPlus,
  Video,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { DemoBadge } from "@/components/identity/demo-badge";
import { PhotoFrame } from "@/components/identity/media-photo";
import { ReportEntityButton } from "@/components/identity/safety-actions";
import { InitialsAvatar, orgInitials } from "@/components/identity/visuals";
import { YoutubeEmbed } from "@/components/identity/youtube-embed";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { useSession } from "@/components/providers/session-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FEED_POST_MENU_FEATURE } from "@/features/feed/feed-features";
import { PostComments } from "@/features/feed/post-comments";
import { postKind, type PostKindIcon } from "@/features/feed/post-kind";
import { PostMenu } from "@/features/feed/post-menu";
import { exactPostTime, postAgo } from "@/features/feed/post-time";
import { useHydrated } from "@/features/messaging/use-hydrated";
import { createPost, deleteOwnPost, togglePostReaction } from "@/lib/actions/network";
import { formatCountLine } from "@/lib/domain/count-line";
import { withoutDemoNote } from "@/lib/domain/demo";
import { brandPublicHref, personPublicHref } from "@/lib/domain/identiti-routes";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { POST_BODY_MAX } from "@/lib/domain/post-types";
import { uploadPublicMedia } from "@/lib/media/client-upload";
import type { Organisation, Post, PostComment, PublicProfile } from "@/lib/types/identity";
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
  "h-11 w-full rounded-lg border border-input bg-white px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-10";

/** `hit-area` gives the one-line name a 44px touch target without changing the layout. */
const NAME_LINK =
  "hit-area font-semibold text-foreground underline-offset-4 hover:text-brand hover:underline focus-visible:underline focus-visible:outline-none";

/**
 * The post author's name is truncated (overflow hidden), which would clip the
 * `hit-area` box. On phones the link itself grows to 44px with padding, and an
 * equal negative margin keeps the header exactly as tall as before.
 */
const POST_NAME_LINK = cn(NAME_LINK, "truncate text-[15px] tracking-[-0.01em] max-sm:-my-[11px] max-sm:py-[11px]");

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
  const captionHintId = useId();

  if (!profile) {
    return (
      <div className="surface-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:gap-4">
        <span
          className="hidden size-11 shrink-0 place-items-center rounded-full bg-secondary text-brand sm:grid"
          aria-hidden
        >
          <PenLine className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold tracking-[-0.01em] text-foreground">
            Share your work with the network
          </p>
          <p className="mt-0.5 text-sm leading-6 text-text-secondary">
            Sign in to post a completed project, site progress, a credential or an opening.
          </p>
        </div>
        <Button asChild className="h-11 shrink-0 sm:h-10">
          <Link href="/auth/sign-in?next=/feed">Sign in to post</Link>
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

  const uploadVideo = (file: File, after?: () => void) => {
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
      after?.();
    });
  };

  const videoAttached = Boolean(youtubeUrl) && !youtubeUrl.startsWith("http");
  const mediaAttached = Boolean(photoPath) || Boolean(youtubeUrl.trim());
  // The server needs words: a photo or a video alone is refused ("Write something before posting").
  const nothingToPost = !body.trim();
  const needsCaption = nothingToPost && mediaAttached;
  const remaining = POST_BODY_MAX - body.length;

  return (
    <>
      <div className="surface-card p-3 sm:p-4">
        <div className="flex items-center gap-3">
          <InitialsAvatar
            initials={initialsFromName(profile.fullName)}
            hue={hueFromId(profile.id)}
            size={44}
            src={profile.avatarPath}
          />
          <button
            type="button"
            className="pressable flex h-11 min-w-0 flex-1 items-center rounded-full border border-border bg-surface-muted/60 px-4 text-left text-[15px] text-muted-foreground transition-[border-color,background-color] duration-150 ease-out hover:border-border-strong hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
            onClick={() => setOpen(true)}
          >
            <span className="truncate">Share an update, project or opening</span>
          </button>
        </div>
        <div className="mt-2.5 grid grid-cols-5 gap-0.5 border-t border-border pt-2 sm:flex sm:flex-wrap sm:gap-1">
          {quick.map(([label, Icon]) => (
            <Button
              key={label}
              type="button"
              variant="ghost"
              size="sm"
              disabled={pending && (label === "Photo" || label === "Video")}
              className="h-12 flex-col gap-1 rounded-lg px-1 text-[11px] font-medium text-text-secondary sm:h-9 sm:flex-row sm:gap-2 sm:px-3 sm:text-[13px] [&_svg]:text-muted-foreground"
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
              event.target.value = "";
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
              event.target.value = "";
              if (!file) return;
              // From the open dialog the post keeps the type the member chose; from the quick
              // action it starts as site progress.
              uploadVideo(
                file,
                open
                  ? undefined
                  : () => {
                      setPostType("site_progress");
                      setOpen(true);
                    },
              );
            }}
          />
        </div>
        {uploading && !open ? (
          <p className="mt-2 px-1 text-[13px] text-muted-foreground" role="status">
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
          <DialogTitle>New post</DialogTitle>
          <div className="mt-3 flex items-center gap-3">
            <InitialsAvatar
              initials={initialsFromName(profile.fullName)}
              hue={hueFromId(profile.id)}
              size={44}
              src={profile.avatarPath}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold tracking-[-0.01em] text-foreground">
                {profile.fullName}
              </p>
              <p className="text-[13px] leading-5 text-muted-foreground">Visible to everyone on the network feed</p>
            </div>
          </div>
          <div className="mt-4 space-y-4">
            <div>
              <label className="sr-only" htmlFor={bodyId}>
                Post
              </label>
              <Textarea
                id={bodyId}
                value={body}
                maxLength={POST_BODY_MAX}
                onChange={(e) => setBody(e.target.value)}
                placeholder={
                  mediaAttached
                    ? "Say what this shows: the site, the work, the result"
                    : "What did you complete, hire for, or get verified?"
                }
                aria-describedby={needsCaption ? captionHintId : undefined}
                className="min-h-36 rounded-lg text-[15px] leading-6"
              />
              <div className="mt-1 flex items-start justify-between gap-3">
                {needsCaption ? (
                  <p id={captionHintId} className="text-[13px] leading-5 text-text-secondary">
                    Add a few words about this {photoPath ? "photo" : "video"} to post it.
                  </p>
                ) : (
                  <span />
                )}
                <p
                  className={cn(
                    "shrink-0 text-right text-xs tabular-nums",
                    remaining < 200 ? "text-text-secondary" : "text-muted-foreground",
                  )}
                  aria-live={remaining < 200 ? "polite" : "off"}
                >
                  {remaining.toLocaleString("en-IN")} characters left
                </p>
              </div>
            </div>
            {photoPath ? (
              <div className="overflow-hidden rounded-lg border border-border">
                <PhotoFrame
                  src={photoPath}
                  alt="Photo attached to this post"
                  className="aspect-[16/10] w-full"
                  fallback={false}
                />
                <div className="flex items-center justify-between gap-3 px-3 py-1.5">
                  <p className="text-[13px] text-text-secondary">Photo attached</p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-11 gap-1.5 px-2.5 text-text-secondary sm:h-8"
                    onClick={() => setPhotoPath(null)}
                  >
                    <X aria-hidden />
                    Remove
                  </Button>
                </div>
              </div>
            ) : null}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-[13px] font-medium text-foreground" htmlFor="post-type">
                  Post type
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
                <p className="text-[13px] font-medium text-foreground" id="post-photo-label">
                  Photo <span className="font-normal text-muted-foreground">(optional)</span>
                </p>
                <Button
                  type="button"
                  variant="outline"
                  className="mt-1.5 h-11 w-full justify-start gap-2 rounded-lg px-3 font-medium sm:h-10"
                  disabled={pending}
                  aria-describedby="post-photo-label"
                  onClick={() => photoInput.current?.click()}
                >
                  <ImageIcon aria-hidden />
                  {photoPath ? "Replace photo" : "Add a photo"}
                </Button>
              </div>
            </div>
            <div>
              <label className="block text-[13px] font-medium text-foreground" htmlFor="post-video">
                Video <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              {videoAttached ? (
                <div className="mt-1.5 flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-1.5">
                  <p className="flex min-w-0 items-center gap-2 text-sm text-text-secondary">
                    <Video className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="truncate">Video attached</span>
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-11 gap-1.5 px-2.5 text-text-secondary sm:h-8"
                    onClick={() => setYoutubeUrl("")}
                  >
                    <X aria-hidden />
                    Remove
                  </Button>
                </div>
              ) : (
                <>
                  <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
                    <Input
                      id="post-video"
                      value={youtubeUrl}
                      onChange={(event) => setYoutubeUrl(event.target.value)}
                      placeholder="https://www.youtube.com/watch?v=…"
                      aria-describedby="post-video-hint"
                      className="h-11 min-w-0 flex-1 rounded-lg sm:h-10"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11 shrink-0 justify-start gap-2 rounded-lg px-3 font-medium sm:h-10"
                      disabled={pending}
                      onClick={() => videoInput.current?.click()}
                    >
                      <Upload aria-hidden />
                      Upload a video
                    </Button>
                  </div>
                  <p id="post-video-hint" className="mt-1.5 text-xs leading-5 text-muted-foreground">
                    Paste a YouTube link, or upload from this device (MP4 or WebM, under 50 MB).
                  </p>
                </>
              )}
            </div>
            {uploading ? (
              <p className="text-[13px] text-text-secondary" role="status">
                Uploading {uploading}…
              </p>
            ) : null}
            {error ? (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            ) : null}
          </div>
          <div className="mt-5 flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
            <Button type="button" variant="ghost" className="h-11 sm:h-10" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              className="h-11 sm:h-10 sm:px-6"
              disabled={pending || nothingToPost}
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
                  toast.success("Posted to the feed");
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

const KIND_ICON: Record<PostKindIcon, LucideIcon> = {
  award: Award,
  book: BookOpen,
  briefcase: Briefcase,
  calendar: CalendarCheck2,
  columns: Columns2,
  flag: Flag,
  "folder-check": FolderCheck,
  "hard-hat": HardHat,
  megaphone: Megaphone,
  "package-check": PackageCheck,
  store: Store,
  trophy: Trophy,
  "user-plus": UserPlus,
  wrench: Wrench,
};

/** One row of three (or two) equal buttons: 44px on phones, 36px from sm up. */
const ACTION =
  "w-full min-w-0 rounded-lg px-2 text-[13px] font-semibold text-text-secondary sm:px-3 [&_svg]:size-[18px]";

/**
 * The post text, cut to four lines with "See more" when it runs longer. The cut is measured in
 * the browser, so the button only appears when text is really hidden.
 */
function PostBody({ text }: Readonly<{ text: string }>) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [clamped, setClamped] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element || expanded) return;
    const measure = () => setClamped(element.scrollHeight - element.clientHeight > 2);
    if (typeof ResizeObserver === "undefined") {
      const frame = window.requestAnimationFrame(measure);
      return () => window.cancelAnimationFrame(frame);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [expanded, text]);

  return (
    <div className="mt-3">
      <p
        ref={ref}
        className={cn(
          "whitespace-pre-line break-words text-[15px] leading-6 text-foreground",
          !expanded && "line-clamp-4",
        )}
      >
        {text}
      </p>
      {clamped && !expanded ? (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="hit-area mt-1 rounded-sm text-sm font-semibold text-text-secondary underline-offset-4 hover:text-foreground hover:underline focus-visible:underline focus-visible:outline-none"
        >
          See more
        </button>
      ) : null}
    </div>
  );
}

export function PostCard({
  post,
  author,
  organisationName,
  organisation,
  comments = [],
  commentAuthors = [],
  liked = false,
  likeCount = 0,
}: {
  post: Post;
  author?: PublicProfile | null;
  organisationName?: string | null;
  /** The organisation a post was published as. Supplies its logo, a link to its page and, when given, its trade and city. */
  organisation?:
    | (Pick<Organisation, "id" | "name" | "slug" | "logoPath" | "passportKind"> &
        Partial<Pick<Organisation, "industry" | "city">>)
    | null;
  comments?: PostComment[];
  commentAuthors?: PublicProfile[];
  liked?: boolean;
  likeCount?: number;
}) {
  const { userId, profile } = useSession();
  const hydrated = useHydrated();
  const menuOn = useFeature(FEED_POST_MENU_FEATURE);
  const [likedState, setLiked] = useState(liked);
  const [count, setCount] = useState(likeCount);
  const [likePending, startLike] = useTransition();
  const [expanded, setExpanded] = useState(false);
  const [composing, setComposing] = useState(false);
  const [focusRequest, setFocusRequest] = useState(0);
  const commentButtonRef = useRef<HTMLButtonElement>(null);

  const name =
    author?.fullName ?? organisation?.name ?? organisationName ?? (post.authorOrganisationId ? "Organisation" : "Member");
  const href = author
    ? personPublicHref(author.handle, author.occupationMode)
    : organisation
      ? brandPublicHref(organisation.passportKind, organisation.slug)
      : null;
  const orgPlace = organisation ? [organisation.industry, organisation.city].filter(Boolean).join(" · ") : "";
  // A person's own headline only: their workforce arrangement (Employee, Gig worker) is not a title.
  const subtitle = author
    ? (author.headline ?? "")
    : organisation || organisationName
      ? orgPlace || "Organisation"
      : "";
  const kind = postKind(post.postType);
  const KindIcon = kind?.icon ? KIND_ICON[kind.icon] : null;
  // The Demo chip in the header labels a demonstration post, so its seeded closing sentence is not repeated.
  const body = withoutDemoNote(post.id, post.body);
  const when = hydrated ? postAgo(post.createdAt) : null;
  const own = Boolean(userId) && userId === post.authorProfileId;
  const likesLine = formatCountLine(count, "like");
  const commentsLine = formatCountLine(comments.length, "comment");
  const viewer = profile ? { id: profile.id, fullName: profile.fullName, avatarPath: profile.avatarPath } : null;

  const avatar = (
    <InitialsAvatar
      initials={author ? initialsFromName(name) : orgInitials(name)}
      hue={hueFromId(author?.id ?? organisation?.id ?? post.id)}
      size={44}
      src={author?.avatarPath ?? organisation?.logoPath}
      className={!author ? "rounded-lg" : undefined}
    />
  );

  const toggleLike = () => {
    if (likePending) return;
    const wasLiked = likedState;
    // Shown at once; put back if the server says no.
    setLiked(!wasLiked);
    setCount((value) => Math.max(0, value + (wasLiked ? -1 : 1)));
    startLike(async () => {
      const result = await togglePostReaction(post.id, wasLiked);
      if (!result.ok) {
        setLiked(wasLiked);
        setCount((value) => Math.max(0, value + (wasLiked ? 1 : -1)));
        toast.error(result.error);
      }
    });
  };

  const openComposer = () => {
    setComposing(true);
    setFocusRequest((value) => value + 1);
  };

  const closeComposer = (returnFocus: boolean) => {
    setComposing(false);
    if (returnFocus) window.requestAnimationFrame(() => commentButtonRef.current?.focus());
  };

  const deletePost = async () => {
    const result = await deleteOwnPost(post.id);
    return result.ok ? null : result.error;
  };

  // With the post menu switched off, Report and Delete sit in the action row as they used to.
  const legacyAction = userId && !menuOn;

  return (
    <article
      aria-label={`Post by ${name}`}
      className="surface-card p-4 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200 sm:p-5"
    >
      <header className="flex items-start gap-3">
        {href ? (
          <Link href={href} tabIndex={-1} aria-hidden className="shrink-0 rounded-full">
            {avatar}
          </Link>
        ) : (
          avatar
        )}
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-x-2">
            {href ? (
              <Link href={href} className={POST_NAME_LINK}>
                {name}
              </Link>
            ) : (
              <p className="truncate text-[15px] font-semibold tracking-[-0.01em] text-foreground">{name}</p>
            )}
            <DemoBadge id={post.id} />
          </div>
          {subtitle ? <p className="line-clamp-1 text-[13px] leading-5 text-text-secondary">{subtitle}</p> : null}
          {/* Reserves its line before hydration, so the time arriving does not move the post. */}
          <p className="mt-1 flex min-h-5 flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] leading-5 text-muted-foreground">
            {kind ? (
              <Badge variant={kind.tone}>
                {KindIcon ? <KindIcon aria-hidden /> : null}
                {kind.label}
              </Badge>
            ) : null}
            {kind && when ? <span aria-hidden>·</span> : null}
            {when ? (
              <time dateTime={post.createdAt} title={exactPostTime(post.createdAt)}>
                {when}
              </time>
            ) : null}
          </p>
        </div>
        {menuOn ? (
          <PostMenu
            postId={post.id}
            own={own}
            signedIn={Boolean(userId)}
            author={author && author.id !== userId ? { id: author.id, name: author.fullName } : null}
          />
        ) : null}
      </header>

      {body ? <PostBody text={body} /> : null}
      {post.mediaPath ? (
        <PhotoFrame
          src={post.mediaPath}
          alt={`Photo shared by ${name}`}
          className="-mx-4 mt-3 aspect-[4/3] border-y border-border sm:-mx-5 sm:aspect-[16/10]"
          fallback={false}
        />
      ) : null}
      <YoutubeEmbed url={post.youtubeUrl} title={`${name} video`} />

      {likesLine || commentsLine ? (
        <div className="mt-3 flex items-center justify-between gap-3 text-[13px] leading-5 tabular-nums text-muted-foreground">
          {likesLine ? (
            <span className="inline-flex items-center gap-1.5">
              <span className="grid size-[18px] place-items-center rounded-full bg-brand text-white" aria-hidden>
                <ThumbsUp className="size-2.5 fill-current" />
              </span>
              {likesLine}
            </span>
          ) : (
            <span />
          )}
          {commentsLine ? (
            comments.length > 1 && !expanded ? (
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className="hit-area rounded-sm underline-offset-4 hover:text-foreground hover:underline focus-visible:underline focus-visible:outline-none"
              >
                {commentsLine}
              </button>
            ) : (
              <span>{commentsLine}</span>
            )
          ) : null}
        </div>
      ) : null}

      {userId ? (
        <div
          className={cn(
            "mt-3 grid gap-1 border-t border-border pt-1.5",
            legacyAction ? "grid-cols-3" : "grid-cols-2",
          )}
        >
          <Button
            type="button"
            size="touch"
            variant="ghost"
            className={cn(ACTION, likedState && "text-brand hover:text-brand")}
            aria-pressed={likedState}
            onClick={toggleLike}
          >
            <ThumbsUp className={likedState ? "fill-current" : undefined} aria-hidden />
            {likedState ? "Liked" : "Like"}
          </Button>
          <Button
            ref={commentButtonRef}
            type="button"
            size="touch"
            variant="ghost"
            className={ACTION}
            aria-expanded={composing}
            onClick={openComposer}
          >
            <MessageSquare aria-hidden />
            Comment
          </Button>
          {legacyAction ? (
            own ? (
              <ConfirmAction
                title="Delete this post?"
                body="It comes off the feed and your profile, with its likes and comments. This cannot be undone."
                confirmLabel="Delete post"
                destructive
                successToast="Post deleted"
                refreshOnSuccess
                onConfirm={deletePost}
              >
                <Button type="button" size="touch" variant="ghost" className={ACTION}>
                  <Trash2 aria-hidden />
                  Delete
                </Button>
              </ConfirmAction>
            ) : (
              <span className="flex items-center justify-center">
                <ReportEntityButton entityKind="post" entityId={post.id} label="Report" />
              </span>
            )
          ) : null}
        </div>
      ) : null}

      <PostComments
        postId={post.id}
        comments={comments}
        commentAuthors={commentAuthors}
        hydrated={hydrated}
        expanded={expanded}
        onExpand={() => setExpanded(true)}
        composing={Boolean(userId) && composing}
        focusRequest={focusRequest}
        onComposerClose={closeComposer}
        viewer={viewer}
      />
    </article>
  );
}
