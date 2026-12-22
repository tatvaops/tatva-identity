import type { ReactNode } from "react";
import { OwnerDeleteButton } from "@/components/identity/owner-delete-button";
import { OwnerEntryActions } from "@/components/identity/owner-entry-actions";
import { PhotoFrame } from "@/components/identity/media-photo";
import {
  removeEducation,
  removeEvidenceItem,
  removeExperience,
  removePortfolioItem,
  removeProfileService,
  removeSkill,
  removeSkillFact,
} from "@/lib/actions/profile";
import {
  editableEducation,
  editableExperience,
  editableService,
  editableSkill,
  editableSkillFact,
  editableWorkPhoto,
  type SkillFactRow,
  type WorkPhotoRow,
} from "@/lib/data/profile-write";
import { evidenceTrustLabel } from "@/lib/domain/evidence";
import { humanizeKey } from "@/lib/domain/humanize";
import { formatMonths, formatRoleRange, roleSpan, spanMonths } from "@/lib/domain/profile-durations";
import { SKILL_LEVEL_LABEL } from "@/lib/domain/verification";
import { publicMediaUrl } from "@/lib/media/public-url";
import { cn } from "@/lib/utils";
import type { EvidenceItem, Experience, ProfileEducation, ProfileService, ProfileSkill } from "@/lib/types/identity";

/*
 * One entry of the member's own passport each: a role, a work photo, a skill, a service, a
 * training record, a site skill and an evidence item. Server components with no hooks, shared by
 * both /passport layouts.
 *
 * Mount point for work confirmations: PassportRoleRow and PassportWorkPhotoCard take a `footer`,
 * drawn under the entry's labels, for the ask button and answer chips
 * (src/features/confirmations/passport-confirmations.tsx). The entry's own label never changes.
 */

/** A work photo as the passport lists it (work_portfolio_items). */
export type PassportWorkPhoto = WorkPhotoRow;

/** A site skill as the passport lists it (skill_passport_facts). */
export type PassportSiteSkill = SkillFactRow;

export const ENTRY_ROW =
  "relative flex min-h-[3.75rem] min-w-0 items-start gap-3 px-3.5 py-3 text-sm sm:min-h-[4.25rem] sm:gap-3.5 sm:px-4 sm:py-3.5";

/** Claimed (grey) or checked (green). Only a recorded check is ever green. */
export function TrustLabel({ verified, children }: Readonly<{ verified: boolean; children: ReactNode }>) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-sm px-1.5 py-0.5 text-[11px] font-medium",
        verified ? "bg-success/10 text-verify" : "bg-surface-muted text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}

/** "Jan 2025 – Present · 2 yrs": the declared dates, and the time worked so far. */
export function roleWhen(experience: Experience, now: Date): string | null {
  const range = formatRoleRange(experience, now);
  if (!range) return null;
  const worked = formatMonths(spanMonths(roleSpan(experience, now)));
  return worked ? `${range} · ${worked}` : range;
}

/**
 * One role. Self-declared roles can be edited and removed; a role an organisation confirmed keeps
 * its words. `footer` is the work-confirmation mount point.
 */
export function PassportRoleRow({
  experience,
  now,
  footer,
}: Readonly<{ experience: Experience; now: Date; footer?: ReactNode }>) {
  const confirmed = experience.source === "organisation_verified";
  const span = roleSpan(experience, now);
  const current = experience.isCurrent || Boolean(span?.ongoing);
  const place = [experience.organisationNameText, experience.locationLabel].filter(Boolean).join(" · ");
  const when = roleWhen(experience, now);
  return (
    <div className={ENTRY_ROW}>
      <div className="min-w-0 flex-1">
        <p className="type-card break-words">{experience.title}</p>
        {place ? <p className="mt-0.5 break-words text-sm text-text-secondary">{place}</p> : null}
        {when ? <p className="type-meta mt-0.5">{when}</p> : null}
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {current ? <TrustLabel verified={false}>Current</TrustLabel> : null}
          <TrustLabel verified={confirmed}>{confirmed ? "Organisation verified" : "Self declared"}</TrustLabel>
        </div>
        {footer ? <div className="mt-2">{footer}</div> : null}
      </div>
      {confirmed ? null : (
        <OwnerEntryActions
          name={experience.title}
          edit={editableExperience(experience)}
          onDelete={removeExperience.bind(null, { id: experience.id })}
        />
      )}
    </div>
  );
}

function photoLabel(item: PassportWorkPhoto): string {
  if (item.supervisor_verified) return "Supervisor verified";
  if (item.brand_verified) return "Brand verified";
  return "Claimed";
}

/**
 * One work photo. A photo a supervisor or a brand checked keeps its words; a claimed one can be
 * edited and removed. `footer` is the work-confirmation mount point.
 */
export function PassportWorkPhotoCard({
  item,
  footer,
  className,
}: Readonly<{ item: PassportWorkPhoto; footer?: ReactNode; className?: string }>) {
  const verified = item.supervisor_verified || item.brand_verified;
  const title = item.caption ?? item.work_category ?? "Work photo";
  return (
    <article className={cn("flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-white shadow-[var(--shadow-xs)]", className)}>
      <PhotoFrame src={item.image_url} alt={item.caption ?? "Work photo"} className="aspect-[4/3] w-full" fallbackLabel={title} />
      <div className="flex flex-1 items-start justify-between gap-2 p-3 sm:p-3.5">
        <div className="min-w-0">
          <p className="break-words text-sm font-semibold">{title}</p>
          {item.location ? <p className="text-xs text-muted-foreground">{item.location}</p> : null}
          <div className="mt-1.5 sm:mt-2">
            <TrustLabel verified={verified}>{photoLabel(item)}</TrustLabel>
          </div>
        </div>
        {verified ? null : (
          <OwnerEntryActions
            name={item.caption ?? item.work_category ?? "this work photo"}
            edit={editableWorkPhoto(item)}
            onDelete={removePortfolioItem.bind(null, { id: item.id })}
          />
        )}
      </div>
      {footer ? <div className="border-t border-border px-3 py-2.5 sm:px-3.5">{footer}</div> : null}
    </article>
  );
}

