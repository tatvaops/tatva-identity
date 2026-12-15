import Link from "next/link";
import { JobsView } from "@/features/jobs/jobs-gigs";
import { Button } from "@/components/ui/button";
import { DirectoryMasthead } from "@/features/identiti/directory-masthead";
import { parseEasyApply, parseEmploymentType } from "@/lib/domain/opening-filters";

export const revalidate = 60;

export default async function JobsPage({
  searchParams,
}: {
  searchParams: Promise<{ city?: string; type?: string; q?: string; easy?: string; page?: string }>;
}) {
  const { city, type, q, easy, page } = await searchParams;
  return (
    <div>
      <DirectoryMasthead
        micro="Jobs"
        title="Permanent and contract roles"
        body="Openings from real organisations. Gigs stay on their own board."
      >
        <Button asChild className="bg-white text-ink shadow-none hover:bg-white/90">
          <Link href="/jobs/create">Post a job</Link>
        </Button>
      </DirectoryMasthead>
      <JobsView
        city={city}
        employmentType={parseEmploymentType(type)}
        query={q}
        easyApply={parseEasyApply(easy)}
        page={Number.parseInt(page ?? "1", 10) || 1}
      />
    </div>
  );
}
