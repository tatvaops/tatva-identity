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
  const mineError = mine?.meta.error ?? invitations?.meta.error ?? null;
  return (
    <div>
      <QueryNotice configured={directory.meta.configured} error={directory.meta.error ?? mineError} />
      <JournalsFeedView
        journals={directory.journals.data}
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
