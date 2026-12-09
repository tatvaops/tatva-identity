import { JournalsFeedView } from "@/features/journals/journals-feed";
import { MyJournalsSection } from "@/features/journals/my-journals";
import { QueryNotice } from "@/components/states/empty-state";
import { getSiteJournalDirectory, listMyJournalInvitations, listMyJournals } from "@/lib/data/site-journals";
import { getAuthContext } from "@/lib/data/query";
import type { HealthUi } from "@/lib/domain/site-journal";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Site journals" };

export const revalidate = 60;

export default async function JournalsPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ q?: string; city?: string; projectType?: string; risk?: string }>;
}>) {
  const { q, city, projectType, risk } = await searchParams;
  const session = await getAuthContext();
  const signedIn = Boolean(session.userId);
  const [directory, mine, invitations] = await Promise.all([
    getSiteJournalDirectory({
      q,
      city,
      projectType,
      risk: risk === "stable" || risk === "watch" || risk === "risk" || risk === "all" ? (risk as HealthUi | "all") : undefined,
    }),
    signedIn ? listMyJournals() : null,
    signedIn ? listMyJournalInvitations() : null,
  ]);
  const journals = directory.journals.data;
  // Hard-fail only when the directory itself failed and there is nothing to show.
  // Owner/mine invite noise must not blank a working public list.
  const directoryError =
    directory.meta.error && journals.length === 0 ? directory.meta.error : null;
  return (
    <div>
      <QueryNotice configured={directory.meta.configured} error={directoryError} />
      <JournalsFeedView
        journals={journals}
        cities={directory.facets.cities}
        types={directory.facets.types}
        pulse={directory.pulse}
        signedIn={signedIn}
        filters={{ q, city, projectType, risk }}
        mine={
          signedIn ? <MyJournalsSection journals={mine?.data ?? []} invitations={invitations?.data ?? []} /> : null
        }
      />
    </div>
  );
}
