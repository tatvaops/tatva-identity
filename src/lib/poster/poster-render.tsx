import { ImageResponse } from "next/og";
import QRCode from "qrcode";
import type { CSSProperties, ReactElement, ReactNode } from "react";
import { siteOrigin } from "@/lib/seo/site";
import {
  HEADING_LINE_HEIGHT,
  chipWidth,
  companyContentHeight,
  companyMetrics,
  companyRoleRow,
  factRowHeight,
  layoutFor,
  listingFixedHeight,
  listingMetrics,
  personMetrics,
  planCompanyRoles,
  type PosterLayout,
} from "@/lib/poster/poster-layout";
import { loadPosterImage } from "@/lib/poster/poster-media";
import {
  DEMONSTRATION_LABEL,
  type CompanyPoster,
  type ListingPoster,
  type PersonPoster,
  type PosterModel,
} from "@/lib/poster/poster-model";
import {
  fitPosterText,
  packRows,
  posterAbsoluteUrl,
  posterAddressLines,
  posterLineHeight,
  posterTextWidth,
  truncateToWidth,
  wrapPosterText,
  type PosterFormat,
} from "@/lib/poster/poster-text";

/**
 * The share posters, drawn with next/og and its bundled font (nothing is
 * fetched except the record's own image). Ink ground, brand-blue accents,
 * type sized for a phone held at arm's length.
 *
 * Nothing here is left to the renderer's own text wrapping. Every text is
 * measured and split into lines first (poster-text.ts), every line is drawn in
 * a box of a stated height (poster-layout.ts), and the QR block sits at a
 * fixed place under a content area of fixed height. So long or upper-case
 * text can shrink, lose its end to an ellipsis or drop a role into the "more"
 * count, but it cannot push the QR code off the canvas or under the Status
 * reply bar.
 */

const INK = "#0b1224";
const BRAND = "#2437d4";
/** Brand tint for small text on ink (the brand blue itself is too dark there). */
const BRAND_TINT = "#a9b4ff";
const TEXT = "#ffffff";
const TEXT_SOFT = "#d3d9f2";
const TEXT_MUTED = "#98a3cf";
const HAIRLINE = "rgba(255,255,255,0.16)";
const VERIFY = "#3ecf9a";
const DEMO = "#f2c283";
const BRAND_NAME = "IDENTITI";

type Layout = PosterLayout;

/* ------------------------------------------------------------------ pieces */

function Seal({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none">
      <rect width="40" height="40" rx="9" fill={BRAND} />
      <rect x="9.25" y="8" width="16.5" height="24" rx="3" stroke="#ffffff" strokeWidth="2.2" />
      <path d="M13.5 15h8M13.5 20h5" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="27.5" cy="27.5" r="6.5" fill="#ff9a6b" stroke={BRAND} strokeWidth="1.6" />
      <path d="M24.6 27.6l2 2 3.6-4" stroke="#ffffff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Check({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 26 26" fill="none">
      <circle cx="13" cy="13" r="13" fill={VERIFY} />
      <path d="M7.6 13.4l3.5 3.5 7.2-7.6" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Pin({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M12 21.5s7-6.1 7-11.5a7 7 0 10-14 0c0 5.4 7 11.5 7 11.5z" stroke={TEXT_MUTED} strokeWidth="2" strokeLinejoin="round" />
      <circle cx="12" cy="10" r="2.6" stroke={TEXT_MUTED} strokeWidth="2" />
    </svg>
  );
}

type Align = "flex-start" | "center" | "flex-end";

/** One line of text in a box of a stated height. The text has been measured to fit `width`; it never wraps. */
function Line({
  text,
  size,
  height,
  color,
  width,
  align = "flex-start",
  spacing,
}: {
  text: string;
  size: number;
  height: number;
  color: string;
  width?: number;
  align?: Align;
  spacing?: number;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: align,
        flexShrink: 0,
        height,
        ...(width === undefined ? {} : { width }),
        fontSize: size,
        lineHeight: height / size,
        whiteSpace: "nowrap",
        color,
        ...(spacing === undefined ? {} : { letterSpacing: spacing }),
      }}
    >
      {text}
    </div>
  );
}

