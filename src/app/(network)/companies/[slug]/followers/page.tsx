import Link from "next/link";
import { notFound } from "next/navigation";
import { PersonCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { EmptyState, QueryNotice } from "@/components/states/empty-state";
import { PageHeader } from "@/components/ui/section";
import { getOrganisationBySlug } from "@/lib/data/network";
import { listOrgFollowers } from "@/lib/data/workspace";

export default async function CompanyFollowersPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const org = await getOrganisationBySlug(slug);
  if (org.meta.error) return <QueryNotice configured={org.meta.configured} error={org.meta.error} />;
  if (!org.data) {
    if (!org.meta.configured) return <QueryNotice configured={false} error={null} />;
    notFound();
  }
  const followers = await listOrgFollowers(org.data.id);
  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        eyebrow="IDENTITI"
        title="Followers"
        body={org.data.name}
        action={
          <Link
            className="inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0"
            href={`/companies/${org.data.slug}`}
          >
            Back to organisation
          </Link>
        }
      />
      {followers.data.length === 0 ? (
        <EmptyState title="No followers yet" body="People who follow this organisation appear here." />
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
