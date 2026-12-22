import Link from "next/link";
import { MapPin } from "lucide-react";
import { PassportQr } from "@/components/identity/passport-qr";
import { InitialsAvatar, orgInitials } from "@/components/identity/visuals";
import { EmptyState } from "@/components/states/empty-state";
import { BusinessPassport } from "@/features/company/business-passport";
import { CompanyTrustBadges } from "@/features/company/company-trust-badges";
import type { OrgSectionFailures } from "@/features/company/company-record";
import { SectionUnavailable } from "@/features/company/section-unavailable";
import { Feature } from "@/components/feature-gate";
import { OrganisationProjectGrid, ServiceCatalogue } from "@/features/company/company-sections";
import { failedSectionNames } from "@/features/profile/section-load";
import { EvidenceIncompleteNote } from "@/features/profile/section-load-parts";
import { EvidenceChips, EvidenceStrip, IdentitiSection, IdentityHeader, MetaLine, ReadableText } from "@/features/identiti/identiti-chrome";
import { noChecksLabel } from "@/lib/domain/demo";
import { hueFromId } from "@/lib/domain/passport-strength";
import { organisationTypeLabel } from "@/lib/domain/org-config";
import { brandPublicHref } from "@/lib/domain/identiti-routes";
import type { NetworkProject, OrgCredential, OrgService, Organisation, PublicProfile } from "@/lib/types/identity";

export async function PublicBusinessPassportView({
  org,
  services,
  credentials,
  projects,
  people,
  origin,
  unavailable = {},
}: {
  org: Organisation;
  services: OrgService[];
  credentials: OrgCredential[];
  projects: NetworkProject[];
  people: PublicProfile[];
  origin: string;
  /** Sections whose read failed: each shows a notice with retry, never an empty state. */
  unavailable?: OrgSectionFailures;
}) {
  const url = `${origin}/org/${org.slug}/passport`;
  const verified = credentials.some((item) => item.verificationState === "verified");
  const verifiedCount = credentials.filter((item) => item.verificationState === "verified").length;
  // Figures whose read failed are left out of the summary strip; the note under it names them,
  // so a missing figure is never read as zero and the rest is not read as the whole summary.
  const summaryMissing = failedSectionNames(unavailable, {
    credentials: "verified credentials",
    services: "services",
    projects: "projects",
    people: "public people",
  });
  return (
    <div className="mx-auto max-w-3xl space-y-4 pb-8 sm:space-y-5 sm:pb-10 print:max-w-none print:space-y-4">
      <IdentityHeader
        cover={org.coverPath}
        demoId={org.id}
        eyebrow="Business passport"
        title={org.name}
        avatar={
          <InitialsAvatar
            initials={orgInitials(org.name)}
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
          <Feature
            flag="company-trust-badges"
            fallback={
              <EvidenceChips
                emptyLabel={
                  unavailable.credentials
                    ? "Verification status could not be loaded right now"
                    : noChecksLabel(org.id, "Verification has not been completed yet.")
                }
                items={[{ key: "business", label: "Business verification on file", show: verified }]}
              />
            }
          >
            <CompanyTrustBadges
              organisationId={org.id}
              credentials={credentials}
              ledgerHref={`#business-passport-${org.id}`}
              unavailable={Boolean(unavailable.credentials)}
            />
          </Feature>
        }
        footer={
          <>
            <EvidenceStrip
              label="Business passport summary"
              items={[
                { label: "Verified credentials", value: !unavailable.credentials && verifiedCount ? String(verifiedCount) : null },
                { label: "Services", value: !unavailable.services && services.length ? String(services.length) : null },
                { label: "Projects", value: !unavailable.projects && projects.length ? String(projects.length) : null },
                { label: "Public people", value: !unavailable.people && people.length ? String(people.length) : null },
              ]}
            />
            <EvidenceIncompleteNote names={summaryMissing} />
          </>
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

      <BusinessPassport org={org} credentials={credentials} unavailable={Boolean(unavailable.credentials)} />

      <IdentitiSection boxed eyebrow="Catalogue" title="Services">
        {unavailable.services ? <SectionUnavailable what="services" /> : <ServiceCatalogue services={services} />}
      </IdentitiSection>
      <IdentitiSection boxed eyebrow="Proof" title="Projects">
        {unavailable.projects ? <SectionUnavailable what="projects" /> : <OrganisationProjectGrid projects={projects} />}
      </IdentitiSection>
      {/* No separate Credentials list: the verification ledger above already names every
          submitted credential with its state and expiry, and listing them twice read as two records. */}
    </div>
  );
}
