import Link from "next/link";
import { GigsView } from "@/features/jobs/jobs-gigs";
import { Button } from "@/components/ui/button";
import { DirectoryMasthead } from "@/features/identiti/directory-masthead";

export const revalidate = 60;

export default async function GigsPage({
  searchParams,
}: {
  searchParams: Promise<{ city?: string; trade?: string; q?: string; page?: string }>;
}) {
  const { city, trade, q, page } = await searchParams;
  return (
    <div>
      <DirectoryMasthead
        micro="Gigs"
        title="Shift and day work"
        body="Trade, shift, seats, site and pay, from organisations on IDENTITI."
      >
        <Button asChild className="bg-white text-ink shadow-none hover:bg-white/90">
          <Link href="/gigs/create">Post a gig</Link>
        </Button>
      </DirectoryMasthead>
      <GigsView city={city} trade={trade} query={q} page={Number.parseInt(page ?? "1", 10) || 1} />
    </div>
  );
}
