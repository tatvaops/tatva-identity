import Link from "next/link";
import { ServiceCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { EmptyState, QueryNotice } from "@/components/states/empty-state";
import { PageHeader } from "@/components/ui/section";
import { Button } from "@/components/ui/button";
import { getCachedServices } from "@/lib/data/network";
import { hardDirectoryError } from "@/lib/data/query";

export const revalidate = 60;

export default async function ServicesPage() {
  const services = await getCachedServices();
  const noticeError = hardDirectoryError(services.meta, services.data.length);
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
      <QueryNotice configured={services.meta.configured} error={noticeError} />
      {noticeError ? null : services.data.length === 0 ? (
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
