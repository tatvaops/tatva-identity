"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { ArrowUpRight, CirclePlay, MapPin, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/states/empty-state";
import { InitialsAvatar } from "@/components/identity/visuals";
import { SaveButton } from "@/components/identity/save-button";
import { VendorContactForm } from "@/features/company/vendor-contact-form";
import { PersonCard } from "@/components/cards/entity-cards";
import {
  DirectoryList,
  DirectoryListItem,
  DirectoryMeta,
  DirectoryTrailing,
  DIRECTORY_ROW_LINKED,
  DIRECTORY_TITLE,
} from "@/components/cards/directory-list";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { cn } from "@/lib/utils";
import { publicMediaUrl } from "@/lib/media/public-url";
import type { IdentitiBrand, IdentitiProject } from "@/lib/data/identiti";
import type { BrandReviewPulse } from "@/lib/data/brand-evidence";
import type { PublicProfile } from "@/lib/types/identity";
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
} from "@/features/identiti/identiti-chrome";
import { motion, useReducedMotion } from "framer-motion";

type Product = {
  id: string;
  slug: string;
  name: string;
  application_family: string;
  category: string | null;
  description: string | null;
  indicative_price_label: string | null;
  photo_url: string | null;
};

type ProductUse = {
  id: string;
  application: string | null;
  location: string | null;
  endorsement: string | null;
  product: Product | null;
  project: IdentitiProject | null;
};

