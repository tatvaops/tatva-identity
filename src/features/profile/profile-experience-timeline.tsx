import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronDown, MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/states/empty-state";
import { IdentitiSection } from "@/features/identiti/identiti-chrome";
import { isFeatureEnabled } from "@/lib/features/flags";
import {
  formatMonths,
  formatRoleRange,
  roleSpan,
  sortExperiencesForTimeline,
  spanMonths,
  totalExperienceMonths,
} from "@/lib/domain/profile-durations";
import { confirmedChipLabel } from "@/lib/domain/crew-invites";
import { cn } from "@/lib/utils";
import type { Experience } from "@/lib/types/identity";
import { ConfirmationLines } from "@/features/confirmations/confirmation-lines";
import type { PublicConfirmation, PublicConfirmationMap } from "@/lib/domain/work-confirmation";

const VISIBLE_DUTIES = 3;

type Group = { key: string; organisation: string | null; roles: Experience[] };

/** Adjacent roles at the same organisation are grouped, so promotions read as one tenure. */
function groupByOrganisation(roles: Experience[]): Group[] {
  const groups: Group[] = [];
  for (const role of roles) {
    const organisation = role.organisationNameText?.trim() || null;
    const last = groups[groups.length - 1];
    if (organisation && last?.organisation && last.organisation.toLowerCase() === organisation.toLowerCase()) {
      last.roles.push(role);
    } else {
      groups.push({ key: role.id, organisation, roles: [role] });
    }
  }
  return groups;
}

function RoleDot({ role, current, nested }: { role: Experience; current: boolean; nested: boolean }) {
  return (
    <span
      className={cn(
        "absolute top-1.5 size-2.5 rounded-full ring-4 ring-white",
        nested ? "-left-[21px] sm:-left-[25px]" : "-left-[25px] sm:-left-[29px]",
        role.source === "organisation_verified" ? "bg-verify" : current ? "bg-brand" : "border-2 border-border-strong bg-white",
      )}
      aria-hidden
    />
  );
}

