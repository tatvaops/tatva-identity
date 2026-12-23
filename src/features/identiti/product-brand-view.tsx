"use client";

import Link from "next/link";
import { isPlaceholderOperatorNote, operatorNoteFootnote } from "@/features/identiti/strength-evidence";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { ArrowUpRight, BadgeCheck, ChevronRight, CirclePlay, MapPin, MessageSquareReply, MessagesSquare, Pencil, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/states/empty-state";
import { DemoBadge } from "@/components/identity/demo-badge";
import { PhotoFrame } from "@/components/identity/media-photo";
import { InitialsAvatar, OrgMonogram, orgInitials } from "@/components/identity/visuals";
import { SaveButton } from "@/components/identity/save-button";
import { useFeature } from "@/components/providers/feature-flags-provider";
import { VendorContactForm } from "@/features/company/vendor-contact-form";
import type { EnquiryButtonData } from "@/features/enquiries/enquiry-button-data";
import { EnquiryCta } from "@/features/enquiries/enquiry-cta";
import { ENQUIRIES_FEATURE } from "@/lib/domain/enquiry";
import { publicWebsiteHref } from "@/features/company/public-website";
import { SectionUnavailable } from "@/features/company/section-unavailable";
import type { BrandSectionFailures } from "@/features/identiti/brand-sections";
import { failedSectionNames } from "@/features/profile/section-load";
import { EvidenceIncompleteNote } from "@/features/profile/section-load-parts";
import { PersonCard } from "@/components/cards/entity-cards";
import { DirectoryList, DirectoryListItem, DIRECTORY_STRETCH, DIRECTORY_TITLE_WRAP } from "@/components/cards/directory-list";
import { CoverMedia } from "@/features/identiti/directory-kit";
import { DIRECTORY_CARD, DIRECTORY_CARD_LINK, showsRealChecks } from "@/features/identiti/directory-shared";
import { useContactBarRoom } from "@/features/identiti/pro-hire-bar";
import { ProjectCard, projectTypeLabel, type ProjectCardData } from "@/features/projects/project-card";
import { hueFromId } from "@/lib/domain/passport-strength";
import { cn } from "@/lib/utils";
import { publicVideoHref } from "@/lib/media/public-url";
import { isDemoRecordId, noChecksLabel } from "@/lib/domain/demo";
import type { IdentitiBrand, IdentitiProject } from "@/lib/data/identiti";
import type { BrandReviewPulse } from "@/lib/data/brand-evidence";
import type { PublicProfile } from "@/lib/types/identity";
import {
  ActionRow,
  EvidenceChips,
  IdentitiChip,
  IdentitiSection,
  IdentityHeader,
  MetaLine,
  ReadableText,
  StarRating,
} from "@/features/identiti/identiti-chrome";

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
  /** An operator confirmed this use with evidence. Never true for a demonstration brand. */
  verified?: boolean;
  product: Product | null;
  project: IdentitiProject | null;
};

/** Operator switch for the phone contact bar on product and service brand pages. */
export const BRAND_CONTACT_BAR_FLAG = "company-brand-contact-bar";

/** Products shown before "Show all": three rows of two on a phone, two rows of three on a desktop. */
const CATALOGUE_PREVIEW = 6;

/** On phones the header actions sit two to a row; the primary, or an odd one out, takes the whole row. */
export const BRAND_ACTION_FULL_ROW = "col-span-2 sm:col-span-1";

/* ------------------------------------------------------------------------------------------
 * Brand page parts, shared with ServiceBrandView.
 * ---------------------------------------------------------------------------------------- */

export type BrandProofStat = {
  label: string;
  value: string | null | undefined;
  hint?: string | null;
  /** In-page anchor of the section holding the evidence, e.g. "#products". */
  href?: string;
};

/**
 * The header's proof strip: the EvidenceStrip layout, but a figure with evidence on the
 * page jumps to it. Figures that are missing or zero are left out, and with none left the
 * strip is too.
 */
