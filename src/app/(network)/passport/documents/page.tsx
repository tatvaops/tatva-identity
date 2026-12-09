import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/section";
import { DocumentVault } from "@/features/passport/document-vault";
import { getAuthContext } from "@/lib/data/query";
import { listProfileDocuments } from "@/lib/data/workspace";

export default async function DocumentsPage() {
  const session = await getAuthContext();
  if (!session.userId) redirect("/auth/sign-in?next=/passport/documents");
  const documents = await listProfileDocuments(session.userId);
  return (
    <div className="mx-auto max-w-3xl space-y-4 sm:space-y-5">
      <PageHeader
        eyebrow="IDENTITI"
        title="Documents"
        body="Private files for verification. They are never shown on your public passport."
      />
      <DocumentVault documents={documents.data} />
    </div>
  );
}
