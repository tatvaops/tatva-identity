import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { product } from "@/lib/config";
import { entityMetadata, missingRecordMetadata } from "@/lib/domain/seo";
import { FALLBACK_ORIGIN, SITE_SHORT_NAME, absoluteUrl, metadataBase, siteOrigin } from "@/lib/seo/site";

describe("entityMetadata", () => {
  it("builds an absolute canonical URL from the route", () => {
    const meta = entityMetadata({ title: "Acme", path: "/companies/acme" });
    assert.equal(meta.alternates?.canonical, `${siteOrigin()}/companies/acme`);
    assert.equal(meta.robots, undefined);
  });
  it("falls back to the product tagline and labels social titles", () => {
    const meta = entityMetadata({ title: "Acme", description: "   ", path: "/companies/acme" });
    assert.equal(meta.description, product.tagline);
    assert.equal(meta.openGraph?.title, `Acme · ${SITE_SHORT_NAME}`);
  });
  it("adds noindex when the record must not be indexed", () => {
    const meta = entityMetadata({ title: "Demo", path: "/projects/demo", index: false });
    assert.deepEqual(meta.robots, { index: false, follow: false });
  });
  it("only uses public image URLs", () => {
    const meta = entityMetadata({ title: "A", path: "/a", image: "https://images.unsplash.com/photo-9" });
    assert.deepEqual(meta.openGraph?.images, [{ url: "https://images.unsplash.com/photo-9" }]);
    assert.equal(entityMetadata({ title: "A", path: "/a", image: null }).openGraph?.images, undefined);
  });
});

describe("missingRecordMetadata", () => {
  it("is generic and never indexed", () => {
    assert.deepEqual(missingRecordMetadata("Project"), { title: "Project", robots: { index: false, follow: false } });
  });
});

describe("site origin helpers", () => {
  it("normalises the configured origin and falls back when invalid", () => {
    assert.equal(siteOrigin("https://identiti.example/"), "https://identiti.example");
    assert.equal(siteOrigin("not a url"), FALLBACK_ORIGIN);
    assert.equal(siteOrigin("javascript:alert(1)"), FALLBACK_ORIGIN);
    assert.equal(metadataBase("https://identiti.example").origin, "https://identiti.example");
  });
  it("joins paths onto the origin", () => {
    assert.equal(absoluteUrl("/jobs/1", "https://identiti.example"), "https://identiti.example/jobs/1");
    assert.equal(absoluteUrl("jobs", "https://identiti.example/"), "https://identiti.example/jobs");
    assert.equal(absoluteUrl("/", "https://identiti.example"), "https://identiti.example/");
  });
});

describe("generated social cards", () => {
  it("leaves the image to the generated card on entity routes", async () => {
    const { entityMetadata, hasGeneratedSocialCard } = await import("@/lib/domain/seo");
    assert.equal(hasGeneratedSocialCard("/professionals/ananya"), true);
    assert.equal(hasGeneratedSocialCard("/jobs/0b7d9d8e-1111-4c4c-9a9a-123456789abc"), true);
    assert.equal(hasGeneratedSocialCard("/professionals"), false);
    assert.equal(hasGeneratedSocialCard("/professionals/ananya/followers"), false);
    const meta = entityMetadata({ title: "Ananya", path: "/professionals/ananya", image: "https://images.unsplash.com/photo-9" });
    assert.equal(meta.openGraph?.images, undefined);
    assert.equal((meta.twitter as { card?: string } | undefined)?.card, "summary_large_image");
    assert.equal((meta.twitter as { images?: unknown } | undefined)?.images, undefined);
  });

  it("keeps explicit images on routes without a generated card", async () => {
    const { entityMetadata } = await import("@/lib/domain/seo");
    const meta = entityMetadata({ title: "A", path: "/a", image: "https://images.unsplash.com/photo-9" });
    assert.deepEqual(meta.openGraph?.images, [{ url: "https://images.unsplash.com/photo-9" }]);
  });
});
