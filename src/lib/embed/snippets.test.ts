import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BADGE_HEIGHT,
  EMBED_CARD_SIZE,
  badgePath,
  buildEmbedSnippets,
  embedPath,
  embedProfilePath,
  type EmbedTarget,
} from "@/lib/embed/snippets";

const ORIGIN = "https://identiti.example";
const person: EmbedTarget = { kind: "person", handle: "asha-rao", name: "Asha Rao", occupationMode: "white_collar" };
const company: EmbedTarget = { kind: "company", slug: "acme-interiors", name: "Acme Interiors", passportKind: "service_brand" };

describe("paths", () => {
  it("build badge and card paths with optional theme and size", () => {
    assert.equal(badgePath(person), "/badge/person/asha-rao.svg");
    assert.equal(badgePath(person, { theme: "dark", size: "sm" }), "/badge/person/asha-rao.svg?theme=dark&size=sm");
    assert.equal(badgePath(company, { size: "sm" }), "/badge/company/acme-interiors.svg?size=sm");
    assert.equal(embedPath(company), "/embed/company/acme-interiors");
    assert.equal(embedPath(person, { theme: "dark" }), "/embed/person/asha-rao?theme=dark");
  });

  it("link to the canonical public page", () => {
    assert.equal(embedProfilePath(person), "/professionals/asha-rao");
    assert.equal(embedProfilePath({ ...person, occupationMode: "contractor" }), "/gig-workers/asha-rao");
    assert.equal(embedProfilePath(company), "/service-brands/acme-interiors");
    assert.equal(embedProfilePath({ kind: "company", slug: "acme", name: "Acme", passportKind: "product_brand" }), "/product-brands/acme");
    assert.equal(embedProfilePath({ kind: "company", slug: "acme", name: "Acme" }), "/companies/acme");
  });

  it("encode the key so it cannot leave its path segment", () => {
    assert.equal(badgePath({ kind: "person", handle: "a/b?c", name: "X" }), "/badge/person/a%2Fb%3Fc.svg");
  });
});

describe("buildEmbedSnippets", () => {
  it("returns absolute URLs on the given origin", () => {
    const s = buildEmbedSnippets(person, { origin: `${ORIGIN}/` });
    assert.equal(s.profileUrl, `${ORIGIN}/professionals/asha-rao`);
    assert.equal(s.badgeUrl, `${ORIGIN}/badge/person/asha-rao.svg`);
    assert.equal(s.embedUrl, `${ORIGIN}/embed/person/asha-rao`);
  });

  it("writes a linked badge image", () => {
    const s = buildEmbedSnippets(person, { origin: ORIGIN });
    assert.equal(
      s.badgeHtml,
      `<a href="${ORIGIN}/professionals/asha-rao" target="_blank" rel="noopener">` +
        `<img src="${ORIGIN}/badge/person/asha-rao.svg" alt="Asha Rao on IDENTITI" height="${BADGE_HEIGHT.md}" style="border:0" loading="lazy"></a>`,
    );
    assert.equal(
      s.badgeMarkdown,
      `[![Asha Rao on IDENTITI](${ORIGIN}/badge/person/asha-rao.svg)](${ORIGIN}/professionals/asha-rao)`,
    );
  });

  it("carries theme and size into the badge, and theme into the card", () => {
    const s = buildEmbedSnippets(company, { origin: ORIGIN, theme: "dark", size: "sm" });
    assert.equal(s.badgeUrl, `${ORIGIN}/badge/company/acme-interiors.svg?theme=dark&size=sm`);
    assert.equal(s.embedUrl, `${ORIGIN}/embed/company/acme-interiors?theme=dark`);
    assert.match(s.badgeHtml, new RegExp(`height="${BADGE_HEIGHT.sm}"`));
    assert.match(s.badgeHtml, /theme=dark&amp;size=sm/);
  });

  it("writes an iframe with a title and the suggested size", () => {
    const s = buildEmbedSnippets(company, { origin: ORIGIN });
    assert.equal(
      s.iframeHtml,
      `<iframe src="${ORIGIN}/embed/company/acme-interiors" title="Acme Interiors on IDENTITI" ` +
        `width="${EMBED_CARD_SIZE.width}" height="${EMBED_CARD_SIZE.height}" style="border:0;max-width:100%" loading="lazy"></iframe>`,
    );
  });

  it("never claims verification in the snippet text", () => {
    const s = buildEmbedSnippets(person, { origin: ORIGIN });
    for (const text of [s.altText, s.badgeHtml, s.badgeMarkdown, s.iframeHtml]) assert.doesNotMatch(text, /verif/i);
  });

  it("escapes names for HTML attributes and Markdown", () => {
    const hostile: EmbedTarget = { kind: "company", slug: "acme", name: `A&B "Works" <b>[x]` };
    const s = buildEmbedSnippets(hostile, { origin: ORIGIN });
    assert.match(s.badgeHtml, /alt="A&amp;B &quot;Works&quot; &lt;b&gt;\[x\] on IDENTITI"/);
    assert.match(s.iframeHtml, /title="A&amp;B &quot;Works&quot; &lt;b&gt;\[x\] on IDENTITI"/);
    assert.ok(s.badgeMarkdown.startsWith(`[![A&B "Works" <b>\\[x\\] on IDENTITI](`));
  });

  it("falls back to the handle when the name is blank and to the default origin when it is invalid", () => {
    const s = buildEmbedSnippets({ kind: "person", handle: "ravi", name: "  " }, { origin: "javascript:alert(1)" });
    assert.equal(s.altText, "ravi on IDENTITI");
    assert.match(s.badgeUrl, /^https:\/\/[^/]+\/badge\/person\/ravi\.svg$/);
  });
});

describe("card size", () => {
  it("is tall enough for two full rows of verification chips", () => {
    // 2px outer padding, 2px border, 28px card padding, 64px header, 12px gap, 39px footer; two 24px rows and a 6px gap.
    assert.ok(EMBED_CARD_SIZE.height >= 2 + 2 + 28 + 64 + 12 + 39 + 54);
  });
});
