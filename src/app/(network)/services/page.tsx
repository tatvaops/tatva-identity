import Link from "next/link";
import { ServiceCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { EmptyState, QueryNotice } from "@/components/states/empty-state";
import { PageHeader } from "@/components/ui/section";
import { Button } from "@/components/ui/button";
import { listAllServices } from "@/lib/data/network";

export const revalidate = 60;

export default async function ServicesPage() {
  const services = await listAllServices();
  return (
    <div>
      <PageHeader
        eyebrow="IDENTITI"
        title="Services"
        body="What organisations actually provide — catalogues from live business passports."
        action={
          <Button variant="outline" asChild>
            <Link href="/companies/new">Add a business catalogue</Link>
          </Button>
        }
      />
      <QueryNotice configured={services.meta.configured} error={services.meta.error} />
      {services.data.length === 0 ? (
        <EmptyState title="No services yet" body="Organisation service catalogues appear here when published." />
      ) : (
        <DirectoryList>
          {services.data.map((s) => (
            <DirectoryListItem key={s.id}>
              <ServiceCard service={s} />
            </DirectoryListItem>
          ))}
        </DirectoryList>
      )}
    </div>
  );
}
