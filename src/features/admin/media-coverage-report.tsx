import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AdminTable, adminDate } from "@/features/admin/admin-chrome";
import type { CheckedImage, MediaCheckResult, MediaEntityReport, MediaMissingRow } from "@/lib/admin/media-coverage-data";
import {
  MEDIA_SAMPLE_MAX,
  coveragePercent,
  formatCoverage,
  type CoverageCounts,
} from "@/lib/admin/media-coverage-metrics";
import { DEMO_DESCRIPTION, DEMO_LABEL } from "@/lib/domain/demo";

const UNAVAILABLE = "Unavailable";

/** Coverage as text first; the bar only repeats the same number for sighted scanning. */
export function MediaCoverageBar({ part, total }: Readonly<{ part: number; total: number }>) {
  const percent = coveragePercent(part, total);
  return (
    <div className="min-w-[9rem]">
      <p className="tabular-nums text-ink">{formatCoverage(part, total)}</p>
      {percent === null ? null : (
        <div aria-hidden="true" className="mt-1 h-1.5 w-full max-w-40 overflow-hidden rounded-full bg-surface-muted ring-1 ring-inset ring-border">
          <div className="h-full rounded-full bg-brand" style={{ width: `${percent}%` }} />
        </div>
      )}
    </div>
  );
}

/**
 * The quiet Demo chip used across the console (as DemoBadge draws it). Not DemoBadge itself: a row
 * here is a demonstration record by id or by the seed manifest, and DemoBadge only checks the id.
 */
function DemonstrationBadge() {
  return (
    // `relative` keeps the sr-only note inside the chip, as in DemoBadge.
    <Badge variant="demo" title={DEMO_DESCRIPTION} className="relative w-fit shrink-0">
      {DEMO_LABEL}
      <span className="sr-only">: {DEMO_DESCRIPTION}</span>
    </Badge>
  );
}

function SplitCell({ counts, primaryLabel }: Readonly<{ counts: CoverageCounts; primaryLabel: string }>) {
  if (counts.total === 0) return <span className="text-muted-foreground">None</span>;
  return (
    <span className="tabular-nums">
      {formatCoverage(counts.withPrimary, counts.total)}
      <span className="sr-only"> with {primaryLabel.toLowerCase()}</span>
    </span>
  );
}

export function MediaCoverageTable({ entities }: Readonly<{ entities: readonly MediaEntityReport[] }>) {
  return (
    <AdminTable
      caption="Image coverage of public records by type"
      headers={["Type", "Public records", "Main image", "Second image", "No image at all", "Real records", "Demonstration records"]}
      minWidthClassName="min-w-[1040px]"
      stickyActions={false}
    >
      {entities.map((entity) => (
        <tr key={entity.key}>
          <th scope="row" className="px-3 py-3 text-left align-top font-normal">
            <Link href={entity.adminListHref} className="font-medium text-ink hover:text-primary">
              {entity.label}
            </Link>
            <p className="max-w-56 text-xs text-muted-foreground">{entity.scope}</p>
            {entity.available && entity.partial ? (
              <p className="mt-1 max-w-56 text-xs text-warning">
                {entity.totalExact
                  ? `Counted on the newest ${entity.summary.total} of ${entity.total} records only.`
                  : `Only the newest 5,000 rows were read; ${entity.summary.total} of them are public. Older records are not counted, so every figure here is a floor.`}
              </p>
            ) : null}
            {entity.available && entity.note ? <p className="mt-1 max-w-56 text-xs text-warning">{entity.note}</p> : null}
          </th>
          {entity.available ? (
            <>
              <td className="px-3 py-3 align-top tabular-nums">{entity.totalExact ? entity.total : `At least ${entity.total}`}</td>
              <td className="px-3 py-3 align-top">
                <p className="type-micro">{entity.primaryLabel}</p>
                <MediaCoverageBar part={entity.summary.withPrimary} total={entity.summary.total} />
              </td>
              <td className="px-3 py-3 align-top">
                {entity.secondaryLabel ? (
                  <>
                    <p className="type-micro">{entity.secondaryLabel}</p>
                    <MediaCoverageBar part={entity.summary.withSecondary} total={entity.summary.total} />
                  </>
                ) : (
                  <span className="text-muted-foreground">Not applicable</span>
                )}
              </td>
              <td className="px-3 py-3 align-top tabular-nums">{formatCoverage(entity.summary.withNone, entity.summary.total)}</td>
              <td className="px-3 py-3 align-top">
                <SplitCell counts={entity.summary.real} primaryLabel={entity.primaryLabel} />
              </td>
              <td className="px-3 py-3 align-top">
                <SplitCell counts={entity.summary.demo} primaryLabel={entity.primaryLabel} />
              </td>
            </>
          ) : (
            <td colSpan={6} className="px-3 py-3 align-top text-muted-foreground">
              {UNAVAILABLE} — {entity.reason ?? "this could not be read from the database just now."} Nothing is assumed; reload to
              try again.
            </td>
          )}
        </tr>
      ))}
    </AdminTable>
  );
}

