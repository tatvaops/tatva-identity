import { JournalsFeedView, JournalsMasthead } from "@/features/journals/journals-feed";
import { MyJournalsSection } from "@/features/journals/my-journals";
import { QueryNotice } from "@/components/states/empty-state";
import {
  getCachedSiteJournals,
  getSiteJournalDirectory,
  listMyJournalInvitations,
  listMyJournals,
} from "@/lib/data/site-journals";
import { getAuthContext, hardDirectoryError } from "@/lib/data/query";
import { firstParam } from "@/lib/data/list-guards";
import { isFeatureEnabled } from "@/lib/features/flags";
import { SAMPLE_FOLD_FEATURE, partitionSamples } from "@/lib/domain/sample-records";
import {
  JOURNAL_DIRECTORY_LIMIT,
  liveJournalPulse,
  orderJournalsByActivity,
  startJournalHref,
  type HealthUi,
  type SiteJournalProject,
} from "@/lib/domain/site-journal";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Site journals",
  description:
    "Weekly progress records kept by the people building construction, interiors and manufacturing sites: what changed, site photos and risk.",
};

export const revalidate = 60;

/** Sample journals in a steady order: "Demonstration journal 2" before "Demonstration journal 12". */
function byTitle(a: SiteJournalProject, b: SiteJournalProject) {
  return a.title.localeCompare(b.title, "en", { numeric: true, sensitivity: "base" });
}

export default async function JournalsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<Record<"q" | "city" | "projectType" | "risk", string | string[] | undefined>>;
}>) {
  const raw = await searchParams;
  // A repeated parameter (?q=a&q=b) arrives as an array: the first value is used, trimmed and capped.
  const q = firstParam(raw.q);
  const city = firstParam(raw.city);
  const projectType = firstParam(raw.projectType);
  const risk = firstParam(raw.risk, 20);
  const riskFilter =
    risk === "stable" || risk === "watch" || risk === "risk" || risk === "all" ? (risk as HealthUi | "all") : undefined;
  const session = await getAuthContext();
  const signedIn = Boolean(session.userId);
  const [directory, mine, invitations, foldSamples] = await Promise.all([
    getSiteJournalDirectory({ q, city, projectType, risk: riskFilter }),
    signedIn ? listMyJournals() : null,
    signedIn ? listMyJournalInvitations() : null,
    isFeatureEnabled(SAMPLE_FOLD_FEATURE),
  ]);
  const journals = directory.journals.data;
  const directoryError = hardDirectoryError(directory.meta, journals.length);

  // Not configured, or the read failed: the heading and one notice, never an empty directory.
  if (!directory.meta.configured || directoryError) {
    return (
      <div className="min-w-0">
        <JournalsMasthead
          startHref={startJournalHref(signedIn)}
          startLabel="Start a site journal"
          startTone={signedIn ? "primary" : "quiet"}
          showPlus={signedIn}
        />
        <QueryNotice configured={directory.meta.configured} error={directoryError} variant="inline" />
      </div>
    );
  }

  // Masthead statistics describe the whole directory whatever the filters, and count live
  // journals only. The full list is the same cached read the directory just used. A list cut
  // short at the loader's limit would understate the network, so it gives no numbers.
  const narrowed = Boolean(q || city || projectType || (riskFilter && riskFilter !== "all"));
  const everything = narrowed ? await getCachedSiteJournals() : directory.journals;
  const pulse =
    everything.meta.error || everything.data.length >= JOURNAL_DIRECTORY_LIMIT ? null : liveJournalPulse(everything.data);

  // Machine-made sample journals fold under the list (switch "discovery-sample-fold"); off, they stay inline.
  const { primary, samples } = partitionSamples(journals, { enabled: foldSamples });

  return (
    <JournalsFeedView
      journals={orderJournalsByActivity(primary)}
      samples={[...samples].sort(byTitle)}
      cities={directory.facets.cities}
      types={directory.facets.types}
      pulse={pulse}
      signedIn={signedIn}
      filters={{ q, city, projectType, risk }}
      mine={signedIn ? <MyJournalsSection journals={mine?.data ?? []} invitations={invitations?.data ?? []} /> : null}
    />
  );
}
