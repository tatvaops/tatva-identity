import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement as h } from "react";
import { meaningfulSummary, organisationKindLabel, toolbarHref, toolbarPills } from "./directory-shared";
import { readOpeningFields } from "../jobs/opening-toolbar";
import { entryDate } from "../journals/journals-feed";

test("toolbarHref skips blanks, trims and keeps the parameter names", () => {
  assert.equal(toolbarHref("/companies", {}), "/companies");
  assert.equal(toolbarHref("/companies", { q: "  ", type: undefined }), "/companies");
  assert.equal(toolbarHref("/companies", { q: " tiles ", type: "vendor" }), "/companies?q=tiles&type=vendor");
  assert.equal(toolbarHref("/projects", { brand: "aurum habitat", q: "a&b" }), "/projects?brand=aurum+habitat&q=a%26b");
});

test("each pill removes only its own filter and keeps carried params", () => {
  const pills = toolbarPills({
    path: "/projects",
    hidden: { brand: "aurum" },
    search: { name: "q", label: "Search projects", value: "villa", placeholder: "" },
    texts: [
      { name: "city", label: "City", value: "Pune", placeholder: "" },
      { name: "type", label: "Project type", short: "Type", value: "", placeholder: "" },
    ],
    selects: [
      { name: "status", label: "Status", value: "in_progress", anyLabel: "Any status", options: [["in_progress", "In progress"]] },
    ],
    toggles: [{ name: "easy", label: "Easy apply", checked: true }],
  });
  assert.deepEqual(pills, [
    { label: "Search", value: "villa", href: "/projects?brand=aurum&city=Pune&status=in_progress&easy=1" },
    { label: "City", value: "Pune", href: "/projects?brand=aurum&q=villa&status=in_progress&easy=1" },
    { label: "Status", value: "In progress", href: "/projects?brand=aurum&q=villa&city=Pune&easy=1" },
    { label: "", value: "Easy apply", href: "/projects?brand=aurum&q=villa&city=Pune&status=in_progress" },
  ]);
});

test("no active filter means no pills; an unknown select value is shown as written", () => {
  const search = { name: "q", label: "Search", placeholder: "" };
  assert.deepEqual(toolbarPills({ path: "/x", search, toggles: [{ name: "easy", label: "Easy apply" }] }), []);
  const [pill] = toolbarPills({
    path: "/x",
    search,
    selects: [{ name: "city", label: "City", value: "Mysuru", anyLabel: "Any city", options: [] }],
  });
  assert.deepEqual(pill, { label: "City", value: "Mysuru", href: "/x" });
});

test("seed copy on demonstration records is never a summary", () => {
  assert.equal(meaningfulSummary("Fictional other for the IDENTITI demonstration network.", null), null);
  assert.equal(meaningfulSummary("Fictional vendor for the IDENTITI demonstration network.", "Stone and tile"), "Stone and tile");
});

test("an organisation card never prints a raw or catch-all type", () => {
  assert.equal(organisationKindLabel("other"), null);
  assert.equal(organisationKindLabel(""), null);
  assert.equal(organisationKindLabel(undefined), null);
  assert.equal(organisationKindLabel("service_provider"), "Service provider");
  assert.equal(organisationKindLabel("fit_out_firm"), "Fit out firm");
});

test("journal entry dates are written the same way in every runtime, in India time", () => {
  assert.equal(entryDate("2026-09-09T10:00:00Z"), "9 Sep 2026");
  assert.equal(entryDate("2026-12-31T20:00:00Z"), "1 Jan 2027");
  assert.equal(entryDate("not a date"), null);
  assert.equal(entryDate(undefined), null);
});

test("a board's declared fields become toolbar fields with the same names, ids, labels and defaults", () => {
  const Field = (props: Record<string, unknown>) => h("input", props);
  const Row = (props: { children?: unknown }) => h("div", null, props.children as never);
  const fields = readOpeningFields([
    h(Field, { key: 1, id: "job-query", name: "q", type: "search", label: "Search roles", placeholder: "Search role, skill or city", defaultValue: "site engineer" }),
    h(
      Row,
      { key: 2 },
      h(Field, { id: "job-city", name: "city", label: "City", placeholder: "Any city", defaultValue: undefined, icon: "pin" }),
      h("label", { htmlFor: "job-type", className: "sr-only" }, "Employment type"),
      h(
        "select",
        { id: "job-type", name: "type", defaultValue: "contract" },
        h("option", { value: "" }, "Any type"),
        h("option", { value: "permanent" }, "Permanent"),
        h("option", { value: "contract" }, "Contract"),
      ),
      h("label", null, h("input", { type: "checkbox", name: "easy", value: "1", defaultChecked: true }), "Easy apply"),
      h("button", { type: "submit" }, "Search"),
    ),
  ]);
  assert.deepEqual(fields.search, {
    name: "q",
    id: "job-query",
    label: "Search roles",
    value: "site engineer",
    placeholder: "Search role, skill or city",
    icon: undefined,
  });
  assert.deepEqual(fields.texts, [{ name: "city", id: "job-city", label: "City", value: undefined, placeholder: "Any city", icon: "pin" }]);
  assert.deepEqual(fields.selects, [
    {
      name: "type",
      id: "job-type",
      label: "Employment type",
      value: "contract",
      anyLabel: "Any type",
      options: [
        ["permanent", "Permanent"],
        ["contract", "Contract"],
      ],
    },
  ]);
  assert.deepEqual(fields.toggles, [{ name: "easy", id: undefined, label: "Easy apply", value: "1", checked: true }]);
});

test("children with no search field are left alone", () => {
  assert.equal(readOpeningFields(h("p", null, "nothing here")).search, null);
});