export function BrandProofStrip({ items, label }: Readonly<{ items: BrandProofStat[]; label: string }>) {
  const visible = items.filter((item) => item.value != null && item.value !== "" && item.value !== "0");
  if (visible.length === 0) return null;
  return (
    <dl
      aria-label={label}
      className="grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-border px-3.5 py-3 sm:grid-cols-3 sm:gap-x-4 sm:gap-y-3 sm:px-5 sm:py-3.5 lg:flex lg:flex-wrap lg:gap-x-8 lg:px-6 lg:py-4"
    >
      {visible.map((item) => (
        <div key={item.label} className="relative min-w-0">
          <dt className="type-micro">{item.label}</dt>
          <dd className="mt-1 break-words text-sm font-semibold tracking-tight text-foreground tabular-nums sm:text-base">
            {item.href ? (
              <a
                href={item.href}
                className="group/stat inline-flex items-center gap-0.5 rounded-sm underline-offset-4 outline-none after:absolute after:-inset-1 after:rounded-md hover:text-brand hover:underline focus-visible:after:ring-2 focus-visible:after:ring-ring"
              >
                {item.value}
                <ChevronRight
                  className="size-3.5 text-muted-foreground transition-transform duration-150 group-hover/stat:translate-x-0.5 group-hover/stat:text-brand motion-reduce:transition-none"
                  aria-hidden
                />
                <span className="sr-only"> (see the evidence below)</span>
              </a>
            ) : (
              item.value
            )}
          </dd>
          {item.hint ? <dd className="mt-0.5 text-xs leading-5 text-muted-foreground">{item.hint}</dd> : null}
        </div>
      ))}
    </dl>
  );
}

/** The forum as a quiet text link under the header actions. Contacting the brand stays the primary action. */
export function BrandCommunityLink({ href, name }: Readonly<{ href: string; name: string }>) {
  return (
    <Link
      href={href}
      className="mt-1.5 inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-sm text-sm font-medium text-text-secondary underline-offset-4 transition-colors duration-150 hover:text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none sm:mt-2 sm:min-h-0"
    >
      <MessagesSquare className="size-4 shrink-0" aria-hidden />
      <span className="min-w-0 break-words">Ask the community about {name}</span>
    </Link>
  );
}

/** Save for a signed-in visitor; for anyone else a sign-in link with the same intent. */
export function BrandSaveAction({
  id,
  saved,
  signedIn,
  signInHref,
  className,
}: Readonly<{ id: string; saved: boolean; signedIn: boolean; signInHref: string; className?: string }>) {
  if (signedIn) return <SaveButton kind="organisation" id={id} saved={saved} className={className} />;
  return (
    <Button asChild variant="outline" className={className}>
      <Link href={signInHref}>Save brand</Link>
    </Button>
  );
}

/** Filter or choice pill with a 44px touch target on phones. */
export function BrandFilterPill({ active, onClick, children }: Readonly<{ active: boolean; onClick: () => void; children: ReactNode }>) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "pressable min-h-11 shrink-0 rounded-full border px-3.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9",
        active
          ? "border-brand/40 bg-secondary text-brand"
          : "border-border bg-white text-text-secondary hover:border-border-strong hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

/** Horizontal row of pills: scrolls sideways on phones, wraps from sm. Bleeds to the edges of a boxed section. */
export const BRAND_PILL_ROW =
  "-mx-3.5 flex gap-2 overflow-x-auto px-3.5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden";

/**
 * One project as a compact row: its cover thumbnail, name and the facts that matter on
 * this page. Matches the credit rows on the project page, so the two read as one system.
 */
