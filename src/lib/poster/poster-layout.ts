import { POSTER_SIZES, posterTextWidth, truncateToWidth, type PosterFormat } from "@/lib/poster/poster-text";

/**
 * The measurements of the share posters, kept apart from the drawing code so
 * the arithmetic can be tested: every block a poster draws has a fixed height
 * that is stated here, the drawing code uses these numbers and nothing else,
 * and the tests check that the tallest possible poster of each kind still
 * leaves the QR code whole and inside the safe area.
 *
 * Story posters (1080 x 1920) keep everything inside a safe area: WhatsApp and
 * Instagram draw the sender bar over the top of a Status and the reply bar
 * over the bottom, so nothing that matters sits in those bands.
 */

export type PosterLayout = {
  format: PosterFormat;
  story: boolean;
  width: number;
  height: number;
  padTop: number;
  padBottom: number;
  padX: number;
  /** Drawable width inside the side padding. */
  inner: number;
  /** Height of the wordmark row. */
  header: number;
  /** Space between the wordmark row and the content. */
  headerGap: number;
  /** Height of the block that holds the QR code (the code is this tall). */
  scan: number;
  /** Least space kept between the content and the QR block. */
  scanGap: number;
  /** Height the content between the wordmark and the QR block may use. */
  content: number;
};

export function layoutFor(format: PosterFormat): PosterLayout {
  const { width, height } = POSTER_SIZES[format];
  const story = format === "story";
  const padX = story ? 84 : 72;
  // Status overlays: sender bar at the top, reply bar at the bottom.
  const padTop = story ? 250 : 68;
  const padBottom = story ? 330 : 64;
  const header = story ? 54 : 45;
  const headerGap = story ? 52 : 28;
  const scan = story ? 248 : 204;
  const scanGap = 28;
  return {
    format,
    story,
    width,
    height,
    padTop,
    padBottom,
    padX,
    inner: width - padX * 2,
    header,
    headerGap,
    scan,
    scanGap,
    content: height - padTop - padBottom - header - headerGap - scanGap - scan,
  };
}

/** Where the QR block sits: its top and bottom edge, measured from the top of the canvas. */
export function scanBlockBox(layout: PosterLayout): { top: number; bottom: number } {
  const top = layout.padTop + layout.header + layout.headerGap + layout.content + layout.scanGap;
  return { top, bottom: top + layout.scan };
}

/** Line height of the large headings, as a multiple of the font size. */
export const HEADING_LINE_HEIGHT = 1.08;

/* ----------------------------------------------------------------- listing */

export function listingMetrics(layout: PosterLayout) {
  const s = layout.story;
  return {
    eyebrowHeight: s ? 64 : 44,
    titleGap: s ? 32 : 18,
    titleSizes: s ? [88, 80, 72, 64, 56] : [70, 62, 54, 46],
    titleMaxLines: s ? 3 : 2,
    orgGap: s ? 36 : 20,
    orgHeight: s ? 128 : 76,
    tile: s ? 112 : 76,
    tileGap: s ? 28 : 20,
    orgLabelSize: s ? 24 : 19,
    orgLabelHeight: s ? 30 : 24,
    orgSizes: s ? [40, 34] : [30, 26],
    orgMaxLines: s ? 2 : 1,
    orgLineHeight: 1.15,
    factsGap: s ? 40 : 22,
    factPad: s ? 18 : 11,
    factLabelWidth: s ? 210 : 150,
    factLabelSize: s ? 24 : 19,
    factValueSizes: s ? [38, 32] : [28, 24],
    /** Fixed line box of a fact value, whatever size it is printed at. */
    factLine: s ? 46 : 34,
    factBorder: 2,
  };
}

/** Height of one fact row that prints `lines` lines of value. */
export function factRowHeight(layout: PosterLayout, lines: number): number {
  const m = listingMetrics(layout);
  return m.factPad * 2 + Math.max(1, lines) * m.factLine + m.factBorder;
}

/** Height of everything on a listing poster except its title; `factLines` holds the line count of each fact row. */
export function listingFixedHeight(layout: PosterLayout, factLines: readonly number[]): number {
  const m = listingMetrics(layout);
  const facts =
    factLines.length > 0 ? m.factsGap + m.factBorder + factLines.reduce((sum, lines) => sum + factRowHeight(layout, lines), 0) : 0;
  return m.eyebrowHeight + m.titleGap + m.orgGap + m.orgHeight + facts;
}

/* ----------------------------------------------------------------- company */

export function companyMetrics(layout: PosterLayout) {
  const s = layout.story;
  const tile = s ? 124 : 92;
  const tileGap = s ? 32 : 24;
  return {
    tile,
    tileGap,
    /** Story: the name runs the full width under the logo. Square: beside it. */
    nameWidth: s ? layout.inner : layout.inner - tile - tileGap,
    eyebrowSize: s ? 30 : 22,
    eyebrowHeight: s ? 36 : 27,
    nameGap: s ? 12 : 6,
    nameSizes: s ? [86, 74, 64, 56] : [56, 48, 42],
    nameMaxLines: 2,
    cityGap: s ? 16 : 8,
    citySize: s ? 30 : 22,
    cityHeight: s ? 36 : 27,
    rolesGap: s ? 40 : 22,
    rolesBorder: 2,
    /** Every role is exactly one line in a row of this height. */
    roleRow: s ? 82 : 54,
    roleSize: s ? 36 : 27,
    placeSize: s ? 26 : 20,
    /** Most a place may take; a shorter place leaves its unused width to the title. */
    placeWidth: s ? 280 : 220,
    roleGap: 20,
    moreGap: s ? 18 : 10,
    moreSize: s ? 28 : 21,
    moreHeight: s ? 34 : 26,
  };
}

