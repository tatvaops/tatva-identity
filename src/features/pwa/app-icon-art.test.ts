import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { ImageResponse } from "next/og";
import { AppIconArt } from "@/features/pwa/app-icon-art";
import { APP_ICONS } from "@/features/pwa/app-icons";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

describe("app icon drawing", () => {
  it("draws every icon as a PNG of its size without fetching anything", async () => {
    const requested: string[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input instanceof Request ? input.url : input);
      // The renderer loads its own bundled WebAssembly through data: URLs.
      if (url.startsWith("data:")) return realFetch(input);
      requested.push(url);
      throw new Error("icons are drawn without the network");
    }) as typeof fetch;
    try {
      for (const icon of APP_ICONS) {
        const png = new Uint8Array(
          await new ImageResponse(createElement(AppIconArt, { icon }), { width: icon.size, height: icon.size }).arrayBuffer(),
        );
        assert.deepEqual([...png.slice(0, 8)], PNG_SIGNATURE, icon.file);
        const header = new DataView(png.buffer, png.byteOffset, png.byteLength);
        assert.equal(header.getUint32(16), icon.size, `${icon.file} width`);
        assert.equal(header.getUint32(20), icon.size, `${icon.file} height`);
      }
    } finally {
      globalThis.fetch = realFetch;
    }
    assert.deepEqual(requested, []);
  });
});
