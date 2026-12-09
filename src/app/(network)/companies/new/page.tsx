import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/section";
import { OrganisationForm } from "@/features/company/org-forms";
import { getAuthContext } from "@/lib/data/query";

export default async function NewCompanyPage() {
  const session = await getAuthContext();
  if (!session.userId) redirect("/auth/sign-in?next=/companies/new");
  if (!session.profile) redirect("/onboarding");
  return (
    <div className="mx-auto max-w-3xl space-y-4 sm:space-y-5">
      <PageHeader
        eyebrow="IDENTITI"
        title="Create organisation"
        body="Publishes a public business passport. Operational Vertex data is not created here."
      />
      <OrganisationForm />
    </div>
  );
}
