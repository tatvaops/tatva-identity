import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex min-h-[52vh] flex-col items-center justify-center gap-2 px-4 text-center focus:outline-none motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500 sm:min-h-[56vh] sm:gap-2.5"
    >
      <p className="type-micro text-brand">Tatva</p>
      <p className="type-display text-[2.25rem] tracking-[0.02em] text-foreground sm:text-[2.75rem]">IDENTITI</p>
      <h1 className="mt-1.5 text-lg font-semibold tracking-tight text-foreground sm:text-xl">
        Couldn&apos;t find that page
      </h1>
      <p className="max-w-md text-sm leading-6 text-text-secondary">
        The address may have changed, or the record is no longer public.
      </p>
      <div className="mt-2.5 flex flex-wrap justify-center gap-2">
        <Button asChild>
          <Link href="/search">Search the network</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href="/">Discover</Link>
        </Button>
      </div>
    </main>
  );
}
