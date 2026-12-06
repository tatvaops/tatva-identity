import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatMessage, mergeWithFallback, placeholdersOf, type DeepPartial } from "@/lib/i18n/merge";

const base = {
  title: "Sign in",
  greeting: "Hello {name}",
  nav: { home: "Home", jobs: "Jobs", deep: { leaf: "Leaf" } },
  policy: { privacy: "Privacy wording" },
};

describe("mergeWithFallback", () => {
  it("returns English when there is no override", () => {
    assert.deepEqual(mergeWithFallback(base, undefined), base);
  });

  it("overrides key by key and falls back for missing keys at every depth", () => {
    const merged = mergeWithFallback(base, { nav: { home: "होम", deep: {} } });
    assert.equal(merged.nav.home, "होम");
    assert.equal(merged.nav.jobs, "Jobs");
    assert.equal(merged.nav.deep.leaf, "Leaf");
    assert.equal(merged.title, "Sign in");
  });

  it("falls back for empty or whitespace-only translations", () => {
    const merged = mergeWithFallback(base, { title: "  ", nav: { home: "" } });
    assert.equal(merged.title, "Sign in");
    assert.equal(merged.nav.home, "Home");
  });

  it("falls back when a translation drops or invents a placeholder", () => {
    assert.equal(mergeWithFallback(base, { greeting: "नमस्ते" }).greeting, "Hello {name}");
    assert.equal(mergeWithFallback(base, { greeting: "नमस्ते {user}" }).greeting, "Hello {name}");
    assert.equal(mergeWithFallback(base, { greeting: "नमस्ते {name}" }).greeting, "नमस्ते {name}");
  });

  it("ignores wrong shapes and keys unknown to English", () => {
    const loose = { nav: "not an object", extra: "x", title: 42 } as unknown as DeepPartial<typeof base>;
    const merged = mergeWithFallback(base, loose);
    assert.deepEqual(merged, base);
    assert.equal("extra" in merged, false);
  });

  it("keeps skipped namespaces English even when a translation is supplied", () => {
    const merged = mergeWithFallback(base, { policy: { privacy: "गोपनीयता" }, title: "साइन इन" }, ["policy"]);
    assert.equal(merged.policy.privacy, "Privacy wording");
    assert.equal(merged.title, "साइन इन");
  });

  it("does not mutate its inputs", () => {
    const override = { nav: { home: "Accueil" } };
    mergeWithFallback(base, override);
    assert.equal(base.nav.home, "Home");
    assert.deepEqual(override, { nav: { home: "Accueil" } });
  });
});

describe("formatMessage", () => {
  it("fills named placeholders, including repeats and numbers", () => {
    assert.equal(formatMessage("Resend in {seconds}s ({seconds})", { seconds: 30 }), "Resend in 30s (30)");
    assert.equal(formatMessage("Code sent to {phone}", { phone: "+91 98765 43210" }), "Code sent to +91 98765 43210");
  });

  it("leaves unknown placeholders visible", () => {
    assert.equal(formatMessage("Hi {name}", {}), "Hi {name}");
  });
});

describe("placeholdersOf", () => {
  it("lists unique sorted names", () => {
    assert.deepEqual(placeholdersOf("{b} {a} {b}"), ["a", "b"]);
    assert.deepEqual(placeholdersOf("none"), []);
  });
});
