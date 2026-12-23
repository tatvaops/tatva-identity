import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/section";
import { SiteJournalCreateForm } from "@/features/journals/journal-forms";
import { getAuthContext } from "@/lib/data/query";
import { OPERATOR_NAME } from "@/lib/trust/content";

export default async function NewSiteJournalPage() {
  const session = await getAuthContext();
  if (!session.userId) redirect("/auth/sign-in?next=/journals/new");
  return (
    <div>
      <PageHeader
        title="Start a site journal"
        body={`A weekly record of what changed on your site. It stays a draft until you submit it and ${OPERATOR_NAME} publishes it. A journal is your own account of the site, not a verified project or a Vertex site record.`}
      />
      <SiteJournalCreateForm />
    </div>
  );
}
