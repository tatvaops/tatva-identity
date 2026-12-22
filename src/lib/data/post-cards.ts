import {
  getOrganisationsByIds,
  getProfilesByIds,
  hiddenAuthorIds,
  listCommentsForPosts,
  listPostReactionState,
} from "@/lib/data/network";
import { postCardContexts, type PostCardContexts } from "@/lib/domain/post-card-context";
import type { Post } from "@/lib/types/identity";

/**
 * Authors, likes and comments for the posts a page is about to show. Every page with post
 * cards reads them here, so a post is credited and counted the same way everywhere.
 *
 * These are details beside the post. A read that fails comes back empty: the card goes
 * without that detail and the page still renders.
 */
export async function loadPostCardContexts(posts: readonly Post[], viewerId: string | null): Promise<PostCardContexts> {
  if (posts.length === 0) return {};
  const postIds = posts.map((post) => post.id);
  const [reactions, authors, organisations, comments, hiddenPeople] = await Promise.all([
    listPostReactionState(postIds, viewerId),
    getProfilesByIds(posts.flatMap((post) => post.authorProfileId ?? [])),
    getOrganisationsByIds(posts.flatMap((post) => post.authorOrganisationId ?? [])),
    listCommentsForPosts(postIds),
    viewerId ? hiddenAuthorIds(viewerId) : new Set<string>(),
  ]);
  const commentAuthors = await getProfilesByIds(comments.data.map((comment) => comment.authorId));
  return postCardContexts(posts, {
    authors,
    organisations,
    comments: comments.data,
    commentAuthors,
    reactions,
    hiddenPeople,
  });
}
