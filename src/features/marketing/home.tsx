import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  Building2,
  Check,
  ChevronRight,
  FileCheck2,
  Hammer,
  HardHat,
  IdCard,
  Layers,
  MapPin,
  NotebookPen,
  Package,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import { IDENTITI_TAGLINE, IdentitiLockup } from "@/components/brand/identiti-mark";
import { publicCardFacts } from "@/components/cards/entity-cards";
import { DemoBadge } from "@/components/identity/demo-badge";
import { PhotoFrame } from "@/components/identity/media-photo";
import { InitialsAvatar, orgInitials } from "@/components/identity/visuals";
import { AvailabilityBadge, VerificationBadge } from "@/components/identity/verification";
import { SampleFold } from "@/components/states/sample-fold";
import { FooterDirectoryNav } from "@/components/layout/shell-footer";
import { MEMBER_NAV_FEATURE } from "@/components/layout/shell-nav";
import { ClientFeature } from "@/components/providers/feature-flags-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { meaningfulSummary } from "@/features/identiti/directory-shared";
import { MarketingHeroSection } from "@/features/marketing/marketing-hero";
import type { HomeShelf } from "@/features/marketing/home-data";
import {
  HOME_FEATURES_OFF,
  NO_COUNTS,
  NO_SAMPLES,
  TRADE_RAIL,
  heroStats,
  hireHref,
  homeCountText,
  interleave,
  liveFirst,
  type HomeCounts,
  type HomeFeatures,
  type HomeSamples,
  type HomeStat,
} from "@/features/marketing/home-model";
import { PassportSpecimenCard } from "@/features/marketing/passport-specimen";
import type { PassportSpecimen } from "@/features/marketing/specimen";
import { TatvaOpsHomeAd, TatvaOpsHomeMidAd } from "@/features/marketing/tatvaops-ad";
import { SearchBox } from "@/features/search/search-box";
import { brandPublicHref, isGigOccupation, personPublicHref } from "@/lib/domain/identiti-routes";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { gigFacts, jobFacts, placeBesideName } from "@/lib/domain/opening-facts";
import { organisationTypeLabel } from "@/lib/domain/org-config";
import { POST_TYPE_LABEL } from "@/lib/domain/post-types";
import { flagsFromProfile, headerFlags } from "@/lib/domain/verification";
import type { IdentitiBrand, IdentitiProject } from "@/lib/data/identiti";
import { TATVA_APPS_LABEL, visibleTatvaEcosystemApps } from "@/lib/tatva-ops/ecosystem";
import type { GigPost, JobPost, Organisation, Post, PublicProfile } from "@/lib/types/identity";
import { cn } from "@/lib/utils";

/* ---------------------------------------------------------------- Tokens */

/*
 * Operator switches (src/lib/features/registry), on unless an operator turns them off: the
 * TatvaOps ads, and the Tatva apps launcher, whose footer list this page carries.
 */
const TATVAOPS_ADS_FEATURE = "discovery-tatvaops-ads";
const TATVA_APPS_FEATURE = "discovery-tatva-apps-launcher";

/** Full-width sections: the same side padding as the header and footer (px-4, sm:px-6, lg:px-8). */
const WRAP = "page-wrap px-4 py-9 sm:px-6 sm:py-12 lg:px-8 lg:py-14";
const CARD =
  "rounded-xl border border-border bg-white shadow-[var(--shadow-card)] transition-[border-color,box-shadow] duration-200 ease-out motion-reduce:transition-none";
const CARD_HOVER = "hover:border-border-strong hover:shadow-[var(--shadow-md)]";
const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";
const ROW =
  "group flex min-h-[4.25rem] items-center gap-3 px-3.5 py-3 transition-colors duration-150 hover:bg-surface-muted/50 focus-visible:bg-surface-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-4";
const CHEVRON =
  "size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-brand motion-reduce:transition-none";
/**
 * A row of cards that scrolls sideways on a phone and becomes a grid from the tablet up. The scroll
 * padding keeps the snapped first card on the page gutter instead of the screen edge.
 */
const PHONE_RAIL =
  "-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:snap-none sm:scroll-px-0 sm:overflow-visible sm:px-0 sm:pb-0 [&::-webkit-scrollbar]:hidden";
const PHONE_RAIL_ITEM = "w-[82%] min-w-0 shrink-0 snap-start sm:w-auto";

const DATE = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : DATE.format(date);
}

function humanise(value: string) {
  const text = value.replaceAll("_", " ").trim();
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

/* -------------------------------------------------------- Static content */

type CountKey = keyof HomeCounts;

/* Directory entry points. The number beside each is the live total, when it is known and worth saying. */
const EXPLORE: {
  href: string;
  label: string;
  detail: string;
  icon: LucideIcon;
  count?: CountKey;
}[] = [
  {
    href: "/professionals",
    label: "Professionals",
    detail: "Career passports, roles and named projects",
    icon: UserRound,
    count: "professionals",
  },
  {
    href: "/gig-workers",
    label: "Gig workers",
    detail: "Trade, availability and completed site work",
    icon: HardHat,
    count: "gigWorkers",
  },
  {
    href: "/service-brands",
    label: "Service brands",
    detail: "Contractors and interior teams",
    icon: Building2,
    count: "serviceBrands",
  },
  {
    href: "/product-brands",
    label: "Product brands",
    detail: "Product families and where they were used",
    icon: Package,
    count: "productBrands",
  },
  {
    href: "/projects",
    label: "Projects",
    detail: "Delivered work with labelled verification",
    icon: Layers,
    count: "projects",
  },
  {
    href: "/journals",
    label: "Site journals",
    detail: "Day-by-day diaries from live sites",
    icon: NotebookPen,
  },
  {
    href: "/careers",
    label: "Careers",
    detail: "Open roles with shareable apply links",
    icon: Briefcase,
    count: "jobs",
  },
  {
    href: "/gigs",
    label: "Gigs",
    detail: "Short site work with shift and pay",
    icon: Hammer,
    count: "gigs",
  },
];

/* The three evidence labels a passport uses. Explanatory copy, not data. */
const EVIDENCE_LADDER = [
  {
    label: "Claimed",
    variant: "muted" as const,
    icon: IdCard,
    bar: "bg-border-strong",
    body: "Stated by the member: role, trade, city and experience. Shown as a claim, never dressed up as more.",
  },
  {
    label: "Evidence-backed",
    variant: "primary" as const,
    icon: FileCheck2,
    bar: "bg-brand",
    body: "Supported by something attached: a named project, site photographs, a certificate or a membership.",
  },
  {
    label: "Verified",
    variant: "verify" as const,
    icon: BadgeCheck,
    bar: "bg-verify",
    body: "A completed check, labelled with what was checked. Document numbers are never shown in public.",
  },
];

const AUDIENCES: {
  title: string;
  icon: LucideIcon;
  lead: string;
  points: string[];
  href: string;
  action: string;
}[] = [
  {
    title: "For professionals and site trades",
    icon: HardHat,
    lead: "One link that shows who you are and what you have built.",
    points: [
      "Role, trade, city and availability on a passport you control",
      "Projects, photographs and certificates attached to your claims",
      "Apply to careers and site gigs with the same passport",
    ],
    href: "/professionals",
    action: "See professional passports",
  },
  {
    title: "For firms and brands",
    icon: Building2,
    lead: "Be judged by delivered work, not a brochure.",
    points: [
      "A brand passport with your team, services and product families",
      "Delivered projects with their city, value and verification label",
      "Post open roles and site gigs to people with visible proof",
    ],
    href: "/service-brands",
    action: "See brand passports",
  },
];

const STEPS = [
  {
    title: "Create your passport",
    body: "Sign in with your mobile number and choose which sections are public.",
  },
  {
    title: "Attach delivered work",
    body: "Add experience, projects, skills and certificates. Each keeps its label.",
  },
  {
    title: "Share one link",
    body: "Send it to a client, a contractor or a recruiter, or apply with it directly.",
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
      ["/trust", "How verification works"],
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
      ["/feed", "Feed"],
      ["/forums", "Brand forum"],
      ["/search", "Search"],
    ],
  },
];

