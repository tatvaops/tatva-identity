import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { PersonCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { EmptyState, QueryNotice } from "@/components/states/empty-state";
import { InitialsAvatar, orgInitials } from "@/components/identity/visuals";
import { hueFromId } from "@/lib/domain/passport-strength";
import { getOrganisationBySlug } from "@/lib/data/network";
import { listOrgFollowers } from "@/lib/data/workspace";
import type { Metadata } from "next";

/** A list of people, not a landing page: named in the tab, kept out of search indexes. */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const org = await getOrganisationBySlug(slug);
  return { title: org.data ? `Followers of ${org.data.name}` : "Followers", robots: { index: false, follow: true } };
}

export default async function CompanyFollowersPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const org = await getOrganisationBySlug(slug);
  if (org.meta.error) return <QueryNotice configured={org.meta.configured} error={org.meta.error} variant="page" />;
  if (!org.data) {
    if (!org.meta.configured) return <QueryNotice configured={false} error={null} variant="page" />;
    notFound();
  }
  const followers = await listOrgFollowers(org.data.id);
  const count = followers.data.length;
  // A failed or unconfigured query returns an empty list: never present that as "no followers".
  const failed = Boolean(followers.meta.error) || !followers.meta.configured;
  return (
    <div className="content-wrap space-y-4 sm:space-y-5">
      <header className="flex flex-col gap-2 rounded-xl border border-border bg-white p-3.5 shadow-[var(--shadow-xs)] sm:flex-row sm:items-center sm:gap-4 sm:p-4">
        <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
          <InitialsAvatar
            initials={orgInitials(org.data.name)}
            hue={hueFromId(org.data.id)}
            size={56}
            src={org.data.logoPath}
            className="shrink-0 rounded-lg bg-white ring-2 ring-white shadow-sm"
          />
          <div className="min-w-0 flex-1">
            <p className="type-micro break-words text-brand">{org.data.name}</p>
            <h1 className="type-display mt-0.5 text-[1.45rem] text-foreground sm:text-[1.7rem]">Followers</h1>
            {failed ? null : (
              <p className="mt-0.5 text-sm text-text-secondary">
                {count === 0
                  ? "No followers to show yet."
                  : `Showing ${count} ${count === 1 ? "follower" : "followers"} of this organisation.`}
              </p>
            )}
          </div>
        </div>
        <Link
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 self-start border-t border-border pt-1 text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:w-full sm:min-h-0 sm:self-center sm:border-0 sm:pt-0"
          href={`/companies/${org.data.slug}`}
        >
          <ArrowLeft className="size-4" aria-hidden />
          Back to organisation
        </Link>
      </header>
      {failed ? (
        <QueryNotice configured={followers.meta.configured} error={followers.meta.error} variant="inline" />
      ) : count === 0 ? (
        <EmptyState
          title="No followers yet"
          body="People who follow this organisation appear here. Follow it from the organisation page to stay updated."
          action={
            <Link href={`/companies/${org.data.slug}`} className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0">
              View the organisation page
            </Link>
          }
        />
      ) : (
        <DirectoryList>
          {followers.data.map((person) => (
            <DirectoryListItem key={person.id}>
              <PersonCard profile={person} />
            </DirectoryListItem>
          ))}
        </DirectoryList>
      )}
    </div>
  );
}
