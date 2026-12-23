import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { LocaleProvider } from "@/components/providers/locale-provider";
import { SignInForm } from "@/features/auth/sign-in-form";
import { LOCALES, getDictionary, type AppLocale } from "@/lib/i18n";

/** The form as the sign-in page first renders it, before any route has answered; text decoded as a reader sees it. */
function render(props: ComponentProps<typeof SignInForm>, locale: AppLocale = "en") {
  const html = renderToStaticMarkup(
    createElement(
      SearchParamsContext.Provider,
      { value: new URLSearchParams() },
      createElement(LocaleProvider, { locale } as ComponentProps<typeof LocaleProvider>, createElement(SignInForm, props)),
    ),
  );
  return html.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
}

/** The paused panel: announced, and focusable so a pause found mid-session can move focus to it. */
const PANEL = /<div(?=[^>]*\btabindex="-1")(?=[^>]*\brole="status")[^>]*>/;
const BROWSE_LINK = /<a[^>]*\bhref="\/professionals"[^>]*>/;

describe("sign-in form on page load", () => {
  it("shows the not-set-up panel in every locale, with the heading, the announced panel and the browse link", () => {
    for (const locale of LOCALES) {
      const copy = getDictionary(locale).signIn;
      const html = render({ channel: "off", pauseReason: "not_configured" }, locale);
      assert.ok(html.includes(copy.notConfigured.title), locale);
      assert.ok(html.includes(copy.notConfigured.body), locale);
      assert.ok(!html.includes(copy.paused.title), locale);
      assert.ok(html.includes(`${copy.title}</h1>`), locale);
      assert.match(html, PANEL, locale);
      assert.match(html, BROWSE_LINK, locale);
      assert.ok(html.includes(copy.paused.browse), locale);
      assert.doesNotMatch(html, /<form/, locale);
      // No code is offered, so the page never names WhatsApp (as e2e/public/new-surfaces.spec.ts checks).
      assert.doesNotMatch(html, /whatsapp/i, locale);
    }
  });

  it("keeps the paused panel for a switched-off channel in every locale, as before", () => {
    for (const locale of LOCALES) {
      const copy = getDictionary(locale).signIn;
      for (const pauseReason of ["switched_off", null, undefined] as const) {
        const label = `${locale} ${pauseReason}`;
        const html = render({ channel: "off", pauseReason }, locale);
        assert.ok(html.includes(copy.paused.title), label);
        assert.ok(html.includes(copy.paused.body), label);
        assert.ok(!html.includes(copy.notConfigured.title), label);
        assert.match(html, PANEL, label);
        assert.match(html, BROWSE_LINK, label);
        assert.doesNotMatch(html, /whatsapp/i, label);
      }
    }
  });

  it("offers the form while a channel is open", () => {
    const copy = getDictionary("en").signIn;
    for (const channel of ["whatsapp", "local"] as const) {
      const html = render({ channel, pauseReason: null });
      assert.match(html, /<form/, channel);
      assert.ok(!html.includes(copy.paused.title), channel);
      assert.ok(!html.includes(copy.notConfigured.title), channel);
    }
  });
});

describe("sign-in form after the page loaded", () => {
  it("hands a paused answer from either route to the panel before any error handling", () => {
    // A page opened before the pause switches to the panel (pausedPanel picks its copy) instead of an error line.
    const source = readFileSync(join(process.cwd(), "src", "features", "auth", "sign-in-form.tsx"), "utf8");
    const handoff =
      /const paused = responsePauseReason\(response\.status, payload\?\.code\);\s*if \(paused\) \{\s*setPausedNow\(paused\);\s*return;\s*\}\s*const key = (send|verify)OtpErrorKey\(/g;
    const routes = Array.from(source.matchAll(handoff), (match) => match[1]);
    assert.deepEqual(routes, ["send", "verify"], "requestCode and verifyCode");
    assert.match(source, /const panel = pausedPanel\(\{ pausedNow, channel, pauseReason, copy: copy\.signIn \}\);/);
  });
});