const UNAVAILABLE = "This list could not be loaded just now.";

/* ================================================================== Page */

type Cta = { href: string; label: string };

type Lookups = Readonly<{
  orgById: ReadonlyMap<string, Organisation>;
  authorById: ReadonlyMap<string, PublicProfile>;
}>;

export function MarketingHome({
  serviceBrands,
  productBrands,
  professionals,
  gigWorkers,
  projects,
  jobs = [],
  gigs = [],
  posts = [],
  postAuthors = [],
  organisations = [],
  counts = NO_COUNTS,
  unavailable = [],
  signedIn = false,
  specimen = null,
  samples = NO_SAMPLES,
  features = HOME_FEATURES_OFF,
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
  postAuthors?: PublicProfile[];
  organisations?: Organisation[];
  /** Live totals (demonstration rows never count). Below HOME_COUNT_MIN a number is not printed. */
  counts?: HomeCounts;
  /** Shelves whose query failed: left out, never described as empty. */
  unavailable?: HomeShelf[];
  signedIn?: boolean;
  /** The passport the hero shows while the specimen switch is on. */
  specimen?: PassportSpecimen | null;
  /** Filler held back by the sample fold, for shelves that have nothing else. */
  samples?: HomeSamples;
  /** Operator switches, read on the server. Off: the page as it was. */
  features?: HomeFeatures;
  /**
   * This deployment's TatvaOps web origin (currentTatvaOpsAppOrigin on the server), for the ads and
   * the Tatva apps list. Required, so a production page never falls back to the Dev host.
   */
  opsOrigin: string;
}>) {
  const revamp = features.passportSpecimen;
  const cta = startCta(signedIn, revamp);
  const lookups: Lookups = {
    orgById: new Map(organisations.map((org) => [org.id, org] as const)),
    authorById: new Map(postAuthors.map((person) => [person.id, person] as const)),
  };
  const down: ReadonlySet<HomeShelf> = new Set(unavailable);
  const stats = heroStats(counts);

  const proof = <ProofSection projects={projects} count={counts.projects} down={down.has("projects")} rail={revamp} />;
  const opportunity = (
    <OpportunitySection jobs={jobs} gigs={gigs} samples={samples} counts={counts} down={down} lookups={lookups} />
  );
  const feed = <FeedSection posts={posts} samples={samples.posts} down={down.has("posts")} lookups={lookups} rail={revamp} />;
  // TatvaOps ads, behind their switch: a billboard under the hero and a panel after the openings.
  const opsAd = (
    <ClientFeature flag={TATVAOPS_ADS_FEATURE}>
      <TatvaOpsHomeAd opsOrigin={opsOrigin} />
    </ClientFeature>
  );
  const opsMidAd = (
    <ClientFeature flag={TATVAOPS_ADS_FEATURE}>
      <TatvaOpsHomeMidAd opsOrigin={opsOrigin} />
    </ClientFeature>
  );

  if (revamp) {
    const hire = hireHref(features.hirePages);
    // Without a specimen the hero shows a passport and a brand, live ones first, and never a project photograph.
    const leadPerson = liveFirst(interleave(professionals, gigWorkers))[0] ?? null;
    const leadBrand = liveFirst(interleave(serviceBrands, productBrands))[0] ?? null;
    return (
      <div>
        <SpecimenHero
          cta={cta}
          hire={hire}
          stats={stats}
          visual={
            specimen ? (
              <PassportSpecimenCard specimen={specimen} />
            ) : (
              <HeroRecords project={null} person={leadPerson} brand={leadBrand} />
            )
          }
        />
        {opsAd}
        <FindBand counts={counts} />
        {proof}
        <NetworkSection
          professionals={professionals}
          gigWorkers={gigWorkers}
          serviceBrands={serviceBrands}
          productBrands={productBrands}
          samples={samples}
          down={down}
        />
        {/* The specimen shows the three labels; without one, they are explained here instead. */}
        {specimen ? null : <VerificationSection />}
        {opportunity}
        {opsMidAd}
        {feed}
        {/* The sign-up pitch is for visitors: a member already has a passport. */}
        {signedIn ? null : <StartSection cta={cta} hire={hire} />}
        <HomeFooter opsOrigin={opsOrigin} />
      </div>
    );
  }

  /* The page before the specimen. */
  const heroPerson = professionals[0] ?? gigWorkers[0] ?? null;
  const heroBrand = serviceBrands[0] ?? productBrands[0] ?? null;
  return (
    <div>
      <ClassicHero
        cta={cta}
        stats={stats}
        visual={<HeroRecords project={projects[0] ?? null} person={heroPerson} brand={heroBrand} />}
      />
      {opsAd}
      <ExploreSection counts={counts} />
      {proof}
      <PeopleSection professionals={professionals} gigWorkers={gigWorkers} counts={counts} down={down} cta={cta} />
      <BrandsSection
        serviceBrands={serviceBrands}
        productBrands={productBrands}
        samples={samples}
        counts={counts}
        down={down}
      />
      <AudiencesSection />
      <VerificationSection />
      {opportunity}
      {opsMidAd}
      {feed}
      {signedIn ? null : <ClassicStartSection cta={cta} />}
      <HomeFooter opsOrigin={opsOrigin} />
    </div>
  );
}

function startCta(signedIn: boolean, revamp: boolean): Cta {
  if (signedIn) return { href: "/passport", label: "Open your passport" };
  return { href: "/auth/sign-in", label: revamp ? "Build your passport" : "Create your passport" };
}

/* ====================================================================== */
/* Sections                                                                */
/* ====================================================================== */

/* -------------------------------------------------- Hero: a real passport */

function SpecimenHero({
  cta,
  hire,
  stats,
  visual,
}: Readonly<{ cta: Cta; hire: string; stats: HomeStat[]; visual: ReactNode }>) {
  return (
    <MarketingHeroSection
      variant="stage"
      labelledBy="home-hero-title"
      copy={
        <>
          <p className="type-micro text-brand">Construction · Interiors · Manufacturing</p>
          <h1 id="home-hero-title" className="type-hero mt-3 max-w-[17ch] text-foreground sm:mt-4">
            The professional passport for people who build.
          </h1>
          <p className="mt-3 max-w-md text-base leading-6 text-text-secondary sm:mt-5 sm:max-w-xl sm:text-[17px] sm:leading-7">
            Your trade, your work and what has been checked, on one public link.{" "}
            <span className="hidden sm:inline">
              Every claim carries its label, so nobody has to take a brochure on trust.
            </span>
          </p>
          <div className="mt-5 grid max-w-md grid-cols-2 gap-2.5 sm:mt-7 sm:flex sm:max-w-none sm:flex-wrap sm:items-center">
            <Button size="lg" asChild className="col-span-2">
              <Link href={cta.href}>
                {cta.label}
                <ArrowRight aria-hidden />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild className="px-4">
              <Link href="/careers">
                <Briefcase aria-hidden />
                Find work
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild className="px-4">
              <Link href={hire}>
                <Users aria-hidden />
                Hire people
              </Link>
            </Button>
          </div>
          <HeroStats stats={stats} />
        </>
      }
      visual={visual}
    />
  );
}

/* ------------------------------------------------ Find: search and trades */

