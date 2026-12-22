import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { ImageResponse } from "next/og";
import { ogNameText, ogSafeText } from "@/lib/og/og-text";

/** Every single character the card text helpers let through. */
function allowedCharacters(): string[] {
  const kept: string[] = [];
  for (let code = 0x21; code <= 0x2fff; code += 1) {
    const char = String.fromCharCode(code);
    if (ogSafeText(`a${char}a`) === `a${char}a` || ogNameText(`a${char}a`) === `a${char}a`) kept.push(char);
  }
  return kept;
}

describe("card text and the bundled font", () => {
  it("draws every allowed character without fetching a fallback font", async () => {
    const allowed = allowedCharacters();
    assert.ok(allowed.length > 300, "the allow-list covers Latin text");
    assert.ok(!allowed.includes("\u00ad"), "the soft hyphen is not allowed");
    

    const requested: string[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      // The renderer loads its own bundled WebAssembly through data: URLs.
      if (url.startsWith("data:")) return realFetch(input);
      requested.push(url);
      throw new Error("no network in the card renderer");
    }) as typeof fetch;
    try {
      const lines: string[] = [];
      for (let index = 0; index < allowed.length; index += 48) lines.push(allowed.slice(index, index + 48).join(""));
      const element = createElement(
        "div",
        { style: { display: "flex", flexDirection: "column", width: "100%", height: "100%", fontSize: 20, color: "#fff", backgroundColor: "#000" } },
        ...lines.map((line, index) => createElement("div", { key: index, style: { display: "flex" } }, line)),
      );
      const png = await new ImageResponse(element, { width: 1200, height: 630 }).arrayBuffer();
      assert.ok(png.byteLength > 1000);
    } finally {
      globalThis.fetch = realFetch;
    }
    assert.deepEqual(requested, []);
  });
});
