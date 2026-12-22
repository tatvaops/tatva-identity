import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/section";
import { SiteJournalCreateForm } from "@/features/journals/journal-forms";
import { getAuthContext } from "@/lib/data/query";

export default async function NewSiteJournalPage() {
  const session = await getAuthContext();
  if (!session.userId) redirect("/auth/sign-in?next=/journals/new");
  return (
    <div>
      <PageHeader
        title="Start a site journal"
        body="Creates a draft you can update every week. Operators publish it after review. A journal is your own account of the site, not a verified project or a Vertex site record."
      />
      <SiteJournalCreateForm />
    </div>
  );
}