export function BrandProjectRow({
  project,
  heading = "h3",
  eyebrow,
  meta,
  quote,
  chips,
}: Readonly<{
  project: Pick<IdentitiProject, "id" | "slug" | "name" | "coverImageUrl">;
  /** h4 when the rows sit under an h3 inside a section. */
  heading?: "h3" | "h4";
  /** Short line above the name, e.g. the product and where it was applied. */
  eyebrow?: string | null;
  meta?: string | null;
  /** Words from the project, shown as a quote. */
  quote?: string | null;
  chips?: ReactNode;
}>) {
  const Heading = heading;
  return (
    <article className="group relative flex min-h-16 min-w-0 items-start gap-3 rounded-xl border border-border bg-white p-3 shadow-[var(--shadow-xs)] transition-[border-color,box-shadow] duration-150 ease-out hover:border-border-strong hover:shadow-[var(--shadow-sm)] motion-reduce:transition-none sm:p-3.5">
      <div aria-hidden className="shrink-0">
        <PhotoFrame
          src={project.coverImageUrl}
          alt=""
          fallbackLabel={project.name}
          className="size-16 rounded-lg border border-border sm:size-[4.5rem]"
        />
      </div>
      <div className="min-w-0 flex-1">
        {eyebrow ? <p className="line-clamp-1 text-xs font-medium text-brand">{eyebrow}</p> : null}
        <Heading className={cn("min-w-0", eyebrow && "mt-0.5")}>
          <Link href={`/projects/${project.slug}`} className={cn(DIRECTORY_TITLE_WRAP, DIRECTORY_STRETCH, "after:rounded-xl")}>
            {project.name}
          </Link>
        </Heading>
        {meta ? <p className="type-meta mt-0.5 line-clamp-1">{meta}</p> : null}
        {quote ? <p className="mt-1.5 line-clamp-2 text-[13px] leading-5 text-text-secondary">“{quote}”</p> : null}
        <div className="relative z-10 mt-1.5 flex flex-wrap items-center gap-1.5 empty:hidden">
          <DemoBadge id={project.id} />
          {chips}
        </div>
      </div>
      <ChevronRight
        className="mt-1 size-4 shrink-0 text-muted-foreground/60 transition-[transform,color] duration-150 group-hover:translate-x-0.5 group-hover:text-foreground motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
        aria-hidden
      />
    </article>
  );
}

/** "Verified" on a project row: a completed check on a live record only. */
export function ProjectVerifiedChip({ project }: Readonly<{ project: Pick<IdentitiProject, "id" | "verified"> }>) {
  if (!project.verified || !showsRealChecks(project.id)) return null;
  return (
    <Badge variant="verified">
      <BadgeCheck aria-hidden />
      Verified
    </Badge>
  );
}

/**
 * Photo cards of projects: a sideways row on phones, where the next card peeks in, and a
 * two-column grid from sm. A lone card takes the full width.
 */
export function BrandProjectGallery({
  items,
  label,
}: Readonly<{ items: { project: ProjectCardData; note?: ReactNode }[]; label: string }>) {
  const single = items.length === 1;
  return (
    <ul
      aria-label={label}
      className="-mx-3.5 flex snap-x snap-mandatory scroll-px-3.5 gap-3 overflow-x-auto overscroll-x-contain px-3.5 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-4 sm:overflow-visible sm:px-0 sm:pb-0 [&::-webkit-scrollbar]:hidden"
    >
      {items.map(({ project, note }) => (
        <li key={project.id} className={cn("min-w-0 shrink-0 snap-start sm:w-auto", single ? "w-full" : "w-[84%]")}>
          <ProjectCard project={project} heading="h3" note={note} />
        </li>
      ))}
    </ul>
  );
}

/**
 * company-brand-contact-bar: on phones, once the header's actions have scrolled above the
 * screen, a slim bar keeps the brand's name and its contact action one tap away. It sits
 * above the app's bottom navigation and is hidden from md up, where the header stays in
 * reach. It stays mounted while hidden (inert), so a draft in its dialog is never lost.
 * Its room is kept at the end of the page (useContactBarRoom) for as long as it is mounted.
 */