function missingText(row: MediaMissingRow, entity: MediaEntityReport) {
  const parts: string[] = [];
  if (row.missing.primary) parts.push(entity.primaryLabel);
  if (row.missing.secondary && entity.secondaryLabel) parts.push(entity.secondaryLabel);
  return parts.join(" and ");
}

function missingPageHref(entity: MediaEntityReport, page: number) {
  return `/admin/media-coverage?type=${entity.key}&page=${page}#missing-${entity.key}`;
}

function missingSummary(entity: Extract<MediaEntityReport, { available: true }>) {
  const total = entity.missingTotal;
  const main = entity.primaryLabel.toLowerCase();
  const breakdown = entity.secondaryLabel
    ? `${entity.missingPrimaryTotal} with no ${main} (listed first), ${total - entity.missingPrimaryTotal} missing only a ${entity.secondaryLabel.toLowerCase()}.`
    : `All of them have no ${main}.`;
  const shown =
    total > entity.missing.length
      ? `Showing ${entity.missingFrom} to ${entity.missingFrom + entity.missing.length - 1} of ${total} public records missing an image.`
      : `${total} public ${total === 1 ? "record is" : "records are"} missing an image.`;
  return `${shown} ${breakdown}`;
}

export function MediaMissingSection({ entity }: Readonly<{ entity: MediaEntityReport }>) {
  const id = `missing-${entity.key}`;
  const headingId = `${id}-heading`;
  return (
    <section id={id} aria-labelledby={headingId} className="mt-8 scroll-mt-24">
      <h3 id={headingId} className="text-base font-semibold text-ink">
        {entity.label}
      </h3>
      {!entity.available ? (
        <p className="mt-1 text-sm text-muted-foreground">
          {UNAVAILABLE} — {entity.reason ?? "the list could not be read just now."}
        </p>
      ) : entity.missing.length === 0 ? (
        <p className="mt-1 text-sm text-muted-foreground">
          {entity.summary.total === 0 ? "No public records of this type yet." : "Every public record of this type has its images."}
        </p>
      ) : (
        <>
          <p className="mb-3 mt-1 text-sm text-muted-foreground">{missingSummary(entity)}</p>
          <AdminTable
            caption={`${entity.label} missing an image: no ${entity.primaryLabel.toLowerCase()} first, then newest first`}
            headers={["Record", "Missing", "Created", "Links"]}
            minWidthClassName="min-w-[560px]"
            stickyActions={false}
          >
            {entity.missing.map((row) => (
              <tr key={row.id}>
                <th scope="row" className="px-3 py-2.5 text-left font-normal">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-ink">{row.name}</span>
                    {row.demo ? <DemonstrationBadge /> : null}
                  </div>
                </th>
                <td className="px-3 py-2.5">
                  <Badge variant={row.missing.primary ? "warning" : "muted"}>{missingText(row, entity)}</Badge>
                </td>
                <td className="px-3 py-2.5 text-muted-foreground">{adminDate(row.createdAt)}</td>
                <td className="px-3 py-2.5">
                  <div className="flex flex-col items-start gap-1 whitespace-nowrap">
                    <Link href={row.adminHref} className="font-medium text-ops-link hover:underline">
                      {row.adminLabel}
                      <span className="sr-only">: {row.name}</span>
                    </Link>
                    {row.publicHref ? (
                      <Link href={row.publicHref} className="text-xs text-muted-foreground hover:text-primary hover:underline">
                        Public page
                        <span className="sr-only">: {row.name}</span>
                      </Link>
                    ) : (
                      <span className="text-xs text-muted-foreground">No public link</span>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </AdminTable>
          {entity.missingPages > 1 ? (
            <nav aria-label={`${entity.label} missing an image: pages`} className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <span className="text-muted-foreground">
                Page {entity.missingPageNumber} of {entity.missingPages}
              </span>
              {entity.missingPageNumber > 1 ? (
                <Link href={missingPageHref(entity, entity.missingPageNumber - 1)} className="font-medium text-ops-link hover:underline">
                  Previous 50<span className="sr-only"> {entity.label.toLowerCase()}</span>
                </Link>
              ) : null}
              {entity.missingPageNumber < entity.missingPages ? (
                <Link href={missingPageHref(entity, entity.missingPageNumber + 1)} className="font-medium text-ops-link hover:underline">
                  Next 50<span className="sr-only"> {entity.label.toLowerCase()}</span>
                </Link>
              ) : null}
            </nav>
          ) : null}
        </>
      )}
    </section>
  );
}

function CheckedImagesTable({
  caption,
  rows,
  tone,
}: Readonly<{ caption: string; rows: readonly CheckedImage[]; tone: "danger" | "muted" }>) {
  return (
    <AdminTable caption={caption} headers={["Record", "Image", "Stored path", "Answer", "Link"]} minWidthClassName="min-w-[680px]" stickyActions={false}>
      {rows.map((row) => (
        <tr key={row.url}>
          <th scope="row" className="px-3 py-2.5 text-left font-normal">
            <p className="font-medium text-ink">{row.label}</p>
            <p className="text-xs text-muted-foreground">{row.entity}</p>
          </th>
          <td className="px-3 py-2.5">{row.slot}</td>
          <td className="max-w-72 px-3 py-2.5 font-mono text-xs break-all text-muted-foreground">{row.path}</td>
          <td className="px-3 py-2.5">
            <Badge variant={tone}>
              {row.status === null ? (row.reason ?? "No answer") : row.reason ? `HTTP ${row.status} · ${row.reason}` : `HTTP ${row.status}`}
            </Badge>
          </td>
          <td className="px-3 py-2.5 whitespace-nowrap">
            <Link href={row.adminHref} className="font-medium text-ops-link hover:underline">
              {tone === "danger" ? "Fix in admin" : "Open in admin"}
              <span className="sr-only">: {row.label}</span>
            </Link>
          </td>
        </tr>
      ))}
    </AdminTable>
  );
}

export function MediaCheckPanel({
  check,
  storedMediaCount,
}: Readonly<{ check: MediaCheckResult | null; storedMediaCount: number }>) {
  return (
    <section id="broken-images" aria-labelledby="broken-images-heading" className="mt-10 scroll-mt-24">
      <h2 id="broken-images-heading" className="text-lg font-semibold text-ink">
        Broken-image check
      </h2>
      <p className="mt-1 max-w-2xl text-sm leading-snug text-muted-foreground">
        Asks this project&rsquo;s own storage whether up to {MEDIA_SAMPLE_MAX} stored images still exist, taking them from the
        most recently updated public records (the record&rsquo;s last edit, not the upload date of the image). It only reads;
        nothing is changed. Images hosted anywhere else are never requested, so they count as present above without being
        verified. {storedMediaCount} stored image {storedMediaCount === 1 ? "value is" : "values are"} on public records.
      </p>
      <form action="/admin/media-coverage" method="get" className="mt-3">
        <input type="hidden" name="check" value="1" />
        <Button type="submit" variant="outline">
          {check ? "Run the check again" : "Run broken-image check"}
        </Button>
      </form>
      {check ? (
        <div className="mt-4" role="status">
          <p className="text-sm text-ink">
            Checked {check.checked} {check.checked === 1 ? "image" : "images"} at {adminDate(check.ranAt)}:{" "}
            <strong className="font-semibold">
              {check.broken.length === 0 ? "none confirmed broken" : `${check.broken.length} confirmed broken`}
            </strong>
            {check.inconclusive.length > 0 ? `, ${check.inconclusive.length} without a clear answer` : null}.
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
            {check.checked === 0 ? <li>No image on this project&rsquo;s storage was found to check.</li> : null}
            {check.notSampled > 0 ? <li>{check.notSampled} older stored images were outside the sample and not checked.</li> : null}
            {check.external > 0 ? (
              <li>{check.external} image values point at another host and were not requested, so their state is unknown.</li>
            ) : null}
            {check.unresolved > 0 ? <li>{check.unresolved} stored values could not be turned into a URL.</li> : null}
          </ul>
          {check.broken.length > 0 ? (
            <div className="mt-3">
              <h3 className="mb-2 text-base font-semibold text-ink">Broken: storage says the file is not there</h3>
              <CheckedImagesTable caption="Stored images that storage reports as missing" rows={check.broken} tone="danger" />
            </div>
          ) : null}
          {check.inconclusive.length > 0 ? (
            <div className="mt-4">
              <h3 className="text-base font-semibold text-ink">No clear answer</h3>
              <p className="mb-2 mt-1 max-w-2xl text-sm leading-snug text-muted-foreground">
                Storage did not answer in time, answered with an error of its own, or redirected. This says nothing about the
                image itself; run the check again before changing anything.
              </p>
              <CheckedImagesTable caption="Stored images the check could not confirm either way" rows={check.inconclusive} tone="muted" />
            </div>
          ) : null}
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">Not run yet on this view. The report above loads without it so the page stays fast.</p>
      )}
    </section>
  );
}