/**
 * One role row: the place as printed and the widths of its two columns. The
 * place column is only as wide as the place needs (up to its limit), and the
 * title is cut to what is left, so both always sit on one line.
 */
export function companyRoleRow(
  layout: PosterLayout,
  role: { title: string; place: string | null },
): { title: string; titleWidth: number; place: string | null; placeWidth: number } {
  const m = companyMetrics(layout);
  const place = role.place ? truncateToWidth(role.place, m.placeSize, m.placeWidth) : "";
  const placeWidth = place ? Math.min(m.placeWidth, Math.ceil(posterTextWidth(place, m.placeSize))) : 0;
  const titleWidth = layout.inner - (place ? placeWidth + m.roleGap : 0);
  return { title: truncateToWidth(role.title, m.roleSize, titleWidth), titleWidth, place: place || null, placeWidth };
}

export type CompanyShape = {
  /** Printed height of the organisation name (lines times line height). */
  nameHeight: number;
  hasCity: boolean;
  /** Role rows drawn. */
  shown: number;
  /** Whether the "more open roles" line is drawn. */
  hasMore: boolean;
};

/** Height of the content of a company poster. */
export function companyContentHeight(layout: PosterLayout, shape: CompanyShape): number {
  const m = companyMetrics(layout);
  const text = m.eyebrowHeight + m.nameGap + shape.nameHeight + (shape.hasCity ? m.cityGap + m.cityHeight : 0);
  const head = layout.story ? m.tile + m.tileGap + text : Math.max(m.tile, text);
  const rows = shape.shown > 0 ? m.rolesBorder + shape.shown * m.roleRow : 0;
  const more = shape.hasMore ? m.moreGap + m.moreHeight : 0;
  return head + (rows + more > 0 ? m.rolesGap + rows + more : 0);
}

/**
 * How many of the listed roles a company poster draws. Normally all of them
 * (at most five); if the name block is so tall that they would not fit above
 * the QR code, the last ones move into the "more open roles" count instead of
 * pushing the code out of the safe area.
 */
export function planCompanyRoles(
  layout: PosterLayout,
  input: { nameHeight: number; hasCity: boolean; roles: number; more: number },
): { shown: number; more: number } {
  let shown = Math.max(0, Math.floor(input.roles));
  let more = Math.max(0, Math.floor(input.more));
  while (
    shown > 0 &&
    companyContentHeight(layout, { nameHeight: input.nameHeight, hasCity: input.hasCity, shown, hasMore: more > 0 }) > layout.content
  ) {
    shown -= 1;
    more += 1;
  }
  return { shown, more };
}

/* ------------------------------------------------------------------ person */

export function personMetrics(layout: PosterLayout) {
  const s = layout.story;
  const avatar = s ? 280 : 176;
  const avatarGap = 36;
  return {
    avatar,
    avatarGap,
    textWidth: s ? layout.inner : layout.inner - avatar - avatarGap,
    labelSize: s ? 28 : 20,
    labelHeight: s ? 34 : 24,
    nameGap: s ? 18 : 8,
    nameSizes: s ? [88, 76, 66, 58] : [60, 52, 46, 40],
    nameMaxLines: 2,
    roleGap: s ? 18 : 10,
    roleSize: s ? 36 : 26,
    roleLineHeight: 1.25,
    roleMaxLines: 2,
    cityGap: s ? 18 : 10,
    citySize: s ? 30 : 22,
    cityHeight: s ? 36 : 27,
    chipsGap: s ? 36 : 28,
    chipHeight: s ? 66 : 50,
    chipSize: s ? 30 : 23,
    chipIcon: s ? 34 : 26,
    chipIconGap: s ? 14 : 10,
    chipPadLeft: s ? 18 : 14,
    chipPadRight: s ? 26 : 20,
    chipBorder: 2,
    chipGap: s ? 16 : 12,
  };
}

export type PersonShape = { nameHeight: number; roleHeight: number; hasCity: boolean; chipRows: number };

/** Height of everything on a passport poster except the name. */
export function personFixedHeight(layout: PosterLayout, shape: Omit<PersonShape, "nameHeight">): number {
  return personContentHeight(layout, { ...shape, nameHeight: 0 });
}

/** Height of the content of a passport poster. */
export function personContentHeight(layout: PosterLayout, shape: PersonShape): number {
  const m = personMetrics(layout);
  const text =
    m.labelHeight +
    m.nameGap +
    shape.nameHeight +
    (shape.roleHeight > 0 ? m.roleGap + shape.roleHeight : 0) +
    (shape.hasCity ? m.cityGap + m.cityHeight : 0);
  const head = layout.story ? m.avatar + m.avatarGap + text : Math.max(m.avatar, text);
  const chips = shape.chipRows > 0 ? m.chipsGap + shape.chipRows * m.chipHeight + (shape.chipRows - 1) * m.chipGap : 0;
  return head + chips;
}

/** Width of one verification chip. */
export function chipWidth(layout: PosterLayout, textWidth: number): number {
  const m = personMetrics(layout);
  return Math.ceil(m.chipBorder * 2 + m.chipPadLeft + m.chipIcon + m.chipIconGap + textWidth + m.chipPadRight);
}
