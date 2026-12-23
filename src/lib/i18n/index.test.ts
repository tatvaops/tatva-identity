import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getDictionary, LOCALE_COOKIE_OPTIONS, LOCALES, parseLocale } from "@/lib/i18n";
import { en } from "@/lib/i18n/dictionaries/en";
import { hi } from "@/lib/i18n/dictionaries/hi";
import { placeholdersOf, type MessageTree } from "@/lib/i18n/merge";
import { GET_VERIFIED_LEAD } from "@/lib/trust/content";

function leaves(tree: MessageTree, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") out.set(path, value);
    else for (const [p, v] of leaves(value, path)) out.set(p, v);
  }
  return out;
}

const english = leaves(en);

describe("locale dictionaries", () => {
  it("parses known locales and defaults to English", () => {
    assert.equal(parseLocale("hi"), "hi");
    assert.equal(parseLocale("fr"), "en");
    assert.equal(parseLocale(undefined), "en");
    assert.equal(getDictionary("xx"), getDictionary("en"));
  });

  it("gives every locale the full English key set", () => {
    for (const locale of LOCALES) {
      const keys = [...leaves(getDictionary(locale)).keys()].sort();
      assert.deepEqual(keys, [...english.keys()].sort(), locale);
    }
  });

  it("keeps placeholders identical to English in every locale", () => {
    for (const locale of LOCALES) {
      for (const [path, value] of leaves(getDictionary(locale))) {
        assert.deepEqual(placeholdersOf(value), placeholdersOf(english.get(path) ?? ""), `${locale}:${path}`);
      }
    }
  });

  it("keeps policy wording English-only", () => {
    for (const locale of LOCALES) {
      assert.deepEqual(getDictionary(locale).policy, en.policy, locale);
    }
  });

  it("translates priority strings and falls back for the rest", () => {
    const dictionary = getDictionary("hi");
    assert.equal(dictionary.signIn.sendCode, hi.signIn?.sendCode);
    assert.notEqual(dictionary.signIn.sendCode, en.signIn.sendCode);
    // Onboarding form body copy is intentionally untranslated for now.
    assert.equal(dictionary.onboarding.lead, en.onboarding.lead);
    // Dev-only text stays English.
    assert.equal(dictionary.signIn.devCode, en.signIn.devCode);
  });

  it("translates the sign-in explainer in every locale and keeps its level count", () => {
    const paths = ["signIn.proof.title", "signIn.proof.body", "signIn.proof.levelsIntro", "onboarding.eyebrow"];
    for (const locale of LOCALES) {
      const d = getDictionary(locale);
      assert.match(d.signIn.proof.body, /IDENTITI/, locale);
      assert.deepEqual(placeholdersOf(d.signIn.proof.levelsIntro), ["count"], locale);
      if (locale === "en") continue;
      const translated = leaves(d);
      for (const path of paths) assert.notEqual(translated.get(path), english.get(path), `${locale}:${path}`);
    }
  });

  it("translates the sign-in reason lines in every locale", () => {
    const reasons = ["notifications", "applications", "messages", "saved"] as const;
    for (const locale of LOCALES) {
      const d = getDictionary(locale);
      assert.deepEqual(Object.keys(d.signIn.reasons).sort(), [...reasons].sort(), locale);
      if (locale === "en") continue;
      for (const reason of reasons) {
        assert.notEqual(d.signIn.reasons[reason], en.signIn.reasons[reason], `${locale}:${reason}`);
      }
    }
  });

  it("translates the panel for a site that cannot sign anyone in yet in every locale", () => {
    for (const locale of LOCALES) {
      const d = getDictionary(locale);
      // Shown instead of on-screen codes too, and, like the paused panel, it never names a channel the
      // page does not offer (e2e/public/new-surfaces.spec.ts checks the page for "WhatsApp").
      assert.doesNotMatch(`${d.signIn.notConfigured.title} ${d.signIn.notConfigured.body}`, /whatsapp/i, locale);
      if (locale === "en") continue;
      assert.notEqual(d.signIn.notConfigured.title, en.signIn.notConfigured.title, locale);
      assert.notEqual(d.signIn.notConfigured.body, en.signIn.notConfigured.body, locale);
    }
  });

  it("keeps the English sign-in explainer in step with the /trust wording", () => {
    assert.ok(en.signIn.proof.body.endsWith(GET_VERIFIED_LEAD));
  });

  it("keeps brand names untranslated where they appear", () => {
    for (const locale of LOCALES) {
      const d = getDictionary(locale);
      assert.match(d.signIn.sendCode, /WhatsApp/, locale);
      assert.match(d.nav.homeLabel, /Tatva IDENTITI/, locale);
    }
  });

  it("returns stable objects per locale", () => {
    assert.equal(getDictionary("ta"), getDictionary("ta"));
  });

  it("stores the preference site-wide for a year with SameSite=Lax", () => {
    assert.deepEqual(LOCALE_COOKIE_OPTIONS, { path: "/", maxAge: 31_536_000, sameSite: "lax" });
  });
});
