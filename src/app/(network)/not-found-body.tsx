import Link from "next/link";
import { ArrowRight, Compass, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusPage } from "@/components/ui/status-page";

/** Same names and addresses as the header and footer navigation. */
const QUICK_LINKS = [
  { href: "/professionals", label: "Professionals" },
  { href: "/service-brands", label: "Service brands" },
  { href: "/careers", label: "Careers" },
  { href: "/projects", label: "Projects" },
] as const;

/**
 * The "Page not found" message with the network search box and directory links.
 * Only the body: no <main>, no header, no wordmark. The caller supplies the page
 * chrome (the (network) layout's AppShell, or the shell the root not-found builds).
 */
export function NotFoundBody({ titleId = "not-found-title" }: Readonly<{ titleId?: string }>) {
  return (
    <StatusPage
      icon={Compass}
      eyebrow="Error 404"
      titleId={titleId}
      title="Page not found"
      description="The address may have changed, or the record is no longer public. Search the network or jump to a directory."
    >
      <form
        action="/search"
        method="get"
        role="search"
        aria-label="Search the network"
        className="mx-auto flex w-full max-w-md items-center gap-2"
      >
        {/* Same field as the /search page box: white, 48px, 12px radius, icon inside. */}
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <label htmlFor="not-found-search" className="sr-only">
            Search people, companies, jobs and projects
          </label>
          <Input
            id="not-found-search"
            name="q"
            type="search"
            placeholder="Search the network"
            enterKeyHint="search"
            autoComplete="off"
            className="h-12 rounded-xl bg-white pl-10 text-left text-[15px]"
          />
        </div>
        <Button type="submit" variant="secondary" className="h-12 shrink-0 rounded-xl px-4 sm:h-12 sm:px-5">
          Search
        </Button>
      </form>
      <nav aria-label="Directories" className="mt-5 flex flex-wrap items-center justify-center gap-x-1 gap-y-1 text-sm">
        {QUICK_LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="inline-flex min-h-11 items-center rounded-full px-3 font-medium text-text-secondary transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--foreground)_5%,transparent)] hover:text-foreground motion-reduce:transition-none sm:min-h-9"
          >
            {link.label}
          </Link>
        ))}
        <Link
          href="/"
          className="group inline-flex min-h-11 items-center gap-1 rounded-full px-3 font-medium text-brand underline-offset-4 hover:underline sm:min-h-9"
        >
          Go to Discover
          <ArrowRight
            className="size-4 transition-transform duration-150 group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
            aria-hidden
          />
        </Link>
      </nav>
    </StatusPage>
  );
}
