import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildAdminJumpBaseItems,
  buildAdminJumpRecordItems,
  buildAdminJumpSearchItems,
  filterAdminJumpItems,
} from "./admin-jump";

describe("buildAdminJumpBaseItems", () => {
  it("includes every nav section, queues and publish shortcuts", () => {
    const items = buildAdminJumpBaseItems();
    assert.ok(items.some((item) => item.href === "/admin/verifications" && item.group === "Go to"));
    assert.ok(items.some((item) => item.href === "/admin/people?create=1#admin-create" && item.group === "Publish"));
    assert.ok(items.some((item) => item.href === "/admin/moderation?create=1#admin-create" && item.group === "Publish"));
    assert.ok(items.some((item) => item.href === "/admin/verifications?create=1#admin-create" && item.group === "Publish"));
    assert.ok(items.some((item) => item.href === "/admin/opportunities?create=gig#admin-create" && item.group === "Publish"));
    assert.ok(items.some((item) => item.href === "/admin/contacts?section=jobs#jobs" && item.group === "Queues"));
    assert.ok(items.some((item) => item.href === "/admin/forums#mapping-form" && item.group === "Publish"));
    assert.ok(items.some((item) => item.href === "/admin/settings#grant-operator" && item.group === "Settings"));
    assert.ok(items.some((item) => item.href === "/admin/settings#demo-data" && item.group === "Settings"));
    assert.ok(items.some((item) => item.href === "/admin/settings#scope" && item.group === "Settings"));
    assert.ok(items.every((item) => item.href.startsWith("/admin")));
  });
});

describe("buildAdminJumpRecordItems", () => {
  it("links people and organisations to detail pages", () => {
    const items = buildAdminJumpRecordItems({
      people: [{ id: "p1", full_name: "Ananya Rao", handle: "ananya" }],
      organisations: [{ id: "o1", name: "Aurum Habitat", slug: "aurum-habitat" }],
      projects: [{ id: "j1", name: "Pune loft", slug: "pune-loft" }],
    });
    const person = items.find((item) => item.id === "person:p1");
    const org = items.find((item) => item.id === "org:o1");
    const project = items.find((item) => item.id === "project:j1");
    assert.equal(person?.href, "/admin/people/p1");
    assert.equal(person?.hint, "@ananya");
    assert.equal(org?.href, "/admin/organisations/o1");
    assert.equal(org?.hint, "/aurum-habitat");
    assert.ok(project?.href.includes("/admin/projects?q="));
    assert.ok(project?.href.includes(encodeURIComponent("Pune loft")));
  });
});

describe("buildAdminJumpSearchItems", () => {
  it("stays quiet for short queries and encodes list searches", () => {
    assert.deepEqual(buildAdminJumpSearchItems("a"), []);
    const items = buildAdminJumpSearchItems("  aurum  ");
    assert.ok(items.length >= 8);
    assert.ok(items.every((item) => item.group === "Search"));
    assert.ok(items.some((item) => item.href === "/admin/organisations?q=aurum"));
    assert.ok(items.some((item) => item.href === "/admin/verifications?q=aurum"));
    assert.ok(items.some((item) => item.href === "/admin/contacts?q=aurum"));
    assert.ok(items.some((item) => item.href === "/admin/moderation?q=aurum"));
    assert.ok(items.some((item) => item.href === "/admin/audit?q=aurum"));
    assert.ok(items.some((item) => item.href === "/admin/activity?q=aurum"));
  });
});

describe("filterAdminJumpItems", () => {
  it("matches every token against label, hint or keywords", () => {
    const items = buildAdminJumpBaseItems();
    const verification = filterAdminJumpItems(items, "passport checks");
    assert.ok(verification.some((item) => item.href === "/admin/verifications"));
    const empty = filterAdminJumpItems(items, "");
    assert.equal(empty.length, items.length);
    const none = filterAdminJumpItems(items, "zzzz-not-a-section");
    assert.equal(none.length, 0);
  });
});
