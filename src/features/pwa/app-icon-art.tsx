import type { ReactElement } from "react";
import type { AppIcon, ShortcutGlyph } from "@/features/pwa/app-icons";

/**
 * The IDENTITI mark for next/og (Satori): the same geometry and colours as
 * BrandMark in src/components/brand/identiti-mark.tsx, on a 40-unit grid.
 * Nothing is fetched: every shape is drawn here.
 *
 * Satori only accepts intrinsic elements (and fragments) inside <svg>, so the
 * pieces below are plain functions called inline, never components.
 */

/** Middle of the mark's own bounding box (card and seal), for centring it on a full-bleed plate. */
const MARK_CENTRE = { x: 22.8, y: 21.8 };
/** Share of the plate the mark takes on full-bleed icons: well inside the maskable safe circle (radius 40%). */
const FULL_BLEED_SCALE = 0.72;
/** Share of the plate a shortcut glyph takes. */
const SHORTCUT_SCALE = 0.52;

const WHITE_LINE = { stroke: "#ffffff", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", fill: "none" } as const;

function plateGradient(full: boolean): ReactElement {
  return (
    <linearGradient
      id="plate"
      x1={full ? "0" : "6"}
      y1={full ? "0" : "2"}
      x2={full ? "40" : "36"}
      y2={full ? "40" : "38"}
      gradientUnits="userSpaceOnUse"
    >
      <stop stopColor="#3b52f0" />
      <stop offset="0.55" stopColor="#1f35d8" />
      <stop offset="1" stopColor="#1526b0" />
    </linearGradient>
  );
}

function sealGradient(): ReactElement {
  return (
    <linearGradient id="seal" x1="24" y1="22" x2="36" y2="36" gradientUnits="userSpaceOnUse">
      <stop stopColor="#ff9a6b" />
      <stop offset="1" stopColor="#c24400" />
    </linearGradient>
  );
}

/** Passport card, photo well, text rules and the verification seal. */
function markGlyph(): ReactElement {
  return (
    <>
      <rect x="9.25" y="8" width="16.5" height="22.5" rx="2.75" stroke="#ffffff" strokeWidth="1.65" fill="none" />
      <rect x="11.75" y="10.75" width="6.5" height="7.25" rx="1.4" fill="#ffffff" opacity="0.96" />
      <path
        d="M20.25 12.1h3.9M20.25 14.85h3.2M11.75 21.1h11.5M11.75 24.1h9.2M11.75 27.1h7"
        stroke="#ffffff"
        strokeWidth="1.35"
        strokeLinecap="round"
        opacity="0.88"
        fill="none"
      />
      <circle cx="29.25" cy="28.5" r="7.1" fill="url(#seal)" />
      <circle cx="29.25" cy="28.5" r="7.1" stroke="rgba(255,255,255,0.35)" strokeWidth="0.75" fill="none" />
      <path
        d="M26.15 28.55l1.85 1.85 4.35-4.45"
        stroke="#ffffff"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </>
  );
}

/** Lucide line glyphs (24-unit grid): IdCard, Briefcase and QrCode, as used in the app. */
function shortcutLines(glyph: ShortcutGlyph): ReactElement {
  if (glyph === "jobs") {
    return (
      <>
        <path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" {...WHITE_LINE} />
        <rect width="20" height="14" x="2" y="6" rx="2" {...WHITE_LINE} />
      </>
    );
  }
  if (glyph === "card") {
    return (
      <>
        <rect width="5" height="5" x="3" y="3" rx="1" {...WHITE_LINE} />
        <rect width="5" height="5" x="16" y="3" rx="1" {...WHITE_LINE} />
        <rect width="5" height="5" x="3" y="16" rx="1" {...WHITE_LINE} />
        <path
          d="M21 16h-3a2 2 0 0 0-2 2v3M21 21v.01M12 7v3a2 2 0 0 1-2 2H7M3 12h.01M12 3h.01M12 16v.01M16 12h1M21 12v.01M12 21v-1"
          {...WHITE_LINE}
        />
      </>
    );
  }
  return (
    <>
      <path d="M16 10h2M16 14h2M6.17 15a3 3 0 0 1 5.66 0" {...WHITE_LINE} />
      <circle cx="9" cy="11" r="2" {...WHITE_LINE} />
      <rect x="2" y="5" width="20" height="14" rx="2" {...WHITE_LINE} />
    </>
  );
}

function artSvg(icon: AppIcon): ReactElement {
  const size = icon.size;
  if (icon.art === "shortcut") {
    const scale = (40 * SHORTCUT_SCALE) / 24;
    const offset = (40 - 24 * scale) / 2;
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg">
        <defs>{plateGradient(true)}</defs>
        <rect width="40" height="40" fill="url(#plate)" />
        <g transform={`translate(${offset.toFixed(3)} ${offset.toFixed(3)}) scale(${scale.toFixed(4)})`}>
          {shortcutLines(icon.glyph ?? "passport")}
        </g>
      </svg>
    );
  }
  if (icon.art === "full-bleed") {
    const tx = 20 - FULL_BLEED_SCALE * MARK_CENTRE.x;
    const ty = 20 - FULL_BLEED_SCALE * MARK_CENTRE.y;
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg">
        <defs>
          {plateGradient(true)}
          {sealGradient()}
        </defs>
        <rect width="40" height="40" fill="url(#plate)" />
        <g transform={`translate(${tx.toFixed(3)} ${ty.toFixed(3)}) scale(${FULL_BLEED_SCALE})`}>{markGlyph()}</g>
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg">
      <defs>
        {plateGradient(false)}
        {sealGradient()}
      </defs>
      <rect width="40" height="40" rx="9" fill="url(#plate)" />
      {markGlyph()}
    </svg>
  );
}

/** Root element for ImageResponse: the icon fills the canvas. */
export function AppIconArt({ icon }: { icon: AppIcon }): ReactElement {
  return <div style={{ display: "flex", width: "100%", height: "100%" }}>{artSvg(icon)}</div>;
}
