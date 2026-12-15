import Link from "next/link";
import { CompanyDirectory } from "@/features/company/company-directory";
import { Button } from "@/components/ui/button";
import { DirectoryMasthead } from "@/features/identiti/directory-masthead";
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
      <DirectoryMasthead
        micro="Companies"
        title="Business passports"
        body="Employers, contractors, service brands and product brands, each on the page that matches its public kind."
      >
        <Button asChild className="bg-white text-ink shadow-none hover:bg-white/90">
          <Link href="/companies/new">Create organisation</Link>
        </Button>
      </DirectoryMasthead>
      <CompanyDirectory query={q} type={type} page={parsePageParam(page)} />
    </div>
  );
}