/** Pre-wrapped lines, one box each: the block is exactly `rows.length * height` tall. */
function Lines({
  rows,
  size,
  height,
  color,
  width,
  align = "flex-start",
  spacing,
}: {
  rows: readonly string[];
  size: number;
  height: number;
  color: string;
  width: number;
  align?: Align;
  spacing?: number;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", flexShrink: 0, width, height: rows.length * height }}>
      {rows.map((row, index) => (
        <Line key={index} text={row} size={size} height={height} color={color} width={width} align={align} spacing={spacing} />
      ))}
    </div>
  );
}

function Gap({ height }: { height: number }) {
  return <div style={{ display: "flex", flexShrink: 0, height }} />;
}

function Header({ layout, demo }: { layout: Layout; demo: boolean }) {
  const size = layout.story ? 34 : 28;
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0, width: layout.inner, height: layout.header }}>
      <div style={{ display: "flex", alignItems: "center", gap: size * 0.5 }}>
        <Seal size={layout.header} />
        <div style={{ display: "flex", fontSize: size, letterSpacing: size * 0.26, color: TEXT }}>{BRAND_NAME}</div>
      </div>
      {demo ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            height: layout.header,
            padding: layout.story ? "0 24px" : "0 18px",
            borderRadius: 999,
            border: `2px solid ${DEMO}`,
            color: DEMO,
            fontSize: layout.story ? 26 : 22,
            letterSpacing: 1,
          }}
        >
          {DEMONSTRATION_LABEL}
        </div>
      ) : null}
    </div>
  );
}

function Eyebrow({ layout, height, children }: { layout: Layout; height: number; children: string }) {
  const size = layout.story ? 30 : 24;
  return (
    <div
      style={{
        display: "flex",
        alignSelf: "flex-start",
        alignItems: "center",
        flexShrink: 0,
        height,
        padding: layout.story ? "0 28px" : "0 22px",
        borderRadius: 999,
        backgroundColor: BRAND,
        color: TEXT,
        fontSize: size,
        letterSpacing: size * 0.16,
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </div>
  );
}

/** The record's real image, or its monogram on a brand gradient. */
function Tile({
  image,
  monogram,
  accent,
  size,
  round,
}: {
  image: string | null;
  monogram: string;
  accent: { from: string; to: string };
  size: number;
  round: boolean;
}) {
  const radius = round ? size / 2 : Math.round(size * 0.2);
  if (image) {
    const border = Math.max(3, Math.round(size * 0.02));
    return (
      <div
        style={{
          display: "flex",
          width: size,
          height: size,
          borderRadius: radius,
          overflow: "hidden",
          flexShrink: 0,
          backgroundColor: "#ffffff",
          border: `${border}px solid rgba(255,255,255,0.92)`,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- drawn by next/og, not the DOM */}
        <img src={image} width={size - border * 2} height={size - border * 2} style={{ objectFit: round ? "cover" : "contain" }} />
      </div>
    );
  }
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: size,
        height: size,
        borderRadius: radius,
        flexShrink: 0,
        backgroundImage: `linear-gradient(135deg, ${accent.from}, ${accent.to})`,
        border: `2px solid ${HAIRLINE}`,
        fontSize: Math.round(size * 0.42),
        letterSpacing: 2,
        color: TEXT,
      }}
    >
      {monogram}
    </div>
  );
}

