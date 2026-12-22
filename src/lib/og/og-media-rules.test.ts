import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  OG_DIRECT_MAX_PIXELS,
  OG_MEDIA_MAX_SIDE,
  OG_RESIZE_ABOVE_BYTES,
  drawableWithoutResize,
  imageDimensions,
  isAllowedMediaUrl,
  planOgImage,
  sniffImageType,
} from "@/lib/og/og-media-rules";
import { isAllowedPosterMediaUrl } from "@/lib/poster/poster-text";

const BASE = "https://abc123.supabase.co";

describe("isAllowedMediaUrl", () => {
  const OWN = `${BASE}/storage/v1/object/public/identity-public/u/a.jpg`;
  const SEED = "https://images.unsplash.com/photo-1?w=1400";

  it("allows this project's public bucket for every record", () => {
    assert.equal(isAllowedMediaUrl(OWN, BASE), true);
    assert.equal(isAllowedMediaUrl(OWN, BASE, { demo: true }), true);
  });

  it("allows the seed photo host for demonstration records only", () => {
    assert.equal(isAllowedMediaUrl(SEED, BASE, { demo: true }), true);
    // A live record never has a stock photograph drawn as its own.
    assert.equal(isAllowedMediaUrl(SEED, BASE), false);
    assert.equal(isAllowedMediaUrl(SEED, BASE, { demo: false }), false);
    assert.equal(isAllowedMediaUrl(SEED, null), false);
    // Only photographs, not any path on that host.
    assert.equal(isAllowedMediaUrl("https://images.unsplash.com/anything/at/all?x=1", BASE, { demo: true }), false);
    assert.equal(isAllowedMediaUrl("http://images.unsplash.com/photo-1", BASE, { demo: true }), false);
    assert.equal(isAllowedMediaUrl("https://user:pw@images.unsplash.com/photo-1", BASE, { demo: true }), false);
  });

  it("refuses other Supabase projects and other buckets, demonstration or not", () => {
    for (const demo of [false, true]) {
      assert.equal(isAllowedMediaUrl("https://other.supabase.co/storage/v1/object/public/identity-public/a.png", BASE, { demo }), false);
      assert.equal(isAllowedMediaUrl("https://attacker.supabase.co/storage/v1/object/public/any/huge.png", BASE, { demo }), false);
      assert.equal(isAllowedMediaUrl(`${BASE}/storage/v1/object/public/other-bucket/x.png`, BASE, { demo }), false);
      assert.equal(isAllowedMediaUrl(`${BASE}/storage/v1/object/public/identity-public/`, BASE, { demo }), false);
    }
  });

  it("allows a local Supabase only when it is the configured one", () => {
    const local = "http://127.0.0.1:54321";
    assert.equal(isAllowedMediaUrl(`${local}/storage/v1/object/public/identity-public/a.png`, local), true);
    assert.equal(isAllowedMediaUrl(`${local}/storage/v1/object/public/identity-public/a.png`, BASE), false);
  });

  it("matches the poster rule for the same address", () => {
    const urls = [OWN, SEED, "https://other.supabase.co/storage/v1/object/public/x/a.png", "https://example.com/a.jpg"];
    for (const url of urls) {
      for (const demo of [false, true]) {
        assert.equal(isAllowedMediaUrl(url, BASE, { demo }), isAllowedPosterMediaUrl(url, BASE, { demo }));
      }
    }
  });

  it("refuses private storage paths, other hosts and odd URLs", () => {
    assert.equal(isAllowedMediaUrl(`${BASE}/storage/v1/object/sign/private/a.jpg`, BASE), false);
    assert.equal(isAllowedMediaUrl(`${BASE}/rest/v1/profiles`, BASE), false);
    assert.equal(isAllowedMediaUrl("https://example.com/a.jpg", BASE, { demo: true }), false);
    assert.equal(isAllowedMediaUrl("http://169.254.169.254/latest/meta-data", BASE, { demo: true }), false);
    assert.equal(isAllowedMediaUrl("https://evil.com/.supabase.co/storage/v1/object/public/a", BASE, { demo: true }), false);
    assert.equal(isAllowedMediaUrl("data:image/png;base64,AAAA", BASE, { demo: true }), false);
    assert.equal(isAllowedMediaUrl("not a url", BASE), false);
    assert.equal(isAllowedMediaUrl(null, BASE), false);
  });
});

