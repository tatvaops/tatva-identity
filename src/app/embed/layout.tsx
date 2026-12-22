import type { Metadata } from "next";
import type { ReactNode } from "react";
import { NOINDEX_ROBOTS } from "@/lib/domain/seo";

/**
 * Embeddable cards, shown inside an <iframe> on other people's sites.
 *
 * Deliberately outside the (network) app shell: no navigation, no session UI.
 * next.config.ts lets only /embed/* be framed by other origins. Never indexed:
 * the canonical page is the public passport the card links to.
 */
export const metadata: Metadata = {
  title: "IDENTITI card",
  robots: NOINDEX_ROBOTS,
};

/**
 * Verification chips are 24px tall with a 6px gap. The list may only be as tall
 * as a whole number of rows that fit the space left in the card, so a short or
 * narrow iframe drops a row cleanly instead of showing half a chip. Browsers
 * without CSS round() fall back to plain clipping.
 */
const EMBED_CHIP_CSS =
  ".embed-chips-box{container-type:size}" +
  ".embed-chips{max-height:100%;overflow:hidden}" +
  "@supports (max-height:round(down,1cqh,1px)){.embed-chips{max-height:calc(round(down,100cqh + 6px,30px) - 6px)}}";

export default function EmbedLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {/* The host page shows through the rounded corners of the card. */}
      <style>{`html,body{background:transparent!important;min-height:0!important;margin:0}${EMBED_CHIP_CSS}`}</style>
      {children}
    </>
  );
}
