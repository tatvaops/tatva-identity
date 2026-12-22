import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { listPageHref, pageCount, pagePastEnd, resultCountLabel } from "@/components/layout/page-count";

export function SkipLink({ label }: { label: string }) {
  return (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-brand focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:text-white focus:shadow-[0_8px_24px_-8px_rgb(15_23_42/0.4)] focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-brand"
    >
      {label}
    </a>
  );
}

const PAGER_LINK =
  "inline-flex min-h-11 items-center gap-1 rounded-full border border-border bg-white px-3.5 font-medium text-foreground shadow-[0_1px_2px_rgb(15_23_42/0.05)] transition-[border-color,background-color,color] duration-150 ease-out hover:border-border-strong hover:bg-[color-mix(in_srgb,var(--foreground)_2.5%,white)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none sm:min-h-9 [&_svg]:size-4 [&_svg]:text-muted-foreground";

/**
 * Previous / Next pager for a server-rendered list.
 * With `total` (records matching the current filters) and `pageSize` it reads
 * "Page 1 of 3 · 53 results". Without `pageSize` the page count is unknown, so it reads
 * "Page 1 · 53 results"; without `total` just "Page 1".
 * Past the last page it renders nothing: the list's own message there links to the first page.
 */
export function PageNav({
  path,
  page,
  hasMore,
  params,
  total,
  pageSize,
}: {
  path: string;
  page: number;
  hasMore: boolean;
  params?: Record<string, string | undefined>;
  /** Records matching the current filters, across all pages. */
  total?: number;
  /** Records per page. Needed, with `total`, to show the number of pages. */
  pageSize?: number;
}) {
  if (page <= 1 && !hasMore) return null;
  if (pagePastEnd({ page, total, pageSize })) return null;
  const pages = pageCount({ page, total, pageSize });
  const hrefFor = (nextPage: number) => listPageHref(path, params, nextPage);
  return (
    <nav
      className="mt-4 flex items-center justify-between gap-3 pt-1 text-sm sm:mt-5"
      aria-label="Pagination"
    >
      {page > 1 ? (
        <Link className={PAGER_LINK} href={hrefFor(page - 1)} rel="prev">
          <ChevronLeft aria-hidden />
          Previous
        </Link>
      ) : (
        <span />
      )}
      <p className="min-w-0 text-center leading-5 text-muted-foreground tabular-nums">
        <span className="whitespace-nowrap">
          Page <span className="font-medium text-foreground">{page}</span>
          {pages === null ? null : <> of {pages}</>}
        </span>
        {typeof total === "number" ? (
          // On a phone the count drops to its own line, so the three items never crowd.
          <span className="block whitespace-nowrap text-[13px] sm:inline sm:text-sm">
            <span className="max-sm:hidden"> · </span>
            {resultCountLabel(total)}
          </span>
        ) : null}
      </p>
      {hasMore ? (
        <Link className={PAGER_LINK} href={hrefFor(page + 1)} rel="next">
          Next
          <ChevronRight aria-hidden />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
