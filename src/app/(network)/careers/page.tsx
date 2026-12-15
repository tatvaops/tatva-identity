import type { Metadata } from "next";
import Link from "next/link";
import { JobsView } from "@/features/jobs/jobs-gigs";
import { Button } from "@/components/ui/button";
import { DirectoryMasthead } from "@/features/identiti/directory-masthead";
import { parseEasyApply, parseEmploymentType } from "@/lib/domain/opening-filters";

export const metadata: Metadata = {
  title: "Careers",
  description: "Open roles across construction, interiors, manufacturing and allied organisations on Tatva IDENTITI.",
  alternates: { canonical: "/careers" },
};

export const revalidate = 60;

export default async function CareersPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ city?: string; type?: string; q?: string; easy?: string; page?: string }>;
}>) {
  const { city, type, q, easy, page } = await searchParams;
  return (
    <div>
      <DirectoryMasthead
        micro="Careers"
        title="Open roles for the built world"
        body="Each role keeps a stable apply link you can share. Gigs stay on their own board."
      >
        <div className="flex flex-wrap gap-2">
          <Button asChild className="bg-white text-ink shadow-none hover:bg-white/90">
            <Link href="/professionals">Build your passport</Link>
          </Button>
          <Button asChild variant="outline" className="border-white/25 bg-transparent text-white hover:bg-white/10">
            <Link href="/jobs">All jobs</Link>
          </Button>
        </div>
      </DirectoryMasthead>
      <JobsView
        city={city}
        employmentType={parseEmploymentType(type)}
        query={q}
        easyApply={parseEasyApply(easy)}
        page={Number.parseInt(page ?? "1", 10) || 1}
        basePath="/careers"
      />
    </div>
  );
}
