import type { Organisation, Post, PostComment, PublicProfile } from "@/lib/types/identity";

/** What a post card shows around the post itself: who wrote it and how people responded. */
export type PostCardContext = {
  /** Null for an organisation's post, and when the author has no public profile. */
  author: PublicProfile | null;
  organisation: Organisation | null;
  comments: PostComment[];
  commentAuthors: PublicProfile[];
  liked: boolean;
  likeCount: number;
};

/** Keyed by post id. A plain object, so a server page can hand it to client components. */
export type PostCardContexts = Record<string, PostCardContext>;

export type PostCardReads = {
  authors: readonly PublicProfile[];
  organisations: readonly Organisation[];
  comments: readonly PostComment[];
  commentAuthors: readonly PublicProfile[];
  reactions: { counts: ReadonlyMap<string, number>; liked: ReadonlySet<string> };
  /** People the viewer blocked or muted. */
  hiddenPeople: ReadonlySet<string>;
};

/**
 * Sorts one round of reads into a context per post. Comments by people hidden from the
 * viewer are left out, as their posts are, and are not counted either.
 */
export function postCardContexts(posts: readonly Post[], reads: PostCardReads): PostCardContexts {
  const people = new Map(reads.authors.map((person) => [person.id, person]));
  const organisations = new Map(reads.organisations.map((org) => [org.id, org]));
  const commenters = new Map(reads.commentAuthors.map((person) => [person.id, person]));
  const contexts: PostCardContexts = {};
  for (const post of posts) {
    const comments = reads.comments.filter(
      (comment) => comment.postId === post.id && !reads.hiddenPeople.has(comment.authorId),
    );
    const commenterIds = [...new Set(comments.map((comment) => comment.authorId))];
    contexts[post.id] = {
      author: post.authorProfileId ? (people.get(post.authorProfileId) ?? null) : null,
      organisation: post.authorOrganisationId ? (organisations.get(post.authorOrganisationId) ?? null) : null,
      comments,
      commentAuthors: commenterIds.flatMap((id) => commenters.get(id) ?? []),
      liked: reads.reactions.liked.has(post.id),
      likeCount: reads.reactions.counts.get(post.id) ?? 0,
    };
  }
  return contexts;
}
