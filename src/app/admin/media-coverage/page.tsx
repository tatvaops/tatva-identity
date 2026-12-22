import type { Metadata } from "next";
import { AdminHeader, AdminSectionNav, AdminStat } from "@/features/admin/admin-chrome";
import { MediaCheckPanel, MediaCoverageTable, MediaMissingSection } from "@/features/admin/media-coverage-report";
import { requireOperatorPage } from "@/lib/admin/access";
import { loadMediaCoverage } from "@/lib/admin/media-coverage-data";
import { coveragePercent, headlineCoverage, parsePageParam } from "@/lib/admin/media-coverage-metrics";

export const metadata: Metadata = { title: "Media coverage" };
export const dynamic = "force-dynamic";

export default async function AdminMediaCoveragePage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ check?: string | string[]; type?: string | string[]; page?: string | string[] }>;
}>) {
  await requireOperatorPage("/admin/media-coverage");
  const params = await searchParams;
  const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const runCheck = one(params.check) === "1";
  // ?type=people&page=2 pages one type's missing-image list beyond its first 50 rows.
  const report = await loadMediaCoverage({ runCheck, missingType: one(params.type) ?? null, missingPage: parsePageParam(one(params.page)) });

  if (!report) {
    return (
      <div>
        <AdminHeader title="Media coverage" body="Where real photos, logos and covers are missing or broken on public pages." />
        <p className="border border-border bg-surface px-3 py-2 text-sm text-muted-foreground" role="status">
          Unavailable — the report could not be loaded. No numbers are shown rather than guessed.
        </p>
      </div>
    );
  }

  return (
    <div>
      <AdminHeader
        title="Media coverage"
        body="Where real photos, logos and covers are missing or broken on public pages. Counts are read from the records themselves; hidden, unpublished and restricted records are left out."
      />
      <AdminSectionNav
        items={[
          { href: "#coverage", label: "Coverage" },
          ...report.entities.map((entity) => ({ href: `#missing-${entity.key}`, label: `Missing: ${entity.label}` })),
          { href: "#broken-images", label: "Broken images" },
        ]}
      />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {report.entities.map((entity) => {
          if (!entity.available) {
            return <AdminStat key={entity.key} label={`${entity.label}: ${entity.primaryLabel.toLowerCase()}`} value="Unavailable" hint="Could not be read" />;
          }
          // Real records lead the tile; demonstration rows are named in the hint, never blended into the number.
          const headline = headlineCoverage(entity.summary);
          const { counts } = headline;
          const percent = coveragePercent(counts.withPrimary, counts.total);
          const missing = counts.total - counts.withPrimary;
          const basis =
            headline.basis === "demonstration"
              ? "Demonstration records only"
              : headline.demoExcluded > 0
                ? `Real records · ${headline.demoExcluded} demonstration counted separately`
                : "Real records";
          return (
            <AdminStat
              key={entity.key}
              label={`${entity.label}: ${entity.primaryLabel.toLowerCase()}`}
              value={percent === null ? "No records" : `${percent}%`}
              hint={percent === null ? "Nothing public yet" : `${counts.withPrimary} of ${counts.total} · ${missing} missing · ${basis}`}
              href={`#missing-${entity.key}`}
              tone={percent === null ? "default" : missing === 0 ? "ok" : "warn"}
            />
          );
        })}
      </div>

      {report.seedEnabled === null ? (
        <p className="mb-3 border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950" role="status">
          The demonstration-data setting could not be read, so demonstration records are included below whether or not visitors
          can see them.
        </p>
      ) : report.seedEnabled ? (
        <p className="mb-3 text-sm text-muted-foreground">
          Demonstration data is switched on, so demonstration records are public and counted. They are split out in their own
          column and labelled in every list.
        </p>
      ) : (
        <p className="mb-3 text-sm text-muted-foreground">
          Demonstration data is switched off, so demonstration records are not public and are left out of this report.
        </p>
      )}
      {report.visibilityUnknown ? (
        <p className="mb-3 border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950" role="status">
          Demonstration data is switched off, but the demonstration manifest could not be read in full. Without it this report
          cannot tell which records visitors can see, so every type is shown as Unavailable instead of a guessed count. Reload
          to try again.
        </p>
      ) : report.manifestAvailable ? null : (
        <p className="mb-3 border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950" role="status">
          The demonstration manifest could not be read in full. The real / demonstration split below falls back to the reserved
          demonstration id pattern.
        </p>
      )}

      <section id="coverage" aria-labelledby="coverage-heading" className="scroll-mt-24">
        <h2 id="coverage-heading" className="mb-3 text-lg font-semibold text-ink">
          Coverage by type
        </h2>
        <MediaCoverageTable entities={report.entities} />
      </section>

      <section aria-labelledby="missing-heading" className="mt-10">
        <h2 id="missing-heading" className="text-lg font-semibold text-ink">
          Records missing an image
        </h2>
        <p className="mt-1 max-w-2xl text-sm leading-snug text-muted-foreground">
          50 public records per type at a time. Records with no main image (photo, logo or cover) come first, then records
          missing only the second image, newest first within each group. Add a real photo, logo or cover from the
          record&rsquo;s admin page; never a stock image.
        </p>
        {report.entities.map((entity) => (
          <MediaMissingSection key={entity.key} entity={entity} />
        ))}
      </section>

      <MediaCheckPanel check={report.check} storedMediaCount={report.storedMediaCount} />
    </div>
  );
}
