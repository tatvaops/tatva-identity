import { redirect } from "next/navigation";
import { Feature } from "@/components/feature-gate";
import { PageHeader } from "@/components/ui/section";
import { CompanyLivePreview } from "@/features/company/company-live-preview";
import { OrganisationForm } from "@/features/company/org-forms";
import { crewInvitesAvailable } from "@/lib/data/crew";
import { getAuthContext } from "@/lib/data/query";

export default async function NewCompanyPage() {
  const session = await getAuthContext();
  if (!session.userId) redirect("/auth/sign-in?next=/companies/new");
  if (!session.profile) redirect("/onboarding");
  const crewInvites = await crewInvitesAvailable();
  const header = (
    <PageHeader
      eyebrow="IDENTITI"
      title="Create organisation"
      body="Creates the public page clients and professionals see. Photos, services and team members come next."
    />
  );
  return (
    <Feature
      flag="company-live-preview"
      fallback={
        <div className="mx-auto max-w-3xl space-y-4 sm:space-y-5">
          {header}
          <OrganisationForm />
        </div>
      }
    >
      <div className="mx-auto max-w-5xl space-y-4 sm:space-y-5">
        {header}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-6">
          <div id="company-create-form" className="order-2 min-w-0 lg:order-1 [&>div]:max-w-none">
            <OrganisationForm />
          </div>
          <aside className="order-1 space-y-3 lg:sticky lg:top-20 lg:order-2">
            <CompanyLivePreview formContainerId="company-create-form" initial={{}} />
            <div className="hidden rounded-2xl border border-border bg-white/95 p-3.5 text-sm shadow-[var(--shadow-xs)] lg:block">
              <p className="type-card">After you create it</p>
              <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-text-secondary marker:text-muted-foreground">
                <li>Upload a logo from the edit page.</li>
                <li>Add services and list your GST, registration or PAN credentials.</li>
                <li>Link projects that name your organisation.</li>
                {crewInvites ? <li>Invite your crew by WhatsApp or QR code from the Team page.</li> : null}
              </ol>
            </div>
          </aside>
        </div>
      </div>
    </Feature>
  );
}
