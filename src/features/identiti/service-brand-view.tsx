"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, CalendarClock, Check, CirclePlay, MapPin, Minus, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/states/empty-state";
import { InitialsAvatar } from "@/components/identity/visuals";
import { calculateRequirementFit, REQUIREMENT_OPTIONS, type RequirementId } from "@/lib/domain/requirement-fit";
import { calculateTrustScore } from "@/lib/domain/trust-score";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import type { IdentitiBrand, IdentitiProject } from "@/lib/data/identiti";
import type { BrandPerformance, BrandReviewPulse, BrandStrength } from "@/lib/data/brand-evidence";
import type { PublicProfile } from "@/lib/types/identity";
import { SaveButton } from "@/components/identity/save-button";
import { VendorContactForm } from "@/features/company/vendor-contact-form";
import { PersonCard } from "@/components/cards/entity-cards";
import {
  ActionRow,
  EvidenceChips,
  EvidenceStrip,
  IdentitiChip,
  IdentitiSection,
  IdentityHeader,
  MediaCardImage,
  MetaLine,
  ReadableText,
  StarRating,
  formatInr,
} from "@/features/identiti/identiti-chrome";
import { publicMediaUrl } from "@/lib/media/public-url";
import { cn } from "@/lib/utils";
import { motion, useReducedMotion } from "framer-motion";

const FIT_COPY: Record<string, string> = { strong: "Strong match", good: "Good match", clarify: "Clarify" };
const FIT_VARIANT: Record<string, "verify" | "warning"> = { strong: "verify", good: "verify", clarify: "warning" };

