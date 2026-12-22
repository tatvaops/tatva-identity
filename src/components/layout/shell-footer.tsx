"use client";

/**
 * The site footer of the member shell (feature discovery-member-nav), on public pages only:
 * the same directory groups as Explore, people first, the Tatva apps (while the launcher switch
 * is on) and the Demo note the home page carries.
 * Member pages (inbox, notifications, settings...) have no marketing footer.
 */
import Link from "next/link";
import { IdentitiLockup } from "@/components/brand/identiti-mark";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { SINGLE_BOARD_FEATURE, exploreGroups } from "@/components/layout/shell-nav";
import { useTatvaAppLinks } from "@/components/layout/tatva-ecosystem-launcher";
import { SURFACE_FLAGS } from "@/lib/features/surfaces";

/**
 * The footer's directory columns, built from exploreGroups: this footer and the home page's
 * footer both use it, so there is one set of footer links.
 */
export function FooterDirectoryNav() {
  const hirePages = useFeature(SURFACE_FLAGS.hirePages);
  const singleBoard = useFeature(SINGLE_BOARD_FEATURE);
  const groups = exploreGroups({ hirePages, singleBoard, includeFeed: true });
  return (
    <nav aria-label="Footer" className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
      {groups.map((group) => (
        <div key={group.id} className="min-w-0">
          <h2 className="type-micro">{group.title}</h2>
          <ul className="mt-1.5 sm:mt-2.5">
            {group.links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="inline-flex min-h-11 items-center text-sm text-text-secondary underline-offset-4 transition-colors duration-150 hover:text-foreground hover:underline focus-visible:text-foreground focus-visible:underline focus-visible:outline-none motion-reduce:transition-none sm:min-h-8"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/**
 * The other Tatva apps (IDENTITI itself is left out), each opening in a new tab, with Ops on
 * this deployment's TatvaOps stack. Nothing while the launcher switch is off, or outside a shell
 * that knows the stack.
 */
export function FooterTatvaApps() {
  const apps = useTatvaAppLinks();
  if (apps.length === 0) return null;
  return (
    <nav
      aria-label="Tatva apps"
      className="mt-7 flex flex-col gap-1.5 border-t border-border pt-4 sm:flex-row sm:items-center sm:gap-6"
    >
      <h2 className="type-micro shrink-0">Tatva apps</h2>
      <ul className="flex min-w-0 flex-wrap gap-x-5">
        {apps.map((app) => (
          <li key={app.id}>
            <a
              href={app.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 text-sm text-text-secondary underline-offset-4 transition-colors duration-150 hover:text-foreground hover:underline focus-visible:text-foreground focus-visible:underline focus-visible:outline-none motion-reduce:transition-none sm:min-h-8"
            >
              {app.name}
              {app.soon ? <span className="text-xs text-muted-foreground">Soon</span> : null}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function ShellFooter() {
  return (
    <footer className="mt-6 border-t border-border bg-white sm:mt-10 print:hidden">
      <div className="w-full px-4 py-8 md:px-6 md:py-10 lg:px-8">
        <div className="grid gap-7 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] lg:gap-12">
          <div>
            <IdentitiLockup size="footer" />
            <p className="mt-3 max-w-xs text-[13px] leading-5 text-muted-foreground">
              Professional identity and labelled proof for the built world.
            </p>
          </div>
          <FooterDirectoryNav />
        </div>
        <FooterTatvaApps />
        <p className="mt-7 border-t border-border pt-4 text-[13px] leading-5 text-muted-foreground">
          Records marked Demo are demonstration data that show how IDENTITI works. They are not real people, companies,
          projects or openings.
        </p>
      </div>
    </footer>
  );
}
