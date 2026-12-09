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
    <div className="space-y-5 sm:space-y-6">
      <section className="passport-directory-hero relative -mx-3 overflow-hidden px-4 py-6 text-white motion-safe:animate-in motion-safe:fade-in motion-safe:duration-700 sm:-mx-6 sm:px-7 sm:py-8">
        <p className="font-display text-[13px] font-semibold tracking-[0.18em] text-white/75">Tatva</p>
        <p className="type-display mt-1 text-[2.15rem] tracking-[0.02em] text-white sm:mt-1.5 sm:text-[2.65rem]">IDENTITI</p>
        <p className="type-micro mt-2.5 text-white/55 sm:mt-3">Careers</p>
        <h1 className="mt-1.5 max-w-2xl text-[1.2rem] font-semibold leading-snug tracking-tight text-white/92 sm:text-[1.4rem]">
          Open roles for the built world.
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-white/70 sm:text-[15px] sm:leading-7">
          Editorial listings from real organisations — each role keeps a stable apply link you can share.
        </p>
        <div className="mt-3.5 flex flex-wrap gap-2.5 sm:mt-4 sm:gap-3">
          <Button asChild className="h-11 bg-brand text-white hover:bg-brand-hover sm:h-10">
            <Link href="/auth/sign-in?next=/careers">Sign in to apply</Link>
          </Button>
          <Button asChild variant="outline" className="h-11 border-white/30 bg-transparent text-white hover:bg-white/10 sm:h-10">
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
