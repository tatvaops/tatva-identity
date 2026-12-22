import type { ReactNode } from "react";
import Link from "next/link";
import { BadgeCheck, MapPin } from "lucide-react";
import { DemoBadge } from "@/components/identity/demo-badge";
import { Badge } from "@/components/ui/badge";
import { CoverMedia, LogoTile } from "@/features/identiti/directory-kit";
import { DIRECTORY_CARD, DIRECTORY_CARD_LINK, hasMedia, keepDashWithWord, showsRealChecks } from "@/features/identiti/directory-shared";
import type { FeatureMode } from "@/features/identiti/org-card";
import { projectStatusLabel } from "@/lib/domain/project-directory";
import { cn } from "@/lib/utils";

/** Organisation named on a project card: public name and logo only. */
export type ProjectCardOrganisation = { name: string; logoPath?: string | null; role?: string };

export type ProjectCardData = {
  id: string;
  slug: string;
  name: string;
  coverImageUrl: string | null;
  type?: string | null;
  status?: string | null;
  city?: string | null;
  locality?: string | null;
  verified?: boolean;
  valueLabel?: string | null;
  durationLabel?: string | null;
  sizeLabel?: string | null;
  summary?: string | null;
};

/** "villa" -> "Villa", "civil_works" -> "Civil works"; acronyms such as MEP are kept. */
export function projectTypeLabel(value: string) {
  const text = value.replace(/[_\s]+/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Literal class names per mode so Tailwind can see them. "sm" is tablets only, "lg" is desktop only. */
type FeatureClasses = {
  card: string;
  cover: string;
  body: string;
  /** Title size: larger where the card lies on its side. */
  title: string;
  /** Summary length: four lines where the card lies on its side, two elsewhere. */
  summary: string;
  /** Organisation row: pinned to the bottom of an upright card, kept with the text of a sideways one. */
  organisation: string;
};

/**
 * A sideways card takes its height from the upright photo card next to it, so
 * its text is centred as one block instead of being split between the top and
 * a footer pinned far below.
 */
const FEATURE_CLASSES: Record<FeatureMode, FeatureClasses> = {
  none: { card: "", cover: "", body: "", title: "sm:text-[17px]", summary: "line-clamp-2", organisation: "mt-auto" },
  sm: {
    card: "sm:max-lg:flex-row",
    cover: "sm:max-lg:aspect-auto sm:max-lg:min-h-64 sm:max-lg:w-1/2 sm:max-lg:shrink-0 sm:max-lg:border-b-0 sm:max-lg:border-r",
    body: "sm:max-lg:justify-center sm:max-lg:p-5",
    title: "sm:max-lg:text-xl lg:text-[17px]",
    summary: "max-sm:line-clamp-2 sm:max-lg:line-clamp-4 lg:line-clamp-2",
    organisation: "max-sm:mt-auto sm:max-lg:mt-1 lg:mt-auto",
  },
  lg: {
    card: "lg:flex-row",
    cover: "lg:aspect-auto lg:min-h-72 lg:w-1/2 lg:shrink-0 lg:border-b-0 lg:border-r",
    body: "lg:justify-center lg:p-6",
    title: "sm:max-lg:text-[17px] lg:text-xl",
    summary: "max-lg:line-clamp-2 lg:line-clamp-4",
    organisation: "max-lg:mt-auto lg:mt-1",
  },
  both: {
    card: "sm:flex-row",
    cover: "sm:aspect-auto sm:min-h-64 sm:w-1/2 sm:shrink-0 sm:border-b-0 sm:border-r lg:min-h-72",
    body: "sm:justify-center sm:p-5 lg:p-6",
    title: "sm:text-xl",
    summary: "max-sm:line-clamp-2 sm:line-clamp-4",
    organisation: "max-sm:mt-auto sm:mt-1",
  },
};

/**
 * Image-first project card: the project's own cover photo at 4:3, every word
 * on white below it. A project with no photo becomes a dense card instead of a
 * large empty placeholder: its tile is the logo (or monogram) of the
 * organisation named on it, which tells cards apart where a monogram of the
 * project name would not. With no organisation there is no tile at all.
 *
 * A demonstration project never shows the green "Verified" chip: nothing was
 * checked for a fictional record.
 */
export function ProjectCard({
  project,
  organisation,
  heading = "h2",
  note,
  feature = "none",
  children,
}: Readonly<{
  project: ProjectCardData;
  organisation?: ProjectCardOrganisation | null;
  heading?: "h2" | "h3";
  /** Small label above the title (for example the product used on this project). */
  note?: ReactNode;
  /** Where a photo card lies on its side (photo left, text right) because it spans more than one column. */
  feature?: FeatureMode;
  children?: ReactNode;
}>) {
  const Heading = heading;
  const place = [project.locality, project.city].filter(Boolean).join(", ");
  const facts = [project.valueLabel, project.durationLabel, project.sizeLabel].filter((item): item is string => Boolean(item));
  const photo = hasMedia(project.coverImageUrl);
  const wide = photo ? FEATURE_CLASSES[feature] : FEATURE_CLASSES.none;
  const verified = Boolean(project.verified) && showsRealChecks(project.id);
  return (
    <article className={cn(DIRECTORY_CARD, photo ? wide.card : "flex-row gap-3 p-3.5 sm:p-4")}>
      {photo ? (
        <CoverMedia
          src={project.coverImageUrl}
          mark={project.name}
          className={cn("aspect-[4/3] w-full border-b border-border", wide.cover)}
        />
      ) : organisation ? (
        <LogoTile src={organisation.logoPath} name={organisation.name} size="md" className="shadow-none" />
      ) : null}
      <div className={cn("flex min-w-0 flex-1 flex-col", photo ? "p-3.5 sm:p-4" : "", wide.body)}>
        <div className="relative z-[2] flex min-w-0 flex-wrap items-center gap-1.5">
          <DemoBadge id={project.id} />
          {project.status ? (
            <Badge variant={project.status === "in_progress" ? "primary" : "muted"}>{projectStatusLabel(project.status)}</Badge>
          ) : null}
          {project.type ? <Badge variant="outline">{projectTypeLabel(project.type)}</Badge> : null}
          {verified ? (
            <Badge variant="verify">
              <BadgeCheck aria-hidden />
              Verified
            </Badge>
          ) : null}
        </div>
        {note ? <div className="mt-2 min-w-0 text-xs font-medium text-muted-foreground">{note}</div> : null}
        <Heading className="mt-2 min-w-0 [text-wrap:pretty]">
          <Link
            href={`/projects/${project.slug}`}
            className={cn(
              DIRECTORY_CARD_LINK,
              "line-clamp-2 break-words text-base font-semibold leading-snug tracking-[-0.01em] text-foreground transition-colors duration-150 group-hover:text-brand motion-reduce:transition-none",
              photo ? wide.title : "",
            )}
          >
            {keepDashWithWord(project.name)}
          </Link>
        </Heading>
        {place || facts.length > 0 ? (
          <p className="mt-1 line-clamp-2 min-w-0 break-words text-[13px] leading-5 tabular-nums text-muted-foreground">
            {place ? <MapPin className="mr-1 inline size-3.5 -translate-y-px" aria-hidden /> : null}
            {[place, ...facts].filter(Boolean).join(" · ")}
          </p>
        ) : null}
        {project.summary ? <p className={cn("mt-1.5 text-sm leading-[1.45] text-text-secondary", wide.summary)}>{project.summary}</p> : null}
        {children}
        {organisation ? (
          <div className={cn("flex min-w-0 items-center gap-2 pt-3", wide.organisation)}>
            {/* The tile of a card without a photo already is this organisation's logo. */}
            {photo ? (
              <LogoTile src={organisation.logoPath} name={organisation.name} size="sm" className="size-7! rounded-md text-[10px]! shadow-none" />
            ) : null}
            <p className="line-clamp-2 min-w-0 break-words text-[13px] leading-5 text-text-secondary">
              {organisation.role ? <span className="text-muted-foreground">{organisation.role} </span> : null}
              <span className="font-medium text-foreground">{keepDashWithWord(organisation.name)}</span>
            </p>
          </div>
        ) : null}
      </div>
    </article>
  );
}

/**
 * Projects with a cover photo first, the rest after, each group in its
 * original order. `ordered` is the single list to render in one grid.
 */
export function photoFirst<T extends { coverImageUrl: string | null }>(
  items: ReadonlyArray<T>,
): { withPhoto: T[]; plain: T[]; ordered: T[] } {
  const withPhoto: T[] = [];
  const plain: T[] = [];
  for (const item of items) (hasMedia(item.coverImageUrl) ? withPhoto : plain).push(item);
  return { withPhoto, plain, ordered: [...withPhoto, ...plain] };
}

export const PROJECT_GRID = "grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3.5 lg:grid-cols-3";
