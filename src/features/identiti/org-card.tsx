import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight, MapPin } from "lucide-react";
import { DemoBadge } from "@/components/identity/demo-badge";
import { SampleFold } from "@/components/states/sample-fold";
import { CoverMedia, LogoTile } from "@/features/identiti/directory-kit";
import {
  DIRECTORY_CARD,
  DIRECTORY_CARD_LINK,
  hasMedia,
  keepDashWithWord,
  type SampleLine,
} from "@/features/identiti/directory-shared";
import type { CountNoun } from "@/lib/domain/count-line";
import { cn } from "@/lib/utils";

/**
 * Organisation card for the company and brand directories. An organisation
 * with its own cover photo gets an image-led card; one without stays a dense
 * row (logo, name, facts), so the page never shows empty placeholder art.
 */
export function OrgCard({
  id,
  name,
  href,
  logoPath,
  coverPath,
  kicker,
  place,
  facts = [],
  summary,
  badges,
  footer,
  feature = "none",
}: Readonly<{
  id: string;
  name: string;
  href: string;
  logoPath?: string | null;
  coverPath?: string | null;
  /** Organisation kind or category, shown above the name. */
  kicker?: string | null;
  place?: string | null;
  facts?: ReadonlyArray<string | null | undefined | false>;
  summary?: string | null;
  badges?: ReactNode;
  footer?: ReactNode;
  /** Where a cover card lies on its side (photo left, text right) because it spans more than one column. */
  feature?: FeatureMode;
}>) {
  const cover = hasMedia(coverPath);
  const wide = cover ? FEATURE_CLASSES[feature] : FEATURE_CLASSES.none;
  const shownFacts = facts.filter((fact): fact is string => Boolean(fact));
  return (
    <article className={cn(DIRECTORY_CARD, wide.card)}>
      {cover ? <CoverMedia src={coverPath} className={cn("aspect-[16/7] w-full border-b border-border", wide.cover)} /> : null}
      <div className={cn("relative flex min-w-0 flex-1 gap-3 p-3.5 sm:p-4", cover ? "sm:flex-col sm:gap-0" : "", wide.body)}>
        <LogoTile
          src={logoPath}
          name={name}
          size="md"
          className={cn("z-[2]", cover ? "sm:-mt-11 sm:size-14! sm:rounded-xl sm:text-base! sm:ring-4 sm:ring-white" : "", wide.logo)}
        />
        <div className={cn("flex min-w-0 flex-col", wide.text, cover ? "sm:mt-3" : "")}>
          <div className="flex min-w-0 items-start gap-2">
            <div className="min-w-0 flex-1">
              {kicker ? <p className="line-clamp-2 break-words text-xs font-medium text-muted-foreground sm:line-clamp-1">{kicker}</p> : null}
              <h2 className="min-w-0 [text-wrap:pretty]">
                <Link
                  href={href}
                  className={cn(
                    DIRECTORY_CARD_LINK,
                    "line-clamp-2 break-words text-base font-semibold leading-snug tracking-[-0.01em] text-foreground transition-colors duration-150 group-hover:text-brand motion-reduce:transition-none",
                    cover ? "sm:text-[17px]" : "",
                  )}
                >
                  {keepDashWithWord(name)}
                </Link>
              </h2>
            </div>
            <ChevronRight
              className={cn(
                "mt-1 size-4 shrink-0 text-muted-foreground transition-transform duration-150 ease-out group-hover:translate-x-0.5 group-hover:text-foreground motion-reduce:transition-none",
                cover ? "sm:hidden" : "",
              )}
              aria-hidden
            />
          </div>
          {place || shownFacts.length > 0 ? (
            <p className="mt-1 line-clamp-2 min-w-0 break-words text-[13px] leading-5 tabular-nums text-muted-foreground">
              {place ? <MapPin className="mr-1 inline size-3.5 -translate-y-px" aria-hidden /> : null}
              {[place, ...shownFacts].filter(Boolean).join(" · ")}
            </p>
          ) : null}
          {summary ? <p className="mt-1.5 line-clamp-2 text-sm leading-[1.45] text-text-secondary">{summary}</p> : null}
          <div className={cn("relative z-[2] mt-2.5 flex flex-wrap items-center gap-1.5 empty:hidden", cover ? wide.badges : "")}>
            <DemoBadge id={id} />
            {badges}
          </div>
          {footer}
        </div>
      </div>
    </article>
  );
}

/** Breakpoints at which the first cover card spans more than one column and turns horizontal. */
export type FeatureMode = "none" | "sm" | "lg" | "both";

/** Literal class names per mode so Tailwind can see them. "sm" is tablets only, "lg" is desktop only. */
type FeatureClasses = {
  card: string;
  cover: string;
  body: string;
  logo: string;
  /** Text column: fills an upright card; hugs its content in a sideways one so the block can be centred. */
  text: string;
  /** Badge row of a cover card: pinned to the bottom when upright, kept under the text when sideways. */
  badges: string;
};

/**
 * A sideways card takes its height from the upright cover card next to it, so
 * logo, text and badges are centred as one block instead of leaving the badges
 * pinned far below the text. It is a split card: the photo takes 7/12 and the
 * facts 5/12, so a wide lead card is not mostly white space.
 */