function QrCard({ qr, size }: { qr: string; size: number }) {
  const pad = Math.round(size * 0.08);
  return (
    <div
      style={{
        display: "flex",
        width: size,
        height: size,
        padding: pad,
        borderRadius: Math.round(size * 0.1),
        backgroundColor: "#ffffff",
        flexShrink: 0,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- drawn by next/og, not the DOM */}
      <img src={qr} width={size - pad * 2} height={size - pad * 2} />
    </div>
  );
}

/** Printed above a whole address, which the reader may also type. */
const SCAN_HINT = "Point your phone camera at the code, or open";
/** Printed above the site host alone, when the page address is too long to print whole. */
const SCAN_HINT_HOST = "Point your phone camera at the code to open this page on";

/** QR code beside the call to action and the address in plain text. Exactly `layout.scan` tall. */
function ScanBlock({ layout, qr, url, action }: { layout: Layout; qr: string; url: string; action: string }) {
  const gap = layout.story ? 40 : 30;
  const textWidth = layout.inner - layout.scan - gap;
  const actionSize = layout.story ? 42 : 32;
  const hintSize = layout.story ? 28 : 22;
  const urlSize = layout.story ? 26 : 21;
  // Never a cut address: whole, or the host alone under a hint that does not ask anyone to type it.
  const address = posterAddressLines(url, urlSize, textWidth);
  const hint = wrapPosterText(address.whole ? SCAN_HINT : SCAN_HINT_HOST, hintSize, textWidth).slice(0, 2);
  return (
    <div style={{ display: "flex", alignItems: "center", gap, flexShrink: 0, width: layout.inner, height: layout.scan }}>
      <QrCard qr={qr} size={layout.scan} />
      <div style={{ display: "flex", flexDirection: "column", width: textWidth }}>
        <Line text={truncateToWidth(action, actionSize, textWidth)} size={actionSize} height={posterLineHeight(actionSize, 1.15)} color={TEXT} width={textWidth} />
        <Gap height={layout.story ? 14 : 10} />
        <Lines rows={hint} size={hintSize} height={posterLineHeight(hintSize, 1.22)} color={TEXT_MUTED} width={textWidth} />
        <Gap height={layout.story ? 12 : 8} />
        <Lines rows={address.lines} size={urlSize} height={posterLineHeight(urlSize, 1.22)} color={BRAND_TINT} width={textWidth} />
      </div>
    </div>
  );
}

/**
 * The page: wordmark row, a content area of fixed height with the content
 * centred in it (anything taller is clipped, though the measured layouts never
 * are), then the QR block at its fixed place inside the safe area.
 */
function Frame({ layout, demo, cover, scan, children }: { layout: Layout; demo: boolean; cover?: string | null; scan: ReactNode; children: ReactNode }) {
  const coverHeight = layout.story ? 760 : 400;
  const frame: CSSProperties = {
    width: "100%",
    height: "100%",
    display: "flex",
    position: "relative",
    backgroundColor: INK,
    // The brand glow, unless a real cover photograph takes its place.
    ...(cover
      ? {}
      : { backgroundImage: `radial-gradient(circle at 92% 4%, rgba(36,55,212,0.7) 0%, rgba(36,55,212,0.2) 34%, rgba(11,18,36,0) 60%)` }),
    color: TEXT,
  };
  return (
    <div style={frame}>
      {cover ? (
        <div style={{ display: "flex", position: "absolute", top: 0, left: 0, width: layout.width, height: coverHeight }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- drawn by next/og, not the DOM */}
          <img src={cover} width={layout.width} height={coverHeight} style={{ objectFit: "cover" }} />
          {/* Ink scrim: keeps white type at AA contrast over any photograph. */}
          <div
            style={{
              display: "flex",
              position: "absolute",
              top: 0,
              left: 0,
              width: layout.width,
              height: coverHeight,
              backgroundImage: `linear-gradient(180deg, rgba(11,18,36,0.62) 0%, rgba(11,18,36,0.8) 50%, ${INK} 100%)`,
            }}
          />
        </div>
      ) : null}
      {/* Brand rule down the left edge. */}
      <div style={{ display: "flex", position: "absolute", top: 0, left: 0, width: layout.story ? 14 : 12, height: layout.height, backgroundColor: BRAND }} />
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: layout.width,
          height: layout.height,
          paddingTop: layout.padTop,
          paddingBottom: layout.padBottom,
          paddingLeft: layout.padX,
          paddingRight: layout.padX,
        }}
      >
        <Header layout={layout} demo={demo} />
        <Gap height={layout.headerGap} />
        {/* Centred: a short poster shares its spare height above and below instead of leaving one dead band over the code. */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            flexShrink: 0,
            width: layout.inner,
            height: layout.content,
            overflow: "hidden",
          }}
        >
          {children}
        </div>
        <Gap height={layout.scanGap} />
        {scan}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- listing */

