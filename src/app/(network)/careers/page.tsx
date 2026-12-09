import type { Metadata } from "next";
import Link from "next/link";
import { JobsView } from "@/features/jobs/jobs-gigs";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Careers",
  description: "Open roles across construction, interiors, manufacturing and allied organisations on Tatva IDENTITI.",
  alternates: { canonical: "/careers" },
};

export const revalidate = 60;

export default async function CareersPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ city?: string; type?: string; page?: string }>;
}>) {
  const { city, type, page } = await searchParams;
  return (
    <div className="space-y-8">
      <section className="passport-directory-hero relative -mx-3 overflow-hidden px-5 py-12 text-white sm:-mx-6 sm:px-8 sm:py-14">
        <p className="font-display text-[13px] font-semibold tracking-[0.18em] text-white/75">Tatva IDENTITI</p>
        <p className="type-micro mt-2 text-white/55">Careers</p>
        <h1 className="type-display mt-4 max-w-2xl text-3xl text-white sm:text-[2.35rem]">
          Open roles for the built world.
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-7 text-white/72 sm:text-[15px]">
          Editorial listings from real organisations — each role keeps a stable apply link you can share on job boards.
          No hidden scores; skill overlap is named when you are signed in.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Button asChild className="h-11 bg-white text-ink hover:bg-white/90">
            <Link href="/auth/sign-in?next=/careers">Sign in to apply</Link>
          </Button>
          <Button asChild variant="outline" className="h-11 border-white/30 bg-transparent text-white hover:bg-white/10">
            <Link href="/professionals">Build your passport</Link>
          </Button>
        </div>
      </section>
      <JobsView
        city={city}
        employmentType={type}
        page={Number.parseInt(page ?? "1", 10) || 1}
        basePath="/careers"
      />
    </div>
  );
}
