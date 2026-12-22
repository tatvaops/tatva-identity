import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { FeatureFlagsProvider } from "@/components/providers/feature-flags-provider";
import { SessionProvider } from "@/components/providers/session-provider";
import { FEED_POST_MENU_FEATURE } from "@/features/feed/feed-features";
import { PostCard } from "@/features/feed/feed-ui";
import type { AuthContext, Post, PostComment, PublicProfile } from "@/lib/types/identity";

const VIEWER = "5b7c1d2e-3f40-4a51-9b62-7c8d9e0f1a2b";
const AUTHOR = "6c8d2e3f-4051-4b62-8c73-8d9e0f1a2b3c";

const router = {
  back() {},
  forward() {},
  refresh() {},
  push() {},
  replace() {},
  prefetch() {},
  hmrRefresh() {},
};

function person(id: string, fullName: string): PublicProfile {
  return {
    id,
    handle: fullName.toLowerCase().replace(/\s+/g, "-"),
    fullName,
    headline: "Site engineer",
    avatarPath: null,
    occupationMode: "white_collar",
    classification: null,
  } as PublicProfile;
}

const post: Post = {
  id: "7d9e3f40-5162-4c73-9d84-9e0f1a2b3c4d",
  postType: "site_progress",
  authorProfileId: AUTHOR,
  authorOrganisationId: null,
  body: "Slab poured on level 4.",
  linkedProjectId: null,
  linkedJobId: null,
  linkedGigId: null,
  mediaPath: null,
  youtubeUrl: null,
  createdAt: new Date().toISOString(),
};

const comments: PostComment[] = ["First look", "Clean edges", "Latest word"].map((body, index) => ({
  id: `8e0f4051-6273-4d84-8e95-0f1a2b3c4d5${index}`,
  postId: post.id,
  authorId: VIEWER,
  body,
  createdAt: new Date().toISOString(),
}));

function render(element: ReactNode, options: { userId?: string | null; flags?: Record<string, boolean> } = {}) {
  const session: AuthContext = {
    userId: options.userId ?? null,
    profile: options.userId ? person(options.userId, "Viewer Person") : null,
    configured: true,
    isPlatformAdmin: false,
    unreadNotificationCount: 0,
    unreadMessageCount: 0,
  };
  return renderToStaticMarkup(
    createElement(
      AppRouterContext.Provider,
      { value: router as never },
      createElement(
        FeatureFlagsProvider,
        { value: options.flags ?? {} } as ComponentProps<typeof FeatureFlagsProvider>,
        createElement(SessionProvider, { value: session } as ComponentProps<typeof SessionProvider>, element),
      ),
    ),
  );
}

const card = (overrides: Partial<Parameters<typeof PostCard>[0]> = {}) =>
  createElement(PostCard, {
    post,
    author: person(AUTHOR, "Asha Rao"),
    comments,
    commentAuthors: [person(VIEWER, "Viewer Person")],
    likeCount: 2,
    ...overrides,
  });

describe("PostCard", () => {
  it("prints no clock-based time on the server, so hydration cannot disagree (MNF-1)", () => {
    const html = render(card(), { userId: VIEWER });
    assert.doesNotMatch(html, /<time/);
    assert.doesNotMatch(html, /ago|Just now/);
  });

  it("shows the latest comment only, with a button for the rest", () => {
    const html = render(card());
    assert.match(html, /Latest word/);
    assert.doesNotMatch(html, /First look|Clean edges/);
    assert.match(html, /View all 3 comments/);
    assert.match(html, /2 likes/);
  });

  it("opens no comment box until the reader asks for one", () => {
    const html = render(card(), { userId: VIEWER });
    assert.doesNotMatch(html, /<textarea/);
    assert.match(html, />Comment</);
  });

  it("names the post type with a chip in words", () => {
    const html = render(card());
    assert.match(html, /Site progress/);
    assert.doesNotMatch(html, /site_progress/);
  });

  it("puts Mute, Report and Delete behind one menu for members", () => {
    const html = render(card(), { userId: VIEWER });
    assert.match(html, /aria-label="More actions for this post"/);
    assert.doesNotMatch(html, />Report</);
  });

  it("shows visitors no actions and no menu", () => {
    const html = render(card());
    assert.doesNotMatch(html, /More actions for this post|>Like<|>Comment</);
  });

  it("with the menu switched off, keeps Report and Delete in the action row", () => {
    const flags = { [FEED_POST_MENU_FEATURE]: false };
    const theirs = render(card(), { userId: VIEWER, flags });
    assert.doesNotMatch(theirs, /More actions for this post/);
    assert.match(theirs, />Report</);
    const own = render(card({ post: { ...post, authorProfileId: VIEWER }, author: person(VIEWER, "Viewer Person") }), {
      userId: VIEWER,
      flags,
    });
    assert.match(own, />Delete</);
  });
});
