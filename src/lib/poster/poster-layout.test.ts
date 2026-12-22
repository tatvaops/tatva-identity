import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  HEADING_LINE_HEIGHT,
  chipWidth,
  companyContentHeight,
  companyMetrics,
  companyRoleRow,
  layoutFor,
  listingFixedHeight,
  listingMetrics,
  personContentHeight,
  personMetrics,
  planCompanyRoles,
  scanBlockBox,
} from "@/lib/poster/poster-layout";
import {
  MAX_POSTER_ROLES,
  PERSON_CHIP_LABELS,
  fitPosterText,
  packRows,
  posterLineHeight,
  posterTextWidth,
  type PosterFormat,
} from "@/lib/poster/poster-text";

const FORMATS: PosterFormat[] = ["story", "square"];
const LONG_CAPS = "SENIOR MEP COORDINATION MANAGER FOR THE HIGH RISE COMMERCIAL TOWER AND PODIUM WORKS PACKAGE NAVI MUMBAI";

describe("safe area", () => {
  it("places the QR block wholly on the canvas and above the Status reply bar", () => {
    for (const format of FORMATS) {
      const layout = layoutFor(format);
      const box = scanBlockBox(layout);
      assert.equal(box.bottom, layout.height - layout.padBottom);
      assert.ok(box.top >= layout.padTop + layout.header + layout.headerGap + layout.scanGap);
      assert.ok(layout.content > 0);
    }
    const story = layoutFor("story");
    assert.equal(scanBlockBox(story).bottom, 1920 - 330);
    assert.equal(story.padTop, 250);
    assert.equal(scanBlockBox(layoutFor("square")).bottom, 1080 - 64);
  });
});

describe("company poster layout", () => {
  it("fits five roles, the more line and a two-line name at the largest size", () => {
    for (const format of FORMATS) {
      const layout = layoutFor(format);
      const m = companyMetrics(layout);
      const nameHeight = m.nameMaxLines * posterLineHeight(Math.max(...m.nameSizes), HEADING_LINE_HEIGHT);
      const height = companyContentHeight(layout, { nameHeight, hasCity: true, shown: MAX_POSTER_ROLES, hasMore: true });
      assert.ok(height <= layout.content, `${format}: ${height} > ${layout.content}`);
      assert.deepEqual(planCompanyRoles(layout, { nameHeight, hasCity: true, roles: MAX_POSTER_ROLES, more: 3 }), { shown: 5, more: 3 });
    }
  });

  it("keeps five long upper-case titles to one row each, inside the column", () => {
    for (const format of FORMATS) {
      const layout = layoutFor(format);
      const m = companyMetrics(layout);
      for (let n = 0; n < MAX_POSTER_ROLES; n += 1) {
        const row = companyRoleRow(layout, { title: `${LONG_CAPS} ${n}`, place: "NAVI MUMBAI, MAHARASHTRA" });
        assert.ok(row.title.endsWith("\u2026"));
        assert.ok(posterTextWidth(row.title, m.roleSize) <= row.titleWidth);
        assert.ok(row.place && posterTextWidth(row.place, m.placeSize) <= m.placeWidth);
        assert.ok(row.titleWidth + m.roleGap + row.placeWidth <= layout.inner);
      }
      // A short place leaves its room to the title: this live 34-character title is printed whole.
      const live = companyRoleRow(layout, { title: "Campus electrical shutdown support", place: "Whitefield campus" });
      assert.equal(live.title, "Campus electrical shutdown support");
      assert.equal(live.place, "Whitefield campus");
      assert.equal(companyRoleRow(layout, { title: "Site engineer", place: null }).titleWidth, layout.inner);
      // The row is taller than its one line of text.
      assert.ok(m.roleRow - m.rolesBorder >= posterLineHeight(m.roleSize, 1.25));
      const name = fitPosterText(LONG_CAPS, { maxWidth: m.nameWidth, maxLines: m.nameMaxLines, sizes: m.nameSizes });
      assert.ok(name.lines <= m.nameMaxLines);
      const nameHeight = name.lines * posterLineHeight(name.fontSize, HEADING_LINE_HEIGHT);
      const plan = planCompanyRoles(layout, { nameHeight, hasCity: true, roles: 5, more: 1 });
      assert.deepEqual(plan, { shown: 5, more: 1 });
      assert.ok(companyContentHeight(layout, { nameHeight, hasCity: true, shown: plan.shown, hasMore: true }) <= layout.content);
    }
  });

  it("moves roles into the more count rather than overflow when the name block is too tall", () => {
    for (const format of FORMATS) {
      const layout = layoutFor(format);
      const m = companyMetrics(layout);
      // A name block far taller than the fit ever produces.
      const nameHeight = 3 * posterLineHeight(Math.max(...m.nameSizes), HEADING_LINE_HEIGHT) + (layout.story ? 120 : 220);
      const plan = planCompanyRoles(layout, { nameHeight, hasCity: true, roles: 5, more: 0 });
      assert.ok(plan.shown < 5, format);
      assert.equal(plan.shown + plan.more, 5);
      assert.ok(companyContentHeight(layout, { nameHeight, hasCity: true, shown: plan.shown, hasMore: plan.more > 0 }) <= layout.content);
    }
    assert.deepEqual(planCompanyRoles(layoutFor("square"), { nameHeight: 60, hasCity: false, roles: 0, more: 4 }), { shown: 0, more: 4 });
  });
});

