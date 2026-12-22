import type { ReactNode } from "react";
import Link from "next/link";
import { EmptyState } from "@/components/states/empty-state";
import { IdentitiSection } from "@/features/identiti/identiti-chrome";
import { EndorseSkillButton } from "@/features/profile/profile-edit";
import { isFeatureEnabled } from "@/lib/features/flags";
import { SKILL_LEVEL_HELP, SKILL_LEVEL_LABEL } from "@/lib/domain/verification";
import { cn } from "@/lib/utils";
import type { ProfileSkill, SkillVerificationLevel } from "@/lib/types/identity";

/** Strongest evidence first. Colour is decorative only: every tier is also named in text. */
const TIERS: { level: SkillVerificationLevel; bar: string; dot: string }[] = [
  { level: "tatva_verified", bar: "bg-brand", dot: "bg-brand" },
  { level: "employer_verified", bar: "bg-verify", dot: "bg-verify" },
  { level: "certification_verified", bar: "bg-ink-soft", dot: "bg-ink-soft" },
  { level: "community_endorsed", bar: "bg-brand/35", dot: "bg-brand/35" },
  { level: "self_declared", bar: "bg-border-strong", dot: "bg-border-strong" },
];

function skillMeta(skill: ProfileSkill) {
  const parts = [
    skill.category?.trim() || null,
    skill.yearsExperience && skill.yearsExperience > 0 ? `${skill.yearsExperience} ${skill.yearsExperience === 1 ? "yr" : "yrs"}` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : null;
}

/**
 * Feature: profile-skills-grouped.
 * Skills grouped by how they were evidenced (Tatva, employer, credential, community,
 * self declared), with a distribution bar built from the real counts, per-skill years and
 * category, and the existing Endorse action for signed-in visitors.
 */
export async function ProfileSkillsGrouped({
  skills,
  canEndorse = false,
  isOwner = false,
  fallback = null,
}: {
  skills: ProfileSkill[];
  canEndorse?: boolean;
  isOwner?: boolean;
  /** Rendered instead when an operator switches the feature off. */
  fallback?: ReactNode;
}) {
  if (!(await isFeatureEnabled("profile-skills-grouped"))) return <>{fallback}</>;

  if (skills.length === 0) {
    if (!isOwner) return null;
    return (
      <IdentitiSection boxed eyebrow="Expertise" title="Skills">
        <EmptyState
          title="No skills listed yet"
          body="Skills are grouped by how they were evidenced, from self declared to employer verified. Only you see this."
          action={
            <Link href="/passport?section=skills" className="text-sm font-medium text-brand hover:underline">
              Add skills
            </Link>
          }
        />
      </IdentitiSection>
    );
  }

  const groups = TIERS.map((tier) => ({
    ...tier,
    skills: skills
      .filter((skill) => (skill.verificationLevel ?? "self_declared") === tier.level)
      .sort((a, b) => (b.yearsExperience ?? 0) - (a.yearsExperience ?? 0) || a.skillName.localeCompare(b.skillName)),
  })).filter((group) => group.skills.length > 0);
  const evidenced = skills.filter((skill) => skill.verificationLevel !== "self_declared").length;

  return (
    <IdentitiSection
      boxed
      eyebrow="Expertise"
      title="Skills"
      description="Grouped by how each skill was evidenced, strongest first."
    >
      <div className="mb-4">
        <div className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-secondary" aria-hidden>
          {groups.map((group) => (
            <span
              key={group.level}
              className={cn("h-full first:rounded-l-full last:rounded-r-full", group.bar)}
              style={{ width: `${(group.skills.length / skills.length) * 100}%` }}
            />
          ))}
        </div>
        <p className="type-meta mt-2">
          <span className="font-semibold text-foreground tabular-nums">
            {evidenced} of {skills.length}
          </span>{" "}
          {skills.length === 1 ? "skill is" : "skills are"} backed by more than the person&apos;s own word.
        </p>
      </div>

      <div className="space-y-4">
        {groups.map((group) => (
          <section key={group.level} aria-labelledby={`skill-tier-${group.level}`} className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className={cn("size-2 shrink-0 translate-y-[-1px] rounded-full", group.dot)} aria-hidden />
              <h3 id={`skill-tier-${group.level}`} className="text-sm font-semibold text-foreground">
                {SKILL_LEVEL_LABEL[group.level]}
                <span className="ml-1.5 font-medium text-muted-foreground tabular-nums">{group.skills.length}</span>
              </h3>
              <p className="type-meta basis-full pl-4 sm:basis-auto sm:pl-0">{SKILL_LEVEL_HELP[group.level]}</p>
            </div>
            <ul className="mt-2 flex flex-wrap gap-2">
              {group.skills.map((skill) => {
                const meta = skillMeta(skill);
                return (
                  <li
                    key={skill.id}
                    className={cn(
                      "min-w-0 rounded-lg border bg-white px-3 py-2 transition-colors",
                      group.level === "self_declared" ? "border-border" : "border-border-strong/70",
                    )}
                  >
                    <p className="text-sm font-medium text-foreground">{skill.skillName}</p>
                    {meta ? <p className="text-[11px] text-muted-foreground">{meta}</p> : null}
                    {canEndorse && !isOwner ? <EndorseSkillButton profileSkillId={skill.id} /> : null}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </IdentitiSection>
  );
}
