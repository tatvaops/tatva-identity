import Link from "next/link";
import { EmptyState, QueryNotice } from "@/components/states/empty-state";
import { Count, FOCUS_RING, SURFACE, UtilityHead, plural } from "@/features/search/utility-kit";
import { DirectoryToolbar } from "@/features/identiti/directory-kit";
import { firstParam } from "@/lib/data/list-guards";
import { getCachedSkillsCatalog, SKILLS_CATALOG_CAP } from "@/lib/data/network";
import { hardDirectoryError } from "@/lib/data/query";
import { groupSkillsByCategory } from "@/lib/domain/skill-catalog";
import { cn } from "@/lib/utils";
import type { Metadata } from "next";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Skills",
  description: "The skills that passports and openings name. Pick one to search the network for it.",
};

const TEXT_LINK = cn("inline-flex min-h-11 items-center rounded-sm text-[13px] font-medium text-brand hover:underline sm:min-h-0", FOCUS_RING);

/** Below this many skills the whole catalogue fits on a screen and a jump list is noise. */
const JUMP_NAV_FROM = 40;

/** Catalogue categories are stored lowercase ("construction"); show them as titles. */
function titleCase(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export default async function SkillsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const { q } = await searchParams;
  // A repeated parameter (?q=a&q=b) arrives as an array: the first value is used.
  const query = firstParam(q);
  const skills = await getCachedSkillsCatalog(query);
  const noticeError = hardDirectoryError(skills.meta, skills.data.length);
  const groups = groupSkillsByCategory(skills.data);
  const total = skills.data.length;
  // The loader stops at the cap, so at the cap this is "the first N", not the size of the catalogue.
  const capped = total >= SKILLS_CATALOG_CAP;
  return (
    <div className="min-w-0">
      <UtilityHead
        eyebrow="Skills"
        title="Skills catalogue"
        body={
          noticeError || total === 0 ? (
            "The skills that passports and openings name. Pick one to search the network for it."
          ) : (
            <>
              {capped ? "The first " : null}
              <Count value={total} /> {plural(total, "skill")}
              {query ? ` matching “${query}”` : ""} in <Count value={groups.length} />{" "}
              {plural(groups.length, "category", "categories")}. Pick one to find the people, openings and services that
              name it.{capped ? " Search to reach skills further down the catalogue." : ""}
            </>
          )
        }
      />
      <QueryNotice configured={skills.meta.configured} error={noticeError} variant="inline" />
      {noticeError ? null : (
        <>
          <DirectoryToolbar
            path="/skills"
            label="Search skills"
            search={{ name: "q", label: "Search skills", value: query, placeholder: "Search skills, for example waterproofing" }}
          />
          {total === 0 ? (
            <EmptyState
              className="mt-4"
              title={query ? `No skill matches “${query}”` : "No skills in the catalogue yet"}
              body={
                query
                  ? "Try a shorter word, or search the whole network: people and openings can name skills the catalogue does not list."
                  : "Skills become searchable once they are added to the network."
              }
              action={
                query ? (
                  <>
                    <Link href={`/search?q=${encodeURIComponent(query)}`} className={TEXT_LINK}>
                      Search the network for “{query}”
                    </Link>
                    <Link href="/skills" className={TEXT_LINK}>
                      Show all skills
                    </Link>
                  </>
                ) : null
              }
            />
          ) : (
            <>
              {groups.length > 1 && total > JUMP_NAV_FROM ? (
                <nav
                  aria-label="Skill categories"
                  className="-mx-4 mt-3 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden"
                >
                  <ul className="flex min-w-max items-center gap-1.5 sm:min-w-0 sm:flex-wrap">
                    {groups.map(([category, items], index) => (
                      <li key={category}>
                        <a
                          href={`#skills-group-${index}`}
                          className={cn(
                            "inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-[13px] text-text-secondary transition-colors duration-150 ease-out hover:border-border-strong hover:text-foreground motion-reduce:transition-none sm:min-h-8 sm:px-3",
                            FOCUS_RING,
                          )}
                        >
                          {titleCase(category)}
                          <span className="text-xs tabular-nums text-muted-foreground">{items.length}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                </nav>
              ) : null}
              {query ? (
                <p className="mt-3 flex flex-wrap items-center gap-x-2.5 text-[13px] text-muted-foreground" aria-live="polite">
                  <span className="tabular-nums">
                    {capped ? "The first " : ""}
                    {total} {plural(total, "skill")} matching “{query}”
                  </span>
                </p>
              ) : null}
              <div className={cn(SURFACE, "mt-4 divide-y divide-border/70 overflow-hidden")}>
                {groups.map(([category, items], index) => (
                  <section
                    key={category}
                    id={`skills-group-${index}`}
                    aria-labelledby={`skills-group-${index}-title`}
                    className="grid scroll-mt-24 gap-2.5 px-4 py-4 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-6 sm:px-5 lg:grid-cols-[14rem_minmax(0,1fr)]"
                  >
                    <div className="flex min-w-0 items-baseline justify-between gap-3 sm:block sm:pt-1.5">
                      <h2 id={`skills-group-${index}-title`} className="min-w-0 break-words text-lg font-semibold leading-snug tracking-[-0.015em] text-foreground">
                        {titleCase(category)}
                      </h2>
                      <p className="shrink-0 text-[13px] tabular-nums text-muted-foreground sm:mt-0.5">
                        {items.length} {plural(items.length, "skill")}
                      </p>
                    </div>
                    <ul className="flex min-w-0 flex-wrap gap-2">
                      {items.map((skill) => (
                        <li key={skill.id} className="min-w-0">
                          <Link
                            href={`/search?q=${encodeURIComponent(skill.name)}`}
                            className={cn(
                              "inline-flex min-h-11 max-w-full items-center rounded-full border border-border bg-white px-3.5 text-sm text-foreground transition-colors duration-150 ease-out hover:border-brand/40 hover:bg-secondary hover:text-brand motion-reduce:transition-none sm:min-h-9 sm:px-3",
                              FOCUS_RING,
                            )}
                          >
                            <span className="truncate">{skill.name}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
