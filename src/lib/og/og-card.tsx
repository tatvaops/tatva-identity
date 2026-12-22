import { ImageResponse } from "next/og";
import type { CSSProperties, ReactElement } from "react";
import { SITE_SHORT_NAME } from "@/lib/seo/site";
import { OG_REVALIDATE_SECONDS } from "@/lib/og/og-data";
import { compactPng, loadOgImage } from "@/lib/og/og-media";
import { DEMONSTRATION_LABEL, type OgCard, type OgEntityCard } from "@/lib/og/og-model";
import { titleScale, truncateText } from "@/lib/og/og-text";

/**
 * The link-preview card: 1200 x 630, drawn with the font bundled with next/og
 * (no font is fetched). Ink ground, brand-blue glow, the record's real image
 * or a monogram, and evidence chips only for flags the model carries.
 */

export const OG_SIZE = { width: 1200, height: 630 } as const;
export const OG_CONTENT_TYPE = "image/png";
export const OG_ALT = `${SITE_SHORT_NAME} link preview`;

const INK = "#0b1224";
const BRAND = "#2437d4";
const TEXT = "#ffffff";
const TEXT_SOFT = "#c9d0ee";
const TEXT_MUTED = "#8e99c7";
const HAIRLINE = "rgba(255,255,255,0.16)";
const VERIFY = "#3ecf9a";
const DEMO = "#f2c283";
const COVER_WIDTH = 420;
const STRAPLINE = "Professional identity for construction, interiors and manufacturing";

const frame: CSSProperties = {
  width: "100%",
  height: "100%",
  display: "flex",
  position: "relative",
  backgroundColor: INK,
  backgroundImage: `radial-gradient(circle at 88% -10%, rgba(36,55,212,0.62) 0%, rgba(36,55,212,0.18) 38%, rgba(11,18,36,0) 62%)`,
  color: TEXT,
};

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

function Wordmark({ size = 28 }: { size?: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: size * 0.5 }}>
      <Seal size={Math.round(size * 1.5)} />
      <div style={{ display: "flex", fontSize: size, letterSpacing: size * 0.24, color: TEXT }}>{SITE_SHORT_NAME}</div>
    </div>
  );
}

function Check() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" fill="none">
      <circle cx="13" cy="13" r="13" fill={VERIFY} />
      <path d="M7.6 13.4l3.5 3.5 7.2-7.6" stroke={INK} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Pin() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
      <path d="M12 21.5s7-6.1 7-11.5a7 7 0 10-14 0c0 5.4 7 11.5 7 11.5z" stroke={TEXT_MUTED} strokeWidth="2" strokeLinejoin="round" />
      <circle cx="12" cy="10" r="2.6" stroke={TEXT_MUTED} strokeWidth="2" />
    </svg>
  );
}

function Tile({ card, image }: { card: OgEntityCard; image: string | null }) {
  const round = card.media.shape === "circle";
  const size = 208;
  const radius = round ? size / 2 : 40;
  if (image) {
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
          border: "4px solid rgba(255,255,255,0.9)",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- drawn by next/og, not the DOM */}
        <img src={image} width={size - 8} height={size - 8} style={{ objectFit: round ? "cover" : "contain" }} />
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
        backgroundImage: `linear-gradient(135deg, ${card.accent.from}, ${card.accent.to})`,
        border: `2px solid ${HAIRLINE}`,
        fontSize: 88,
        letterSpacing: 2,
        color: TEXT,
      }}
    >
      {card.monogram}
    </div>
  );
}

function Cover({ image }: { image: string }) {
  return (
    <div style={{ display: "flex", position: "relative", width: COVER_WIDTH, height: "100%", flexShrink: 0 }}>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- drawn by next/og, not the DOM */}
      <img src={image} width={COVER_WIDTH} height={OG_SIZE.height} style={{ objectFit: "cover" }} />
      <div
        style={{
          display: "flex",
          position: "absolute",
          top: 0,
          left: 0,
          width: 140,
          height: "100%",
          backgroundImage: `linear-gradient(90deg, ${INK} 0%, rgba(11,18,36,0) 100%)`,
        }}
      />
    </div>
  );
}