export function PassportSkillRow({ skill }: Readonly<{ skill: ProfileSkill }>) {
  const meta = [
    SKILL_LEVEL_LABEL[skill.verificationLevel],
    skill.yearsExperience ? `${skill.yearsExperience} yrs` : null,
    skill.category,
  ].filter(Boolean);
  return (
    <div className={ENTRY_ROW}>
      <div className="min-w-0 flex-1">
        <p className="type-card break-words">{skill.skillName}</p>
        <p className="type-meta mt-0.5">{meta.join(" · ")}</p>
      </div>
      {skill.verificationLevel === "self_declared" ? (
        <OwnerEntryActions name={skill.skillName} edit={editableSkill(skill)} onDelete={removeSkill.bind(null, { id: skill.id })} />
      ) : null}
    </div>
  );
}

export function PassportServiceRow({ service }: Readonly<{ service: ProfileService }>) {
  const meta = [service.locations.join(", "), service.availabilityLabel].filter(Boolean);
  return (
    <div className={ENTRY_ROW}>
      <div className="min-w-0 flex-1">
        <p className="type-card break-words">{service.name}</p>
        {service.description ? <p className="mt-0.5 line-clamp-2 text-sm text-text-secondary">{service.description}</p> : null}
        {meta.length > 0 ? <p className="type-meta mt-0.5">{meta.join(" · ")}</p> : null}
      </div>
      <OwnerEntryActions
        name={service.name}
        edit={editableService(service)}
        onDelete={removeProfileService.bind(null, { id: service.id })}
      />
    </div>
  );
}

export function PassportEducationRow({ item }: Readonly<{ item: ProfileEducation }>) {
  const detail = [item.qualification, item.course, item.fieldOfStudy].filter(Boolean).join(" · ");
  const years = [item.startDate?.slice(0, 4), item.endDate?.slice(0, 4)].filter(Boolean);
  return (
    <div className={ENTRY_ROW}>
      <div className="min-w-0 flex-1">
        <p className="type-card break-words">{item.institution}</p>
        {detail ? <p className="mt-0.5 text-sm text-text-secondary">{detail}</p> : null}
        {years.length > 0 ? <p className="type-meta mt-0.5">{[...new Set(years)].join(" – ")}</p> : null}
      </div>
      <OwnerEntryActions
        name={item.institution}
        edit={editableEducation(item)}
        onDelete={removeEducation.bind(null, { id: item.id })}
      />
    </div>
  );
}

export function PassportSiteSkillRow({ fact }: Readonly<{ fact: PassportSiteSkill }>) {
  const meta = [fact.proficiency, fact.years_experience ? `${fact.years_experience} yrs` : null].filter(Boolean);
  const checked = fact.verified_projects > 0;
  return (
    <div className={ENTRY_ROW}>
      <div className="min-w-0 flex-1">
        <p className="type-card break-words">{fact.skill_name}</p>
        {meta.length > 0 ? <p className="mt-0.5 text-sm text-text-secondary">{meta.join(" · ")}</p> : null}
        <div className="mt-1.5">
          <TrustLabel verified={checked}>
            {checked ? `${fact.verified_projects} verified ${fact.verified_projects === 1 ? "project" : "projects"}` : "Claimed"}
          </TrustLabel>
        </div>
      </div>
      {checked ? null : (
        <OwnerEntryActions
          name={fact.skill_name}
          edit={editableSkillFact(fact)}
          onDelete={removeSkillFact.bind(null, { id: fact.id })}
        />
      )}
    </div>
  );
}

export function PassportEvidenceCard({ item }: Readonly<{ item: EvidenceItem }>) {
  const trust = evidenceTrustLabel({
    verificationState: item.verificationState,
    hasMedia: Boolean(item.mediaPath),
    operatorVerified: item.verificationState === "verified",
  });
  const src = publicMediaUrl(item.mediaPath);
  return (
    <article className="overflow-hidden rounded-xl border border-border bg-white text-sm shadow-[var(--shadow-xs)]">
      {src ? <PhotoFrame src={src} alt={item.note ?? "Evidence"} className="aspect-[16/9] w-full" fallback={false} /> : null}
      <div className="flex items-start justify-between gap-3 p-3 sm:p-4">
        <div className="min-w-0">
          <p className="type-card break-words">{item.note ?? humanizeKey(item.claimKind)}</p>
          <div className="mt-1.5 sm:mt-2">
            <TrustLabel verified={item.verificationState === "verified"}>{trust.label}</TrustLabel>
          </div>
          <p className="mt-1 text-xs leading-5 text-muted-foreground sm:mt-1.5">{trust.detail}</p>
        </div>
        {item.verificationState === "verified" ? null : (
          <OwnerDeleteButton name={item.note ?? "this evidence"} onDelete={removeEvidenceItem.bind(null, { id: item.id })} />
        )}
      </div>
    </article>
  );
}