function FilterPill({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "pressable min-h-11 shrink-0 rounded-md border px-3.5 text-sm font-medium sm:min-h-9",
        active
          ? "border-brand bg-secondary text-brand"
          : "border-border bg-white text-text-secondary hover:border-border-strong hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

export function ProductBrandView({
  brand,
  products,
  uses,
  projects,
  videos,
  people,
  ai,
  saved,
  signedIn,
}: {
  brand: IdentitiBrand;
  products: Product[];
  uses: ProductUse[];
  projects: IdentitiProject[];
  videos: { id: string; title: string; youtube_url: string; duration_label: string | null }[];
  people: PublicProfile[];
  ai: BrandReviewPulse;
  saved: boolean;
  signedIn: boolean;
}) {
  const families = useMemo(() => [...new Set(products.map((product) => product.application_family).filter(Boolean))], [products]);
  const [family, setFamily] = useState<string>(families[0] ?? "all");
  const pulse = ai;
  const proof = uses.filter((row) => row.project);
  const visible = family === "all" ? products : products.filter((product) => product.application_family === family);
  const discuss = signedIn ? `/forum/new/product_brand/${brand.id}` : `/auth/sign-in?next=/product-brands/${brand.slug}`;
  const factory = videos[0];
  const factoryHref = factory ? publicMediaUrl(factory.youtube_url) ?? factory.youtube_url : null;
  const serving = brand.servingRegions ?? brand.serviceAreas[0] ?? null;
  const proofRows: ProductUse[] = proof.length
    ? proof
    : projects.map((project) => ({ id: project.id, product: null, project, application: null, location: project.city, endorsement: null }));
  const reduce = useReducedMotion();
  const reveal = reduce ? undefined : { opacity: 0, y: 10 };
  const shown = reduce ? undefined : { opacity: 1, y: 0 };

  return (
    <div className="content-wrap space-y-4 pb-10 sm:space-y-5 sm:pb-12">
      <motion.div initial={reveal} animate={shown} transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}>
      <IdentityHeader
        cover={brand.coverPath}
        demoId={brand.id}
        eyebrow={brand.categoryLabel ?? "Product brand"}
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
              { key: "serving", content: serving ? `Serving ${serving}` : null },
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
              <Link href={discuss}>Ask the community</Link>
            </Button>
            {!brand.isOwner ? (
              <VendorContactForm
                organisationId={brand.id}
                organisationName={brand.name}
                signedIn={signedIn}
                signInHref={`/auth/sign-in?next=/product-brands/${brand.slug}`}
                label="Contact this brand"
                intent="contact"
                variant="outline"
              />
            ) : null}
            {signedIn ? (
              <SaveButton kind="organisation" id={brand.id} saved={saved} />
            ) : (
              <Button asChild variant="outline">
                <Link href={`/auth/sign-in?next=/product-brands/${brand.slug}`}>Save brand</Link>
              </Button>
            )}
            {brand.website ? (
              <Button asChild variant="outline">
                <a href={brand.website} target="_blank" rel="noreferrer">
                  Website
                  <ArrowUpRight aria-hidden />
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </Button>
            ) : null}
          </ActionRow>
        }
        footer={
          <EvidenceStrip
            label="Brand record"
            items={[
              { label: "Products listed", value: products.length ? String(products.length) : null },
              { label: "Project uses", value: proof.length ? String(proof.length) : null },
              {
                label: "Average rating",
                value: brand.averageRating != null ? `${brand.averageRating.toFixed(1)}/5` : null,
                hint: brand.verifiedReviewCount ? `From ${brand.verifiedReviewCount} verified reviews` : null,
              },
              { label: "Based in", value: brand.city },
            ]}
          />
        }
      >
        {brand.averageRating != null ? (
          <div className="mt-4">
            <StarRating value={brand.averageRating} count={brand.verifiedReviewCount || null} />
          </div>
        ) : null}
      </IdentityHeader>
      </motion.div>

      {brand.about ? (
        <IdentitiSection boxed eyebrow="About" title={`About ${brand.name}`}>
          <ReadableText>{brand.about}</ReadableText>
        </IdentitiSection>
      ) : null}

      <IdentitiSection boxed eyebrow="Choose by application" title="Product families">
        {products.length === 0 ? (
          <EmptyState
            title="No products listed yet"
            body="Catalogue items appear when the brand publishes them. Indicative prices show only when provided."
            action={
              <Link href={discuss} className="text-sm font-medium text-brand hover:underline">
                Ask about this brand
              </Link>
            }
          />
        ) : (
          <>
            <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible" role="group" aria-label="Filter by application family">
              <FilterPill active={family === "all"} onClick={() => setFamily("all")}>
                All families
              </FilterPill>
              {families.map((item) => (
                <FilterPill key={item} active={family === item} onClick={() => setFamily(item)}>
                  {item}
                </FilterPill>
              ))}
            </div>
            <DirectoryList className="mt-4">
              {visible.map((product) => (
                <DirectoryListItem key={product.id}>
                  <Link
                    href={`/product-brands/${brand.slug}/products/${product.slug}`}
                    className={DIRECTORY_ROW_LINKED}
                  >
                    <div className="size-14 shrink-0 overflow-hidden rounded-md sm:size-16">
                      <MediaCardImage src={product.photo_url} alt={product.name} ratio="aspect-square" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="type-micro">{product.category ?? product.application_family}</p>
                      <h3 className={cn(DIRECTORY_TITLE, "mt-0.5")}>{product.name}</h3>
                      <DirectoryMeta
                        items={[
                          product.description ? product.description.slice(0, 80) : null,
                          product.indicative_price_label
                            ? `Indicative retail · ${product.indicative_price_label}`
                            : null,
                        ]}
                      />
                    </div>
                    <DirectoryTrailing />
                  </Link>
                </DirectoryListItem>
              ))}
            </DirectoryList>
          </>
        )}
      </IdentitiSection>

      {proofRows.length > 0 ? (
        <IdentitiSection
          boxed
          eyebrow="Application proof"
          title="See the material in real projects"
          description="Projects where this brand’s products were used, tagged by professionals and interior teams."
        >
          <DirectoryList>
            {proofRows.map((row) =>
              row.project ? (
                <DirectoryListItem key={row.id}>
                  <Link href={`/projects/${row.project.slug}`} className={DIRECTORY_ROW_LINKED}>
                    <div className="size-14 shrink-0 overflow-hidden rounded-md sm:size-16">
                      <MediaCardImage src={row.project.coverImageUrl} alt={row.project.name} ratio="aspect-square" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <IdentitiChip>{row.product?.name ?? "Linked project"}</IdentitiChip>
                      <h3 className={cn(DIRECTORY_TITLE, "mt-1")}>{row.project.name}</h3>
                      <DirectoryMeta items={[row.application, row.location, row.project.city]} />
                      {row.endorsement ? (
                        <p className="mt-0.5 line-clamp-1 text-sm text-text-secondary">“{row.endorsement}”</p>
                      ) : null}
                      {row.project.verified ? (
                        <Badge variant="verify" className="mt-1.5">
                          Verified project
                        </Badge>
                      ) : null}
                    </div>
                    <DirectoryTrailing />
                  </Link>
                </DirectoryListItem>
              ) : null,
            )}
          </DirectoryList>
        </IdentitiSection>
      ) : null}

      {people.length > 0 ? (
        <IdentitiSection boxed eyebrow="Used by verified professionals" title="People who specify or install this brand">
          <DirectoryList>
            {people.map((person) => (
              <DirectoryListItem key={person.id}>
                <PersonCard profile={person} />
              </DirectoryListItem>
            ))}
          </DirectoryList>
        </IdentitiSection>
      ) : null}

      {factory && factoryHref ? (
        <a
          href={factoryHref}
          target="_blank"
          rel="noreferrer"
          className="group grid gap-3 rounded-lg border border-brand/20 bg-brand p-3.5 text-white sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-4"
        >
          <span className="flex min-w-0 items-center gap-3 sm:gap-3.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-md bg-white/15">
              <CirclePlay className="size-5" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="type-micro block text-white/75">
                Factory tour{factory.duration_label ? ` · ${factory.duration_label}` : ""}
              </span>
              <span className="mt-1 block break-words font-semibold">{factory.title}</span>
            </span>
          </span>
          <span className="inline-flex min-h-11 items-center justify-center rounded-md bg-white px-4 text-sm font-semibold text-foreground transition-colors group-hover:bg-white/90 sm:min-h-9">
            Watch videos
            <span className="sr-only"> (opens YouTube in a new tab)</span>
          </span>
        </a>
      ) : null}

      {pulse.state === "operator_note" ? (
        <IdentitiSection
          boxed
          eyebrow="Operator note"
          title="A note from TatvaOps operations"
          action={<IdentitiChip>{pulse.sourceLabel}</IdentitiChip>}
        >
          <div className="rounded-lg border border-border bg-surface-muted/60 p-4 sm:p-4">
            <p className="max-w-[68ch] text-[15px] leading-7 text-text-secondary">{pulse.summary}</p>
            <p className="type-meta mt-2">
              Written by TatvaOps operations{pulse.writtenOn ? ` on ${pulse.writtenOn}` : ""}. Not AI-generated and not a customer review.
            </p>
          </div>
        </IdentitiSection>
      ) : (
        <IdentitiSection
          boxed
          eyebrow="AI review"
          title="What customers are saying"
          action={<IdentitiChip active>{pulse.sourceLabel}</IdentitiChip>}
        >
          {pulse.state === "ai" ? (
            <div className="rounded-lg border border-border bg-surface-muted/60 p-4 sm:p-4">
              <p className="inline-flex items-center gap-1.5 type-micro text-brand">
                <Sparkles className="size-3.5" aria-hidden />
                AI-generated summary of {pulse.sourceCount} linked {pulse.sourceCount === 1 ? "source" : "sources"}
              </p>
              <p className="mt-2 max-w-[68ch] text-[15px] leading-7 text-text-secondary">{pulse.summary}</p>
            </div>
          ) : (
            <p className="text-sm leading-6 text-muted-foreground">
              {pulse.state === "disabled"
                ? "The AI review summary is switched off for this brand."
                : "Not enough eligible sources for a labelled summary yet."}
            </p>
          )}
        </IdentitiSection>
      )}
    </div>
  );
}