function EntityCard({ card, image }: { card: OgEntityCard; image: string | null }) {
  const cover = card.media.shape === "cover" && image ? image : null;
  const showTile = !cover;
  const narrow = Boolean(cover);
  const scale = titleScale(card.title, !narrow);
  const title = truncateText(card.title, scale.maxChars);
  const subtitle = truncateText(card.subtitle, narrow ? 70 : 84);
  const detail = truncateText(card.detail, narrow ? 44 : 56);
  return (
    <div style={frame}>
      <div style={{ display: "flex", width: 10, height: "100%", backgroundColor: BRAND, flexShrink: 0 }} />
      <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "52px 60px 48px 56px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Wordmark />
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            {card.demo ? (
              <div
                style={{
                  display: "flex",
                  padding: "7px 16px",
                  borderRadius: 999,
                  border: `2px solid ${DEMO}`,
                  color: DEMO,
                  fontSize: 19,
                  letterSpacing: 1.5,
                }}
              >
                {DEMONSTRATION_LABEL}
              </div>
            ) : null}
            <div style={{ display: "flex", fontSize: 21, letterSpacing: 3.5, color: TEXT_MUTED }}>{card.eyebrow.toUpperCase()}</div>
          </div>
        </div>

        <div style={{ display: "flex", flex: 1, alignItems: "center", gap: 46 }}>
          {showTile ? <Tile card={card} image={image} /> : null}
          <div style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", fontSize: scale.fontSize, lineHeight: 1.1, letterSpacing: -1.2, color: TEXT }}>{title}</div>
            {subtitle ? (
              <div style={{ display: "flex", marginTop: 18, fontSize: 31, lineHeight: 1.3, color: TEXT_SOFT }}>{subtitle}</div>
            ) : null}
            {detail ? (
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 18, fontSize: 25, color: TEXT_MUTED }}>
                <Pin />
                <div style={{ display: "flex" }}>{detail}</div>
              </div>
            ) : null}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 14, minHeight: 50 }}>
          {card.chips.length > 0 ? (
            card.chips.map((chip) => (
              <div
                key={chip}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "10px 20px 10px 12px",
                  borderRadius: 999,
                  backgroundColor: "rgba(255,255,255,0.08)",
                  border: `1px solid ${HAIRLINE}`,
                  fontSize: 23,
                  color: TEXT,
                }}
              >
                <Check />
                <div style={{ display: "flex" }}>{chip}</div>
              </div>
            ))
          ) : (
            <div style={{ display: "flex", fontSize: 21, color: TEXT_MUTED }}>{STRAPLINE}</div>
          )}
        </div>
      </div>
      {cover ? <Cover image={cover} /> : null}
    </div>
  );
}

function GenericCard() {
  return (
    <div style={frame}>
      <div style={{ display: "flex", width: 10, height: "100%", backgroundColor: BRAND, flexShrink: 0 }} />
      <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center", padding: "0 96px" }}>
        <Wordmark size={64} />
        <div style={{ display: "flex", marginTop: 40, maxWidth: 820, fontSize: 36, lineHeight: 1.3, color: TEXT_SOFT }}>{STRAPLINE}</div>
      </div>
    </div>
  );
}

/** The card as a React tree. Exported so it can be rendered outside a route. */
export function ogCardElement(card: OgCard, image: string | null): ReactElement {
  return card.kind === "entity" ? <EntityCard card={card} image={image} /> : <GenericCard />;
}

/**
 * Short shared-cache lifetime instead of next/og's one-year immutable default:
 * a record that is later hidden, renamed or re-verified must not keep its old
 * card on the CDN. No stale-while-revalidate, which would serve the old card
 * once more after it expired.
 */
const CACHE_CONTROL = `public, max-age=0, s-maxage=${OG_REVALIDATE_SECONDS}, must-revalidate`;

function respond(element: ReactElement): ImageResponse {
  return new ImageResponse(element, { ...OG_SIZE, headers: { "cache-control": CACHE_CONTROL } });
}

/** Render a card model to a PNG response, falling back to the generic card rather than erroring. */
export async function renderOgCard(cardPromise: Promise<OgCard> | OgCard): Promise<ImageResponse> {
  try {
    const card = await cardPromise;
    // The seed photo host is fetched for demonstration records only.
    const image = card.kind === "entity" ? await loadOgImage(card.media.path, { demo: card.demo }) : null;
    const response = respond(ogCardElement(card, image));
    // Drawing is lazy: reading the body here surfaces an image the renderer
    // cannot decode, so the monogram card is sent instead of a broken response.
    if (!image) return response;
    try {
      const png = await compactPng(await response.arrayBuffer());
      return new Response(png as BodyInit, { headers: response.headers }) as ImageResponse;
    } catch {
      return respond(ogCardElement(card, null));
    }
  } catch {
    return respond(ogCardElement({ kind: "generic" }, null));
  }
}