describe("sniffImageType", () => {
  const pad = (head: number[]) => Uint8Array.from([...head, ...new Array(16).fill(0)]);

  it("recognises the formats the renderer draws", () => {
    assert.equal(sniffImageType(pad([0x89, 0x50, 0x4e, 0x47])), "image/png");
    assert.equal(sniffImageType(pad([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
    assert.equal(sniffImageType(pad([0x47, 0x49, 0x46, 0x38])), "image/gif");
    assert.equal(sniffImageType(Uint8Array.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0, 0])), "image/webp");
  });

  it("refuses HTML, SVG and truncated data", () => {
    assert.equal(sniffImageType(new TextEncoder().encode("<!doctype html><html></html>")), null);
    assert.equal(sniffImageType(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>")), null);
    assert.equal(sniffImageType(Uint8Array.from([0x89, 0x50])), null);
  });
});

function u32(value: number): number[] {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

function png(width: number, height: number, totalBytes = 64): Uint8Array {
  const head = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, ...u32(width), ...u32(height), 8, 6, 0, 0, 0];
  const bytes = new Uint8Array(Math.max(totalBytes, head.length));
  bytes.set(head);
  return bytes;
}

function jpeg(width: number, height: number, frameMarker = 0xc0): Uint8Array {
  return Uint8Array.from([
    0xff, 0xd8,
    // APP0 with 14 bytes of payload, then a DHT segment that must be skipped.
    0xff, 0xe0, 0x00, 0x10, ...new Array<number>(14).fill(0),
    0xff, 0xc4, 0x00, 0x04, 0x00, 0x00,
    0xff, frameMarker, 0x00, 0x11, 0x08, (height >> 8) & 0xff, height & 0xff, (width >> 8) & 0xff, width & 0xff, 0x03,
    ...new Array<number>(12).fill(0),
  ]);
}

function gif(width: number, height: number): Uint8Array {
  return Uint8Array.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, width & 0xff, width >> 8, height & 0xff, height >> 8, 0, 0, 0, 0]);
}

function webpExtended(width: number, height: number): Uint8Array {
  const w = width - 1;
  const h = height - 1;
  return Uint8Array.from([
    0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50,
    0x56, 0x50, 0x38, 0x58, 10, 0, 0, 0, 0, 0, 0, 0,
    w & 0xff, (w >> 8) & 0xff, (w >> 16) & 0xff, h & 0xff, (h >> 8) & 0xff, (h >> 16) & 0xff,
  ]);
}

function webpLossy(width: number, height: number): Uint8Array {
  return Uint8Array.from([
    0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50,
    0x56, 0x50, 0x38, 0x20, 0, 0, 0, 0, 0, 0, 0, 0x9d, 0x01, 0x2a,
    width & 0xff, width >> 8, height & 0xff, height >> 8,
  ]);
}

describe("imageDimensions", () => {
  it("reads the pixel size from each format's header", () => {
    assert.deepEqual(imageDimensions(png(9000, 9000)), { width: 9000, height: 9000 });
    assert.deepEqual(imageDimensions(jpeg(1600, 1200)), { width: 1600, height: 1200 });
    assert.deepEqual(imageDimensions(jpeg(4032, 3024, 0xc2)), { width: 4032, height: 3024 });
    assert.deepEqual(imageDimensions(gif(320, 200)), { width: 320, height: 200 });
    assert.deepEqual(imageDimensions(webpExtended(70000, 400)), { width: 70000, height: 400 });
    assert.deepEqual(imageDimensions(webpLossy(800, 600)), { width: 800, height: 600 });
  });

  it("is null when the header is missing, cut short or declares no area", () => {
    assert.equal(imageDimensions(new Uint8Array(40)), null);
    assert.equal(imageDimensions(png(0, 500)), null);
    assert.equal(imageDimensions(png(400, 400).slice(0, 20)), null);
    assert.equal(imageDimensions(jpeg(800, 600).slice(0, 30)), null);
    // A JPEG that reaches its scan data without a frame header.
    assert.equal(imageDimensions(Uint8Array.from([0xff, 0xd8, 0xff, 0xda, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0])), null);
  });
});

describe("planOgImage", () => {
  it("embeds a small picture as it is", () => {
    assert.equal(planOgImage(png(400, 400)), "direct");
    assert.equal(planOgImage(jpeg(1000, 1000)), "direct");
  });

  it("resizes by pixel count as well as by byte size", () => {
    assert.ok(1200 * 1200 > OG_DIRECT_MAX_PIXELS);
    assert.equal(planOgImage(png(1200, 1200)), "resize");
    assert.equal(planOgImage(png(400, 400, OG_RESIZE_ABOVE_BYTES + 1)), "resize");
    assert.equal(planOgImage(jpeg(4032, 3024)), "resize");
    assert.equal(planOgImage(webpLossy(200, 200)), "resize");
  });

  it("refuses a small file that declares a huge canvas", () => {
    // The reported case: a flat-colour 9000 x 9000 PNG is under 256 KB.
    assert.equal(planOgImage(png(9000, 9000, 253_794)), "reject");
    assert.equal(planOgImage(png(OG_MEDIA_MAX_SIDE + 1, 10)), "reject");
    assert.equal(planOgImage(png(10, OG_MEDIA_MAX_SIDE + 1)), "reject");
    assert.equal(planOgImage(webpExtended(70000, 400)), "reject");
    assert.equal(planOgImage(gif(65535, 65535)), "reject");
    assert.equal(planOgImage(png(OG_MEDIA_MAX_SIDE, OG_MEDIA_MAX_SIDE)), "resize");
  });

  it("refuses anything whose size cannot be read", () => {
    assert.equal(planOgImage(new Uint8Array(64)), "reject");
    assert.equal(planOgImage(jpeg(800, 600).slice(0, 30)), "reject");
  });
});

describe("drawableWithoutResize", () => {
  it("allows only few-pixel pictures in a format the renderer draws", () => {
    assert.equal(drawableWithoutResize(png(800, 800, OG_RESIZE_ABOVE_BYTES + 1)), true);
    assert.equal(drawableWithoutResize(png(1200, 1200)), false);
    assert.equal(drawableWithoutResize(webpLossy(200, 200)), false);
    assert.equal(drawableWithoutResize(new Uint8Array(64)), false);
  });
});
