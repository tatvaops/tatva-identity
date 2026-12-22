import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { postCardContexts, type PostCardReads } from "@/lib/domain/post-card-context";
import type { Organisation, Post, PostComment, PublicProfile } from "@/lib/types/identity";

const person = (id: string, fullName: string) => ({ id, fullName }) as PublicProfile;
const organisation = (id: string, name: string) => ({ id, name }) as Organisation;

const post = (id: string, author: { profile?: string; organisation?: string }): Post => ({
  id,
  postType: "update",
  authorProfileId: author.profile ?? null,
  authorOrganisationId: author.organisation ?? null,
  body: "Slab cast on the fourth floor.",
  linkedProjectId: null,
  linkedJobId: null,
  linkedGigId: null,
  mediaPath: null,
  youtubeUrl: null,
  createdAt: "2026-12-01T09:00:00.000Z",
});

const comment = (id: string, postId: string, authorId: string): PostComment => ({
  id,
  postId,
  authorId,
  body: "Good work.",
  createdAt: "2026-12-02T09:00:00.000Z",
});

const reads = (overrides: Partial<PostCardReads> = {}): PostCardReads => ({
  authors: [],
  organisations: [],
  comments: [],
  commentAuthors: [],
  reactions: { counts: new Map(), liked: new Set() },
  hiddenPeople: new Set(),
  ...overrides,
});

describe("postCardContexts", () => {
  it("credits a person's post to the person and an organisation's post to the organisation", () => {
    const contexts = postCardContexts(
      [post("p1", { profile: "ananya" }), post("p2", { organisation: "studio" })],
      reads({ authors: [person("ananya", "Ananya Iyer")], organisations: [organisation("studio", "Studio Nine")] }),
    );
    assert.equal(contexts.p1.author?.fullName, "Ananya Iyer");
    assert.equal(contexts.p1.organisation, null);
    assert.equal(contexts.p2.author, null);
    assert.equal(contexts.p2.organisation?.name, "Studio Nine");
  });

  it("names nobody when the author's profile is not public", () => {
    const contexts = postCardContexts([post("p1", { profile: "unlisted" })], reads());
    assert.equal(contexts.p1.author, null);
  });

  it("gives each post its own comments, in order, with only the people who wrote them", () => {
    const contexts = postCardContexts(
      [post("p1", { profile: "a" }), post("p2", { profile: "a" })],
      reads({
        comments: [comment("c1", "p1", "x"), comment("c2", "p2", "y"), comment("c3", "p1", "x")],
        commentAuthors: [person("x", "Xavier"), person("y", "Yamini")],
      }),
    );
    assert.deepEqual(contexts.p1.comments.map((row) => row.id), ["c1", "c3"]);
    assert.deepEqual(contexts.p1.commentAuthors.map((row) => row.id), ["x"]);
    assert.deepEqual(contexts.p2.comments.map((row) => row.id), ["c2"]);
    assert.deepEqual(contexts.p2.commentAuthors.map((row) => row.id), ["y"]);
  });

  it("leaves out comments by blocked or muted people, and their names", () => {
    const contexts = postCardContexts(
      [post("p1", { profile: "a" })],
      reads({
        comments: [comment("c1", "p1", "blocked"), comment("c2", "p1", "x")],
        commentAuthors: [person("blocked", "Blocked Person"), person("x", "Xavier")],
        hiddenPeople: new Set(["blocked"]),
      }),
    );
    assert.deepEqual(contexts.p1.comments.map((row) => row.id), ["c2"]);
    assert.deepEqual(contexts.p1.commentAuthors.map((row) => row.id), ["x"]);
  });

  it("carries the like count and whether the viewer liked the post", () => {
    const contexts = postCardContexts(
      [post("p1", { profile: "a" }), post("p2", { profile: "a" })],
      reads({ reactions: { counts: new Map([["p1", 3]]), liked: new Set(["p1"]) } }),
    );
    assert.deepEqual([contexts.p1.likeCount, contexts.p1.liked], [3, true]);
    assert.deepEqual([contexts.p2.likeCount, contexts.p2.liked], [0, false]);
  });
});
