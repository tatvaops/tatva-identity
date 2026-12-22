import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { QueryNotice } from "@/components/states/empty-state";
import { PageHeader } from "@/components/ui/section";
import { DocumentVault } from "@/features/passport/document-vault";
import { getAuthContext } from "@/lib/data/query";
import { listProfileDocuments } from "@/lib/data/workspace";

export default async function DocumentsPage() {
  const session = await getAuthContext();
  if (!session.userId) redirect("/auth/sign-in?next=/passport/documents");
  const documents = await listProfileDocuments(session.userId);
  // A failed or unconfigured load is not an empty vault: say so and leave out the counts.
  const loadFailed = Boolean(documents.meta.error) || !documents.meta.configured;
  return (
    <div className="mx-auto max-w-5xl space-y-4 sm:space-y-5">
      <div>
        <Link
          href="/passport"
          className="-ml-2 inline-flex min-h-11 items-center gap-0.5 rounded-lg pr-2 pl-1 text-sm font-medium text-text-secondary transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9"
        >
          <ChevronLeft className="size-5" aria-hidden />
          Passport
        </Link>
        <PageHeader
          className="mt-1"
          title="Documents"
          body="Private files for verification. They are never shown on your public passport."
        />
      </div>
      {loadFailed ? <QueryNotice configured={documents.meta.configured} error={documents.meta.error} variant="inline" /> : null}
      <DocumentVault documents={documents.data} loadFailed={loadFailed} />
    </div>
  );
}