const FEATURE_CLASSES: Record<FeatureMode, FeatureClasses> = {
  none: { card: "", cover: "", body: "", logo: "", text: "flex-1", badges: "sm:mt-auto sm:pt-3" },
  sm: {
    card: "sm:max-lg:flex-row",
    cover: "sm:max-lg:aspect-auto sm:max-lg:min-h-56 sm:max-lg:w-7/12 sm:max-lg:shrink-0 sm:max-lg:border-b-0 sm:max-lg:border-r",
    body: "sm:max-lg:justify-center sm:max-lg:p-5",
    logo: "sm:max-lg:mt-0 sm:max-lg:ring-0",
    text: "max-sm:flex-1 lg:flex-1",
    badges: "lg:mt-auto lg:pt-3",
  },
  lg: {
    card: "lg:flex-row",
    cover: "lg:aspect-auto lg:min-h-56 lg:w-7/12 lg:shrink-0 lg:border-b-0 lg:border-r",
    body: "lg:justify-center lg:p-6",
    logo: "lg:mt-0 lg:ring-0",
    text: "max-lg:flex-1",
    badges: "sm:max-lg:mt-auto sm:max-lg:pt-3",
  },
  both: {
    card: "sm:flex-row",
    cover: "sm:aspect-auto sm:min-h-56 sm:w-7/12 sm:shrink-0 sm:border-b-0 sm:border-r",
    body: "sm:justify-center sm:p-5 lg:p-6",
    logo: "sm:mt-0 sm:ring-0",
    text: "max-sm:flex-1",
    badges: "",
  },
};

/**
 * Layout for the first cover card so the photo cards always fill whole rows of
 * the shared grid (two columns on tablets, three on desktop). When the number
 * of photo cards leaves a gap, the first one widens to close it and is drawn
 * horizontally; otherwise nothing changes.
 */
export function leadFeature(photoCount: number): { mode: FeatureMode; span: string } {
  if (!Number.isInteger(photoCount) || photoCount <= 0) return { mode: "none", span: "" };
  const tablet = photoCount % 2 === 1;
  const desktop = photoCount % 3 === 1 ? 3 : photoCount % 3 === 2 ? 2 : 1;
  const mode: FeatureMode = tablet && desktop > 1 ? "both" : tablet ? "sm" : desktop > 1 ? "lg" : "none";
  const span = [tablet ? "sm:col-span-2" : "", desktop === 3 ? "lg:col-span-3" : desktop === 2 ? "lg:col-span-2" : tablet ? "lg:col-span-1" : ""]
    .filter(Boolean)
    .join(" ");
  return { mode, span };
}

/**
 * Cover-photo records first, the rest after, each group in its original
 * order. `ordered` is the single list to render in one grid.
 */
export function coverFirst<T extends { coverPath?: string | null }>(
  items: ReadonlyArray<T>,
): { withCover: T[]; plain: T[]; ordered: T[] } {
  const withCover: T[] = [];
  const plain: T[] = [];
  for (const item of items) (hasMedia(item.coverPath) ? withCover : plain).push(item);
  return { withCover, plain, ordered: [...withCover, ...plain] };
}

/** One responsive grid for every organisation card: one column on phones, two on tablets, three on wide screens. */
export function OrgGrid({ children, label }: Readonly<{ children: ReactNode; label: string }>) {
  return (
    <ul aria-label={label} className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3.5 lg:grid-cols-3">
      {children}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* Sample listings                                                     */
/* ------------------------------------------------------------------ */

/**
 * Compact one-line rows for machine-made sample records inside a SampleFold:
 * title, an optional place or owner (from sm up), the Demo label and a chevron.
 * Two columns from sm up. Server-safe: plain data in, no hooks.
 */
export function SampleLines({ lines, label }: Readonly<{ lines: readonly SampleLine[]; label: string }>) {
  if (lines.length === 0) return null;
  return (
    <ul aria-label={label} className="grid min-w-0 sm:grid-cols-2 sm:gap-x-8">
      {lines.map((line) => (
        <li
          key={line.id}
          className="min-w-0 border-t border-border/70 first:border-t-0 sm:[&:nth-child(2)]:border-t-0"
        >
          <SampleLineRow line={line} />
        </li>
      ))}
    </ul>
  );
}

function SampleLineRow({ line }: Readonly<{ line: SampleLine }>) {
  const body = (
    <>
      <span className="flex min-w-0 flex-1 items-baseline gap-2">
        <span className="min-w-0 truncate text-sm text-foreground group-hover:text-brand">{keepDashWithWord(line.title)}</span>
        {line.meta ? <span className="hidden min-w-0 shrink truncate text-[13px] text-muted-foreground lg:inline">{line.meta}</span> : null}
      </span>
      <DemoBadge id={line.demoId ?? line.id} />
      {line.href ? (
        <ChevronRight
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground/60 transition-transform duration-150 ease-out group-hover:translate-x-0.5 group-hover:text-brand motion-reduce:transition-none"
        />
      ) : null}
    </>
  );
  const shell = "flex min-h-11 min-w-0 items-center gap-2.5 py-1.5";
  if (!line.href) return <div className={shell}>{body}</div>;
  return (
    <Link
      href={line.href}
      className={cn(shell, "group rounded-md outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring")}
    >
      {body}
    </Link>
  );
}

/**
 * The collapsed "Sample listings" band of a board, holding its sample filler as
 * compact rows so live and curated records lead. Renders nothing without
 * lines. Callers fill `lines` only while the discovery-sample-fold switch is on;
 * with it off the rows stay inline as before. Open on first view when the
 * board lists nothing else.
 */
export function SampleListingsFold({
  lines,
  noun,
  label,
  open = false,
  className,
}: Readonly<{
  lines: readonly SampleLine[];
  /** What the samples are, for the band: "job", "organisation", { one, other }. */
  noun: CountNoun;
  /** Accessible name of the list inside. */
  label: string;
  open?: boolean;
  className?: string;
}>) {
  if (lines.length === 0) return null;
  return (
    <SampleFold count={lines.length} noun={noun} defaultOpen={open} className={className} contentClassName="px-3.5 py-1 sm:px-4 sm:py-1.5">
      <SampleLines lines={lines} label={label} />
    </SampleFold>
  );
}