export function BrandContactBar({
  watch,
  name,
  logoPath,
  detail,
  children,
}: Readonly<{
  /** The header actions: the bar shows once they are above the screen. */
  watch: RefObject<HTMLElement | null>;
  name: string;
  logoPath: string | null;
  detail: string | null;
  /** The contact control, at 44px. */
  children: ReactNode;
}>) {
  const [visible, setVisible] = useState(false);
  useContactBarRoom();

  useEffect(() => {
    const target = watch.current;
    if (!target || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) setVisible(!entry.isIntersecting && entry.boundingClientRect.top < 0);
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [watch]);

  return (
    <div
      inert={!visible}
      className={cn(
        // Above the shell's bottom bar (--shell-bottom-bar); without one, clear of the home indicator (--shell-bottom-safe).
        "fixed inset-x-0 bottom-[var(--shell-bottom-bar,calc(4rem+env(safe-area-inset-bottom)))] z-30 px-3 pb-[calc(0.5rem+var(--shell-bottom-safe,0px))] transition-[opacity,translate] duration-200 ease-out motion-reduce:transition-none md:hidden",
        visible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0",
      )}
    >
      <section
        aria-label={`Contact ${name}`}
        className="mx-auto flex max-w-lg items-center gap-3 rounded-xl border border-border bg-white/95 py-2 pl-2.5 pr-2 shadow-[var(--shadow-float)] backdrop-blur-md"
      >
        <OrgMonogram name={name} src={logoPath} size={36} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">{name}</p>
          {detail ? <p className="truncate text-xs text-muted-foreground">{detail}</p> : null}
        </div>
        {children}
      </section>
    </div>
  );
}

/** A YouTube video of the brand, opened in a new tab. */
export function BrandVideoLink({
  href,
  kind,
  title,
  duration,
  className,
}: Readonly<{ href: string; kind: string; title: string; duration: string | null; className?: string }>) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "group flex min-w-0 items-center gap-3 rounded-xl border border-border bg-white p-3.5 shadow-[var(--shadow-xs)] transition-colors duration-150 ease-out hover:border-border-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none sm:gap-3.5 sm:p-4",
        className,
      )}
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-full border border-border bg-surface-muted text-brand">
        <CirclePlay className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-muted-foreground">
          {kind} on YouTube{duration ? ` · ${duration}` : ""}
        </span>
        <span className="mt-0.5 block break-words text-sm font-semibold text-foreground">{title}</span>
      </span>
      <span className="hidden shrink-0 items-center gap-1 text-sm font-medium text-brand group-hover:underline sm:inline-flex">
        Watch
        <ArrowUpRight className="size-4" aria-hidden />
      </span>
      <span className="sr-only"> (opens YouTube in a new tab)</span>
    </a>
  );
}

/* ------------------------------------------------------------------------------------------
 * Product brand page.
 * ---------------------------------------------------------------------------------------- */

