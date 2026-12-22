import { absoluteUrl } from "@/lib/seo/site";
import { cn } from "@/lib/utils";
import type { EmbedCardTheme } from "./embed-theme";

/** The passport-card mark without the seal, so the mark itself claims nothing. */
export function EmbedMark() {
  return (
    <svg viewBox="0 0 40 40" className="size-5 shrink-0" fill="none" aria-hidden>
      <rect width="40" height="40" rx="9" fill="#1f35d8" />
      <rect x="11.75" y="8.75" width="16.5" height="22.5" rx="2.75" stroke="#fff" strokeWidth="1.65" />
      <rect x="14.25" y="11.5" width="6.5" height="7.25" rx="1.4" fill="#fff" />
      <path
        d="M22.75 12.85h3M22.75 15.6h2.4M14.25 21.85h11.5M14.25 24.85h9.2M14.25 27.85h7"
        stroke="#fff"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * "neutral" is for when the requested theme is not known: a translucent
 * mid-tone card that sits quietly on a light or a dark host page instead of a
 * bright white box.
 */
export type EmbedNoticeTheme = EmbedCardTheme | "neutral";

const NOTICE: Record<EmbedNoticeTheme, { card: string; title: string; soft: string }> = {
  light: { card: "border-[#d9dce6] bg-white", title: "text-[#0b1224]", soft: "text-[#4b5563]" },
  dark: { card: "border-[#2a3354] bg-[#0b1224]", title: "text-white", soft: "text-[#aab2c8]" },
  neutral: { card: "border-[#7f8698]/40 bg-[#7f8698]/10", title: "text-[#6b7488]", soft: "text-[#6b7488]" },
};

/** Shown when the record is missing, hidden, or the read failed. Says nothing about the record. */
export function EmbedNotice({
  title,
  detail,
  theme = "light",
}: Readonly<{ title: string; detail: string; theme?: EmbedNoticeTheme }>) {
  const t = NOTICE[theme];
  return (
    <main className="h-dvh min-h-[120px] p-px font-sans">
      <div className={cn("flex h-full flex-col justify-between rounded-2xl border px-4 pt-4 pb-3", t.card)}>
        <div>
          <p className={cn("font-display text-base font-semibold", t.title)}>{title}</p>
          <p className={cn("mt-1 text-[13px] leading-5", t.soft)}>{detail}</p>
        </div>
        <a
          href={absoluteUrl("/")}
          target="_blank"
          rel="noopener"
          className={cn("inline-flex items-center gap-1.5 self-start text-[10px] font-bold tracking-[0.16em]", t.soft)}
        >
          <EmbedMark />
          IDENTITI
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </div>
    </main>
  );
}
