import Link from "next/link";
import { EmptyState, QueryNotice } from "@/components/states/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/section";
import { getCachedSkillsCatalog } from "@/lib/data/network";
import { hardDirectoryError } from "@/lib/data/query";
import { groupSkillsByCategory } from "@/lib/domain/skill-catalog";

export const revalidate = 60;

export default async function SkillsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const query = q?.trim().slice(0, 80) || undefined;
  const skills = await getCachedSkillsCatalog(query);
  const noticeError = hardDirectoryError(skills.meta, skills.data.length);
  const groups = groupSkillsByCategory(skills.data);
  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        eyebrow="IDENTITI"
        title="Skills"
        body="Searchable skills used across passports and openings. Each name links to the network search."
      />
      <QueryNotice configured={skills.meta.configured} error={noticeError} />
      {noticeError ? null : (
        <>
          <form method="get" role="search" aria-label="Search skills" className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label className="sr-only" htmlFor="skill-q">
              Search skills
            </label>
            <Input id="skill-q" name="q" type="search" defaultValue={query} placeholder="Skill name" className="h-11 sm:max-w-sm sm:h-10" />
            <button
              type="submit"
              className="pressable inline-flex h-11 items-center justify-center rounded-full bg-brand px-4 text-sm font-medium text-primary-foreground shadow-[var(--shadow-cta)] hover:bg-brand-hover sm:h-10"
            >
              Search
            </button>
            {query ? (
              <Link href="/skills" className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0">
                Clear
              </Link>
            ) : null}
          </form>
          {skills.data.length === 0 ? (
            <EmptyState
              title={query ? "No matching skills" : "No skills yet"}
              body={
                query
                  ? "No catalogue skill matches that name. Try a shorter word, or search the whole network."
                  : "Skills become searchable once they are added to the network."
              }
              action={
                query ? (
                  <Link href={`/search?q=${encodeURIComponent(query)}`} className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0">
                    Search the network
                  </Link>
                ) : null
              }
            />
          ) : (
            <div className="space-y-6">
              <p className="type-meta">
                {skills.data.length} {skills.data.length === 1 ? "skill" : "skills"}
                {query ? ` matching “${query}”` : ""}
              </p>
              {groups.map(([category, items], index) => (
                <section key={category} aria-labelledby={`skills-group-${index}`}>
                  <h2 id={`skills-group-${index}`} className="type-section">
                    {category}
                  </h2>
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {items.map((skill) => (
                      <li key={skill.id}>
                        <Link
                          href={`/search?q=${encodeURIComponent(skill.name)}`}
                          className="inline-flex min-h-11 items-center rounded-full border border-border bg-white px-3.5 text-sm font-medium text-foreground shadow-[var(--shadow-xs)] transition-colors hover:border-border-strong hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9"
                        >
                          {skill.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