function ListingView({ poster, layout, image, qr, url }: { poster: ListingPoster; layout: Layout; image: string | null; qr: string; url: string }) {
  const m = listingMetrics(layout);
  const valueWidth = layout.inner - m.factLabelWidth;
  // Pay is the fact people act on: it may take two lines and shrinks before it is ever cut.
  const facts = poster.facts.map((item) => ({
    label: item.label,
    value: fitPosterText(item.value, { maxWidth: valueWidth, maxLines: item.label === "Pay" ? 2 : 1, sizes: m.factValueSizes }),
  }));
  const title = fitPosterText(poster.title, {
    maxWidth: layout.inner,
    maxLines: m.titleMaxLines,
    sizes: m.titleSizes,
    maxHeight: layout.content - listingFixedHeight(layout, facts.map((item) => item.value.lines)),
    lineHeight: HEADING_LINE_HEIGHT,
  });
  const orgWidth = layout.inner - m.tile - m.tileGap;
  const org = fitPosterText(poster.organisationName, { maxWidth: orgWidth, maxLines: m.orgMaxLines, sizes: m.orgSizes });
  const action = poster.kind === "job" ? "Scan to view and apply" : "Scan to view this gig";
  return (
    <Frame layout={layout} demo={poster.demo} scan={<ScanBlock layout={layout} qr={qr} url={url} action={action} />}>
      <Eyebrow layout={layout} height={m.eyebrowHeight}>
        {"WE'RE HIRING"}
      </Eyebrow>
      <Gap height={m.titleGap} />
      <Lines rows={title.rows} size={title.fontSize} height={posterLineHeight(title.fontSize, HEADING_LINE_HEIGHT)} color={TEXT} width={layout.inner} spacing={-1} />
      <Gap height={m.orgGap} />
      <div style={{ display: "flex", alignItems: "center", gap: m.tileGap, flexShrink: 0, width: layout.inner, height: m.orgHeight }}>
        <Tile image={image} monogram={poster.monogram} accent={poster.accent} size={m.tile} round={false} />
        <div style={{ display: "flex", flexDirection: "column", width: orgWidth }}>
          <Line
            text={poster.kind === "job" ? "JOB OPENING AT" : "GIG WORK WITH"}
            size={m.orgLabelSize}
            height={m.orgLabelHeight}
            color={TEXT_MUTED}
            width={orgWidth}
            spacing={3}
          />
          <Gap height={4} />
          <Lines rows={org.rows} size={org.fontSize} height={posterLineHeight(org.fontSize, m.orgLineHeight)} color={TEXT_SOFT} width={orgWidth} />
        </div>
      </div>
      {facts.length > 0 ? <Gap height={m.factsGap} /> : null}
      {facts.length > 0 ? (
        <div style={{ display: "flex", flexDirection: "column", flexShrink: 0, width: layout.inner, borderTop: `${m.factBorder}px solid ${HAIRLINE}` }}>
          {facts.map((item) => (
            <div
              key={item.label}
              style={{
                display: "flex",
                alignItems: "center",
                flexShrink: 0,
                width: layout.inner,
                height: factRowHeight(layout, item.value.lines),
                borderBottom: `${m.factBorder}px solid ${HAIRLINE}`,
              }}
            >
              <div
                style={{
                  display: "flex",
                  width: m.factLabelWidth,
                  flexShrink: 0,
                  fontSize: m.factLabelSize,
                  letterSpacing: m.factLabelSize * 0.12,
                  color: TEXT_MUTED,
                  whiteSpace: "nowrap",
                }}
              >
                {item.label.toUpperCase()}
              </div>
              <Lines rows={item.value.rows} size={item.value.fontSize} height={m.factLine} color={TEXT} width={valueWidth} />
            </div>
          ))}
        </div>
      ) : null}
    </Frame>
  );
}