function ProductTile({ product, href }: Readonly<{ product: Product; href: string }>) {
  const facts = [product.application_family, product.category].filter(Boolean).join(" · ");
  return (
    <article className={DIRECTORY_CARD}>
      <CoverMedia src={product.photo_url} mark={product.name} className="aspect-[4/3] w-full border-b border-border" />
      <div className="flex min-w-0 flex-1 flex-col p-2.5 sm:p-4">
        {facts ? <p className="truncate text-[11px] font-medium text-muted-foreground sm:text-xs">{facts}</p> : null}
        <h3 className="mt-0.5 min-w-0 [text-wrap:pretty] sm:mt-1">
          <Link
            href={href}
            className={cn(
              DIRECTORY_CARD_LINK,
              "line-clamp-2 break-words text-sm font-semibold leading-snug tracking-[-0.01em] text-foreground transition-colors duration-150 group-hover:text-brand motion-reduce:transition-none sm:text-base",
            )}
          >
            {product.name}
          </Link>
        </h3>
        {/* A demonstration product and its indicative price are labelled on the tile: phones hide the description. */}
        <DemoBadge id={product.id} className="mt-1.5" />
        {product.description ? (
          <p className="mt-1.5 line-clamp-2 text-sm leading-[1.45] text-text-secondary max-sm:hidden">{product.description}</p>
        ) : null}
        {product.indicative_price_label ? (
          <p className="mt-auto line-clamp-2 pt-2 text-[13px] font-semibold tabular-nums text-foreground sm:pt-3">
            {product.indicative_price_label}
          </p>
        ) : null}
      </div>
    </article>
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
  canEdit = false,
  isStaff = false,
  ownerPanel = null,
  catalogue = null,
  unavailable = {},
  enquiry = null,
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
  /** The viewer is an owner or admin of this brand. Decided on the server. */
  canEdit?: boolean;
  /**
   * The viewer works for this brand (owner, admin or recruiter). Decided on the server.
   * Staff never get the visitor's contact actions on their own brand's page.
   */
  isStaff?: boolean;
  /** Owner checklist, rendered on the server only for an owner or admin. */
  ownerPanel?: ReactNode;
  /** The services and credentials listed on the edit page, rendered on the server (BrandCatalogueSections). */
  catalogue?: ReactNode;
  /** Sections whose read failed. Each shows a notice with retry, never its empty state. */
  unavailable?: BrandSectionFailures;
  /** The request button's data and reply time (getEnquiryPageContext). Without it, the earlier contact dialog. */
  enquiry?: EnquiryButtonData | null;
}) {
  const families = useMemo(() => [...new Set(products.map((product) => product.application_family).filter(Boolean))], [products]);
  const [family, setFamily] = useState<string>("all");
  const [showAll, setShowAll] = useState(false);
  const actionsRef = useRef<HTMLDivElement>(null);
  const catalogueId = useId();
  const contactBar = useFeature(BRAND_CONTACT_BAR_FLAG);
  // Structured requests (switch "company-enquiries"); off, the page is as it was.
  const requestsOn = useFeature(ENQUIRIES_FEATURE) && Boolean(enquiry);
  const pulse = ai;
  // canEdit implies staff; a recruiter is staff without edit rights.
  const ownsPage = isStaff || canEdit;
  const proof = uses.filter((row) => row.project);
  const verifiedUses = proof.filter((row) => row.verified).length;
  const filtered = family === "all" ? products : products.filter((product) => product.application_family === family);
  const shownProducts = showAll ? filtered : filtered.slice(0, CATALOGUE_PREVIEW);
  const discuss = signedIn ? `/forum/new/product_brand/${brand.id}` : `/auth/sign-in?next=/product-brands/${brand.slug}`;
  const signInHref = `/auth/sign-in?next=/product-brands/${brand.slug}`;
  // A demonstration brand's seeded video link is a placeholder, not this brand's footage: it is not offered.
  const factory = isDemoRecordId(brand.id) ? undefined : videos[0];
  const factoryHref = publicVideoHref(factory?.youtube_url);
  const serving = brand.servingRegions ?? brand.serviceAreas[0] ?? null;
  // Only recorded product uses are "application proof". Projects that merely name the brand
  // as client or contractor get their own section below and make no product-use claim.
  const proofProjectIds = new Set(proof.map((row) => row.project?.id));
  const linkedProjects = projects.filter((project) => !proofProjectIds.has(project.id));
  // Hidden when it is a placeholder (example.invalid) or not an http(s) link.
  const website = publicWebsiteHref(brand.website);
  const stripMissing = failedSectionNames(unavailable, { products: "products", uses: "project uses" });
  // Team members and blocked pairs get no request button, so no bar to hold one.
  const showBar = contactBar && !ownsPage && !(requestsOn && (enquiry?.state.own || enquiry?.state.blocked));
  const productNames = products.map((product) => product.name);
  const requestAction = (className: string, inBar = false) =>
    enquiry ? (
      <EnquiryCta
        target={{ kind: "organisation", id: brand.id, name: brand.name }}
        viewerId={enquiry.viewerId}
        path={enquiry.path}
        state={enquiry.state}
        label="Ask the brand"
        defaultAsk="details"
        primary={!inBar}
        showNotes={!inBar}
        className={className}
        needSuggestions={productNames}
        placeSuggestions={brand.serviceAreas}
        legacy={{ label: "Contact this brand", intent: "contact", className }}
      />
    ) : (
      <VendorContactForm
        organisationId={brand.id}
        organisationName={brand.name}
        signedIn={signedIn}
        signInHref={signInHref}
        label="Contact this brand"
        intent="contact"
        className={className}
      />
    );
  // With no website the one secondary action left takes the whole row on phones.
  const loneSecondary = website ? undefined : BRAND_ACTION_FULL_ROW;

  // No bottom padding on phones: the shell's ad slot (mt-8) or <main>'s own padding ends the page, as on
  // job and gig pages. BrandContactBar keeps its room at the end of the page (useContactBarRoom).
  const page = (
    <div className="content-wrap space-y-4 sm:space-y-5 sm:pb-10">
      <IdentityHeader
        cover={brand.coverPath}
        demoId={brand.id}
        eyebrow={brand.categoryLabel ?? "Product brand"}
        title={brand.name}
        avatar={
          <InitialsAvatar
            initials={orgInitials(brand.name)}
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
              { key: "replies", icon: <MessageSquareReply />, content: enquiry?.replyTime },
            ]}
          />
        }
        evidence={
          <EvidenceChips
            emptyLabel={noChecksLabel(brand.id, "Business verification not completed yet")}
            items={[
              { key: "gst", label: "GST verified", show: brand.gstVerified },
              { key: "kyc", label: "KYC verified", show: brand.kycVerified },
            ]}
          />
        }
        actions={
          <div ref={actionsRef}>
            <ActionRow>
              {canEdit ? (
                <Button asChild className={BRAND_ACTION_FULL_ROW}>
                  <Link href={`/companies/${brand.slug}/edit`}>
                    <Pencil aria-hidden />
                    Edit page
                  </Link>
                </Button>
              ) : null}
              {ownsPage ? (
                <Button asChild variant="outline" className={loneSecondary}>
                  <Link href={discuss}>Start a forum thread</Link>
                </Button>
              ) : (
                requestAction(BRAND_ACTION_FULL_ROW)
              )}
              {ownsPage ? null : (
                <BrandSaveAction id={brand.id} saved={saved} signedIn={signedIn} signInHref={signInHref} className={loneSecondary} />
              )}
              {website ? (
                <Button asChild variant="outline">
                  <a href={website} target="_blank" rel="noopener noreferrer">
                    Website
                    <ArrowUpRight aria-hidden />
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </Button>
              ) : null}
            </ActionRow>
            {ownsPage ? null : <BrandCommunityLink href={discuss} name={brand.name} />}
          </div>
        }
        footer={
          <>
            <BrandProofStrip
              label="Brand record"
              items={[
                // A count from a failed read is not a count: the figure is left out and the note below says so.
                {
                  label: "Products listed",
                  value: !unavailable.products && products.length ? String(products.length) : null,
                  href: "#products",
                },
                {
                  label: "Project uses",
                  value: !unavailable.uses && proof.length ? String(proof.length) : null,
                  hint: !unavailable.uses && verifiedUses ? `${verifiedUses} verified` : null,
                  href: "#application-proof",
                },
              ]}
            />
            <EvidenceIncompleteNote names={stripMissing} />
          </>
        }
      >
        {brand.averageRating != null ? (
          <div className="mt-3">
            <StarRating value={brand.averageRating} count={brand.verifiedReviewCount || null} />
          </div>
        ) : null}
      </IdentityHeader>

      {ownerPanel}

      <IdentitiSection boxed id="products" title="Products">
        {unavailable.products ? (
          <SectionUnavailable what="products" />
        ) : products.length === 0 ? (
          <EmptyState
            title="No products listed yet"
            body="Catalogue items appear when the brand publishes them. Indicative prices show only when provided."
          />
        ) : (
          <>
            {families.length > 1 ? (
              <div className={cn(BRAND_PILL_ROW, "mb-3")} role="group" aria-label="Filter by application family">
                <BrandFilterPill active={family === "all"} onClick={() => setFamily("all")}>
                  All families
                </BrandFilterPill>
                {families.map((item) => (
                  <BrandFilterPill key={item} active={family === item} onClick={() => setFamily(item)}>
                    {item}
                  </BrandFilterPill>
                ))}
              </div>
            ) : null}
            <ul id={catalogueId} className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3" aria-label="Products">
              {shownProducts.map((product) => (
                <li key={product.id} className="min-w-0">
                  <ProductTile product={product} href={`/product-brands/${brand.slug}/products/${product.slug}`} />
                </li>
              ))}
            </ul>
            {filtered.length > CATALOGUE_PREVIEW ? (
              <Button
                type="button"
                variant="outline"
                size="touch"
                className="mt-3 w-full sm:mt-4 sm:w-auto"
                aria-expanded={showAll}
                aria-controls={catalogueId}
                onClick={() => setShowAll((current) => !current)}
              >
                {showAll ? "Show fewer products" : `Show all ${filtered.length} products`}
              </Button>
            ) : null}
          </>
        )}
      </IdentitiSection>

      {catalogue}

      {unavailable.uses ? (
        <IdentitiSection boxed id="application-proof" title="Used on projects">
          <SectionUnavailable what="recorded product uses" />
        </IdentitiSection>
      ) : proof.length > 0 ? (
        <IdentitiSection boxed id="application-proof" title="Used on projects">
          <ul className="grid gap-2 sm:grid-cols-2" aria-label="Recorded uses of this brand’s products">
            {proof.map((row) =>
              row.project ? (
                <li key={row.id} className="min-w-0">
                  <BrandProjectRow
                    project={row.project}
                    eyebrow={[row.product?.name, row.application].filter(Boolean).join(" · ") || null}
                    meta={row.location && row.location !== row.project.city ? row.location : row.project.city}
                    quote={row.endorsement}
                    chips={
                      row.verified ? (
                        <Badge variant="verified">
                          <BadgeCheck aria-hidden />
                          Verified use
                        </Badge>
                      ) : null
                    }
                  />
                </li>
              ) : null,
            )}
          </ul>
        </IdentitiSection>
      ) : null}

      {brand.about ? (
        <IdentitiSection boxed id="about" title={`About ${brand.name}`}>
          <ReadableText>{brand.about}</ReadableText>
        </IdentitiSection>
      ) : null}

      {unavailable.videos ? <SectionUnavailable quiet what="the brand video" /> : null}
      {factory && factoryHref ? (
        <BrandVideoLink href={factoryHref} kind="Brand video" title={factory.title} duration={factory.duration_label} />
      ) : null}

      {unavailable.projects ? (
        <IdentitiSection boxed id="linked-projects" title="Linked projects">
          <SectionUnavailable what="linked projects" />
        </IdentitiSection>
      ) : linkedProjects.length > 0 ? (
        <IdentitiSection
          boxed
          id="linked-projects"
          title="Linked projects"
          description={`Projects that name ${brand.name} as client or main contractor. No product use is recorded on them.`}
        >
          <ul className="grid gap-2 sm:grid-cols-2" aria-label="Projects linked to this brand">
            {linkedProjects.map((project) => (
              <li key={project.id} className="min-w-0">
                <BrandProjectRow
                  project={project}
                  meta={[project.type ? projectTypeLabel(project.type) : null, project.city].filter(Boolean).join(" · ") || null}
                  chips={<ProjectVerifiedChip project={project} />}
                />
              </li>
            ))}
          </ul>
        </IdentitiSection>
      ) : null}

      {unavailable.people ? (
        <IdentitiSection boxed title="People on these projects">
          <SectionUnavailable what="people on these projects" />
        </IdentitiSection>
      ) : people.length > 0 ? (
        <IdentitiSection
          boxed
          title="People on these projects"
          description="People who opted in to being shown on projects that name this brand. It does not mean they used its products."
        >
          <DirectoryList>
            {people.map((person) => (
              <DirectoryListItem key={person.id}>
                <PersonCard profile={person} />
              </DirectoryListItem>
            ))}
          </DirectoryList>
        </IdentitiSection>
      ) : null}

      {pulse.state === "operator_note" ? (
        // A seed placeholder is not a note written for readers: the section is left out.
        isPlaceholderOperatorNote(pulse.summary) ? null : (
          <IdentitiSection
            boxed
            title="A note from the Tatva team"
            action={<IdentitiChip>{pulse.sourceLabel}</IdentitiChip>}
          >
            <div className="rounded-lg border border-border bg-surface-muted/60 p-4">
              <p className="max-w-[68ch] text-[15px] leading-7 text-text-secondary">{pulse.summary}</p>
              <p className="type-meta mt-2">{operatorNoteFootnote(pulse.summary, pulse.writtenOn)}</p>
            </div>
          </IdentitiSection>
        )
      ) : pulse.state === "ai" || pulse.state === "unavailable" ? (
        // With nothing to summarise the section would only say so: it is left out.
        <IdentitiSection boxed title="What customers are saying" action={<IdentitiChip active>{pulse.sourceLabel}</IdentitiChip>}>
          {pulse.state === "ai" ? (
            <div className="rounded-lg border border-border bg-surface-muted/60 p-4">
              <p className="inline-flex items-center gap-1.5 type-micro text-brand">
                <Sparkles className="size-3.5" aria-hidden />
                AI-generated summary of {pulse.sourceCount} linked {pulse.sourceCount === 1 ? "source" : "sources"}
              </p>
              <p className="mt-2 max-w-[68ch] text-[15px] leading-7 text-text-secondary">{pulse.summary}</p>
            </div>
          ) : (
            <p className="text-sm leading-6 text-muted-foreground">
              The review summary could not be loaded just now. Reload the page to try again.
            </p>
          )}
        </IdentitiSection>
      ) : null}
    </div>
  );

  return (
    <>
      {page}
      {/* After the page, not its last child: there the fixed bar gave the last section a space-y margin before the ad. */}
      {showBar ? (
        <BrandContactBar watch={actionsRef} name={brand.name} logoPath={brand.logoPath} detail={brand.categoryLabel ?? brand.city}>
          {requestAction("h-11 shrink-0 px-4 sm:h-11 sm:px-4", true)}
        </BrandContactBar>
      ) : null}
    </>
  );
}