function FindBand({ counts }: Readonly<{ counts: HomeCounts }>) {
  return (
    <section aria-labelledby="home-find" className="border-b border-border/70 bg-white/60">
      <div className="page-wrap px-4 py-7 sm:px-6 sm:py-10 lg:px-8">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-end lg:gap-10">
          <div className="min-w-0">
            <h2 id="home-find" className="type-micro text-brand">
              Find people and work
            </h2>
            <div className="mt-3">
              <SearchBox size="page" />
            </div>
          </div>
          <nav aria-label="Browse by trade" className="min-w-0">
            <p className="type-micro" aria-hidden>
              Browse by trade
            </p>
            <ul className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0 [&::-webkit-scrollbar]:hidden">
              {TRADE_RAIL.map((trade) => (
                <li key={trade.href} className="shrink-0">
                  <Link
                    href={trade.href}
                    className={cn(
                      "inline-flex h-11 items-center rounded-full border border-border bg-white px-4 text-sm font-medium text-foreground shadow-[0_1px_1px_rgb(15_23_42/0.03)] transition-colors duration-150 hover:border-border-strong hover:text-brand motion-reduce:transition-none sm:h-9 sm:px-3.5",
                      FOCUS,
                    )}
                  >
                    {trade.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        {/* On a phone the search and the trades are enough; the directory tiles start at the tablet width. */}
        <ExploreTiles counts={counts} className="mt-7 hidden sm:grid" />
      </div>
    </section>
  );
}

/* ------------------------------------------------------- On the network */

function NetworkSection({
  professionals,
  gigWorkers,
  serviceBrands,
  productBrands,
  samples,
  down,
}: Readonly<{
  professionals: PublicProfile[];
  gigWorkers: PublicProfile[];
  serviceBrands: IdentitiBrand[];
  productBrands: IdentitiBrand[];
  samples: HomeSamples;
  down: ReadonlySet<HomeShelf>;
}>) {
  const people = liveFirst(interleave(professionals, gigWorkers)).slice(0, 4);
  const companies = liveFirst(interleave(serviceBrands, productBrands)).slice(0, 4);
  const brandSamples = [...samples.serviceBrands, ...samples.productBrands];
  const peopleDown = people.length === 0 && (down.has("professionals") || down.has("gigWorkers"));
  const brandsDown = companies.length === 0 && (down.has("serviceBrands") || down.has("productBrands"));
  const showBrands = !brandsDown || brandSamples.length > 0;
  if (peopleDown && !showBrands) return null;
  return (
    <section aria-labelledby="home-network" className="border-y border-border/70 bg-white/60">
      <div className={WRAP}>
        <SectionHead
          id="home-network"
          eyebrow="On the network"
          title="People and companies with work on the record."
          body="Public passports from the directories. Availability and location appear only where the member made them public."
        />
        <div className="mt-6 grid gap-5 sm:mt-7 lg:grid-cols-2 lg:gap-6">
          {peopleDown ? null : (
            <Panel
              title="People"
              links={[
                ["/professionals", "Professionals"],
                ["/gig-workers", "Gig workers"],
              ]}
              empty="No passports are public yet. Professionals and tradespeople appear here once they publish one."
            >
              {people.map((person) => (
                <PersonRow key={person.id} person={person} showKind />
              ))}
            </Panel>
          )}
          {showBrands ? (
            <Panel
              title="Companies"
              links={[
                ["/service-brands", "Service brands"],
                ["/product-brands", "Product brands"],
              ]}
              empty={
                brandsDown
                  ? UNAVAILABLE
                  : "No brands are public yet. Contractors, interior teams and manufacturers appear here once an organisation publishes."
              }
              fold={
                brandSamples.length > 0 ? (
                  <RowFold count={brandSamples.length} noun="brand">
                    {brandSamples.map((brand) => (
                      <BrandRow key={brand.id} brand={brand} showKind />
                    ))}
                  </RowFold>
                ) : null
              }
            >
              {companies.map((brand) => (
                <BrandRow key={brand.id} brand={brand} showKind />
              ))}
            </Panel>
          ) : null}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------ Final call, with who it is for */

function StartSection({ cta, hire }: Readonly<{ cta: Cta; hire: string }>) {
  return (
    <section aria-labelledby="home-start" className="border-t border-border/70">
      <div className={WRAP}>
        <div className="grid gap-6 rounded-2xl border border-brand/15 bg-[color-mix(in_srgb,var(--brand)_5%,white)] p-5 sm:p-8 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.15fr)] lg:items-center lg:gap-10 lg:p-10">
          <div className="min-w-0">
            <p className="type-micro text-brand">Get started</p>
            <h2 id="home-start" className="type-title mt-2.5 text-foreground">
              One passport for the work you have done.
            </h2>
            <p className="mt-3 max-w-md text-[15px] leading-6 text-text-secondary">
              Sign in with your mobile number. You choose which sections are public, and every claim keeps its label.
            </p>
            <div className="mt-5 flex flex-col gap-2.5 min-[420px]:flex-row min-[420px]:flex-wrap min-[420px]:items-center sm:mt-6">
              <Button size="lg" asChild>
                <Link href={cta.href}>
                  {cta.label}
                  <ArrowRight aria-hidden />
                </Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link href={hire}>Hire people</Link>
              </Button>
            </div>
          </div>
          <ul className="grid min-w-0 gap-3 sm:grid-cols-2">
            {AUDIENCES.map((audience) => (
              <li key={audience.title} className="flex min-w-0 flex-col rounded-xl border border-brand/10 bg-white p-4">
                <span className="grid size-9 place-items-center rounded-lg bg-secondary text-brand">
                  <audience.icon className="size-[18px]" aria-hidden />
                </span>
                <h3 className="type-card mt-3 text-foreground">{audience.title}</h3>
                <p className="mt-1 text-sm leading-6 text-text-secondary">{audience.lead}</p>
                <ul className="mt-3 hidden space-y-2 border-t border-border pt-3 sm:block">
                  {audience.points.map((point) => (
                    <li key={point} className="flex items-start gap-2 text-[13px] leading-5 text-text-secondary">
                      <Check className="mt-0.5 size-3.5 shrink-0 text-verify" aria-hidden />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-auto pt-3">
                  <ArrowLink href={audience.href}>{audience.action}</ArrowLink>
                </p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------- Shared shelves */

function ProofSection({
  projects,
  count,
  down,
  rail,
}: Readonly<{
  projects: IdentitiProject[];
  count: number | null;
  /** The read failed and nothing could be shown. */
  down: boolean;
  /** Sideways scroll on a phone (the specimen page) instead of the first two cards. */
  rail: boolean;
}>) {
  if (projects.length === 0 && down) return null;
  return (
    <section aria-labelledby="home-proof">
      <div className={WRAP}>
        <SectionHead
          id="home-proof"
          eyebrow="Proof of work"
          title="Delivered work, on the record."
          body="Each project carries the city, value and verification label its owner published. Nothing is ranked or scored."
          href="/projects"
          action={allLabel(count, "projects")}
        />
        {projects.length === 0 ? (
          <EmptyNote
            body="No projects with a cover photograph are public yet. Delivered work appears here once a member or brand publishes it."
            href="/projects"
            action="Browse projects"
          />
        ) : (
          <CardShelf
            label="Projects"
            rail={rail}
            className="sm:grid-cols-2 sm:gap-4 lg:grid-cols-3"
            phoneLimit={2}
            hiddenFrom="sm"
            items={projects.slice(0, 6).map((project) => ({ key: project.id, node: <ProjectCard project={project} /> }))}
          />
        )}
      </div>
    </section>
  );
}

function VerificationSection() {
  return (
    <section aria-labelledby="home-trust">
      <div className={WRAP}>
        <SectionHead
          id="home-trust"
          eyebrow="How verification works"
          title="Every claim carries its label."
          body="There is no hidden score. A passport shows what was said, what was supported and what was checked, in that order."
          href="/trust"
          action="Read how verification works"
        />
        <ol className="mt-6 grid gap-3.5 sm:mt-7 sm:gap-4 md:grid-cols-3">
          {EVIDENCE_LADDER.map((rung, index) => (
            <li key={rung.label} className={cn(CARD, "relative min-w-0 overflow-hidden p-4 sm:p-5")}>
              <span className={cn("absolute inset-x-0 top-0 h-0.5", rung.bar)} aria-hidden />
              <div className="flex items-center justify-between gap-3">
                <Badge variant={rung.variant}>
                  <rung.icon aria-hidden />
                  {rung.label}
                </Badge>
                <span className="text-[13px] font-medium tabular-nums text-muted-foreground" aria-hidden>
                  {index + 1} of {EVIDENCE_LADDER.length}
                </span>
              </div>
              <p className="mt-3 text-sm leading-6 text-text-secondary">{rung.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function jobRows(list: JobPost[], lookups: Lookups) {
  return list.map((job) => {
    // Same facts, and the same rule for seed filler, as the careers board.
    const facts = jobFacts(job);
    const organisation = lookups.orgById.get(job.organisationId) ?? null;
    return (
      <OpportunityRow
        key={job.id}
        href={`/careers/${job.id}`}
        id={job.id}
        title={job.title}
        organisation={organisation}
        meta={[placeBesideName(organisation?.name, facts.city), humanise(job.employmentType), facts.experience]}
        trailing={facts.pay}
      />
    );
  });
}

function gigRows(list: GigPost[], lookups: Lookups) {
  return list.map((gig) => {
    const facts = gigFacts(gig);
    const organisation = lookups.orgById.get(gig.organisationId) ?? null;
    return (
      <OpportunityRow
        key={gig.id}
        href={`/gigs/${gig.id}`}
        id={gig.id}
        title={gig.title}
        organisation={organisation}
        meta={[facts.trade, placeBesideName(organisation?.name, facts.site), facts.shift]}
        trailing={facts.pay}
      />
    );
  });
}

function OpportunitySection({
  jobs,
  gigs,
  samples,
  counts,
  down,
  lookups,
}: Readonly<{
  jobs: JobPost[];
  gigs: GigPost[];
  samples: HomeSamples;
  counts: HomeCounts;
  down: ReadonlySet<HomeShelf>;
  lookups: Lookups;
}>) {
  return (
    <section aria-labelledby="home-opportunity" className="border-y border-border/70 bg-white/60">
      <div className={WRAP}>
        <SectionHead
          id="home-opportunity"
          eyebrow="Opportunity"
          title="Open roles and site work from named organisations."
          body="Careers carry a shareable apply link. Gigs show trade, shift and pay as the organisation published them."
        />
        <div className="mt-6 grid gap-5 sm:mt-7 lg:grid-cols-2 lg:gap-6">
          <Panel
            title="Careers"
            count={counts.jobs}
            href="/careers"
            empty={
              down.has("jobs")
                ? UNAVAILABLE
                : "No open roles are published yet. When an organisation posts a job, it appears here."
            }
            fold={
              samples.jobs.length > 0 ? (
                <RowFold count={samples.jobs.length} noun="job">
                  {jobRows(samples.jobs, lookups)}
                </RowFold>
              ) : null
            }
          >
            {jobRows(jobs.slice(0, 4), lookups)}
          </Panel>
          <Panel
            title="Gigs"
            count={counts.gigs}
            href="/gigs"
            empty={
              down.has("gigs")
                ? UNAVAILABLE
                : "No open gigs are published yet. Site gigs list trade, shift, seats and pay once a contractor posts one."
            }
            fold={
              samples.gigs.length > 0 ? (
                <RowFold count={samples.gigs.length} noun="gig">
                  {gigRows(samples.gigs, lookups)}
                </RowFold>
              ) : null
            }
          >
            {gigRows(gigs.slice(0, 4), lookups)}
          </Panel>
        </div>
      </div>
    </section>
  );
}

function postTeaser(post: Post, lookups: Lookups) {
  return (
    <PostTeaser
      post={post}
      author={post.authorProfileId ? (lookups.authorById.get(post.authorProfileId) ?? null) : null}
      organisation={post.authorOrganisationId ? (lookups.orgById.get(post.authorOrganisationId) ?? null) : null}
    />
  );
}

function FeedSection({
  posts,
  samples,
  down,
  lookups,
  rail,
}: Readonly<{
  posts: Post[];
  /** Sample posts held back by the fold, shown collapsed when there is nothing else. */
  samples: Post[];
  down: boolean;
  lookups: Lookups;
  rail: boolean;
}>) {
  return (
    <section aria-labelledby="home-activity">
      <div className={WRAP}>
        <SectionHead
          id="home-activity"
          eyebrow="From the feed"
          title="What the network is posting."
          href="/feed"
          action="Open the feed"
        />
        {posts.length === 0 ? (
          <>
            <EmptyNote
              body={
                down
                  ? "Recent posts could not be loaded just now. The feed itself is one step away."
                  : "No public posts yet. When members publish updates, they appear here from the live feed."
              }
              href="/feed"
              action="Open the feed"
            />
            {samples.length > 0 ? (
              <SampleFold count={samples.length} noun="post" title="Sample posts" className="mt-3">
                <ul className="grid gap-3 sm:gap-4 md:grid-cols-3">
                  {samples.map((post) => (
                    <li key={post.id} className="min-w-0">
                      {postTeaser(post, lookups)}
                    </li>
                  ))}
                </ul>
              </SampleFold>
            ) : null}
          </>
        ) : (
          <CardShelf
            label="Recent posts"
            rail={rail}
            className={rail ? "sm:grid-cols-2 sm:gap-4 md:grid-cols-3" : "sm:gap-4 md:grid-cols-3"}
            phoneLimit={2}
            hiddenFrom="md"
            items={posts.slice(0, 3).map((post) => ({ key: post.id, node: postTeaser(post, lookups) }))}
          />
        )}
        <p className="mt-5 max-w-2xl text-[13px] leading-5 text-muted-foreground">
          Brand and product discussions are held in the open on Vantage Forums. IDENTITI links a brand to its thread
          when one exists and never posts there on your behalf.{" "}
          <Link
            href="/forums"
            className="font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
          >
            Open the brand forum
          </Link>
        </p>
      </div>
    </section>
  );
}

/**
 * A shelf of cards. As a rail it scrolls sideways on a phone and becomes a
 * grid from the tablet up; otherwise it is a grid that shows only the first
 * `phoneLimit` cards until the `hiddenFrom` width (the page before the specimen).
 */
function CardShelf({
  label,
  items,
  rail,
  className,
  phoneLimit,
  hiddenFrom,
}: Readonly<{
  label: string;
  items: Array<{ key: string; node: ReactNode }>;
  rail: boolean;
  className?: string;
  phoneLimit: number;
  hiddenFrom: "sm" | "md";
}>) {
  if (rail) {
    return (
      <ul className={cn(PHONE_RAIL, "mt-6 sm:mt-7", className)} aria-label={label}>
        {items.map((item) => (
          <li key={item.key} className={PHONE_RAIL_ITEM}>
            {item.node}
          </li>
        ))}
      </ul>
    );
  }
  const reveal = hiddenFrom === "md" ? "hidden md:block" : "hidden sm:block";
  return (
    <ul className={cn("mt-6 grid gap-3.5 sm:mt-7", className)}>
      {items.map((item, index) => (
        <li key={item.key} className={cn("min-w-0", index >= phoneLimit && reveal)}>
          {item.node}
        </li>
      ))}
    </ul>
  );
}

/* --------------------------------------------- The page before the specimen */

function ClassicHero({ cta, stats, visual }: Readonly<{ cta: Cta; stats: HomeStat[]; visual: ReactNode }>) {
  return (
    <MarketingHeroSection
      copy={
        <>
          <p className="type-micro text-brand">Construction · Interiors · Manufacturing</p>
          <h1 className="type-display mt-3 max-w-[16ch] text-[2.125rem] text-foreground sm:mt-4 sm:text-[2.75rem] lg:text-[3.5rem]">
            The professional passport for people who build.
          </h1>
          <p className="mt-4 max-w-xl text-base leading-7 text-text-secondary sm:mt-5 sm:text-[17px]">
            IDENTITI gives site trades, professionals and firms one public record: who you are, what you delivered and
            what has been checked. Every claim carries a label, so nobody has to take a brochure on trust.
          </p>
          <div className="mt-6 flex flex-col gap-2.5 min-[420px]:flex-row min-[420px]:flex-wrap min-[420px]:items-center sm:mt-7">
            <Button size="lg" asChild>
              <Link href={cta.href}>
                {cta.label}
                <ArrowRight aria-hidden />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/trust">How verification works</Link>
            </Button>
          </div>
          <HeroStats stats={stats} />
        </>
      }
      visual={visual}
    />
  );
}

function ExploreSection({ counts }: Readonly<{ counts: HomeCounts }>) {
  return (
    <section aria-labelledby="home-explore" className="border-b border-border/70 bg-white/60">
      <div className={WRAP}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between lg:gap-8">
          <SectionHead id="home-explore" eyebrow="Explore" title="People, brands, proof and opportunity in one network." />
          <div className="w-full lg:max-w-md">
            <SearchBox size="page" />
          </div>
        </div>
        <ExploreTiles counts={counts} className="mt-6 grid sm:mt-7" />
      </div>
    </section>
  );
}

function PeopleSection({
  professionals,
  gigWorkers,
  counts,
  down,
  cta,
}: Readonly<{
  professionals: PublicProfile[];
  gigWorkers: PublicProfile[];
  counts: HomeCounts;
  down: ReadonlySet<HomeShelf>;
  cta: Cta;
}>) {
  const hasPeople = professionals.length > 0 || gigWorkers.length > 0;
  if (!hasPeople && (down.has("professionals") || down.has("gigWorkers"))) return null;
  return (
    <section aria-labelledby="home-people" className="border-y border-border/70 bg-white/60">
      <div className={WRAP}>
        <SectionHead
          id="home-people"
          eyebrow="People"
          title="Passports with named work behind them."
          body="Public passports from the directory. Availability and location appear only where the member has made them public."
        />
        {hasPeople ? (
          <div className="mt-6 grid gap-5 sm:mt-7 lg:grid-cols-2 lg:gap-6">
            <Panel
              title="Professionals"
              count={counts.professionals}
              href="/professionals"
              empty={down.has("professionals") ? UNAVAILABLE : "No professional passports are public yet."}
            >
              {professionals.slice(0, 4).map((person) => (
                <PersonRow key={person.id} person={person} />
              ))}
            </Panel>
            <Panel
              title="Gig workers"
              count={counts.gigWorkers}
              href="/gig-workers"
              empty={down.has("gigWorkers") ? UNAVAILABLE : "No gig worker passports are public yet."}
            >
              {gigWorkers.slice(0, 4).map((person) => (
                <PersonRow key={person.id} person={person} />
              ))}
            </Panel>
          </div>
        ) : (
          <EmptyNote
            body="No passports are public yet. Professionals and tradespeople appear here once they publish one."
            href={cta.href}
            action={cta.label}
          />
        )}
      </div>
    </section>
  );
}

function BrandsSection({
  serviceBrands,
  productBrands,
  samples,
  counts,
  down,
}: Readonly<{
  serviceBrands: IdentitiBrand[];
  productBrands: IdentitiBrand[];
  samples: HomeSamples;
  counts: HomeCounts;
  down: ReadonlySet<HomeShelf>;
}>) {
  const hasBrands = serviceBrands.length > 0 || productBrands.length > 0;
  const hasSamples = samples.serviceBrands.length > 0 || samples.productBrands.length > 0;
  const brandsDown = !hasBrands && (down.has("serviceBrands") || down.has("productBrands"));
  return (
    <section aria-labelledby="home-brands">
      <div className={WRAP}>
        <SectionHead
          id="home-brands"
          eyebrow="Brands"
          title="Organisations judged by what they delivered."
          body="Service brands show execution capability and projects. Product brands show product families and where they were applied."
        />
        {hasBrands || hasSamples ? (
          <div className="mt-6 grid gap-5 sm:mt-7 lg:grid-cols-2 lg:gap-6">
            <Panel
              title="Service brands"
              count={counts.serviceBrands}
              href="/service-brands"
              empty={down.has("serviceBrands") ? UNAVAILABLE : "No service brands are public yet."}
              fold={brandFold(samples.serviceBrands)}
            >
              {serviceBrands.slice(0, 4).map((brand) => (
                <BrandRow key={brand.id} brand={brand} />
              ))}
            </Panel>
            <Panel
              title="Product brands"
              count={counts.productBrands}
              href="/product-brands"
              empty={down.has("productBrands") ? UNAVAILABLE : "No product brands are public yet."}
              fold={brandFold(samples.productBrands)}
            >
              {productBrands.slice(0, 4).map((brand) => (
                <BrandRow key={brand.id} brand={brand} />
              ))}
            </Panel>
          </div>
        ) : (
          <EmptyNote
            body={
              brandsDown
                ? "Brands could not be loaded just now. The directory itself is one step away."
                : "No brands are public yet. Contractors, interior teams and manufacturers appear here once an organisation publishes."
            }
            href={brandsDown ? "/service-brands" : "/companies/new"}
            action={brandsDown ? "Browse service brands" : "Publish an organisation"}
          />
        )}
      </div>
    </section>
  );
}

function brandFold(brands: IdentitiBrand[]) {
  if (brands.length === 0) return null;
  return (
    <RowFold count={brands.length} noun="brand">
      {brands.map((brand) => (
        <BrandRow key={brand.id} brand={brand} />
      ))}
    </RowFold>
  );
}

function AudiencesSection() {
  return (
    <section aria-labelledby="home-for" className="border-y border-border/70 bg-white/60">
      <div className={WRAP}>
        <SectionHead id="home-for" eyebrow="Who it is for" title="Built for the trades and the firms that hire them." />
        <ul className="mt-6 grid gap-3.5 sm:mt-7 sm:gap-4 md:grid-cols-2">
          {AUDIENCES.map((audience) => (
            <li key={audience.title} className={cn(CARD, "flex min-w-0 flex-col p-4 sm:p-6")}>
              <span className="grid size-10 place-items-center rounded-lg bg-secondary text-brand">
                <audience.icon className="size-5" aria-hidden />
              </span>
              <h3 className="mt-4 text-lg font-semibold tracking-[-0.015em] text-foreground sm:text-xl">
                {audience.title}
              </h3>
              <p className="mt-1 text-[15px] leading-6 text-text-secondary">{audience.lead}</p>
              <ul className="mt-4 space-y-2.5 border-t border-border pt-4">
                {audience.points.map((point) => (
                  <li key={point} className="flex items-start gap-2.5 text-sm leading-6 text-text-secondary">
                    <Check className="mt-1 size-4 shrink-0 text-verify" aria-hidden />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-auto pt-4">
                <ArrowLink href={audience.href}>{audience.action}</ArrowLink>
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function ClassicStartSection({ cta }: Readonly<{ cta: Cta }>) {
  return (
    <section aria-labelledby="home-start" className="border-t border-border/70">
      <div className={WRAP}>
        <div className="grid gap-6 rounded-xl border border-brand/15 bg-[color-mix(in_srgb,var(--brand)_5%,white)] p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center lg:gap-10 lg:p-10">
          <div className="min-w-0">
            <p className="type-micro text-brand">Get started</p>
            <h2 id="home-start" className="type-display mt-2.5 text-[1.625rem] text-foreground sm:text-[2rem]">
              A passport you can share with confidence.
            </h2>
            <p className="mt-3 max-w-md text-[15px] leading-6 text-text-secondary">
              Publish your identity, attach proof, and keep private documents off the public record.
            </p>
            <div className="mt-5 flex flex-col gap-2.5 min-[420px]:flex-row min-[420px]:flex-wrap min-[420px]:items-center sm:mt-6">
              <Button size="lg" asChild>
                <Link href={cta.href}>
                  {cta.label}
                  <ArrowRight aria-hidden />
                </Link>
              </Button>
              <ArrowLink href="/professionals">Explore the network</ArrowLink>
            </div>
          </div>
          <ol className="min-w-0 divide-y divide-brand/10 rounded-xl border border-brand/10 bg-white">
            {STEPS.map((step, index) => (
              <li key={step.title} className="flex items-start gap-3.5 p-4">
                <span
                  className="grid size-7 shrink-0 place-items-center rounded-full bg-secondary text-[13px] font-semibold tabular-nums text-brand"
                  aria-hidden
                >
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-foreground">{step.title}</h3>
                  <p className="mt-0.5 text-sm leading-6 text-text-secondary">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

/* ====================================================================== */
/* Building blocks                                                         */
/* ====================================================================== */

/** "All 1,240 projects" when the live total is worth saying, otherwise "All projects". */
function allLabel(count: number | null | undefined, noun: string) {
  const total = homeCountText(count);
  return total ? `All ${total} ${noun}` : `All ${noun}`;
}

/** Live totals under the hero. Nothing at all until a number is worth saying. */
function HeroStats({ stats }: Readonly<{ stats: HomeStat[] }>) {
  if (stats.length === 0) return null;
  return (
    <dl className="mt-8 flex max-w-xl flex-wrap gap-x-8 gap-y-4 border-t border-border pt-5 sm:mt-10">
      {stats.map((item) => (
        <div key={item.key} className="min-w-[6.5rem]">
          <dt className="sr-only">{item.label}</dt>
          <dd>
            <Link
              href={item.href}
              className={cn("group -m-1 block rounded-md p-1", FOCUS)}
              aria-label={`${item.text} ${item.label.toLowerCase()}`}
            >
              <span className="type-display block text-[1.75rem] tabular-nums text-foreground sm:text-[2rem]">
                {item.text}
              </span>
              <span className="mt-1 block text-[13px] text-muted-foreground group-hover:text-brand">{item.label}</span>
            </Link>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** The directory entry points, each with its live total when it is worth saying. */
function ExploreTiles({ counts, className }: Readonly<{ counts: HomeCounts; className?: string }>) {
  return (
    <ul className={cn("grid-cols-1 gap-2.5 min-[480px]:grid-cols-2 sm:gap-3 lg:grid-cols-4", className)}>
      {EXPLORE.map((item) => {
        const count = item.count ? homeCountText(counts[item.count]) : null;
        return (
          <li key={item.href} className="min-w-0">
            <Link
              href={item.href}
              className={cn(CARD, CARD_HOVER, FOCUS, "group flex h-full min-h-11 items-start gap-3 p-3.5")}
            >
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary text-brand">
                <item.icon className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="text-[15px] font-semibold tracking-[-0.01em] text-foreground group-hover:text-brand">
                    {item.label}
                  </span>
                  {count ? (
                    <span className="shrink-0 text-[13px] font-medium tabular-nums text-muted-foreground">{count}</span>
                  ) : null}
                </span>
                <span className="mt-0.5 block text-[13px] leading-5 text-muted-foreground">{item.detail}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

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
    <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
      <div className="min-w-0 max-w-2xl">
        {eyebrow ? <p className="type-micro text-brand">{eyebrow}</p> : null}
        <h2 id={id} className="type-display mt-2 text-[1.5rem] text-foreground sm:text-[1.875rem]">
          {title}
        </h2>
        {body ? <p className="mt-2 text-[15px] leading-6 text-text-secondary">{body}</p> : null}
      </div>
      {href ? <ArrowLink href={href}>{action}</ArrowLink> : null}
    </div>
  );
}

function ArrowLink({ href, children }: Readonly<{ href: string; children: ReactNode }>) {
  return (
    <Link
      href={href}
      className="group/arrow inline-flex min-h-11 w-fit shrink-0 items-center gap-1 rounded-sm text-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:min-h-0"
    >
      {children}
      <ArrowRight
        className="size-3.5 transition-transform duration-200 group-hover/arrow:translate-x-0.5 motion-reduce:transition-none"
        aria-hidden
      />
    </Link>
  );
}

/**
 * A titled white panel of dense rows. With `href`, a "View all" link sits
 * beside the title (and the live total, when it is worth saying); with
 * `links`, the panel ends in one link per directory it draws from.
 */
function Panel({
  title,
  count,
  href,
  links,
  empty,
  fold,
  children,
}: Readonly<{
  title: string;
  count?: number | null;
  href?: string;
  links?: [string, string][];
  empty: string;
  /** Sample listings for an otherwise empty panel (see SampleFold). */
  fold?: ReactNode;
  children: ReactNode[];
}>) {
  const total = homeCountText(count);
  return (
    <div className={cn(CARD, "min-w-0 overflow-hidden")}>
      <div className="flex items-center justify-between gap-3 border-b border-border px-3.5 py-2.5 sm:px-4">
        <h3 className="flex min-w-0 items-baseline gap-2 text-[15px] font-semibold tracking-[-0.01em] text-foreground">
          <span className="truncate">{title}</span>
          {total ? <span className="text-[13px] font-medium tabular-nums text-muted-foreground">{total}</span> : null}
        </h3>
        {href ? (
          <ArrowLink href={href}>
            View all<span className="sr-only"> {title.toLowerCase()}</span>
          </ArrowLink>
        ) : null}
      </div>
      {children.length === 0 ? (
        <>
          <p className="px-3.5 py-5 text-sm leading-6 text-text-secondary sm:px-4">{empty}</p>
          {fold ? <div className="px-3.5 pb-4 sm:px-4">{fold}</div> : null}
        </>
      ) : (
        <ul className="divide-y divide-border">
          {children.map((child, index) => (
            <li key={index} className={cn("min-w-0", index >= 3 && "hidden sm:block")}>
              {child}
            </li>
          ))}
        </ul>
      )}
      {links && links.length > 0 ? (
        <div className="flex flex-wrap items-center gap-x-5 border-t border-border px-3.5 py-0.5 sm:px-4 sm:py-2.5">
          {links.map(([to, label]) => (
            <ArrowLink key={to} href={to}>
              {label}
            </ArrowLink>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Machine-made sample rows, collapsed, for a panel with nothing else to show. */
function RowFold({ count, noun, children }: Readonly<{ count: number; noun: string; children: ReactNode[] }>) {
  return (
    <SampleFold count={count} noun={noun} contentClassName="p-0 sm:p-0">
      <ul className="divide-y divide-border">
        {children.map((child, index) => (
          <li key={index} className="min-w-0">
            {child}
          </li>
        ))}
      </ul>
    </SampleFold>
  );
}

/** Honest, compact empty state with a real next action. */
function EmptyNote({ body, href, action }: Readonly<{ body: string; href: string; action: string }>) {
  return (
    <div className="mt-6 rounded-xl border border-dashed border-border-strong bg-white/70 px-4 py-5 sm:px-5">
      <p className="max-w-xl text-sm leading-6 text-text-secondary">{body}</p>
      <p className="mt-2">
        <ArrowLink href={href}>{action}</ArrowLink>
      </p>
    </div>
  );
}

/**
 * Real records from the network, shown as they appear in the product: a
 * delivered project with its photograph, a passport and a brand. When nothing
 * is published yet it explains the three labels instead of showing placeholders.
 */
function HeroRecords({
  project,
  person,
  brand,
}: Readonly<{
  project: IdentitiProject | null;
  person: PublicProfile | null;
  brand: IdentitiBrand | null;
}>) {
  if (!project && !person && !brand) {
    return (
      <div className={cn(CARD, "p-5 sm:p-6")}>
        <p className="type-micro text-brand">How a passport reads</p>
        <ul className="mt-4 space-y-4">
          {EVIDENCE_LADDER.map((rung) => (
            <li key={rung.label} className="border-t border-border pt-4 first:border-t-0 first:pt-0">
              <Badge variant={rung.variant}>
                <rung.icon aria-hidden />
                {rung.label}
              </Badge>
              <p className="mt-2 text-sm leading-6 text-text-secondary">{rung.body}</p>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  const facts = person ? publicCardFacts(person) : null;
  const brandCategory = brand ? (brand.categoryLabel ?? (brand.type ? organisationTypeLabel(brand.type) : null)) : null;
  return (
    <div className="grid gap-3 sm:gap-3.5">
      {project ? (
        <Link
          href={`/projects/${project.slug}`}
          className={cn(CARD, CARD_HOVER, FOCUS, "group block overflow-hidden shadow-[var(--shadow-float)]")}
        >
          <PhotoFrame
            src={project.coverImageUrl}
            alt={`Cover photograph of ${project.name}`}
            className="aspect-[16/10] w-full sm:aspect-[2/1] lg:aspect-[16/10]"
            fallbackLabel={initialsFromName(project.name)}
          />
          <div className="flex items-start gap-3 p-3.5 sm:p-4">
            <div className="min-w-0 flex-1">
              <p className="type-micro">Project on the record</p>
              <p className="mt-1.5 break-words text-[17px] font-semibold leading-6 tracking-[-0.015em] text-foreground group-hover:text-brand">
                {project.name}
              </p>
              <MetaLine
                items={[project.city, project.type ? humanise(project.type) : null, project.valueLabel]}
                className="mt-1"
              />
              <div className="mt-2 flex flex-wrap items-center gap-1.5 empty:hidden">
                <DemoBadge id={project.id} />
                {project.verified ? (
                  <Badge variant="verify">
                    <BadgeCheck aria-hidden />
                    Verified project
                  </Badge>
                ) : null}
              </div>
            </div>
            <ChevronRight className={cn(CHEVRON, "mt-1")} aria-hidden />
          </div>
        </Link>
      ) : null}
      <div
        className={cn(
          "gap-3 sm:gap-3.5",
          // On a phone the lead project carries the hero; the same people and brands open the shelves just below.
          project ? "hidden min-[480px]:grid" : "grid",
          person && brand && "min-[480px]:grid-cols-2",
        )}
      >
        {person ? (
          <Link
            href={personPublicHref(person.handle, person.occupationMode)}
            className={cn(CARD, CARD_HOVER, FOCUS, "group flex min-w-0 items-start gap-3 p-3.5")}
          >
            <InitialsAvatar
              initials={initialsFromName(person.fullName)}
              hue={hueFromId(person.id)}
              size={44}
              src={person.avatarPath}
            />
            <div className="min-w-0 flex-1">
              <p className="type-micro">
                {isGigOccupation(person.occupationMode) ? "Gig worker passport" : "Passport"}
              </p>
              <p className="mt-1 truncate text-[15px] font-semibold tracking-[-0.01em] text-foreground group-hover:text-brand">
                {person.fullName}
              </p>
              {person.headline ? (
                <p className="mt-0.5 line-clamp-2 text-[13px] leading-5 text-muted-foreground">{person.headline}</p>
              ) : null}
              <div className="mt-2 flex flex-wrap items-center gap-1.5 empty:hidden">
                <DemoBadge id={person.id} />
                {facts?.availability ? <AvailabilityBadge status={facts.availability} /> : null}
              </div>
            </div>
          </Link>
        ) : null}
        {brand ? (
          <Link
            href={brandPublicHref(brand.passportKind, brand.slug)}
            className={cn(CARD, CARD_HOVER, FOCUS, "group flex min-w-0 items-start gap-3 p-3.5")}
          >
            <InitialsAvatar
              initials={orgInitials(brand.name)}
              hue={hueFromId(brand.id)}
              size={44}
              src={brand.logoPath}
              className="rounded-lg"
            />
            <div className="min-w-0 flex-1">
              <p className="type-micro">{brand.passportKind === "product_brand" ? "Product brand" : "Service brand"}</p>
              <p className="mt-1 truncate text-[15px] font-semibold tracking-[-0.01em] text-foreground group-hover:text-brand">
                {brand.name}
              </p>
              <MetaLine items={[brandCategory, brand.city]} className="mt-0.5" />
              <div className="mt-2 flex flex-wrap items-center gap-1.5 empty:hidden">
                <DemoBadge id={brand.id} />
                {brand.gstVerified ? <Badge variant="verify">GST verified</Badge> : null}
              </div>
            </div>
          </Link>
        ) : null}
      </div>
    </div>
  );
}

function MetaLine({
  items,
  className,
  reserve = false,
}: Readonly<{
  items: Array<string | null | undefined>;
  className?: string;
  /** Keep the line's height from the tablet grid up when there is nothing to show, so neighbouring cards align. */
  reserve?: boolean;
}>) {
  const visible = items.filter((item): item is string => Boolean(item && item.trim()));
  if (visible.length === 0) return reserve ? <span className="hidden h-5 sm:block" aria-hidden /> : null;
  return (
    <p className={cn("line-clamp-1 break-words text-[13px] leading-5 text-muted-foreground", className)}>
      {visible.join(" · ")}
    </p>
  );
}

/** Photograph on top at a fixed 16:10, facts below on white. */
function ProjectCard({ project }: Readonly<{ project: IdentitiProject }>) {
  return (
    <Link
      href={`/projects/${project.slug}`}
      className={cn(CARD, CARD_HOVER, FOCUS, "group flex h-full min-w-0 flex-col overflow-hidden")}
    >
      <PhotoFrame
        src={project.coverImageUrl}
        alt={`Cover photograph of ${project.name}`}
        className="aspect-[16/10] w-full"
        fallbackLabel={initialsFromName(project.name)}
      />
      <div className="flex min-w-0 flex-1 flex-col p-3.5 sm:p-4">
        <h3 className="break-words text-base font-semibold leading-6 tracking-[-0.015em] text-foreground group-hover:text-brand">
          {project.name}
        </h3>
        {project.city || project.type ? (
          <p className="mt-1 flex min-w-0 items-center gap-1 text-[13px] leading-5 text-muted-foreground">
            {project.city ? <MapPin className="size-3.5 shrink-0" aria-hidden /> : null}
            <span className="truncate">
              {[project.city, project.type ? humanise(project.type) : null].filter(Boolean).join(" · ")}
            </span>
          </p>
        ) : null}
        {project.summary ? (
          <p className="mt-2 line-clamp-2 text-sm leading-6 text-text-secondary">{project.summary}</p>
        ) : null}
        <div className="mt-auto grid gap-1.5 pt-3">
          <div className="flex min-h-6 flex-nowrap items-center gap-1.5 overflow-hidden empty:hidden sm:empty:block">
            <DemoBadge id={project.id} />
            {project.verified ? (
              <Badge variant="verify">
                <BadgeCheck aria-hidden />
                Verified project
              </Badge>
            ) : null}
          </div>
          <MetaLine
            items={[project.valueLabel, project.durationLabel, project.sizeLabel]}
            className="tabular-nums"
            reserve
          />
        </div>
      </div>
    </Link>
  );
}

function personKind(person: PublicProfile) {
  return isGigOccupation(person.occupationMode) ? "Gig worker" : "Professional";
}

function brandKind(brand: IdentitiBrand) {
  return brand.passportKind === "product_brand" ? "Product brand" : "Service brand";
}

function PersonRow({ person, showKind = false }: Readonly<{ person: PublicProfile; showKind?: boolean }>) {
  const facts = publicCardFacts(person);
  const flags = headerFlags(flagsFromProfile(person))
    .filter((flag) => flag.state === "verified")
    .slice(0, 1);
  const kind = showKind ? personKind(person) : null;
  // A preferred role that only repeats the kind ("Gig worker · Ahmedabad · Gig worker") is said once.
  const trade = facts.trade && facts.trade.trim().toLowerCase() !== kind?.toLowerCase() ? facts.trade : null;
  return (
    <Link href={personPublicHref(person.handle, person.occupationMode)} className={ROW}>
      <InitialsAvatar
        initials={initialsFromName(person.fullName)}
        hue={hueFromId(person.id)}
        size={44}
        src={person.avatarPath}
      />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <p className="min-w-0 truncate text-[15px] font-semibold tracking-[-0.01em] text-foreground group-hover:text-brand">
            {person.fullName}
          </p>
          <DemoBadge id={person.id} />
          {flags.map((flag) => (
            <VerificationBadge key={flag.kind} flag={flag} />
          ))}
        </div>
        {person.headline ? (
          <p className="mt-0.5 line-clamp-1 text-[13px] leading-5 text-text-secondary">{person.headline}</p>
        ) : null}
        <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 empty:hidden">
          <MetaLine items={[kind, facts.city, trade]} />
          {facts.availability ? <AvailabilityBadge status={facts.availability} /> : null}
        </div>
      </div>
      <ChevronRight className={CHEVRON} aria-hidden />
    </Link>
  );
}

function BrandRow({ brand, showKind = false }: Readonly<{ brand: IdentitiBrand; showKind?: boolean }>) {
  const tagline = meaningfulSummary(brand.tagline);
  const category = brand.categoryLabel ?? (brand.type ? organisationTypeLabel(brand.type) : null);
  const kind = showKind ? brandKind(brand) : null;
  return (
    <Link href={brandPublicHref(brand.passportKind, brand.slug)} className={ROW}>
      <InitialsAvatar
        initials={orgInitials(brand.name)}
        hue={hueFromId(brand.id)}
        size={44}
        src={brand.logoPath}
        className="rounded-lg"
      />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <p className="min-w-0 truncate text-[15px] font-semibold tracking-[-0.01em] text-foreground group-hover:text-brand">
            {brand.name}
          </p>
          <DemoBadge id={brand.id} />
          {brand.gstVerified ? <Badge variant="verify">GST verified</Badge> : null}
          {brand.kycVerified ? <Badge variant="verify">KYC verified</Badge> : null}
        </div>
        {tagline ? <p className="mt-0.5 line-clamp-1 text-[13px] leading-5 text-text-secondary">{tagline}</p> : null}
        <MetaLine items={[kind, category, brand.city]} className="mt-0.5" />
      </div>
      <ChevronRight className={CHEVRON} aria-hidden />
    </Link>
  );
}

function OpportunityRow({
  href,
  id,
  title,
  organisation,
  meta,
  trailing,
}: Readonly<{
  href: string;
  id: string;
  title: string;
  organisation: Organisation | null;
  meta: Array<string | null | undefined>;
  trailing?: string | null;
}>) {
  return (
    <Link href={href} className={ROW}>
      <InitialsAvatar
        initials={orgInitials(organisation?.name ?? title)}
        hue={hueFromId(organisation?.id ?? id)}
        size={44}
        src={organisation?.logoPath}
        className="rounded-lg"
      />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <p className="min-w-0 break-words text-[15px] font-semibold leading-5 tracking-[-0.01em] text-foreground group-hover:text-brand">
            {title}
          </p>
          <DemoBadge id={id} />
        </div>
        {/*
          The organisation opens the facts, so one line cut the contract, site and shift on a phone and in the
          two-column grid (about 1024px). Three lines hold the longest gig on a 360px phone; wide screens stay on one.
        */}
        <MetaLine items={[organisation?.name, ...meta]} className="mt-0.5 line-clamp-3" />
        {trailing ? (
          <p className="mt-0.5 break-words text-[13px] font-medium leading-5 tabular-nums text-text-secondary">
            {trailing}
          </p>
        ) : null}
      </div>
      <ChevronRight className={CHEVRON} aria-hidden />
    </Link>
  );
}

function PostTeaser({
  post,
  author,
  organisation,
}: Readonly<{
  post: Post;
  author: PublicProfile | null;
  organisation: Organisation | null;
}>) {
  // Without the author's record the card still says which kind of author it was.
  const name = author?.fullName ?? organisation?.name ?? (post.authorOrganisationId ? "Organisation" : "Member");
  const when = formatDate(post.createdAt);
  const type = POST_TYPE_LABEL[post.postType] ?? humanise(post.postType);
  return (
    <Link href="/feed" className={cn(CARD, CARD_HOVER, FOCUS, "group flex h-full min-w-0 flex-col overflow-hidden")}>
      {post.mediaPath ? (
        <PhotoFrame
          src={post.mediaPath}
          alt={`Photograph shared by ${name}`}
          className="aspect-[16/10] w-full"
          fallback={false}
        />
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col p-3.5 sm:p-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <InitialsAvatar
            initials={author ? initialsFromName(name) : orgInitials(name)}
            hue={hueFromId(author?.id ?? organisation?.id ?? post.id)}
            size={40}
            src={author?.avatarPath ?? organisation?.logoPath}
            className={author ? undefined : "rounded-lg"}
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground group-hover:text-brand">{name}</p>
            <p className="text-[13px] leading-5 text-muted-foreground">
              {type}
              {when ? (
                <>
                  {" · "}
                  <time dateTime={post.createdAt}>{when}</time>
                </>
              ) : null}
            </p>
          </div>
        </div>
        {post.body ? (
          <p className="mt-3 line-clamp-4 break-words text-sm leading-6 text-text-secondary">{post.body}</p>
        ) : null}
        <div className="mt-auto pt-3 empty:hidden">
          <DemoBadge id={post.id} />
        </div>
      </div>
    </Link>
  );
}

/** The footer columns from before the member navigation (discovery-member-nav off). */
function ClassicFooterNav() {
  return (
    <nav aria-label="Footer" className="grid grid-cols-2 gap-x-5 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
      {FOOTER_COLUMNS.map((column) => (
        <div key={column.title} className="min-w-0">
          <h2 className="type-micro">{column.title}</h2>
          <ul className="mt-2 sm:mt-3">
            {column.links.map(([href, label]) => (
              <li key={href}>
                <Link
                  href={href}
                  className="inline-flex min-h-11 items-center text-sm text-text-secondary underline-offset-4 hover:text-foreground hover:underline focus-visible:text-foreground focus-visible:underline focus-visible:outline-none sm:min-h-8"
                >
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** The other Tatva apps, as the Tatva apps launcher lists them. Each opens in a new tab. */
function TatvaAppsFooterNav({ opsOrigin }: Readonly<{ opsOrigin: string }>) {
  const apps = visibleTatvaEcosystemApps(opsOrigin).filter((app) => app.href);
  if (apps.length === 0) return null;
  return (
    <nav aria-labelledby="home-tatva-apps" className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-6">
      <h2 id="home-tatva-apps" className="type-micro shrink-0">
        {TATVA_APPS_LABEL}
      </h2>
      <ul className="flex flex-wrap gap-x-5">
        {apps.map((app) => (
          <li key={app.id}>
            <a
              href={app.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 text-sm text-text-secondary underline-offset-4 transition-colors duration-150 hover:text-foreground hover:underline focus-visible:text-foreground focus-visible:underline focus-visible:outline-none motion-reduce:transition-none sm:min-h-8"
            >
              {app.name}
              {app.soon ? <span className="text-xs text-muted-foreground">Soon</span> : null}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function HomeFooter({ opsOrigin }: Readonly<{ opsOrigin: string }>) {
  return (
    <footer className="border-t border-border/70 bg-white/80">
      <div className="page-wrap px-4 pb-7 pt-8 sm:px-6 sm:pb-9 sm:pt-10 lg:px-8">
        {/* The site footer's grid (shell-footer.tsx), so the columns stay put between Home and the directories. */}
        <div className="grid gap-7 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] lg:gap-12">
          {/* The same lockup and line as the site footer on every other public page. */}
          <div className="min-w-0">
            <IdentitiLockup size="footer" />
            <p className="mt-3 max-w-xs text-pretty text-[13px] leading-5 text-muted-foreground">{IDENTITI_TAGLINE}</p>
          </div>
          {/* Member navigation on: the same directory groups as Explore and the site footer. Off: the columns as before. */}
          <ClientFeature flag={MEMBER_NAV_FEATURE} fallback={<ClassicFooterNav />}>
            <FooterDirectoryNav />
          </ClientFeature>
        </div>
        <div className="mt-7 space-y-3 border-t border-border pt-4">
          <ClientFeature flag={TATVA_APPS_FEATURE}>
            <TatvaAppsFooterNav opsOrigin={opsOrigin} />
          </ClientFeature>
          <p className="text-[13px] leading-5 text-muted-foreground">
            Records marked Demo are demonstration data that show how IDENTITI works. They are not real people,
            companies, projects or openings.
          </p>
        </div>
      </div>
    </footer>
  );
}
