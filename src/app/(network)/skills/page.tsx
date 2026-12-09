import Link from "next/link";
import {
  DirectoryList,
  DirectoryListItem,
  DirectoryMeta,
  DirectoryTrailing,
  DIRECTORY_ROW_LINKED,
  DIRECTORY_STRETCH,
  DIRECTORY_TITLE,
} from "@/components/cards/directory-list";
import { EmptyState, QueryNotice } from "@/components/states/empty-state";
import { PageHeader } from "@/components/ui/section";
import { listSkillsCatalog } from "@/lib/data/network";
import { cn } from "@/lib/utils";

export default async function SkillsPage() {
  const skills = await listSkillsCatalog();
  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        eyebrow="IDENTITI"
        title="Skills"
        body="Searchable skills used across passports and openings on the network."
      />
      <QueryNotice configured={skills.meta.configured} error={skills.meta.error} />
      {skills.data.length === 0 ? (
        <EmptyState title="No skills yet" body="Skills become searchable once they are added to the network." />
      ) : (
        <DirectoryList>
          {skills.data.map((s) => (
            <DirectoryListItem key={s.id}>
              <article className={DIRECTORY_ROW_LINKED}>
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/search?q=${encodeURIComponent(s.name)}`}
                    className={cn(DIRECTORY_TITLE, DIRECTORY_STRETCH)}
                  >
                    {s.name}
                  </Link>
                  <DirectoryMeta items={[s.category]} />
                </div>
                <DirectoryTrailing />
              </article>
            </DirectoryListItem>
          ))}
        </DirectoryList>
      )}
    </div>
  );
}
