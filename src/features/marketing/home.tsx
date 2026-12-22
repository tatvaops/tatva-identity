import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  Building2,
  ChevronRight,
  FileCheck2,
  Hammer,
  HardHat,
  IdCard,
  Layers,
  MessagesSquare,
  NotebookPen,
  Package,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { CardMeta, publicCardFacts } from "@/components/cards/entity-cards";
import {
  DirectoryList,
  DirectoryListItem,
  DirectoryMeta,
  DirectoryTrailing,
  DIRECTORY_ABOVE,
  DIRECTORY_ROW_LINKED,
  DIRECTORY_TITLE,
} from "@/components/cards/directory-list";
import { DemoBadge } from "@/components/identity/demo-badge";
import { PhotoFrame } from "@/components/identity/media-photo";
import { InitialsAvatar } from "@/components/identity/visuals";
import { AvailabilityBadge, VerificationBadge } from "@/components/identity/verification";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MarketingHeroSection } from "@/features/marketing/marketing-hero";
import { TatvaOpsHomeAd, TatvaOpsHomeMidAd } from "@/features/marketing/tatvaops-ad";
import { SearchBox } from "@/features/search/search-box";
import { brandPublicHref, isGigOccupation, personPublicHref } from "@/lib/domain/identiti-routes";
import { visibleTatvaEcosystemApps } from "@/lib/tatva-ops/ecosystem";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { organisationTypeLabel } from "@/lib/domain/org-config";
import { flagsFromProfile, headerFlags } from "@/lib/domain/verification";
import type { IdentitiBrand, IdentitiProject } from "@/lib/data/identiti";
import type { GigPost, JobPost, Post, PublicProfile } from "@/lib/types/identity";
import { cn } from "@/lib/utils";

/* Directory entry points. Copy describes what each directory holds, never how much. */
const EXPLORE: { href: string; label: string; detail: string; icon: LucideIcon }[] = [
  { href: "/professionals", label: "Professionals", detail: "Career passports, roles and named projects", icon: UserRound },
  { href: "/gig-workers", label: "Gig workers", detail: "Trade, availability and completed site work", icon: HardHat },
  { href: "/service-brands", label: "Service brands", detail: "Contractors and interior teams, judged by delivery", icon: Building2 },
  { href: "/product-brands", label: "Product brands", detail: "Product families and application proof", icon: Package },
  { href: "/projects", label: "Projects", detail: "Delivered work with labelled verification", icon: Layers },
  { href: "/journals", label: "Site journals", detail: "Execution diaries from live sites", icon: NotebookPen },
  { href: "/careers", label: "Careers", detail: "Open roles with shareable apply links", icon: Briefcase },
  { href: "/gigs", label: "Gigs", detail: "Short site work with shift and pay", icon: Hammer },
];

/* The three evidence labels a passport uses. Explanatory copy, not data. */
const EVIDENCE_LADDER = [
  {
    label: "Claimed",
    variant: "muted" as const,
    icon: IdCard,
    body: "Stated by the member: role, trade, city and experience.",
  },
  {
    label: "Evidence-backed",
    variant: "primary" as const,
    icon: FileCheck2,
    body: "Supported by attached projects, photos, certificates or memberships.",
  },
  {
    label: "Verified",
    variant: "verify" as const,
    icon: BadgeCheck,
    body: "A completed check, labelled with what was checked. Document numbers are never shown.",
  },
];

const PILLARS: { title: string; body: string; icon: LucideIcon }[] = [
  {
    title: "Identity",
    icon: IdCard,
    body: "A professional or brand passport with role, location and capability — not a social wall.",
  },
  {
    title: "Evidence",
    icon: Layers,
    body: "Projects, media, certifications and memberships that support claims with first-party proof.",
  },
  {
    title: "Trust",
    icon: BadgeCheck,
    body: "Labelled verification for identity, employment and trade. No mysterious score.",
  },
  {
    title: "Opportunity",
    icon: Briefcase,
    body: "Careers, jobs and gigs connected to real organisations — apply without inventing hiring.",
  },
];

const STEPS = [
  {
    step: "01",
    title: "Create your passport",
    body: "Sign in with WhatsApp OTP and publish the identity sections you choose to make public.",
  },
  {
    step: "02",
    title: "Attach delivered work",
    body: "Add experience, projects, skills and certifications. Evidence stays labelled — claimed, evidence-backed or verified.",
  },
  {
    step: "03",
    title: "Find opportunity",
    body: "Explore careers, jobs and gigs, or let organisations discover you through public proof — not a hidden score.",
  },
];

const FOOTER_COLUMNS: { title: string; links: [string, string][] }[] = [
  {
    title: "People",
    links: [
      ["/professionals", "Professionals"],
      ["/gig-workers", "Gig workers"],
    ],
  },
  {
    title: "Brands",
    links: [
      ["/service-brands", "Service brands"],
      ["/product-brands", "Product brands"],
    ],
  },
  {
    title: "Proof",
    links: [
      ["/projects", "Projects"],
      ["/journals", "Site journals"],
    ],
  },
  {
    title: "Opportunity",
    links: [
      ["/careers", "Careers"],
      ["/gigs", "Gigs"],
    ],
  },
  {
    title: "Community",
    links: [
      ["/forums", "Brand forum"],
      ["/search", "Search"],
    ],
  },
];