describe("listing poster layout", () => {
  it("fits four facts with a two-line pay row under any title", () => {
    for (const format of FORMATS) {
      const layout = layoutFor(format);
      const m = listingMetrics(layout);
      const fixed = listingFixedHeight(layout, [1, 2, 1, 1]);
      for (const text of [LONG_CAPS, "Site engineer", "W".repeat(120)]) {
        const title = fitPosterText(text, {
          maxWidth: layout.inner,
          maxLines: m.titleMaxLines,
          sizes: m.titleSizes,
          maxHeight: layout.content - fixed,
          lineHeight: HEADING_LINE_HEIGHT,
        });
        assert.ok(title.lines >= 1 && title.lines <= m.titleMaxLines, `${format}: ${title.lines} lines`);
        const height = fixed + title.lines * posterLineHeight(title.fontSize, HEADING_LINE_HEIGHT);
        assert.ok(height <= layout.content, `${format}: ${height} > ${layout.content}`);
      }
      // The organisation block holds its label and the allowed lines of name.
      const org = m.orgLabelHeight + 4 + m.orgMaxLines * posterLineHeight(Math.max(...m.orgSizes), m.orgLineHeight);
      assert.ok(org <= m.orgHeight, `${format}: ${org} > ${m.orgHeight}`);
    }
  });

  it("prints long stated pay whole on two lines", () => {
    const pay = "\u20b945,000 \u2013 \u20b960,000 per month + site allowance + PF";
    for (const format of FORMATS) {
      const layout = layoutFor(format);
      const m = listingMetrics(layout);
      const fitted = fitPosterText(pay, { maxWidth: layout.inner - m.factLabelWidth, maxLines: 2, sizes: m.factValueSizes });
      assert.equal(fitted.text, pay, format);
      assert.ok(fitted.lines <= 2);
      assert.ok(Math.max(...m.factValueSizes) * 1.15 <= m.factLine);
    }
  });
});

describe("passport poster layout", () => {
  it("fits a two-line name, two-line role, city and every chip", () => {
    for (const format of FORMATS) {
      const layout = layoutFor(format);
      const m = personMetrics(layout);
      const chips = [PERSON_CHIP_LABELS.identity, PERSON_CHIP_LABELS.employment, "999 verified projects"];
      const widths = chips.map((chip) => chipWidth(layout, posterTextWidth(chip, m.chipSize)));
      for (const width of widths) assert.ok(width <= layout.inner);
      const chipRows = packRows(widths, layout.inner, m.chipGap).length;
      assert.ok(chipRows <= 2, `${format}: ${chipRows} chip rows`);
      const height = personContentHeight(layout, {
        nameHeight: m.nameMaxLines * posterLineHeight(Math.max(...m.nameSizes), HEADING_LINE_HEIGHT),
        roleHeight: m.roleMaxLines * posterLineHeight(m.roleSize, m.roleLineHeight),
        hasCity: true,
        chipRows,
      });
      assert.ok(height <= layout.content, `${format}: ${height} > ${layout.content}`);
    }
  });
});
