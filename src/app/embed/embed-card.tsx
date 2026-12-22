import { SafeMediaImg } from "@/components/identity/media-photo";
import { DEMO_DESCRIPTION, DEMO_LABEL } from "@/lib/domain/demo";
import { BADGE_UNVERIFIED_LINE, badgeAccessibleLabel, monogram, type EmbedSubject } from "@/lib/embed/subject";
import { publicMediaUrl } from "@/lib/media/public-url";
import { absoluteUrl } from "@/lib/seo/site";
import { cn } from "@/lib/utils";
import { EmbedMark } from "./embed-notice";
import { parseEmbedTheme, type EmbedCardTheme } from "./embed-theme";

export { EmbedNotice } from "./embed-notice";
export { parseEmbedTheme, type EmbedCardTheme };

const THEME: Record<
  EmbedCardTheme,
  { card: string; name: string; soft: string; rule: string; chip: string; neutral: string; demo: string; link: string; mono: string }
> = {
  light: {
    card: "border-[#d9dce6] bg-white",
    name: "text-[#0b1224]",
    soft: "text-[#4b5563]",
    rule: "border-[#e8eaf1]",
    chip: "bg-[#e8f5ef] text-[#0f7a56]",
    neutral: "bg-[#f1f2f7] text-[#4b5563]",
    demo: "bg-[#fff1ec] text-[#9a3412]",
    link: "text-[#1f35d8] hover:text-[#1829b4]",
    mono: "bg-[#eef0fb] text-[#1f35d8]",
  },
  dark: {
    card: "border-[#2a3354] bg-[#0b1224]",
    name: "text-white",
    soft: "text-[#aab2c8]",
    rule: "border-[#232b47]",
    chip: "bg-[#10372b] text-[#7fe0b9]",
    neutral: "bg-[#1a2240] text-[#aab2c8]",
    demo: "bg-[#3b2417] text-[#ffc9a8]",
    link: "text-[#9aa8ff] hover:text-white",
    mono: "bg-[#1a2240] text-[#c3cbff]",
  },
};

function Tick() {
  return (
    <svg viewBox="0 0 10 10" className="size-2.5 shrink-0" fill="none" aria-hidden>
      <path d="M2 5.3l2 2 4-4.4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Compact card for a person or organisation. Fills the iframe it is placed in. */
export function EmbedCard({ subject, theme }: Readonly<{ subject: EmbedSubject; theme: EmbedCardTheme }>) {
  const t = THEME[theme];
  const image = publicMediaUrl(subject.imagePath);
  const href = absoluteUrl(subject.path);
  const person = subject.kind === "person";
  // 24px tall with a 6px gap: the 30px row pitch that EMBED_CHIP_CSS rounds to.
  const chip = "inline-flex h-6 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold leading-5";
  return (
    <main className="h-dvh min-h-[160px] p-px font-sans">
      <article
        aria-label={badgeAccessibleLabel(subject)}
        className={cn("flex h-full flex-col overflow-hidden rounded-2xl border px-4 pt-4 pb-3", t.card)}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={cn(
              "relative grid size-[52px] shrink-0 place-items-center overflow-hidden font-display text-lg font-semibold",
              person ? "rounded-full" : "rounded-xl",
              t.mono,
            )}
          >
            <span aria-hidden>{monogram(subject.name, subject.kind)}</span>
            {image ? (
              <SafeMediaImg
                src={image}
                alt=""
                // Logos are often transparent: back them with white so the monogram does not show through.
                className={cn("absolute inset-0 h-full w-full", person ? "object-cover" : "bg-white object-contain")}
              />
            ) : null}
          </div>
          <div className="min-w-0 flex-1">
            {/* The Demo label sits beside the name, in the part of the card that is never clipped. */}
            <div className="flex min-w-0 items-center gap-2">
              <h1 className={cn("min-w-0 truncate font-display text-[1.125rem] leading-6 font-semibold tracking-tight", t.name)}>
                {subject.name}
              </h1>
              {subject.demo ? (
                <span
                  className={cn("shrink-0 rounded-full px-2 text-[10px] leading-[18px] font-bold tracking-[0.08em] uppercase", t.demo)}
                  title={DEMO_DESCRIPTION}
                >
                  {DEMO_LABEL}
                </span>
              ) : null}
            </div>
            {subject.role ? <p className={cn("truncate text-[13px] leading-5", t.soft)}>{subject.role}</p> : null}
            {subject.city ? <p className={cn("truncate text-xs leading-5", t.soft)}>{subject.city}</p> : null}
          </div>
        </div>

        {/* embed-chips (see layout.tsx) cuts the list at a whole row, so a chip is shown in full or not at all. */}
        <div className="embed-chips-box mt-3 min-h-0 flex-1">
          <ul className="embed-chips flex flex-wrap content-start gap-1.5" aria-label="Verification">
            {subject.verifications.length > 0 ? (
              subject.verifications.map((label) => (
                <li key={label} className={cn(chip, t.chip)}>
                  <Tick />
                  {label}
                </li>
              ))
            ) : (
              <li className={cn(chip, t.neutral)}>{BADGE_UNVERIFIED_LINE}</li>
            )}
          </ul>
        </div>

        <footer className={cn("mt-2 flex items-center justify-between gap-3 border-t pt-2.5", t.rule)}>
          <span className={cn("inline-flex items-center gap-1.5 text-[10px] font-bold tracking-[0.16em]", t.soft)}>
            <EmbedMark />
            IDENTITI
          </span>
          <a
            href={href}
            target="_blank"
            rel="noopener"
            className={cn(
              "rounded text-[13px] font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4f63ff]",
              t.link,
            )}
          >
            {person ? "View passport" : "View profile"}
            <span aria-hidden> ↗</span>
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        </footer>
      </article>
    </main>
  );
}
