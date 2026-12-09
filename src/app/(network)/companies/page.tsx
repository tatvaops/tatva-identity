import Link from "next/link";
import { CompanyDirectory } from "@/features/company/company-directory";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/section";
import { parsePageParam } from "@/lib/data/query";

export const revalidate = 60;

export default async function CompaniesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string; page?: string }>;
}) {
  const { q, type, page } = await searchParams;
  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        eyebrow="IDENTITI"
        title="Companies"
        body="Published business passports across employers, vendors, and brands."
        action={
          <Button asChild className="h-11 sm:h-9">
            <Link href="/companies/new">Create organisation</Link>
          </Button>
        }
      />
      <CompanyDirectory query={q} type={type} page={parsePageParam(page)} />
    </div>
  );
}
