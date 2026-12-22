import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { YoutubeEmbed } from "@/components/identity/youtube-embed";

describe("YoutubeEmbed", () => {
  it("shows a play button and requests nothing from YouTube until asked", () => {
    const html = renderToStaticMarkup(<YoutubeEmbed url="https://youtu.be/dQw4w9WgXcQ" title="Site video" />);
    assert.match(html, /<button type="button"/);
    assert.match(html, /Play Site video/);
    assert.doesNotMatch(html, /<iframe|youtube-nocookie|bg-black/);
  });

  it("renders nothing for a link that is not a video", () => {
    assert.equal(renderToStaticMarkup(<YoutubeEmbed url="https://example.com/watch" />), "");
    assert.equal(renderToStaticMarkup(<YoutubeEmbed url={null} />), "");
  });
});
