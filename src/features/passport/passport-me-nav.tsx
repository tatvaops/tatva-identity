import Link from "next/link";
import {
  Award,
  BriefcaseBusiness,
  CalendarClock,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  FileLock2,
  GraduationCap,
  Images,
  LayoutGrid,
  MessageSquareQuote,
  Plus,
  ShieldCheck,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { InitialsAvatar } from "@/components/identity/visuals";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import type { PassportMeSection, SectionSummary, SectionTone } from "@/lib/domain/passport-ui-helpers";
import { cn } from "@/lib/utils";

/*
 * The section switcher of the member's own passport: a tile grid on phones (the overview) and a
 * sticky rail beside the content from lg up. Counts come from passportSectionSummaries, which
 * reads only what the page loaded; a section that could not be read says so instead of "none".
 */

export const SECTION_ICON: Record<PassportMeSection, LucideIcon> = {
  employment: BriefcaseBusiness,
  skills: Wrench,
  evidence: Images,
  projects: LayoutGrid,
  credentials: Award,
  references: MessageSquareQuote,
  education: GraduationCap,
  services: ClipboardList,
  availability: CalendarClock,
  checks: ShieldCheck,
  documents: FileLock2,
};

const TONE: Record<SectionTone, "verified" | "warning" | "brand" | "neutral"> = {
  verified: "verified",
  warning: "warning",
  brand: "brand",
  neutral: "neutral",
};

/** The page a section lives on, whatever its state: the rail opens the section, never an add window. */
function sectionPage(id: PassportMeSection) {
  return id === "documents" ? "/passport/documents" : `/passport?section=${id}`;
}

function SummaryLine({ summary, compact = false }: Readonly<{ summary: SectionSummary; compact?: boolean }>) {
  if (summary.unavailable) return <span className="text-muted-foreground">Couldn&apos;t load</span>;
  if (summary.empty) {
    return (
      <span className={cn("inline-flex items-center gap-1 font-medium", compact ? "text-muted-foreground" : "text-brand")}>
        {compact ? null : <Plus className="size-3.5" aria-hidden />}
        {compact ? "Nothing yet" : summary.add}
      </span>
    );
  }
  return <span className="text-muted-foreground">{summary.count}</span>;
}

/** Phone and tablet: every section as a tile. An empty section's tile opens its add window. */
export function PassportSectionTiles({ summaries, className }: Readonly<{ summaries: SectionSummary[]; className?: string }>) {
  return (
    <nav aria-labelledby="passport-sections-heading" className={className}>
      <h2 id="passport-sections-heading" className="type-micro mb-2 px-0.5">
        Your sections
      </h2>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-2.5">
        {summaries.map((summary) => {
          const Icon = SECTION_ICON[summary.id];
          return (
            <li key={summary.id} className="min-w-0">
              <Link
                href={summary.href}
                className="group flex h-full min-h-[6.5rem] flex-col rounded-xl border border-border bg-white p-3 shadow-[var(--shadow-xs)] transition-[border-color,box-shadow,transform] duration-150 ease-out hover:border-border-strong hover:shadow-[var(--shadow-card)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.985] motion-reduce:transition-none motion-reduce:active:scale-100"
              >
                <span
                  aria-hidden
                  className={cn(
                    "grid size-9 place-items-center rounded-lg [&_svg]:size-[1.125rem]",
                    summary.empty ? "bg-surface-muted text-muted-foreground" : "bg-secondary text-brand",
                  )}
                >
                  <Icon />
                </span>
                <span className="mt-2.5 text-sm font-semibold leading-5 tracking-[-0.01em] text-foreground">{summary.label}</span>
                <span className="mt-0.5 text-xs leading-5">
                  <SummaryLine summary={summary} />
                </span>
                {summary.state ? (
                  <span className="mt-auto pt-1.5">
                    <Badge variant={TONE[summary.state.tone]} className="max-w-full">
                      <span className="truncate">{summary.state.text}</span>
                    </Badge>
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** lg and up: the overview and every section in a sticky column, with counts and states. */
export function PassportSectionRail({
  summaries,
  current,
  profile,
  publicPath,
}: Readonly<{
  summaries: SectionSummary[];
  current: "identity" | PassportMeSection;
  profile: { id: string; fullName: string; avatarPath: string | null };
  publicPath: string;
}>) {
  const item =
    "group flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none";
  return (
    <nav aria-label="Passport sections" className="sticky top-[calc(3.5rem+env(safe-area-inset-top)+1.5rem)]">
      <Link
        href="/passport"
        aria-current={current === "identity" ? "page" : undefined}
        className={cn(
          item,
          "mb-2 border border-border bg-white py-2 shadow-[var(--shadow-xs)]",
          current === "identity" ? "border-brand/30 ring-1 ring-brand/15" : "hover:border-border-strong",
        )}
      >
        <InitialsAvatar initials={initialsFromName(profile.fullName)} hue={hueFromId(profile.id)} size={36} src={profile.avatarPath} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold leading-5 text-foreground">Overview</span>
          <span className="block truncate text-xs leading-5 text-muted-foreground">{profile.fullName}</span>
        </span>
      </Link>
      <ul className="space-y-0.5">
        {summaries.map((summary) => {
          const Icon = SECTION_ICON[summary.id];
          const active = current === summary.id;
          return (
            <li key={summary.id}>
              <Link
                href={sectionPage(summary.id)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  item,
                  active
                    ? "bg-secondary text-brand"
                    : "text-text-secondary hover:bg-[color-mix(in_srgb,var(--foreground)_4%,transparent)] hover:text-foreground",
                )}
              >
                <Icon className={cn("size-4 shrink-0", active ? "text-brand" : "text-muted-foreground")} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate text-sm leading-5", active ? "font-semibold" : "font-medium")}>{summary.label}</span>
                  <span className="block truncate text-xs leading-4">
                    <SummaryLine summary={summary} compact />
                  </span>
                </span>
                {summary.state?.tone === "warning" ? (
                  <span className="size-2 shrink-0 rounded-full bg-warning" aria-label={summary.state.text} role="img" />
                ) : null}
                {summary.id === "documents" ? (
                  <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
      <Link
        href={publicPath}
        className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ExternalLink className="size-4" aria-hidden />
        View public passport
      </Link>
    </nav>
  );
}