function RoleEntry({
  role,
  now,
  showOrganisation,
  confirmations,
}: {
  role: Experience;
  now: Date;
  showOrganisation: boolean;
  /** "Confirmed by <name>" lines for this role, under its unchanged label. */
  confirmations?: readonly PublicConfirmation[];
}) {
  const span = roleSpan(role, now);
  const range = formatRoleRange(role, now);
  const duration = formatMonths(spanMonths(span));
  const current = Boolean(span?.ongoing);
  const shown = role.responsibilities.slice(0, VISIBLE_DUTIES);
  const hidden = role.responsibilities.slice(VISIBLE_DUTIES);
  return (
    <li className="relative min-w-0">
      <RoleDot role={role} current={current} nested={!showOrganisation} />
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div className="min-w-0">
          <h3 className="type-card break-words">{role.title}</h3>
          {showOrganisation && role.organisationNameText ? (
            <p className="text-sm text-text-secondary">{role.organisationNameText}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {current ? <Badge variant="primary">Current</Badge> : null}
          {role.source === "organisation_verified" ? (
            <Badge variant="verify">{confirmedChipLabel(role.confirmedAt)}</Badge>
          ) : (
            <Badge variant="muted">Self declared</Badge>
          )}
        </div>
      </div>
      {range || role.locationLabel ? (
        <p className="type-meta mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
          {range ? <span className="tabular-nums">{range}</span> : null}
          {duration ? (
            <>
              <span aria-hidden>·</span>
              <span className="font-semibold text-text-secondary tabular-nums">{duration}</span>
            </>
          ) : null}
          {role.locationLabel ? (
            <span className="inline-flex items-center gap-1">
              <MapPin className="size-3" aria-hidden />
              {role.locationLabel}
            </span>
          ) : null}
        </p>
      ) : (
        <p className="type-meta mt-1">Dates not added</p>
      )}
      <ConfirmationLines confirmations={confirmations} />
      {shown.length > 0 ? (
        <ul className="mt-2 list-disc space-y-1 pl-4 text-sm leading-6 text-text-secondary marker:text-border-strong">
          {shown.map((duty, index) => (
            <li key={`${role.id}-${index}`}>{duty}</li>
          ))}
        </ul>
      ) : null}
      {hidden.length > 0 ? (
        <details className="group mt-1">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-md text-sm font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8 [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">Show {hidden.length} more</span>
            <span className="hidden group-open:inline">Show less</span>
            <ChevronDown className="size-3.5 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
          </summary>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-sm leading-6 text-text-secondary marker:text-border-strong">
            {hidden.map((duty, index) => (
              <li key={`${role.id}-more-${index}`}>{duty}</li>
            ))}
          </ul>
        </details>
      ) : null}
    </li>
  );
}

/**
 * Feature: profile-experience-timeline.
 * Work history as a timeline: current roles first, durations computed from each role's
 * dates, total time with overlapping roles counted once, and promotions at the same
 * organisation grouped. Evidence labels (employer confirmed / self declared) stay as text.
 */
export async function ProfileExperienceTimeline({
  experiences,
  isOwner = false,
  fallback = null,
  now = new Date(),
  confirmations,
}: {
  experiences: Experience[];
  isOwner?: boolean;
  /** Rendered instead when an operator switches the feature off. */
  fallback?: ReactNode;
  now?: Date;
  /** Work confirmations by link, per role id. Absent while that feature is off or not migrated. */
  confirmations?: PublicConfirmationMap;
}) {
  if (!(await isFeatureEnabled("profile-experience-timeline"))) return <>{fallback}</>;

  if (experiences.length === 0) {
    if (!isOwner) return null;
    return (
      <IdentitiSection boxed eyebrow="Career" title="Work history">
        <EmptyState
          title="No roles added yet"
          body="Add the roles you have held with dates. Durations and total experience are worked out for you. Only you see this."
          action={
            <Link href="/passport?section=employment" className="text-sm font-medium text-brand hover:underline">
              Add a role
            </Link>
          }
        />
      </IdentitiSection>
    );
  }

  const sorted = sortExperiencesForTimeline(experiences, now);
  const groups = groupByOrganisation(sorted);
  const totalMonths = totalExperienceMonths(experiences, now);
  const confirmed = experiences.filter((role) => role.source === "organisation_verified").length;
  const organisations = new Set(experiences.map((role) => role.organisationNameText?.trim().toLowerCase()).filter(Boolean)).size;
  const facts: { label: string; value: string | null; hint: string | null }[] = [];
  if (totalMonths > 0) facts.push({ label: "Time in roles", value: formatMonths(totalMonths), hint: "Overlaps counted once" });
  facts.push({
    label: experiences.length === 1 ? "Role" : "Roles",
    value: String(experiences.length),
    hint: organisations > 0 ? `${organisations} ${organisations === 1 ? "organisation" : "organisations"}` : null,
  });
  facts.push({ label: "Employer confirmed", value: String(confirmed), hint: confirmed === 0 ? "All self declared" : null });

  return (
    <IdentitiSection
      boxed
      eyebrow="Career"
      title="Work history"
      description="Durations are worked out from the dates on each role. Employer-confirmed roles are labelled; the rest are self declared."
    >
      {/*
        Phones stack the facts as rows (label and hint on the left, figure on the right), so
        "Employer confirmed", "All self declared" and "5 yrs 11 mos" are never cut off at 390px.
        From sm up they sit side by side. Text wraps instead of truncating at every width.
      */}
      <dl
        className={cn(
          "mb-4 grid grid-cols-1 divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface-muted/60",
          "sm:divide-x sm:divide-y-0",
          facts.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2",
        )}
      >
        {facts.map((fact) => (
          <div
            key={fact.label}
            className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-3 py-2.5 sm:block sm:px-4"
          >
            <dt className="type-micro col-start-1 row-start-1 break-words">{fact.label}</dt>
            <dd className="col-start-2 row-span-2 row-start-1 text-right text-base font-semibold tracking-tight text-foreground tabular-nums break-words sm:mt-0.5 sm:text-left sm:text-lg">
              {fact.value}
            </dd>
            {fact.hint ? <dd className="type-meta col-start-1 row-start-2 break-words">{fact.hint}</dd> : null}
          </div>
        ))}
      </dl>

      <ol className="relative ml-1.5 space-y-5 border-l border-border pl-5 sm:pl-6">
        {groups.map((group) =>
          group.roles.length === 1 ? (
            <RoleEntry key={group.key} role={group.roles[0]} now={now} showOrganisation confirmations={confirmations?.[group.roles[0].id]} />
          ) : (
            <li key={group.key} className="relative min-w-0">
              <span className="absolute -left-[27px] top-1 size-3.5 rounded-full border-2 border-brand bg-white ring-4 ring-white sm:-left-[31px]" aria-hidden />
              <p className="type-card break-words">{group.organisation}</p>
              <p className="type-meta mt-0.5 tabular-nums">
                {group.roles.length} roles
                {formatMonths(totalExperienceMonths(group.roles, now)) ? ` · ${formatMonths(totalExperienceMonths(group.roles, now))}` : ""}
              </p>
              <ol className="mt-3 space-y-4 border-l border-dashed border-border pl-4 sm:pl-5">
                {group.roles.map((role) => (
                  <RoleEntry key={role.id} role={role} now={now} showOrganisation={false} confirmations={confirmations?.[role.id]} />
                ))}
              </ol>
            </li>
          ),
        )}
      </ol>
    </IdentitiSection>
  );
}