/* ----------------------------------------------------------------- company */

function CompanyView({
  poster,
  layout,
  logo,
  cover,
  qr,
  url,
}: {
  poster: CompanyPoster;
  layout: Layout;
  logo: string | null;
  cover: string | null;
  qr: string;
  url: string;
}) {
  const m = companyMetrics(layout);
  const hasCity = Boolean(poster.city);
  // The name may grow only as far as still leaves room for a role row and the "more" line.
  const reserved = companyContentHeight(layout, {
    nameHeight: 0,
    hasCity,
    shown: Math.min(1, poster.roles.length),
    hasMore: poster.more > 0 || poster.roles.length > 1,
  });
  const name = fitPosterText(poster.name, {
    maxWidth: m.nameWidth,
    maxLines: m.nameMaxLines,
    sizes: m.nameSizes,
    maxHeight: layout.content - reserved,
    lineHeight: HEADING_LINE_HEIGHT,
  });
  const nameLine = posterLineHeight(name.fontSize, HEADING_LINE_HEIGHT);
  const plan = planCompanyRoles(layout, { nameHeight: name.lines * nameLine, hasCity, roles: poster.roles.length, more: poster.more });
  const roles = poster.roles.slice(0, plan.shown);
  const moreText =
    plan.more <= 0
      ? null
      : roles.length > 0
        ? `+ ${plan.more} more open ${plan.more === 1 ? "role" : "roles"} on the company page`
        : `${plan.more} open ${plan.more === 1 ? "role" : "roles"} listed on the company page`;
  const cityWidth = m.nameWidth - m.citySize - 10;
  const text = (
    <div style={{ display: "flex", flexDirection: "column", flexShrink: 0, width: m.nameWidth }}>
      <Line text="NOW HIRING AT" size={m.eyebrowSize} height={m.eyebrowHeight} color={BRAND_TINT} width={m.nameWidth} spacing={layout.story ? 6 : 4} />
      <Gap height={m.nameGap} />
      <Lines rows={name.rows} size={name.fontSize} height={nameLine} color={TEXT} width={m.nameWidth} spacing={-1} />
      {poster.city ? <Gap height={m.cityGap} /> : null}
      {poster.city ? (
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0, height: m.cityHeight }}>
          <Pin size={m.citySize} />
          <Line text={truncateToWidth(poster.city, m.citySize, cityWidth)} size={m.citySize} height={m.cityHeight} color={TEXT_MUTED} />
        </div>
      ) : null}
    </div>
  );
  const tile = <Tile image={logo} monogram={poster.monogram} accent={poster.accent} size={m.tile} round={false} />;
  return (
    <Frame layout={layout} demo={poster.demo} cover={cover} scan={<ScanBlock layout={layout} qr={qr} url={url} action="Scan to see open roles" />}>
      {layout.story ? (
        <div style={{ display: "flex", flexDirection: "column", flexShrink: 0 }}>
          {tile}
          <Gap height={m.tileGap} />
          {text}
        </div>
      ) : (
        <div style={{ display: "flex", alignItems: "center", gap: m.tileGap, flexShrink: 0 }}>
          {tile}
          {text}
        </div>
      )}
      <Gap height={m.rolesGap} />
      {roles.length > 0 ? (
        <div style={{ display: "flex", flexDirection: "column", flexShrink: 0, width: layout.inner, borderTop: `${m.rolesBorder}px solid ${HAIRLINE}` }}>
          {roles.map((role) => {
            const row = companyRoleRow(layout, role);
            return (
              <div
                key={`${role.kind}-${role.id}`}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexShrink: 0,
                  width: layout.inner,
                  height: m.roleRow,
                  borderBottom: `${m.rolesBorder}px solid ${HAIRLINE}`,
                }}
              >
                {/* One line, always: measured to fit, and clipped with an ellipsis should the measure ever be short. */}
                <div
                  style={{
                    display: "block",
                    flexShrink: 0,
                    width: row.titleWidth,
                    fontSize: m.roleSize,
                    lineHeight: 1.25,
                    color: TEXT,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {row.title}
                </div>
                {row.place ? (
                  <Line
                    text={row.place}
                    size={m.placeSize}
                    height={m.roleRow - m.rolesBorder}
                    color={TEXT_MUTED}
                    width={row.placeWidth}
                    align="flex-end"
                  />
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
      {moreText ? <Gap height={m.moreGap} /> : null}
      {moreText ? <Line text={truncateToWidth(moreText, m.moreSize, layout.inner)} size={m.moreSize} height={m.moreHeight} color={TEXT_SOFT} width={layout.inner} /> : null}
    </Frame>
  );
}

/* ------------------------------------------------------------------ person */

function Chips({ layout, chips, centred }: { layout: Layout; chips: string[]; centred: boolean }) {
  const m = personMetrics(layout);
  const widths = chips.map((chip) => chipWidth(layout, posterTextWidth(chip, m.chipSize)));
  const rows = packRows(widths, layout.inner, m.chipGap);
  return (
    <div style={{ display: "flex", flexDirection: "column", flexShrink: 0, gap: m.chipGap, width: layout.inner }}>
      {rows.map((row, rowIndex) => (
        <div key={rowIndex} style={{ display: "flex", justifyContent: centred ? "center" : "flex-start", gap: m.chipGap, flexShrink: 0, width: layout.inner, height: m.chipHeight }}>
          {row.map((index) => (
            <div
              key={chips[index]}
              style={{
                display: "flex",
                alignItems: "center",
                gap: m.chipIconGap,
                flexShrink: 0,
                width: Math.min(widths[index]!, layout.inner),
                height: m.chipHeight,
                paddingLeft: m.chipPadLeft,
                paddingRight: m.chipPadRight,
                borderRadius: 999,
                backgroundColor: "rgba(255,255,255,0.08)",
                border: `${m.chipBorder}px solid ${HAIRLINE}`,
                fontSize: m.chipSize,
                color: TEXT,
                whiteSpace: "nowrap",
              }}
            >
              <Check size={m.chipIcon} />
              <div style={{ display: "flex" }}>{chips[index]}</div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function PersonView({ poster, layout, image, qr, url }: { poster: PersonPoster; layout: Layout; image: string | null; qr: string; url: string }) {
  const m = personMetrics(layout);
  const align: Align = layout.story ? "center" : "flex-start";
  const role = fitPosterText(poster.role, { maxWidth: m.textWidth, maxLines: m.roleMaxLines, sizes: [m.roleSize] });
  const roleLine = posterLineHeight(m.roleSize, m.roleLineHeight);
  const chipRows =
    poster.chips.length > 0
      ? packRows(poster.chips.map((chip) => chipWidth(layout, posterTextWidth(chip, m.chipSize))), layout.inner, m.chipGap).length
      : 0;
  const chipsHeight = chipRows > 0 ? m.chipsGap + chipRows * m.chipHeight + (chipRows - 1) * m.chipGap : 0;
  const textFixed =
    m.labelHeight + m.nameGap + (role.lines > 0 ? m.roleGap + role.lines * roleLine : 0) + (poster.city ? m.cityGap + m.cityHeight : 0);
  const name = fitPosterText(poster.name, {
    maxWidth: m.textWidth,
    maxLines: m.nameMaxLines,
    sizes: m.nameSizes,
    maxHeight: layout.content - chipsHeight - textFixed - (layout.story ? m.avatar + m.avatarGap : 0),
    lineHeight: HEADING_LINE_HEIGHT,
  });
  const cityWidth = m.textWidth - m.citySize - 10;
  const identity = (
    <div style={{ display: "flex", flexDirection: "column", alignItems: align, flexShrink: 0, width: m.textWidth }}>
      <Line text="PROFESSIONAL PASSPORT" size={m.labelSize} height={m.labelHeight} color={BRAND_TINT} width={m.textWidth} align={align} spacing={layout.story ? 6 : 4} />
      <Gap height={m.nameGap} />
      <Lines rows={name.rows} size={name.fontSize} height={posterLineHeight(name.fontSize, HEADING_LINE_HEIGHT)} color={TEXT} width={m.textWidth} align={align} spacing={-1} />
      {role.lines > 0 ? <Gap height={m.roleGap} /> : null}
      {role.lines > 0 ? <Lines rows={role.rows} size={m.roleSize} height={roleLine} color={TEXT_SOFT} width={m.textWidth} align={align} /> : null}
      {poster.city ? <Gap height={m.cityGap} /> : null}
      {poster.city ? (
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0, height: m.cityHeight }}>
          <Pin size={m.citySize} />
          <Line text={truncateToWidth(poster.city, m.citySize, cityWidth)} size={m.citySize} height={m.cityHeight} color={TEXT_MUTED} />
        </div>
      ) : null}
    </div>
  );
  const avatar = <Tile image={image} monogram={poster.monogram} accent={poster.accent} size={m.avatar} round />;
  return (
    <Frame layout={layout} demo={poster.demo} scan={<ScanBlock layout={layout} qr={qr} url={url} action="Scan to view the full profile" />}>
      {layout.story ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flexShrink: 0, width: layout.inner }}>
          {avatar}
          <Gap height={m.avatarGap} />
          {identity}
        </div>
      ) : (
        <div style={{ display: "flex", alignItems: "center", gap: m.avatarGap, flexShrink: 0, width: layout.inner }}>
          {avatar}
          {identity}
        </div>
      )}
      {chipRows > 0 ? <Gap height={m.chipsGap} /> : null}
      {chipRows > 0 ? <Chips layout={layout} chips={poster.chips} centred={layout.story} /> : null}
    </Frame>
  );
}

/* ------------------------------------------------------------------ render */

async function qrDataUrl(url: string): Promise<string> {
  return QRCode.toDataURL(url, {
    type: "image/png",
    errorCorrectionLevel: "M",
    margin: 0,
    width: 600,
    color: { dark: INK, light: "#ffffff" },
  });
}

type Images = { primary: string | null; cover: string | null };

async function loadImages(poster: PosterModel): Promise<Images> {
  // The seed photo host is fetched for demonstration records only.
  const options = { demo: poster.demo };
  if (poster.type === "listing") return { primary: await loadPosterImage(poster.logoPath, options), cover: null };
  if (poster.type === "person") return { primary: await loadPosterImage(poster.avatarPath, options), cover: null };
  const [primary, cover] = await Promise.all([loadPosterImage(poster.logoPath, options), loadPosterImage(poster.coverPath, options)]);
  return { primary, cover };
}

function view(poster: PosterModel, layout: Layout, images: Images, qr: string, url: string): ReactElement {
  if (poster.type === "listing") return <ListingView poster={poster} layout={layout} image={images.primary} qr={qr} url={url} />;
  if (poster.type === "company") {
    return <CompanyView poster={poster} layout={layout} logo={images.primary} cover={images.cover} qr={qr} url={url} />;
  }
  return <PersonView poster={poster} layout={layout} image={images.primary} qr={qr} url={url} />;
}

async function draw(element: ReactElement, layout: Layout): Promise<ArrayBuffer> {
  // Read to the end here so a drawing failure is caught instead of streamed as a broken 200.
  return new ImageResponse(element, { width: layout.width, height: layout.height }).arrayBuffer();
}

/**
 * The poster as PNG bytes. The QR code and the printed address always point at
 * the canonical public page on the configured site origin, never at the host
 * of the incoming request. If the record's image cannot be drawn, the poster
 * is drawn again with the monogram rather than failing.
 */
export async function renderPosterPng(poster: PosterModel, format: PosterFormat): Promise<ArrayBuffer> {
  const layout = layoutFor(format);
  const url = posterAbsoluteUrl(siteOrigin(), poster.path);
  const [qr, images] = await Promise.all([qrDataUrl(url), loadImages(poster)]);
  try {
    return await draw(view(poster, layout, images, qr, url), layout);
  } catch (error) {
    if (!images.primary && !images.cover) throw error;
    return draw(view(poster, layout, { primary: null, cover: null }, qr, url), layout);
  }
}
