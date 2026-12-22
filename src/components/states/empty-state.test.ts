import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ErrorState, QueryNotice, errorStateDefaultTitle, errorStateHeadingTag } from "./empty-state";

const count = (html: string, needle: string) => html.split(needle).length - 1;

describe("errorStateHeadingTag", () => {
  it("gives the h1 only to an explicit full-page state", () => {
    assert.equal(errorStateHeadingTag("page"), "h1");
    assert.equal(errorStateHeadingTag("inline"), "h2");
    assert.equal(errorStateHeadingTag("auto"), "h2");
  });
});

describe("ErrorState", () => {
  it("defaults to a heading that cannot become a second h1", () => {
    const html = renderToStaticMarkup(createElement(ErrorState));
    assert.equal(count(html, "<h1"), 0);
    assert.equal(count(html, "<h2"), 1);
    assert.match(html, /data-variant="auto"/);
    // Under a page heading that did load, the default must not claim the whole page failed.
    assert.match(html, /<h2[^>]*>Couldn(&#x27;|')t load this<\/h2>/);
  });

  it("claims a whole-page failure only as an explicit full-page state", () => {
    assert.equal(errorStateDefaultTitle("page"), "Couldn't load this page");
    assert.equal(errorStateDefaultTitle("inline"), "Couldn't load this section");
    assert.equal(errorStateDefaultTitle("auto"), "Couldn't load this");
    const page = renderToStaticMarkup(createElement(ErrorState, { variant: "page" }));
    assert.match(page, /<h1[^>]*>Couldn(&#x27;|')t load this page<\/h1>/);
  });

  it("promotes auto to the full-page layout past a visually hidden h1, never past a visible one", () => {
    const html = renderToStaticMarkup(createElement(ErrorState));
    const cls = /class="([^"]*)"/.exec(html)?.[1].replace(/&amp;/g, "&") ?? "";
    const promoted = cls.split(" ").filter((c) => c.includes("data-variant=auto"));
    assert.ok(promoted.length > 5);
    for (const c of promoted) {
      assert.ok(c.includes("main:not(:has(h1:not(.sr-only)))_[data-variant=auto]"), c);
    }
    assert.doesNotMatch(html, /main:not\(:has\(h1\)\)/);
  });

  it("marks itself and leaves the footer to the app shell", () => {
    for (const variant of ["auto", "page", "inline"] as const) {
      const html = renderToStaticMarkup(createElement(ErrorState, { variant }));
      assert.match(html, /data-error-state=""/);
      // AppShell is a viewport-tall column, so the error state ships no layout CSS of its own.
      assert.doesNotMatch(html, /<style/);
    }
  });

  it("renders exactly one h1 as a full-page state", () => {
    const html = renderToStaticMarkup(createElement(ErrorState, { variant: "page" }));
    assert.equal(count(html, "<h1"), 1);
    assert.equal(count(html, "<h2"), 0);
  });

  it("always offers a no-JS retry of the same URL, a way home and noindex", () => {
    for (const variant of ["auto", "page", "inline"] as const) {
      const html = renderToStaticMarkup(createElement(ErrorState, { variant }));
      assert.match(html, /<a href=""[^>]*>[\s\S]*Try again<\/a>/);
      assert.match(html, /<a[^>]*href="\/"[^>]*>[\s\S]*Go to home<\/a>/);
      assert.match(html, /<meta name="robots" content="noindex"\/>/);
      assert.match(html, /role="alert"/);
    }
  });

  it("uses a button when a client retry is supplied, and can drop the home link", () => {
    const html = renderToStaticMarkup(createElement(ErrorState, { onRetry() {}, homeHref: null }));
    assert.match(html, /<button type="button"[^>]*>[\s\S]*Try again<\/button>/);
    assert.doesNotMatch(html, /href=""/);
    assert.doesNotMatch(html, /Go to home/);
  });

  it("never echoes the raw failure text", () => {
    const html = renderToStaticMarkup(
      createElement(ErrorState, { message: 'relation "public.secret_table" does not exist' }),
    );
    assert.doesNotMatch(html, /secret_table|relation/);
    assert.match(html, /unavailable right now/);
  });

  it("keeps a caller's title", () => {
    const html = renderToStaticMarkup(createElement(ErrorState, { title: "Site journals could not be loaded" }));
    assert.match(html, /Site journals could not be loaded/);
  });
});

describe("QueryNotice", () => {
  it("renders nothing when configured and there is no error", () => {
    assert.equal(renderToStaticMarkup(createElement(QueryNotice, { configured: true, error: null })), "");
  });

  it("shows setup copy, not an error state, when unconfigured", () => {
    const html = renderToStaticMarkup(createElement(QueryNotice, { configured: false, error: "down" }));
    assert.match(html, /role="status"/);
    assert.doesNotMatch(html, /role="alert"|noindex/);
  });

  it("passes the variant through to the error state", () => {
    const page = renderToStaticMarkup(createElement(QueryNotice, { configured: true, error: "down", variant: "page" }));
    assert.equal(count(page, "<h1"), 1);
    const inline = renderToStaticMarkup(createElement(QueryNotice, { configured: true, error: "down", variant: "inline" }));
    assert.equal(count(inline, "<h1"), 0);
    assert.match(inline, /Couldn(&#x27;|')t load this section/);
  });
});
