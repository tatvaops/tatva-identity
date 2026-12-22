import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { SiteJournalView } from "@/features/journals/journal-view";
import { MyJournalsSection } from "@/features/journals/my-journals";
import { getSiteJournalBySlug, listFieldNotesByEntries, listMyJournalInvitations } from "@/lib/data/site-journals";
import { getAuthContext } from "@/lib/data/query";
import { ErrorState, QueryNotice } from "@/components/states/empty-state";
import { PageHeader } from "@/components/ui/section";
import { missingRecordMetadata } from "@/lib/domain/seo";
import { getJournalSeo } from "@/lib/seo/loaders";
import { journalMetadata } from "@/lib/seo/metadata";

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const journal = await getJournalSeo(slug);
  if (journal) return journalMetadata(journal);
  return missingRecordMetadata("Site journal");
}

export default async function SiteJournalPage({ params }: PageProps) {
  const { slug } = await params;
  const journal = await getSiteJournalBySlug(slug, true);
  if (journal.meta.error) {
    return (
      <main id="main-content" tabIndex={-1} className="outline-none">
        <ErrorState message={journal.meta.error} variant="page" />
      </main>
    );
  }
  const session = await getAuthContext();
  if (!journal.data) {
    if (!journal.meta.configured) return <QueryNotice configured={false} error={null} variant="page" />;
    // A draft or private journal stays closed to an invitee until they accept;
    // show their invitation instead of a dead end.
    if (session.userId) {
      const invitations = await listMyJournalInvitations();
      const invitation = invitations.data.filter((item) => item.slug === slug);
      if (invitation.length > 0) {
        return (
          <div className="mx-auto max-w-3xl">
            <PageHeader
              eyebrow="Site journal invitation"
              title={invitation[0].title}
              body="This journal opens for you once you accept the invitation."
            />
            <MyJournalsSection journals={[]} invitations={invitation} />
          </div>
        );
      }
    }
    notFound();
  }
  const { notes, failed } = await listFieldNotesByEntries(journal.data.timelineEntries.map((entry) => entry.id));
  return (
    <SiteJournalView
      journal={journal.data}
      notes={notes}
      notesFailed={failed}
      signedIn={Boolean(session.userId)}
      viewerId={session.userId}
    />
  );
}
