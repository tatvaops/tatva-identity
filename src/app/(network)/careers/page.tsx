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
    <div className="space-y-4 sm:space-y-5">
      <section className="passport-directory-hero relative overflow-hidden rounded-lg px-4 py-4 text-white motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500 sm:px-5 sm:py-4">
        <p className="type-micro text-white/55">Careers</p>
        <h1 className="type-display mt-1 max-w-2xl text-[1.35rem] text-white sm:text-[1.55rem]">
          Open roles for the built world.
        </h1>
        <p className="mt-1.5 max-w-xl text-sm leading-6 text-white/70">
          Editorial listings from real organisations — each role keeps a stable apply link you can share.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button asChild className="h-9 bg-brand px-3.5 text-sm text-white hover:bg-brand-hover">
            <Link href="/auth/sign-in?next=/careers">Sign in to apply</Link>
          </Button>
          <Button asChild variant="outline" className="h-9 border-white/30 bg-transparent px-3.5 text-sm text-white hover:bg-white/10">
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
