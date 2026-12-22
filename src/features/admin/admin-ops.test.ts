import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AdminEnvRow, AdminMoreFields, AdminStatusTabs, AdminVolumeToggle } from "./admin-ops";

describe("AdminMoreFields", () => {
  it("keeps collapsed optional fields mounted and hidden, so what was typed in them is still submitted", () => {
    const html = renderToStaticMarkup(
      createElement(
        AdminMoreFields,
        { label: "More fields (description & pay)" } as ComponentProps<typeof AdminMoreFields>,
        createElement("input", { name: "salaryLabel" }),
      ),
    );
    // The field is in the form while collapsed: FormData includes hidden controls, never unmounted ones.
    assert.match(html, /<input name="salaryLabel"\/>/);
    assert.match(html, /aria-expanded="false"/);
    const controls = /aria-controls="([^"]+)"/.exec(html)?.[1];
    assert.ok(controls, "the toggle names the panel it opens");
    assert.ok(html.includes(`id="${controls}" hidden=""`), "the panel is hidden, not removed");
    assert.match(html, />More fields \(description &amp; pay\)<\/button>/);
  });

  it("gives the toggle a 44px tap target on phones", () => {
    const html = renderToStaticMarkup(createElement(AdminMoreFields, null));
    assert.match(html, /<button type="button" class="[^"]*\bmin-h-11\b[^"]*\bsm:min-h-0\b/);
  });
});

describe("AdminEnvRow", () => {
  it("keeps the Ready / Needs setup pill by default", () => {
    assert.match(renderToStaticMarkup(createElement(AdminEnvRow, { label: "Users API host", ok: true })), />Ready</);
    assert.match(renderToStaticMarkup(createElement(AdminEnvRow, { label: "Service token", ok: false })), />Needs setup</);
  });

  it("can name a switch's state and link to where it is changed", () => {
    const html = renderToStaticMarkup(
      createElement(AdminEnvRow, {
        label: "WhatsApp sign-in codes",
        ok: false,
        statusLabel: "Paused",
        detail: "Paused at Features: no WhatsApp codes are sent, so members cannot sign in with their mobile number.",
        href: "/admin/features#area-settings",
        linkLabel: "Open the switch on Features",
      }),
    );
    assert.match(html, /<span class="[^"]*text-amber-900[^"]*">Paused<\/span>/);
    assert.doesNotMatch(html, /Needs setup/);
    assert.match(html, /<a [^>]*href="\/admin\/features#area-settings"[^>]*>Open the switch on Features<\/a>/);
  });

  it("adds no link unless asked", () => {
    assert.doesNotMatch(renderToStaticMarkup(createElement(AdminEnvRow, { label: "Me", ok: true, detail: "/users/me" })), /<a /);
  });
});

describe("AdminVolumeToggle", () => {
  it("lays the page's tile grids out two to a row from the smallest phone", () => {
    const html = renderToStaticMarkup(
      createElement(AdminVolumeToggle, null, createElement("div", { className: "grid gap-2 sm:grid-cols-2 xl:grid-cols-4" }, "tiles")),
    );
    assert.match(html, /max-sm:\[&amp;&gt;\.grid\]:grid-cols-2/);
    assert.match(html, /<div class="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">tiles<\/div>/);
    assert.match(html, /<button type="button" class="[^"]*\bmin-h-11\b/);
  });
});

describe("AdminStatusTabs", () => {
  it("makes every status tab a 44px tap target on phones", () => {
    const html = renderToStaticMarkup(
      createElement(AdminStatusTabs, {
        items: [
          { href: "/admin/people", label: "All", active: true, count: 4 },
          { href: "/admin/people?status=hidden", label: "Hidden", active: false },
        ],
      }),
    );
    const tabs = html.match(/<a [^>]*>/g) ?? [];
    assert.equal(tabs.length, 2);
    for (const tab of tabs) assert.match(tab, /\bmin-h-11\b[^"]*\bsm:min-h-0\b/);
  });
});
