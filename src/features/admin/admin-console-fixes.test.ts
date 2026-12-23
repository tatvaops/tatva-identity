import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

/**
 * Guards for operator-console fixes that live in browser event handlers (form reset, submit,
 * double taps), which these node tests cannot click through. Each test names the review finding
 * it keeps fixed. Rendered behaviour is covered in admin-ops.test.ts.
 */

const read = (...path: string[]) => readFileSync(join(process.cwd(), ...path), "utf8");

/** The source of one top-level function, up to the next top-level declaration. */
function block(source: string, start: string): string {
  const from = source.indexOf(start);
  assert.ok(from >= 0, `${start} not found`);
  const rest = source.slice(from + start.length);
  const next = rest.search(/\n(?:export )?(?:async )?function |\nconst |\ntype /);
  return start + (next >= 0 ? rest.slice(0, next) : rest);
}

/** The source of a function declared inside a component (two-space indent), up to its closing brace. */
function innerBlock(source: string, start: string): string {
  const from = source.indexOf(start);
  assert.ok(from >= 0, `${start} not found`);
  const end = source.slice(from).search(/\r?\n {2}\}/);
  assert.ok(end > 0, `${start} has no closing brace`);
  return source.slice(from, from + end);
}

const settingsPage = read("src", "app", "admin", "settings", "page.tsx");
const createForms = read("src", "features", "admin", "admin-create-forms.tsx");
const flagsPanel = read("src", "features", "admin", "feature-flags-panel.tsx");
const mediaField = read("src", "features", "admin", "admin-media-field.tsx");
const forms = read("src", "features", "admin", "admin-forms.tsx");

describe("ADMIN-FLAGS-1: settings reports whether WhatsApp codes really go out", () => {
  it("reads the same sign-in switch that sign-in uses, not only the Tatva Vision env", () => {
    assert.match(settingsPage, /import \{[^}]*\bwhatsappSignInEnabled\b[^}]*\} from "@\/lib\/auth\/whatsapp-switch"/);
    assert.match(settingsPage, /whatsappSignInEnabled\(\)/);
    // A deployment that cannot start sessions pauses sign-in whatever the switch says, so the row says Paused there too.
    assert.match(settingsPage, /const whatsappSending = whatsappSwitchOn && vision\.enabled && sessionsConfigured\(\);/);
    assert.match(settingsPage, /import \{ sessionsConfigured \} from "@\/lib\/supabase\/env"/);
    assert.match(settingsPage, /label="WhatsApp sign-in codes"\s+ok=\{whatsappSending\}/);
    assert.match(settingsPage, /href="\/admin\/features#area-settings"/);
  });

  it("no longer shows Tatva Vision alone as 'OTP enabled'", () => {
    assert.doesNotMatch(settingsPage, /label="OTP enabled"/);
    assert.match(settingsPage, /label="Tatva Vision configured"\s+ok=\{vision\.enabled\}/);
  });

  it("describes the switch as on by default, so 'Paused' always means an operator or the environment paused it", () => {
    assert.doesNotMatch(settingsPage, /off by default/i);
    assert.match(settingsPage, /on by default/);
  });
});

describe("ADMIN-FLAGS-2: the edit-person form is never reset after a save", () => {
  it("passes no form to submitForm, so Occupation and Availability keep the saved choice", () => {
    const edit = block(createForms, "export function AdminEditPersonForm");
    assert.match(edit, /submitForm\(/);
    assert.doesNotMatch(edit, /form: target/);
    assert.doesNotMatch(edit, /\.reset\(\)/);
  });
});

describe("ADMIN-FLAGS-3: a sensitive switch only changes through its confirmation", () => {
  it("opens the confirmation on every tap, so a double-click is never the Yes", () => {
    const toggle = innerBlock(flagsPanel, "  function toggle(");
    assert.doesNotMatch(toggle, /confirming\?\.key !== feature\.key/);
    assert.match(toggle, /if \(feature\.sensitive\) \{\s*setConfirming\(\{ key: feature\.key, next: enabled \}\);\s*return;\s*\}/);
  });

  it("applies the change from the Yes button alone", () => {
    assert.match(flagsPanel, /onClick=\{\(\) => confirmSensitive\(feature\)\}/);
    assert.match(flagsPanel, /function confirmSensitive\(feature: AdminFeatureRow\) \{\s*if \(!confirming \|\| confirming\.key !== feature\.key\) return;/);
  });
});

describe("ADMIN-FLAGS-4: feature panel buttons are 44px on phones", () => {
  it("never leaves a 36px button without its phone height", () => {
    const classes = flagsPanel.match(/className="[^"]*\bh-9\b[^"]*"/g) ?? [];
    assert.ok(classes.length >= 4, "the All on / All off / Yes / Cancel buttons");
    for (const cls of classes) {
      assert.match(cls, /\bh-11\b/, cls);
      assert.match(cls, /\bsm:h-9\b/, cls);
      assert.doesNotMatch(cls, /(?:^|[\s"])h-9\b/, cls);
    }
  });
});

describe("ADMIN-FLAGS-5: saving during an upload never clears the stored image", () => {
  it("keeps the value field in the form (read-only, not disabled) while a file uploads", () => {
    const input = /<Input\b[\s\S]*?\/>/.exec(mediaField)?.[0] ?? "";
    assert.match(input, /name=\{name\}/);
    assert.match(input, /readOnly=\{pending\}/);
    assert.doesNotMatch(input, /disabled=/);
  });

  it("holds the form's submit until the upload finishes", () => {
    assert.match(mediaField, /form\.addEventListener\("submit", holdSubmit\)/);
    assert.match(mediaField, /event\.preventDefault\(\);[\s\S]{0,200}event\.stopImmediatePropagation\(\);/);
    assert.match(mediaField, /if \(!pending\) return;/);
  });
});

describe("ADMIN-FLAGS-6: a create form that stays open starts the next record without the last one's media", () => {
  it("clears the media field when its form resets", () => {
    assert.match(mediaField, /form\.addEventListener\("reset", onReset\)/);
    assert.match(mediaField, /const onReset = \(\) => \{\s*setValue\(initial\);/);
  });
});

describe("ADMIN-FLAGS-8: Add product confirms and clears itself", () => {
  it("toasts and resets the blank form after a product is added", () => {
    const product = block(forms, "export function AdminProductForm");
    assert.match(product, /toast\.success\("Product added"\);\s*target\.reset\(\);/);
    assert.match(product, /toast\.success\("Product updated"\)/);
  });
});

describe("operator forms on phones", () => {
  it("gives every submit button a 44px phone height", () => {
    for (const [file, source] of [
      ["admin-create-forms.tsx", createForms],
      ["admin-forms.tsx", forms],
    ] as const) {
      const buttons = source.match(/<Button type="submit"[^>]*>/g) ?? [];
      assert.ok(buttons.length > 0, file);
      for (const button of buttons) assert.match(button, /adminSubmit|\bh-11\b/, `${file}: ${button}`);
    }
  });
});
