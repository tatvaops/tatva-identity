import Link from "next/link";
import { MapPin } from "lucide-react";
import { PassportQr } from "@/components/identity/passport-qr";
import { InitialsAvatar } from "@/components/identity/visuals";
import { EmptyState } from "@/components/states/empty-state";
import { BusinessPassport } from "@/features/company/business-passport";
import { OrganisationCredentials, OrganisationProjectGrid, ServiceCatalogue } from "@/features/company/company-sections";
import { EvidenceChips, EvidenceStrip, IdentitiSection, IdentityHeader, MetaLine, ReadableText } from "@/features/identiti/identiti-chrome";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { organisationTypeLabel } from "@/lib/domain/org-config";
import { brandPublicHref } from "@/lib/domain/identiti-routes";
import { product } from "@/lib/config";
import type { NetworkProject, OrgCredential, OrgService, Organisation, PublicProfile } from "@/lib/types/identity";

export async function PublicBusinessPassportView({
  org,
  services,
  credentials,
  projects,
  people,
  origin,
}: {
  org: Organisation;
  services: OrgService[];
  credentials: OrgCredential[];
  projects: NetworkProject[];
  people: PublicProfile[];
  origin: string;
}) {
  const url = `${origin}/org/${org.slug}/passport`;
  const verified = credentials.some((item) => item.verificationState === "verified");
  const verifiedCount = credentials.filter((item) => item.verificationState === "verified").length;
  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-8 sm:space-y-5 sm:pb-10 print:max-w-none print:space-y-4">
      <IdentityHeader
        cover={org.coverPath}
        demoId={org.id}
        eyebrow={`${product.name} business passport`}
        title={org.name}
        avatar={
          <InitialsAvatar
            initials={initialsFromName(org.name)}
            hue={hueFromId(org.id)}
            size={88}
            className="rounded-lg bg-white ring-4 ring-white shadow-sm"
            src={org.logoPath}
          />
        }
        headline={org.tagline}
        meta={
          <MetaLine
            items={[
              { key: "type", content: <span className="capitalize">{organisationTypeLabel(org.type)}</span> },
              { key: "city", icon: <MapPin />, content: org.city },
            ]}
          />
        }
        evidence={
          <EvidenceChips
            emptyLabel="Verification has not been completed yet."
            items={[{ key: "business", label: "Business verification on file", show: verified }]}
          />
        }
        footer={
          <EvidenceStrip
            label="Business passport summary"
            items={[
              { label: "Verified credentials", value: verifiedCount ? String(verifiedCount) : null },
              { label: "Services", value: services.length ? String(services.length) : null },
              { label: "Projects", value: projects.length ? String(projects.length) : null },
              { label: "Public people", value: people.length ? String(people.length) : null },
            ]}
          />
        }
      >
        <div className="mt-4 flex flex-col gap-3 rounded-lg border border-border bg-surface-muted/60 p-3.5 sm:flex-row sm:items-center sm:p-4 print:hidden">
          <div className="shrink-0 self-start rounded-md bg-white p-1.5">
            <PassportQr url={url} />
          </div>
          <div className="min-w-0 text-sm">
            <p className="type-card">Scan to verify this passport</p>
            <p className="mt-1 leading-6 text-muted-foreground">
              Shows only opted-in company identity and verification states. Documents are never public.
            </p>
            <Link
              href={brandPublicHref(org.passportKind ?? "other", org.slug)}
              className="mt-1.5 inline-flex min-h-11 items-center font-medium text-brand hover:underline sm:min-h-0"
            >
              Open full profile
            </Link>
          </div>
        </div>
        <div className="mt-4 hidden print:block">
          <PassportQr url={url} />
        </div>
      </IdentityHeader>

      {org.about ? (
        <IdentitiSection boxed eyebrow="Overview" title={`About ${org.name}`}>
          <ReadableText>{org.about}</ReadableText>
        </IdentitiSection>
      ) : (
        <EmptyState title="No overview yet" body="This public business passport shows only opted-in company identity." />
      )}

      <BusinessPassport org={org} credentials={credentials} />

      <IdentitiSection boxed eyebrow="Catalogue" title="Services">
        <ServiceCatalogue services={services} />
      </IdentitiSection>
      <IdentitiSection boxed eyebrow="Proof" title="Projects">
        <OrganisationProjectGrid projects={projects} />
      </IdentitiSection>
      <IdentitiSection boxed eyebrow="Evidence" title="Credentials">
        <OrganisationCredentials credentials={credentials} />
      </IdentitiSection>
    </div>
  );
}