type ShelfItem = { key: string; title: string; body: string; href: string; action: string; icon: LucideIcon };

export function MarketingHome({
  serviceBrands,
  productBrands,
  professionals,
  gigWorkers,
  projects,
  jobs = [],
  gigs = [],
  posts = [],
  opsOrigin,
}: Readonly<{
  serviceBrands: IdentitiBrand[];
  productBrands: IdentitiBrand[];
  professionals: PublicProfile[];
  gigWorkers: PublicProfile[];
  projects: IdentitiProject[];
  jobs?: JobPost[];
  gigs?: GigPost[];
  posts?: Post[];
  opsOrigin: string;
}>) {
  const featured = professionals[0] ?? gigWorkers[0] ?? null;
  const supportingPeople = [
    ...professionals.filter((person) => person.id !== featured?.id),
    ...gigWorkers.filter((person) => person.id !== featured?.id),
  ].slice(0, 4);
  const heroProject = projects[0] ?? null;

  // Gig workers already shown in "People" are not repeated in the gig-worker strip.
  const shownPeople = new Set([featured?.id, ...supportingPeople.map((person) => person.id)]);
  const moreGigWorkers = gigWorkers.filter((person) => !shownPeople.has(person.id)).slice(0, 4);

  const hasPeople = Boolean(featured) || supportingPeople.length > 0;
  const hasBrands = serviceBrands.length > 0 || productBrands.length > 0;

  // Sections with nothing published yet collapse into one honest "being published" shelf.
  const shelfCandidates: Array<ShelfItem | false> = [
    !hasPeople && {
      key: "people",
      title: "Professional passports",
      body: "Executives, designers, delivery leads and tradespeople appear here once they publish a passport.",
      href: "/auth/sign-in",
      action: "Create your passport",
      icon: UserRound,
    },
    serviceBrands.length === 0 &&
      productBrands.length === 0 && {
        key: "brands",
        title: "Service and product brands",
        body: "Contractors, interior teams and manufacturers appear here with their delivered work once an organisation publishes.",
        href: "/companies/new",
        action: "Publish an organisation",
        icon: Building2,
      },
    projects.length === 0 && {
      key: "projects",
      title: "Proof of work",
      body: "Projects with a cover photo, city and labelled verification become the evidence layer of every passport.",
      href: "/projects",
      action: "Browse projects",
      icon: Layers,
    },
  ];
  const shelf = shelfCandidates.filter((item): item is ShelfItem => Boolean(item));

  return (
    <div>
      {/* ------------------------------------------------------------ Hero */}
      <MarketingHeroSection
        copy={
          <>
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-white/55">
              Construction · Interiors · Manufacturing
            </p>
            <h1 className="mt-4 max-w-[14ch] font-display text-[clamp(2.5rem,5.6vw,4.5rem)] font-medium leading-[0.96] tracking-[-0.045em] text-white">
              Proof-led professional identity for the built world.
            </h1>
            <p className="mt-5 max-w-md text-[15px] leading-7 text-white/72 sm:text-base">
              Passports, delivered work and labelled verification. Hire and quote stay in Vertex. Discussions stay on
              Vantage.
            </p>
            <div className="mt-8 flex flex-col gap-2.5 min-[420px]:flex-row min-[420px]:flex-wrap">
              <Button size="lg" asChild className="bg-white text-ink shadow-none hover:bg-white/92">
                <Link href="/auth/sign-in">Create your passport</Link>
              </Button>
              <Button
                size="lg"
                variant="outline"
                asChild
                className="border-white/25 bg-transparent text-white hover:border-white/40 hover:bg-white/10"
              >
                <Link href="/professionals">
                  Explore the network
                  <ArrowRight aria-hidden />
                </Link>
              </Button>
            </div>
          </>
        }
        visual={<HeroProof project={heroProject} person={featured} />}
      />

      <TatvaOpsHomeAd opsOrigin={opsOrigin} />

      {/* --------------------------------------------------------- Explore */}
      <section aria-labelledby="home-explore" className="border-b border-border/70">
        <div className="page-wrap px-4 py-8 sm:px-6 md:py-11 lg:px-8">
          <SectionHead
            id="home-explore"
            eyebrow="Explore"
            title="People, brands, proof and opportunity in one network."
          />
          <div className="mt-5 max-w-2xl sm:mt-6">
            <SearchBox size="page" />
          </div>
          <ul className="mt-6 grid gap-3 sm:mt-7 sm:grid-cols-2 lg:grid-cols-4">
            {EXPLORE.map((item) => (
              <li key={item.href} className="min-w-0">
                <Link
                  href={item.href}
                  className="group pressable flex h-full min-h-11 flex-col gap-3 rounded-2xl border border-border bg-white p-3.5 shadow-[var(--shadow-card)] transition-[border-color,box-shadow,transform] duration-200 hover:border-border-strong hover:shadow-[var(--shadow-md)] motion-reduce:transition-none sm:p-4"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-brand ring-1 ring-border/80">
                    <item.icon className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-1 text-sm font-semibold text-foreground group-hover:text-brand sm:text-[15px]">
                      {item.label}
                      <ChevronRight
                        className="size-3.5 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-brand"
                        aria-hidden
                      />
                    </span>
                    <span className="mt-1 block text-xs leading-5 text-muted-foreground sm:text-sm">{item.detail}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-5">
            <ArrowLink href="/search">Search the full network</ArrowLink>
          </p>
        </div>
      </section>

      {/* ------------------------------------------------------------- Why */}
      <section aria-labelledby="home-why" className="page-wrap px-4 py-7 sm:px-6 sm:py-9 md:py-11 lg:px-8">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-7">
          <SectionHead
            id="home-why"
            eyebrow="Why IDENTITI"
            title="Identity judged by evidence, not a brochure."
            body="Every passport shows what someone claims, what they have delivered, and what has been labelled as verified."
          />
          <ul className="grid gap-x-8 gap-y-7 sm:grid-cols-2">
            {PILLARS.map((item) => (
              <li key={item.title} className="border-t border-border pt-5">
                <item.icon className="size-5 text-brand" aria-hidden />
                <h3 className="type-section mt-3">{item.title}</h3>
                <p className="mt-1.5 text-sm leading-6 text-text-secondary">{item.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ---------------------------------------------------- Proof of work */}
      {projects.length > 0 ? (
        <section aria-labelledby="home-proof" className="border-y border-border/70 bg-white/70">
          <div className="page-wrap px-4 py-7 sm:px-6 sm:py-9 md:py-11 lg:px-8">
            <SectionHead
              id="home-proof"
              eyebrow="Proof of work"
              title="Delivered work, on the record."
              body="Projects carry the city, value and verification label their owners published. Nothing is ranked or scored."
              href="/projects"
              action="View projects"
            />
            <div
              className={cn(
                "mt-6 grid gap-3.5 sm:mt-7 sm:gap-4",
                projects.length > 1 && "lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]",
              )}
            >
              <ProjectFeature project={projects[0]} wide={projects.length === 1} />
              {projects.length > 1 ? (
                <ul className="grid content-start gap-3.5 sm:grid-cols-2 sm:gap-4 lg:grid-cols-1">
                  {projects.slice(1, 3).map((project) => (
                    <li key={project.id} className="min-w-0">
                      <ProjectRow project={project} />
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <JournalsNote />
          </div>
        </section>
      ) : null}

      {/* ----------------------------------------------------------- People */}
      {hasPeople ? (
        <section aria-labelledby="home-people" className="page-wrap px-4 py-7 sm:px-6 sm:py-9 md:py-11 lg:px-8">
          <SectionHead
            id="home-people"
            eyebrow="People"
            title="Passports with named work behind them."
            href="/professionals"
            action="View professionals"
          />
          <div className="mt-6 grid gap-3.5 sm:mt-7 sm:gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            {featured ? <FeaturedPerson person={featured} /> : null}
            {supportingPeople.length > 0 ? (
              <DirectoryList>
                {supportingPeople.map((person) => (
                  <DirectoryListItem key={person.id}>
                    <PersonRow person={person} />
                  </DirectoryListItem>
                ))}
              </DirectoryList>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* ----------------------------------------------------------- Brands */}
      {hasBrands ? <BrandsSection serviceBrands={serviceBrands} productBrands={productBrands} /> : null}

      {/* ----------------------------------------------------- Gig workers */}
      {moreGigWorkers.length > 0 ? (
        <section aria-labelledby="home-gig-workers" className="page-wrap px-4 py-7 sm:px-6 sm:py-9 md:py-11 lg:px-8">
          <SectionHead
            id="home-gig-workers"
            eyebrow="Gig workers"
            title="Trades shown by completed site work."
            href="/gig-workers"
            action="View gig workers"
          />
          <DirectoryList className="mt-6 sm:mt-7">
            {moreGigWorkers.map((person) => (
              <DirectoryListItem key={person.id}>
                <PersonRow person={person} />
              </DirectoryListItem>
            ))}
          </DirectoryList>
        </section>
      ) : null}

      {/* ------------------------------------------------------ Opportunity */}
      <OpportunitySection jobs={jobs} gigs={gigs} />

      <TatvaOpsHomeMidAd opsOrigin={opsOrigin} />

      {/* -------------------------------------------- Being published shelf */}
      {shelf.length > 0 ? (
        <section aria-labelledby="home-shelf" className="page-wrap px-4 py-7 sm:px-6 sm:py-9 md:py-11 lg:px-8">
          <SectionHead
            id="home-shelf"
            eyebrow="Being published"
            title="These parts of the network fill as members publish."
            body="IDENTITI shows only real, published records. Until something is published, we say so instead of showing placeholders."
          />
          <DirectoryList className="mt-6">
            {shelf.map((item) => (
              <DirectoryListItem key={item.key}>
                <div className="flex min-w-0 items-start gap-3 px-3.5 py-3.5 sm:gap-3.5 sm:px-4 sm:py-4">
                  <span className="grid size-9 shrink-0 place-items-center rounded-md bg-secondary text-brand">
                    <item.icon className="size-4" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="type-card">{item.title}</h3>
                    <p className="mt-0.5 line-clamp-2 text-sm leading-6 text-text-secondary">{item.body}</p>
                    <Link
                      href={item.href}
                      className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0"
                    >
                      {item.action}
                      <ArrowRight className="size-3.5" aria-hidden />
                    </Link>
                  </div>
                </div>
              </DirectoryListItem>
            ))}
          </DirectoryList>
          {projects.length === 0 ? <JournalsNote /> : null}
        </section>
      ) : null}

      {/* ---------------------------------------------------- How it works */}
      <section
        aria-labelledby="home-how"
        className={cn("page-wrap px-4 py-7 sm:px-6 sm:py-9 md:py-11 lg:px-8", shelf.length > 0 && "border-t border-border")}
      >
        <SectionHead
          id="home-how"
          eyebrow="How it works"
          title="Build a passport. Attach proof. Share with confidence."
          body="IDENTITI does not invent verification or forum threads. It publishes first-party identity and evidence operators and members actually control."
        />
        <ol className="mt-5 grid gap-5 md:mt-6 md:grid-cols-3 md:gap-6">
          {STEPS.map((item) => (
            <li
              key={item.step}
              className="border-t-2 border-brand/40 pt-5 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1 motion-safe:duration-700"
            >
              <p className="font-display text-2xl font-semibold text-brand" aria-hidden>
                {item.step}
              </p>
              <h3 className="type-section mt-2">{item.title}</h3>
              <p className="mt-1.5 text-sm leading-6 text-text-secondary">{item.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ------------------------------------------- Activity and Vantage */}
      <ActivitySection posts={posts} />

      {/* -------------------------------------------------------- Final CTA */}
      <section aria-labelledby="home-start" className="ink-wash text-white">
        <div className="page-wrap px-4 py-7 sm:px-6 sm:py-9 md:py-11 lg:px-8">
          <div className="max-w-2xl">
            <p className="type-micro text-white/65">IDENTITI</p>
            <h2 id="home-start" className="type-display mt-2 text-[1.55rem] text-white sm:mt-2.5 sm:text-[2rem]">
              Create a professional passport you can share with confidence.
            </h2>
            <p className="mt-3 max-w-xl text-base leading-7 text-white/75 sm:mt-3.5">
              Publish identity, attach proof, and keep private documents off the public record.
            </p>
            <div className="mt-6 flex flex-col gap-2.5 min-[420px]:flex-row min-[420px]:flex-wrap sm:mt-7 sm:gap-3">
              <Button size="lg" asChild className="bg-white text-ink shadow-[var(--shadow-cta)] hover:bg-white/95">
                <Link href="/auth/sign-in">Create your passport</Link>
              </Button>
              <Button
                size="lg"
                variant="outline"
                asChild
                className="border-white/30 bg-white/5 text-white hover:bg-white/10"
              >
                <Link href="/careers">Browse careers</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* ----------------------------------------------------------- Footer */}
      <footer className="border-t border-border/70 bg-white/80">
        <div className="page-wrap px-4 pt-7 pb-7 sm:px-6 sm:pt-10 sm:pb-9 md:pt-12 lg:px-8">
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-8">
            <div className="min-w-0">
              <p className="type-micro text-brand">Tatva</p>
              <p className="type-display mt-1 text-xl tracking-[0.02em] text-foreground sm:text-2xl">IDENTITI</p>
              <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground sm:mt-3">
                Professional identity, proof of work, and opportunity for the Tatva ecosystem.
              </p>
              <Link
                href="/auth/sign-in"
                className="mt-4 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand hover:underline focus-visible:underline focus-visible:outline-none sm:mt-5 sm:min-h-0"
              >
                Create your passport
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </div>
            <nav aria-label="Footer" className="grid grid-cols-2 gap-x-5 gap-y-5 sm:grid-cols-3 sm:gap-y-6 lg:grid-cols-6">
              {FOOTER_COLUMNS.map((column) => (
                <div key={column.title} className="min-w-0">
                  <h2 className="type-micro">{column.title}</h2>
                  <ul className="mt-2 space-y-0.5 sm:mt-3 sm:space-y-1">
                    {column.links.map(([href, label]) => (
                      <li key={href}>
                        <Link
                          href={href}
                          className="inline-flex min-h-10 items-center text-sm text-text-secondary hover:text-foreground focus-visible:text-foreground focus-visible:outline-none sm:min-h-8"
                        >
                          {label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <div className="min-w-0">
                <h2 className="type-micro">Tatva apps</h2>
                <ul className="mt-2 space-y-0.5 sm:mt-3 sm:space-y-1">
                  {visibleTatvaEcosystemApps(opsOrigin)
                    .filter((app) => app.href)
                    .map((app) => (
                      <li key={app.id}>
                        <a
                          href={app.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-10 items-center text-sm text-text-secondary hover:text-foreground focus-visible:text-foreground focus-visible:outline-none sm:min-h-8"
                        >
                          {app.name}
                        </a>
                      </li>
                    ))}
                </ul>
              </div>
            </nav>
          </div>
          <p className="type-meta mt-4 border-t border-border pt-3 sm:mt-5 sm:pt-3.5">
            Records marked Demo are demonstration data that show how IDENTITI works. They are not real people, companies,
            projects or openings.
          </p>
        </div>
      </footer>
    </div>
  );
}

function BrandsSection({
  serviceBrands,
  productBrands,
}: Readonly<{ serviceBrands: IdentitiBrand[]; productBrands: IdentitiBrand[] }>) {
  return (
    <section aria-labelledby="home-brands" className="border-y border-border/70 bg-white/65">
      <div className="page-wrap px-4 py-7 sm:px-6 sm:py-9 md:py-11 lg:px-8">
        <SectionHead
          id="home-brands"
          eyebrow="Brands"
          title="Organisations judged by what they delivered."
          body="Service brands show execution capability and projects. Product brands show product families and where they were applied."
        />
        <div className="mt-10">
          <SubHead title="Service brands" href="/service-brands" />
          {serviceBrands.length === 0 ? (
            <EmptyNote
              body="No service brands are public yet. Contractors and interior teams appear here once they publish."
              href="/companies/new"
              action="Publish an organisation"
            />
          ) : (
            <DirectoryList className="mt-4">
              {serviceBrands.slice(0, 3).map((brand) => (
                <DirectoryListItem key={brand.id}>
                  <BrandRow brand={brand} />
                </DirectoryListItem>
              ))}
            </DirectoryList>
          )}
        </div>
        <div className="mt-12">
          <SubHead title="Product brands" href="/product-brands" />
          {productBrands.length === 0 ? (
            <EmptyNote
              body="No product brands are public yet. Manufacturers appear here with their product families once they publish."
              href="/companies/new"
              action="Publish an organisation"
            />
          ) : (
            <DirectoryList className="mt-4">
              {productBrands.slice(0, 4).map((brand) => (
                <DirectoryListItem key={brand.id}>
                  <BrandRow brand={brand} />
                </DirectoryListItem>
              ))}
            </DirectoryList>
          )}
        </div>
      </div>
    </section>
  );
}

function OpportunitySection({ jobs, gigs }: Readonly<{ jobs: JobPost[]; gigs: GigPost[] }>) {
  return (
    <section aria-labelledby="home-opportunity" className="border-y border-border/70 bg-white/65">
      <div className="page-wrap px-4 py-7 sm:px-6 sm:py-9 md:py-11 lg:px-8">
        <SectionHead
          id="home-opportunity"
          eyebrow="Opportunity"
          title="Open roles and site work from real organisations."
          body="Careers carry a shareable apply link. Gigs show trade, shift and pay as the organisation published them."
        />
        <div className="mt-5 grid gap-5 lg:mt-5 lg:grid-cols-2 lg:gap-6">
          <div className="min-w-0">
            <SubHead title="Careers" href="/careers" action="View careers" />
            {jobs.length === 0 ? (
              <EmptyNote
                body="No open roles are published yet. When an organisation posts a job, its shareable apply link appears here."
                href="/careers"
                action="Browse careers"
              />
            ) : (
              <ul className="mt-3 divide-y divide-border border-y border-border">
                {jobs.slice(0, 4).map((job) => (
                  <li key={job.id}>
                    <OpportunityRow
                      href={`/careers/${job.id}`}
                      id={job.id}
                      title={job.title}
                      meta={[job.city, job.employmentType.replaceAll("_", " "), job.salaryLabel]}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="min-w-0">
            <SubHead title="Gigs" href="/gigs" action="View gigs" />
            {gigs.length === 0 ? (
              <EmptyNote
                body="No open gigs are published yet. Site gigs list the trade, shift, seats and pay once a contractor posts one."
                href="/gigs"
                action="Browse gigs"
              />
            ) : (
              <ul className="mt-3 divide-y divide-border border-y border-border">
                {gigs.slice(0, 4).map((gig) => (
                  <li key={gig.id}>
                    <OpportunityRow
                      href={`/gigs/${gig.id}`}
                      id={gig.id}
                      title={gig.title}
                      meta={[gig.trade, gig.siteName, gig.payLabel]}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function ActivitySection({ posts }: Readonly<{ posts: Post[] }>) {
  return (
    <section className="border-y border-border/70 bg-white/65">
      <div className="page-wrap grid gap-5 px-4 py-7 sm:px-6 sm:py-9 md:py-11 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:gap-8 lg:px-8">
        <section aria-labelledby="home-activity" className="min-w-0">
          <SectionHead id="home-activity" eyebrow="From the feed" title="Network activity" href="/feed" action="View feed" />
          {posts.length === 0 ? (
            <EmptyNote
              body="No public posts yet. When members publish updates, they appear here from the live feed."
              href="/feed"
              action="Open the feed"
            />
          ) : (
            <DirectoryList className="mt-4 sm:mt-5">
              {posts.slice(0, 4).map((post) => (
                <DirectoryListItem key={post.id}>
                  <div className="flex min-w-0 flex-col gap-2 px-3 py-3 sm:px-4 sm:py-3.5">
                    <p className="line-clamp-3 break-words text-sm leading-6 text-text-secondary">{post.body}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <DemoBadge id={post.id} />
                      <time dateTime={post.createdAt} className="type-meta">
                        {new Date(post.createdAt).toLocaleDateString()}
                      </time>
                    </div>
                  </div>
                </DirectoryListItem>
              ))}
            </DirectoryList>
          )}
        </section>
        <aside className="flex min-w-0 flex-col rounded-lg border border-border bg-white p-4 sm:p-4">
          <span className="grid size-9 place-items-center rounded-md bg-secondary text-brand">
            <MessagesSquare className="size-4" aria-hidden />
          </span>
          <p className="type-micro mt-3 text-brand">Vantage</p>
          <h2 className="type-display mt-1.5 text-xl text-foreground sm:text-[1.35rem]">Brand discussion stays on Vantage</h2>
          <p className="mt-2 text-sm leading-6 text-text-secondary">
            IDENTITI maps a brand or product to a Vantage thread. Starting a discussion is signed and never
            auto-published. If no thread exists yet, we show that honestly.
          </p>
          <Button className="mt-3.5 h-11 w-full sm:h-10 sm:w-fit" asChild>
            <Link href="/forums">Open brand forum</Link>
          </Button>
        </aside>
      </div>
    </section>
  );
}

/* ====================================================================== */
/* Building blocks                                                         */
/* ====================================================================== */

function SectionHead({
  id,
  eyebrow,
  title,
  body,
  href,
  action = "View all",
}: Readonly<{
  id?: string;
  eyebrow?: string;
  title: string;
  body?: string;
  href?: string;
  action?: string;
}>) {
  return (
    <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-5">
      <div className="min-w-0 max-w-2xl">
        {eyebrow ? <p className="type-micro text-brand">{eyebrow}</p> : null}
        <h2 id={id} className="type-display mt-2 text-[1.55rem] text-foreground sm:mt-2.5 sm:text-[1.85rem]">
          {title}
        </h2>
        {body ? <p className="mt-2 text-[15px] leading-6 text-text-secondary sm:mt-2.5 sm:leading-7">{body}</p> : null}
      </div>
      {href ? <ArrowLink href={href}>{action}</ArrowLink> : null}
    </div>
  );
}

function SubHead({ title, href, action = "View all" }: Readonly<{ title: string; href: string; action?: string }>) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h3 className="type-section">{title}</h3>
      <ArrowLink href={href}>{action}</ArrowLink>
    </div>
  );
}

function ArrowLink({ href, children }: Readonly<{ href: string; children: ReactNode }>) {
  return (
    <Link
      href={href}
      className="group/arrow inline-flex min-h-11 w-fit shrink-0 items-center gap-1 text-sm font-medium text-brand hover:underline sm:min-h-0"
    >
      {children}
      <ArrowRight className="size-3.5 transition-transform duration-200 group-hover/arrow:translate-x-0.5" aria-hidden />
    </Link>
  );
}

/** Honest, compact empty state with a real next action. */
function EmptyNote({ body, href, action }: Readonly<{ body: string; href: string; action: string }>) {
  return (
    <div className="mt-3 rounded-lg border border-dashed border-border-strong bg-surface-muted/60 px-3.5 py-4 sm:px-5 sm:py-5">
      <p className="max-w-xl text-sm leading-6 text-text-secondary">{body}</p>
      <Link
        href={href}
        className="mt-2.5 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-brand hover:underline sm:mt-3 sm:min-h-0"
      >
        {action}
        <ArrowRight className="size-3.5" aria-hidden />
      </Link>
    </div>
  );
}

/** Site journals are execution diaries, explicitly not verified projects. */
function JournalsNote() {
  return (
    <div className="mt-6 flex flex-col gap-2.5 rounded-lg border border-border bg-surface-muted/60 p-3.5 sm:mt-7 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:p-4">
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-md bg-white text-brand ring-1 ring-border">
          <NotebookPen className="size-4" aria-hidden />
        </span>
        <p className="min-w-0 text-sm leading-6 text-text-secondary">
          <span className="font-semibold text-foreground">Site journals</span> are day-by-day execution diaries from live
          sites. They show progress as recorded, not a verified project.
        </p>
      </div>
      <ArrowLink href="/journals">Browse site journals</ArrowLink>
    </div>
  );
}

/** Proof fills the hero cell. The caption sits on the photograph. */
function HeroProof({ project, person }: Readonly<{ project: IdentitiProject | null; person: PublicProfile | null }>) {
  if (project) {
    return (
      <Link href={`/projects/${project.slug}`} className="group absolute inset-0 block focus-visible:outline-none">
        <PhotoFrame
          src={project.coverImageUrl}
          alt=""
          className="absolute inset-0 h-full w-full"
          fallbackLabel={project.name}
          fallbackHue={hueFromId(project.id)}
          fallbackTone="site"
        />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-5 pb-5 pt-16 sm:px-7 sm:pb-7">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/70">Delivered work on the record</p>
          <p className="mt-2 font-display text-2xl leading-tight text-white underline-offset-4 group-hover:underline sm:text-3xl">
            {project.name}
          </p>
          <p className="mt-2 text-sm text-white/75">{[project.city, project.valueLabel].filter(Boolean).join(" · ")}</p>
          <HeroTrustRow>
            <DemoBadge id={project.id} />
            {project.verified ? <Badge variant="verify">Verified project</Badge> : null}
          </HeroTrustRow>
        </div>
      </Link>
    );
  }
  if (person) {
    const facts = publicCardFacts(person);
    return (
      <Link
        href={personPublicHref(person.handle, person.occupationMode)}
        className="group absolute inset-0 block focus-visible:outline-none"
      >
        <PhotoFrame
          src={person.coverPath || person.avatarPath}
          alt=""
          className="absolute inset-0 h-full w-full"
          fallbackLabel={initialsFromName(person.fullName)}
          fallbackHue={hueFromId(person.id)}
          fallbackTone="studio"
        />
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-5 pb-5 pt-16 sm:px-7 sm:pb-7">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/70">
            {isGigOccupation(person.occupationMode) ? "Gig worker passport" : "Professional passport"}
          </p>
          <p className="mt-2 font-display text-2xl leading-tight text-white underline-offset-4 group-hover:underline sm:text-3xl">
            {person.fullName}
          </p>
          {person.headline ? <p className="mt-2 line-clamp-2 text-sm text-white/75">{person.headline}</p> : null}
          <HeroTrustRow>
            <DemoBadge id={person.id} />
            {facts.availability ? <AvailabilityBadge status={facts.availability} /> : null}
          </HeroTrustRow>
        </div>
      </Link>
    );
  }
  return (
    <div className="absolute inset-0 flex flex-col justify-end bg-[radial-gradient(ellipse_at_top_left,color-mix(in_srgb,var(--brand)_45%,transparent),transparent_55%),#121a33] p-6 sm:p-8">
      <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-white/60">How a passport reads</p>
      <p className="mt-3 font-display text-3xl text-white">Every claim carries its label.</p>
      <ul className="mt-6 max-w-md space-y-4">
        {EVIDENCE_LADDER.map((step) => (
          <li key={step.label} className="border-t border-white/15 pt-3">
            <p className="text-sm font-semibold text-white">{step.label}</p>
            <p className="mt-1 text-sm leading-6 text-white/70">{step.body}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function HeroTrustRow({ children, className }: Readonly<{ children: ReactNode; className?: string }>) {
  return <div className={cn("mt-3 flex flex-wrap items-center gap-1.5 empty:hidden", className)}>{children}</div>;
}

function ProjectFeature({ project, wide }: Readonly<{ project: IdentitiProject; wide: boolean }>) {
  const meta = [project.city, project.valueLabel, project.durationLabel, project.sizeLabel].filter(Boolean);
  return (
    <Link
      href={`/projects/${project.slug}`}
      className={cn(
        "group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-white/95 shadow-[var(--shadow-xs)] transition-[border-color,box-shadow,transform] hover:border-border-strong hover:shadow-[var(--shadow-md)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        wide && "lg:flex-row",
      )}
    >
      <PhotoFrame
        src={project.coverImageUrl}
        alt={project.name}
        className={cn("aspect-[16/10] w-full", wide && "lg:aspect-auto lg:min-h-[360px] lg:w-3/5")}
        fallbackLabel={project.name}
        fallbackHue={hueFromId(project.id)}
        fallbackTone="site"
      />
      <div className={cn("flex min-w-0 flex-1 flex-col p-3.5 sm:p-4", wide && "lg:justify-center lg:p-5")}>
        <div className="flex flex-wrap gap-1.5 empty:hidden">
          <DemoBadge id={project.id} />
          {project.verified ? <Badge variant="verify">Verified project</Badge> : null}
          {project.type ? <Badge variant="outline">{project.type}</Badge> : null}
        </div>
        <h3 className="mt-2.5 break-words text-xl font-semibold tracking-tight text-foreground transition-colors group-hover:text-brand sm:mt-3 sm:text-2xl">
          {project.name}
        </h3>
        {meta.length > 0 ? <p className="mt-1.5 text-sm text-muted-foreground">{meta.join(" · ")}</p> : null}
        {project.summary ? (
          <p className="mt-2.5 line-clamp-3 text-sm leading-6 text-text-secondary sm:mt-3">{project.summary}</p>
        ) : null}
      </div>
    </Link>
  );
}

function ProjectRow({ project }: Readonly<{ project: IdentitiProject }>) {
  return (
    <Link
      href={`/projects/${project.slug}`}
      className="group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-white/95 shadow-[var(--shadow-xs)] transition-[border-color,box-shadow] hover:border-border-strong hover:shadow-[var(--shadow-md)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 lg:flex-row"
    >
      <PhotoFrame
        src={project.coverImageUrl}
        alt={project.name}
        className="aspect-[16/10] w-full lg:aspect-[4/3] lg:w-44 lg:shrink-0"
        fallbackLabel={project.name}
        fallbackHue={hueFromId(project.id)}
        fallbackTone="site"
      />
      <div className="flex min-w-0 flex-1 flex-col p-3.5 sm:p-4">
        <div className="flex flex-wrap gap-1.5 empty:hidden">
          <DemoBadge id={project.id} />
          {project.verified ? <Badge variant="verify">Verified project</Badge> : null}
        </div>
        <h3 className="type-card mt-1.5 break-words text-foreground transition-colors group-hover:text-brand sm:mt-2 sm:text-base">
          {project.name}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {[project.city, project.valueLabel].filter(Boolean).join(" · ")}
        </p>
      </div>
    </Link>
  );
}

function FeaturedPerson({ person }: Readonly<{ person: PublicProfile }>) {
  const facts = publicCardFacts(person);
  const flags = headerFlags(flagsFromProfile(person)).slice(0, 2);
  return (
    <Link
      href={personPublicHref(person.handle, person.occupationMode)}
      className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-white/95 shadow-[var(--shadow-xs)] transition-[border-color,box-shadow] hover:border-border-strong hover:shadow-[var(--shadow-md)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <PhotoFrame
        src={person.coverPath || person.avatarPath}
        alt={person.fullName}
        className="aspect-[16/9] w-full"
        fallbackLabel={initialsFromName(person.fullName)}
        fallbackHue={hueFromId(person.id)}
        fallbackTone="studio"
      />
      <div className="flex min-w-0 flex-1 flex-col px-3.5 pb-4 sm:px-5 sm:pb-5">
        <InitialsAvatar
          initials={initialsFromName(person.fullName)}
          hue={hueFromId(person.id)}
          size={64}
          src={person.avatarPath}
          className="-mt-8"
        />
        <p className="type-micro mt-3 sm:mt-3.5">
          {isGigOccupation(person.occupationMode) ? "Gig worker passport" : "Professional passport"}
        </p>
        <h3 className="mt-1 break-words text-xl font-semibold tracking-tight text-foreground transition-colors group-hover:text-brand sm:text-[1.35rem]">
          {person.fullName}
        </h3>
        {person.headline ? (
          <p className="mt-1.5 line-clamp-3 text-sm leading-6 text-text-secondary">{person.headline}</p>
        ) : null}
        <CardMeta
          className="mt-2.5 sm:mt-3"
          items={[
            facts.city ? { key: "city", label: facts.city } : null,
            facts.trade ? { key: "trade", label: facts.trade } : null,
          ]}
        />
        <div className="mt-3 flex flex-wrap items-center gap-1.5 empty:hidden sm:mt-3.5">
          <DemoBadge id={person.id} />
          {facts.availability ? <AvailabilityBadge status={facts.availability} /> : null}
          {flags.map((flag) => (
            <VerificationBadge key={flag.kind} flag={flag} />
          ))}
        </div>
      </div>
    </Link>
  );
}

function PersonRow({ person }: Readonly<{ person: PublicProfile }>) {
  const facts = publicCardFacts(person);
  return (
    <Link href={personPublicHref(person.handle, person.occupationMode)} className={DIRECTORY_ROW_LINKED}>
      <InitialsAvatar
        initials={initialsFromName(person.fullName)}
        hue={hueFromId(person.id)}
        size={40}
        src={person.avatarPath}
      />
      <div className="min-w-0 flex-1">
        <p className={DIRECTORY_TITLE}>{person.fullName}</p>
        {person.headline ? (
          <p className="mt-0.5 line-clamp-1 text-sm text-text-secondary">{person.headline}</p>
        ) : null}
        <DirectoryMeta items={[facts.city]} />
        <div className={cn("mt-1.5 flex flex-wrap items-center gap-1.5 empty:hidden", DIRECTORY_ABOVE)}>
          <DemoBadge id={person.id} />
          {facts.availability ? <AvailabilityBadge status={facts.availability} /> : null}
        </div>
      </div>
      <DirectoryTrailing />
    </Link>
  );
}

function BrandRow({ brand }: Readonly<{ brand: IdentitiBrand }>) {
  const category = brand.categoryLabel ?? (brand.type ? organisationTypeLabel(brand.type) : null);
  return (
    <Link href={brandPublicHref(brand.passportKind, brand.slug)} className={DIRECTORY_ROW_LINKED}>
      <InitialsAvatar
        initials={initialsFromName(brand.name)}
        hue={250}
        size={40}
        src={brand.logoPath}
        className="rounded-md"
      />
      <div className="min-w-0 flex-1">
        <h4 className={DIRECTORY_TITLE}>{brand.name}</h4>
        <DirectoryMeta items={[category, brand.city]} />
        {brand.tagline ? <p className="mt-0.5 line-clamp-1 text-sm text-text-secondary">{brand.tagline}</p> : null}
        <div className={cn("mt-1.5 flex flex-wrap gap-1.5 empty:hidden", DIRECTORY_ABOVE)}>
          <DemoBadge id={brand.id} />
          {brand.gstVerified ? <Badge variant="verify">GST verified</Badge> : null}
          {brand.kycVerified ? <Badge variant="verify">KYC verified</Badge> : null}
        </div>
      </div>
      <DirectoryTrailing />
    </Link>
  );
}

function OpportunityRow({
  href,
  id,
  title,
  meta,
}: Readonly<{ href: string; id: string; title: string; meta: Array<string | null | undefined> }>) {
  const line = meta.filter(Boolean).join(" · ");
  return (
    <Link href={href} className="group flex min-h-11 items-center gap-4 py-4">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 break-words font-semibold text-foreground transition-colors group-hover:text-brand">
            {title}
          </p>
          <DemoBadge id={id} />
        </div>
        {line ? <p className="mt-1 break-words text-sm text-muted-foreground">{line}</p> : null}
      </div>
      <ChevronRight
        className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-brand"
        aria-hidden
      />
    </Link>
  );
}