export function ServiceBrandView({
  brand,
  projects,
  performance,
  strengths,
  videos,
  ai,
  people,
  saved,
  signedIn,
}: {
  brand: IdentitiBrand;
  projects: IdentitiProject[];
  performance: BrandPerformance | null;
  strengths: BrandStrength[];
  videos: { id: string; title: string; youtube_url: string; duration_label: string | null }[];
  ai: BrandReviewPulse;
  people: PublicProfile[];
  saved: boolean;
  signedIn: boolean;
}) {
  const [requirement, setRequirement] = useState<RequirementId>("premium_interiors");
  const years = brand.foundedYear ? new Date().getFullYear() - brand.foundedYear : null;
  const fit = useMemo(
    () =>
      calculateRequirementFit(requirement, {
        designCapability: brand.designCapability,
        executionCapability: brand.executionCapability,
        typicalMinInr: brand.typicalValueMinInr,
        typicalMaxInr: brand.typicalValueMaxInr,
        serviceAreas: brand.serviceAreas,
        servingRegions: brand.servingRegions,
        deliverySlots: brand.deliverySlots,
        capabilityChips: brand.capabilityChips,
        projectTypes: projects.map((project) => project.type ?? ""),
      }),
    [requirement, brand, projects],
  );
  // Only independently verified delivery figures count as trust evidence; typed
  // or self-declared numbers are shown with their label but never feed the checks.
  const verifiedPerformance = performance?.provenance === "verified" ? performance : null;
  const trust = calculateTrustScore({
    gstVerified: brand.gstVerified,
    kycVerified: brand.kycVerified,
    verifiedProjects: projects.filter((project) => project.verified).length,
    verifiedReviews: brand.verifiedReviewCount,
    hasQcNotes: projects.some((project) => project.qcNotes),
    onTimePct: verifiedPerformance?.onTimePct ?? null,
    qualityRating: verifiedPerformance?.qualityRating ?? null,
  });
  const pulse = ai;
  const range =
    brand.typicalValueMinInr != null && brand.typicalValueMaxInr != null
      ? `₹${formatInr(brand.typicalValueMinInr)}–₹${formatInr(brand.typicalValueMaxInr)}`
      : null;
  const hero = brand.coverPath || projects[0]?.coverImageUrl;
  const showreel = videos[0];
  const showreelHref = showreel ? publicMediaUrl(showreel.youtube_url) ?? showreel.youtube_url : null;
  const discussHref = signedIn ? `/forum/new/service_brand/${brand.id}` : `/auth/sign-in?next=/service-brands/${brand.slug}`;
  const firstName = brand.name.split(" ")[0];
  const delivered = performance?.completedProjects ?? projects.length;
  const performanceHint = performance ? performance.provenanceLabel : null;
  const hasCapacity = brand.deliverySlots != null || brand.designLeadWeeks != null || brand.activeCities != null;
  const reduce = useReducedMotion();
  const reveal = reduce ? undefined : { opacity: 0, y: 10 };
  const shown = reduce ? undefined : { opacity: 1, y: 0 };

  return (
    <div className="content-wrap space-y-5 pb-14 sm:space-y-6">
      <motion.div initial={reveal} animate={shown} transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}>
      <IdentityHeader
        cover={hero}
        demoId={brand.id}
        eyebrow={brand.categoryLabel ?? "Service brand"}
        title={brand.name}
        avatar={
          <InitialsAvatar
            initials={initialsFromName(brand.name)}
            hue={hueFromId(brand.id)}
            size={88}
            src={brand.logoPath}
            className="rounded-lg bg-white ring-4 ring-white shadow-sm"
          />
        }
        headline={brand.tagline}
        meta={
          <MetaLine
            items={[
              { key: "city", icon: <MapPin />, content: brand.city },
              { key: "regions", content: brand.servingRegions ? `Serving ${brand.servingRegions}` : null },
              { key: "founded", icon: <CalendarClock />, content: brand.foundedYear ? `Operating since ${brand.foundedYear}` : null },
            ]}
          />
        }
        evidence={
          <EvidenceChips
            emptyLabel="Business verification not completed yet"
            items={[
              { key: "gst", label: "GST verified", show: brand.gstVerified },
              { key: "kyc", label: "KYC verified", show: brand.kycVerified },
            ]}
          />
        }
        actions={
          <ActionRow>
            <Button asChild className="col-span-2 sm:col-span-1">
              <Link href={discussHref}>Discuss your project</Link>
            </Button>
            {!brand.isOwner ? (
              <VendorContactForm
                organisationId={brand.id}
                organisationName={brand.name}
                signedIn={signedIn}
                signInHref={`/auth/sign-in?next=/service-brands/${brand.slug}`}
                label="Request this vendor"
                intent="request"
                variant="outline"
              />
            ) : null}
            {signedIn ? (
              <SaveButton kind="organisation" id={brand.id} saved={saved} />
            ) : (
              <Button asChild variant="outline">
                <Link href={`/auth/sign-in?next=/service-brands/${brand.slug}`}>Save brand</Link>
              </Button>
            )}
            {showreel && showreelHref ? (
              <Button asChild variant="outline">
                <a href={showreelHref} target="_blank" rel="noreferrer">
                  <CirclePlay aria-hidden />
                  Showreel
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </Button>
            ) : null}
          </ActionRow>
        }
        footer={
          <EvidenceStrip
            label="Delivery record"
            items={[
              { label: "Operating history", value: years ? `${years} yrs` : null },
              {
                label: "Projects delivered",
                value: delivered ? String(delivered) : null,
                hint: performance?.completedProjects != null ? performanceHint : "Public projects on this passport",
              },
              {
                label: "On-time handovers",
                value: performance?.onTimePct != null ? `${performance.onTimePct}%` : null,
                hint: performanceHint,
              },
              {
                label: "Quality rating",
                value: performance?.qualityRating != null ? `${performance.qualityRating}/5` : null,
                hint: performanceHint,
              },
              { label: "Typical project", value: range },
            ]}
          />
        }
      >
        {brand.averageRating != null || brand.capabilityChips.length > 0 ? (
          <div className="mt-4 space-y-3">
            <StarRating value={brand.averageRating} count={brand.verifiedReviewCount || null} />
            {brand.capabilityChips.length > 0 ? (
              <ul className="flex flex-wrap gap-1.5" aria-label="Capabilities">
                {brand.capabilityChips.map((chip) => (
                  <li key={chip}>
                    <IdentitiChip>{chip}</IdentitiChip>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </IdentityHeader>
      </motion.div>

      <div className="grid gap-5 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
        <div className="min-w-0 space-y-5 sm:space-y-6">
          {brand.about ? (
            <IdentitiSection boxed eyebrow="About" title={`About ${brand.name}`}>
              <ReadableText>{brand.about}</ReadableText>
            </IdentitiSection>
          ) : null}

          <IdentitiSection
            boxed
            eyebrow="Requirement fit"
            title={`Is ${firstName} right for your project?`}
            description="Matched against what this brand has published: capabilities, typical values, service areas and project types. A guide, not a guarantee."
          >
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible" role="group" aria-label="Choose your requirement">
              {REQUIREMENT_OPTIONS.slice(0, 4).map((option) => {
                const active = requirement === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setRequirement(option.id)}
                    className={cn(
                      "pressable min-h-11 shrink-0 rounded-md border px-3.5 text-sm font-medium sm:min-h-9",
                      active
                        ? "border-brand bg-secondary text-brand"
                        : "border-border bg-white text-text-secondary hover:border-border-strong hover:text-foreground",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {fit.cards.slice(0, 3).map((card) => (
                <div key={card.id} className="min-w-0 rounded-lg border border-border bg-surface-muted/60 p-4">
                  <Badge variant={FIT_VARIANT[card.level] ?? "verify"} className="px-2 py-1">
                    {FIT_COPY[card.level]}
                  </Badge>
                  <p className="type-card mt-3">{card.label}</p>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">{card.reason}</p>
                </div>
              ))}
            </div>
          </IdentitiSection>

          <IdentitiSection
            boxed
            eyebrow="Proof of delivery"
            title="Featured projects"
            action={
              projects.length > 0 ? (
                <Link
                  href={`/projects?brand=${brand.slug}`}
                  className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand hover:underline sm:min-h-0"
                >
                  View all {projects.length} projects
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              ) : null
            }
          >
            {projects.length === 0 ? (
              <EmptyState
                title="No public projects yet"
                body="Projects appear here when this brand and its clients opt a delivered project in to the network."
                action={
                  <Link href={discussHref} className="text-sm font-medium text-brand hover:underline">
                    Ask about their recent work
                  </Link>
                }
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {projects.slice(0, 2).map((project) => (
                  <Link
                    key={project.id}
                    href={`/projects/${project.slug}`}
                    className="group lift flex min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-white"
                  >
                    <MediaCardImage src={project.coverImageUrl} alt="">
                      <span className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                        {project.verified ? <Badge variant="verify" className="bg-white px-2 py-1 shadow-sm">Verified project</Badge> : null}
                        {project.type ? <Badge className="bg-white px-2 py-1 text-foreground shadow-sm">{project.type}</Badge> : null}
                      </span>
                    </MediaCardImage>
                    <div className="p-4">
                      <h3 className="type-card break-words group-hover:text-brand sm:text-base">{project.name}</h3>
                      <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                        {project.city ? (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="size-3.5" aria-hidden />
                            {project.city}
                          </span>
                        ) : null}
                        {project.valueLabel || project.durationLabel ? (
                          <span>{[project.valueLabel, project.durationLabel].filter(Boolean).join(" · ")}</span>
                        ) : null}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
            {showreel && showreelHref ? (
              <a
                href={showreelHref}
                target="_blank"
                rel="noreferrer"
                className="group mt-4 grid gap-3 rounded-lg bg-ink p-4 text-white sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-5"
              >
                <span className="flex min-w-0 items-center gap-4">
                  <span className="grid size-12 shrink-0 place-items-center rounded-full bg-white/10">
                    <CirclePlay className="size-6" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="type-micro block text-white/70">
                      YouTube walkthrough{showreel.duration_label ? ` · ${showreel.duration_label}` : ""}
                    </span>
                    <span className="mt-1 block break-words font-semibold">{showreel.title}</span>
                  </span>
                </span>
                <span className="inline-flex min-h-11 items-center justify-center rounded-md bg-white px-4 text-sm font-semibold text-foreground transition-colors group-hover:bg-surface-muted sm:min-h-9">
                  Play walkthrough
                  <span className="sr-only"> (opens YouTube in a new tab)</span>
                </span>
              </a>
            ) : null}
          </IdentitiSection>

          {strengths.length > 0 ? (
            <IdentitiSection boxed eyebrow="What they do best" title="Strengths customers can verify">
              <div className="grid gap-3 sm:grid-cols-2">
                {strengths.map((item) => (
                  <div key={item.id} className="min-w-0 rounded-lg border border-border p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <span className="type-card">{item.title}</span>
                      {item.metric_label ? <span className="text-xs font-semibold text-verify">{item.metric_label}</span> : null}
                    </div>
                    {item.body ? <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{item.body}</p> : null}
                  </div>
                ))}
              </div>
            </IdentitiSection>
          ) : null}

          {people.length > 0 ? (
            <IdentitiSection boxed eyebrow="Named on delivered work" title="People you can meet on these projects">
              <div className="grid gap-3 sm:grid-cols-2">
                {people.map((person) => (
                  <PersonCard key={person.id} profile={person} />
                ))}
              </div>
            </IdentitiSection>
          ) : null}
        </div>

        <aside className="min-w-0 space-y-5 sm:space-y-6 lg:sticky lg:top-20">
          <section className="surface-card p-4 sm:p-5" aria-labelledby="service-ai-pulse">
            {pulse.state === "operator_note" ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 id="service-ai-pulse" className="type-card">Operator note</h2>
                  <IdentitiChip>{pulse.sourceLabel}</IdentitiChip>
                </div>
                <p className="mt-3 text-[15px] leading-7 text-text-secondary">{pulse.summary}</p>
                <p className="type-meta mt-2">
                  Written by TatvaOps operations{pulse.writtenOn ? ` on ${pulse.writtenOn}` : ""}. Not AI-generated and
                  not a customer review.
                </p>
              </>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 id="service-ai-pulse" className="inline-flex items-center gap-1.5 type-card text-brand">
                    <Sparkles className="size-4" aria-hidden />
                    AI review pulse
                  </h2>
                  <IdentitiChip active>{pulse.sourceLabel}</IdentitiChip>
                </div>
                {pulse.state === "ai" ? (
                  <>
                    <p className="mt-3 text-[15px] leading-7 text-text-secondary">{pulse.summary}</p>
                    <p className="type-meta mt-2">
                      AI-generated summary of {pulse.sourceCount} linked {pulse.sourceCount === 1 ? "source" : "sources"}.
                    </p>
                    <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-border pt-4">
                      {pulse.sentimentPct != null ? (
                        <div className="min-w-0">
                          <dt className="type-micro">Positive</dt>
                          <dd className="mt-1 text-base font-semibold tabular-nums">{pulse.sentimentPct}%</dd>
                        </div>
                      ) : null}
                      <div className="min-w-0">
                        <dt className="type-micro">Sources</dt>
                        <dd className="mt-1 text-base font-semibold tabular-nums">{pulse.sourceCount}</dd>
                      </div>
                      {pulse.confidenceLabel ? (
                        <div className="min-w-0">
                          <dt className="type-micro">Confidence</dt>
                          <dd className="mt-1 break-words text-base font-semibold">{pulse.confidenceLabel}</dd>
                        </div>
                      ) : null}
                    </dl>
                    <Link
                      href={pulse.sourceHref || `/forum/go/service_brand/${brand.id}`}
                      className="mt-4 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand hover:underline sm:min-h-0"
                    >
                      Read what people said
                      <ArrowRight className="size-4" aria-hidden />
                    </Link>
                  </>
                ) : (
                  <p className="mt-3 text-sm leading-6 text-muted-foreground">
                    {pulse.state === "disabled"
                      ? "The AI review pulse is switched off for this brand."
                      : "Not enough eligible sources yet. Nothing is summarised until there are."}
                  </p>
                )}
              </>
            )}
          </section>

          <section className="surface-card p-4 sm:p-5" aria-labelledby="service-trust">
            <h2 id="service-trust" className="type-card">Trust evidence</h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">Each check is either on file or not yet. There is no hidden score.</p>
            <ul className="mt-3 divide-y divide-border text-sm">
              {trust.breakdown.map((row) => (
                <li key={row.label} className="flex items-start gap-2.5 py-2.5 first:pt-0 last:pb-0">
                  {row.ok ? (
                    <Check className="mt-0.5 size-4 shrink-0 text-verify" aria-hidden />
                  ) : (
                    <Minus className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                  )}
                  <span className={cn("min-w-0", row.ok ? "text-foreground" : "text-muted-foreground")}>
                    <span className="sr-only">{row.ok ? "Present: " : "Not yet: "}</span>
                    {row.label}
                  </span>
                  <span className={cn("ml-auto shrink-0 text-xs font-medium", row.ok ? "text-verify" : "text-muted-foreground")} aria-hidden>
                    {row.ok ? "Present" : "Not yet"}
                  </span>
                </li>
              ))}
            </ul>
            {trust.insufficient ? (
              <p className="mt-3 rounded-md bg-surface-muted px-3 py-2 text-sm text-muted-foreground">
                Not enough labelled evidence yet. This is not a hidden score.
              </p>
            ) : null}
          </section>

          <section className="surface-card p-4 sm:p-5" aria-labelledby="service-capacity">
            <h2 id="service-capacity" className="type-card">Delivery capacity</h2>
            {hasCapacity ? (
              <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <div className="col-span-2 rounded-md bg-surface-muted p-3">
                  <dt className="text-muted-foreground">Current availability</dt>
                  <dd className="mt-0.5 font-semibold text-foreground">
                    {brand.deliverySlots != null
                      ? `${brand.deliverySlots} delivery ${brand.deliverySlots === 1 ? "slot" : "slots"} open`
                      : "Ask the vendor"}
                  </dd>
                </div>
                {brand.designLeadWeeks != null ? (
                  <div className="min-w-0 rounded-md bg-surface-muted p-3">
                    <dt className="text-muted-foreground">Design lead time</dt>
                    <dd className="mt-0.5 font-semibold text-foreground">
                      {brand.designLeadWeeks} {brand.designLeadWeeks === 1 ? "week" : "weeks"}
                    </dd>
                  </div>
                ) : null}
                {brand.activeCities != null ? (
                  <div className="min-w-0 rounded-md bg-surface-muted p-3">
                    <dt className="text-muted-foreground">Active teams</dt>
                    <dd className="mt-0.5 font-semibold text-foreground">
                      {brand.activeCities} {brand.activeCities === 1 ? "city" : "cities"}
                    </dd>
                  </div>
                ) : null}
              </dl>
            ) : (
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                This brand has not published delivery capacity yet. Ask about current slots when you request them.
              </p>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
