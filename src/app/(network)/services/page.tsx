import Link from "next/link";
import { ServiceCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem } from "@/components/cards/directory-list";
import { EmptyState, QueryNotice } from "@/components/states/empty-state";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { DirectoryMasthead } from "@/features/identiti/directory-masthead";
import { getCachedServices } from "@/lib/data/network";
import { hardDirectoryError } from "@/lib/data/query";

export const revalidate = 60;

export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const query = q?.trim().slice(0, 80) || undefined;
  const services = await getCachedServices(query);
  const noticeError = hardDirectoryError(services.meta, services.data.length);
  return (
    <div className="space-y-4 sm:space-y-5">
      <DirectoryMasthead
        micro="Services"
        title="What organisations provide"
        body="Catalogues published on live business passports. Each row names the organisation behind it."
      >
        <Button asChild variant="outline" className="border-white/30 bg-transparent text-white hover:bg-white/10">
          <Link href="/companies/new">Add a business catalogue</Link>
        </Button>
      </DirectoryMasthead>
      <QueryNotice configured={services.meta.configured} error={noticeError} />
      {noticeError ? null : (
        <>
          <form method="get" role="search" aria-label="Search services" className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label className="sr-only" htmlFor="service-q">
              Search services
            </label>
            <Input
              id="service-q"
              name="q"
              type="search"
              defaultValue={query}
              placeholder="Service name"
              className="h-11 sm:max-w-sm sm:h-10"
            />
            <button
              type="submit"
              className="pressable inline-flex h-11 items-center justify-center rounded-full bg-brand px-4 text-sm font-medium text-primary-foreground shadow-[var(--shadow-cta)] hover:bg-brand-hover sm:h-10"
            >
              Search
            </button>
            {query ? (
              <Link href="/services" className="inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline sm:min-h-0">
                Clear
              </Link>
            ) : null}
          </form>
          {services.data.length === 0 ? (
            <EmptyState
              title={query ? "No matching services" : "No services yet"}
              body={
                query
                  ? "No published catalogue matches that name."
                  : "Organisation service catalogues appear here when published."
              }
            />
          ) : (
            <DirectoryList aria-label="Services">
              {services.data.map((service) => (
                <DirectoryListItem key={service.id}>
                  <ServiceCard service={service} />
                </DirectoryListItem>
              ))}
            </DirectoryList>
          )}
        </>
      )}
    </div>
  );
}
