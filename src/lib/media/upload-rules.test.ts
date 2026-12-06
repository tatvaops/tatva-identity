import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  checkDocumentUpload,
  checkPublicUpload,
  documentObjectPath,
  isOwnObjectPath,
  isSafeStoragePath,
  MB,
  publicObjectPath,
  storedObjectAcceptable,
} from "@/lib/media/upload-rules";

const USER = "3f0c7c1e-6a4b-4b53-9a0e-2f5c1d7e8a90";

describe("checkPublicUpload", () => {
  it("accepts images up to 5 MB and videos up to 50 MB where the kind allows them", () => {
    assert.deepEqual(checkPublicUpload("avatar", "image/png", 5 * MB), { ok: true });
    assert.deepEqual(checkPublicUpload("post", "video/mp4", 50 * MB), { ok: true });
    assert.deepEqual(checkPublicUpload("video", "video/webm", 1), { ok: true });
  });

  it("rejects oversized, empty and wrong-type files", () => {
    assert.equal(checkPublicUpload("avatar", "image/png", 5 * MB + 1).ok, false);
    assert.equal(checkPublicUpload("post", "video/mp4", 50 * MB + 1).ok, false);
    assert.equal(checkPublicUpload("avatar", "image/png", 0).ok, false);
    assert.equal(checkPublicUpload("avatar", "image/svg+xml", 10).ok, false);
    assert.equal(checkPublicUpload("avatar", "text/html", 10).ok, false);
    assert.equal(checkPublicUpload("avatar", "video/mp4", 10).ok, false, "avatars are images only");
    assert.equal(checkPublicUpload("video", "image/png", 10).ok, false, "video kind is video only");
  });
});

describe("checkDocumentUpload", () => {
  it("accepts PDFs and images up to 10 MB only", () => {
    assert.deepEqual(checkDocumentUpload("application/pdf", 10 * MB), { ok: true });
    assert.equal(checkDocumentUpload("application/pdf", 10 * MB + 1).ok, false);
    assert.equal(checkDocumentUpload("application/zip", 100).ok, false);
    assert.equal(checkDocumentUpload("image/gif", 100).ok, false);
  });
});

describe("object paths", () => {
  it("builds paths in the uploader's folder and recognises only those", () => {
    const pub = publicObjectPath(USER, "avatar", "image/webp", "lq3k2a9f1c2d3e4f5a6b");
    assert.equal(pub, `${USER}/avatar-lq3k2a9f1c2d3e4f5a6b.webp`);
    assert.equal(isOwnObjectPath(USER, pub, "public"), true);
    const doc = documentObjectPath(USER, "application/pdf", "lq3k2a9f1c2d3e4f5a6b");
    assert.equal(isOwnObjectPath(USER, doc, "document"), true);
    assert.equal(isOwnObjectPath(USER, doc, "public"), false);
  });

  it("refuses other people's folders, traversal and unknown names", () => {
    const other = "9b1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f";
    assert.equal(isOwnObjectPath(USER, `${other}/avatar-abcdef12.png`, "public"), false);
    assert.equal(isOwnObjectPath(USER, `${USER}/../${other}/avatar-abcdef12.png`, "public"), false);
    assert.equal(isOwnObjectPath(USER, `${USER}/avatar-abcdef12.html`, "public"), false);
    assert.equal(isOwnObjectPath(USER, `${USER}/evil-abcdef12.png`, "public"), false);
    assert.equal(isOwnObjectPath("not-a-uuid'", `x/avatar-abcdef12.png`, "public"), false);
  });
});

describe("storedObjectAcceptable", () => {
  it("requires the stored object to match what was declared", () => {
    assert.equal(storedObjectAcceptable({ contentType: "image/png", size: 1000 }, { contentType: "image/png", size: 1000 }), true);
    assert.equal(storedObjectAcceptable({ contentType: "image/png", size: 1000 }, { contentType: "image/png; charset=binary", size: 990 }), true);
    assert.equal(storedObjectAcceptable({ contentType: "image/png", size: 1000 }, { contentType: "text/html", size: 1000 }), false);
    assert.equal(storedObjectAcceptable({ contentType: "image/png", size: 1000 }, { contentType: "image/png", size: 9 * MB }), false);
    assert.equal(storedObjectAcceptable({ contentType: "image/png", size: 1000 }, { size: 0 }), false);
  });
});

describe("isSafeStoragePath", () => {
  it("accepts plain relative paths and rejects traversal", () => {
    assert.equal(isSafeStoragePath("3f0c/avatar-abc.png"), true);
    assert.equal(isSafeStoragePath("seed/covers/aurum.jpg"), true);
    for (const bad of ["../x.png", "a/../b.png", "/abs.png", "a//b.png", "a/./b.png", "a\b.png", "", "a/b.png?x=1"]) {
      assert.equal(isSafeStoragePath(bad), false, bad);
    }
  });
});
