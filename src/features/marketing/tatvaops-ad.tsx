/**
 * TatvaOps ads. Every one is labelled Ad, opens TatvaOps in a new tab and links the TatvaOps
 * stack of this deployment: callers pass currentTatvaOpsAppOrigin() from the server.
 *
 * Operator switch: discovery-tatvaops-ads (/admin/features). Each export below renders nothing
 * while it is off. ClientFeature reads the switches of the page's FeatureFlagsProvider (in the
 * server render too), so these work from server and client components alike; the (network)
 * layout, the home page and the operations console all provide it.
 */
import Image from "next/image";
import { ArrowUpRight, BadgeCheck, Radio, ShieldCheck } from "lucide-react";
import { TATVAOPS_ADS_FEATURE } from "@/components/layout/shell-nav";
import { ClientFeature } from "@/components/providers/feature-flags-provider";
import { tatvaOpsAdHref } from "@/lib/tatva-ops/ecosystem";
import { cn } from "@/lib/utils";

const TATVAOPS_LOGO = "/brand/tatvaops-logo.png";

const PROOF = [
  { icon: BadgeCheck, label: "Verified experts", hint: "You choose who builds" },
  { icon: ShieldCheck, label: "Milestone pay", hint: "Released on approval" },
  { icon: Radio, label: "Live site", hint: "Progress on your phone" },
] as const;

const COPY = {
  home: {
    title: "Built with care. Paid with safety.",
    body: "Passports and proof stay on IDENTITI. The project — vendors, timelines, and the site — lives on TatvaOps.",
    cta: "Open TatvaOps",
    image: { src: "/brand/tatvaops-house.jpg", alt: "A finished home at dusk, with the rooms lit from inside" },
  },
  home_mid: {
    title: "From a named passport to a home under construction.",
    body: "TatvaOps is the project platform beside IDENTITI: one place for the home, the vendors, and the timeline.",
    cta: "See TatvaOps",
    image: { src: "/home/materials.jpg", alt: "Walnut wood, white marble and woven cane side by side" },
  },
  network: {
    title: "Run the work on TatvaOps.",
    body: "Keep identity and proof here. Vendors, timelines, and site progress stay on TatvaOps.",
    cta: "Open TatvaOps",
    image: { src: "/home/build-interior.jpg", alt: "A home in daylight, the kind of project that lives on TatvaOps" },
  },
  admin: {
    title: "Vendors and projects connect to TatvaOps.",
    body: "This console runs IDENTITI. Site operations, vendor catalogs, and project timelines live on TatvaOps.",
    cta: "Open TatvaOps",
    image: { src: "/home/build-interior.jpg", alt: "A home in daylight, the kind of project that lives on TatvaOps" },
  },
} as const;

export type TatvaOpsAdPlacement = keyof typeof COPY;
export type TatvaOpsAdVariant = "billboard" | "panel" | "strip";

function splitHeadline(title: string): [string, string | null] {
  const breakAt = title.indexOf(". ");
  if (breakAt === -1) return [title, null];
  return [title.slice(0, breakAt + 1), title.slice(breakAt + 2)];
}

function AdBadge({
  className,
  tone = "card",
  size = "md",
}: Readonly<{ className?: string; tone?: "photo" | "card"; size?: "md" | "lg" }>) {
  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none inline-flex shrink-0 select-none items-center rounded-lg bg-[#c2410c] font-black uppercase leading-none tracking-[0.14em] text-white",
        size === "lg" ? "h-10 px-4 text-base sm:h-11 sm:px-5 sm:text-lg" : "h-7 px-2.5 text-[13px]",
        tone === "photo" ? "shadow-[0_10px_28px_-8px_rgba(15,23,42,0.7)] ring-2 ring-white" : "shadow-sm",
        className,
      )}
    >
      Ad
    </span>
  );
}

function TatvaOpsMark({ className }: Readonly<{ className?: string }>) {
  return (
    // The wordmark file is wider than a text line; keep the intrinsic ratio.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={TATVAOPS_LOGO}
      alt="TatvaOps"
      width={138}
      height={32}
      className={cn("h-8 w-auto max-w-[8.625rem] object-contain object-left", className)}
    />
  );
}

function OpenCta({ children, size = "md" }: Readonly<{ children: string; size?: "md" | "sm" }>) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full bg-[#c2410c] font-semibold text-white shadow-[0_12px_28px_-14px_rgba(194,65,12,0.95)] transition group-hover:brightness-105",
        size === "md" ? "h-12 px-6 text-sm" : "h-9 px-3.5 text-xs",
      )}
    >
      {children}
      <ArrowUpRight className="size-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
    </span>
  );
}

function Scene({
  image,
  frame,
  children,
}: Readonly<{
  image: { src: string; alt: string };
  frame: "hero" | "side" | "thumb";
  children?: React.ReactNode;
}>) {
  return (
    <div
      className={cn(
        "relative overflow-hidden bg-surface-muted",
        frame === "hero" && "min-h-[240px] w-full sm:min-h-[360px] lg:h-full lg:min-h-full",
        frame === "side" && "min-h-[220px] w-full md:min-h-[280px]",
        frame === "thumb" && "h-16 w-16 shrink-0 rounded-xl",
      )}
    >
      <Image
        src={image.src}
        alt={image.alt}
        fill
        sizes={frame === "thumb" ? "64px" : frame === "hero" ? "(min-width: 1024px) 46vw, 100vw" : "(min-width: 768px) 36vw, 100vw"}
        className="object-cover"
      />
      {children}
    </div>
  );
}

function ProofRow() {
  return (
    <ul className="mt-7 grid gap-4 border-t border-border pt-5 sm:grid-cols-3">
      {PROOF.map((item) => (
        <li key={item.label} className="flex items-start gap-2.5">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-[#fff1e8] text-[#c2410c]">
            <item.icon className="size-4" aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-foreground">{item.label}</span>
            <span className="block text-xs leading-snug text-muted-foreground">{item.hint}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

type TatvaOpsAdProps = Readonly<{
  placement: TatvaOpsAdPlacement;
  variant: TatvaOpsAdVariant;
  /** currentTatvaOpsAppOrigin() on the server: the ad never picks a stack itself. */
  opsOrigin: string;
}>;

/** One TatvaOps ad, while the ads switch is on. */
export function TatvaOpsAd(props: TatvaOpsAdProps) {
  return (
    <ClientFeature flag={TATVAOPS_ADS_FEATURE}>
      <TatvaOpsAdCard {...props} />
    </ClientFeature>
  );
}

function TatvaOpsAdCard({ placement, variant, opsOrigin }: TatvaOpsAdProps) {
  const copy = COPY[placement];
  const href = tatvaOpsAdHref(opsOrigin, placement);
  const [lead, accent] = splitHeadline(copy.title);

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Ad: ${copy.title} Opens TatvaOps.`}
      className={cn(
        "group relative block overflow-hidden text-left text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        variant === "billboard" && "rounded-[1.75rem] bg-white shadow-[var(--shadow-card)] ring-1 ring-border",
        variant === "panel" && "rounded-[1.5rem] bg-white shadow-[var(--shadow-card)] ring-1 ring-border",
        variant === "strip" && "rounded-2xl bg-white ring-1 ring-border",
      )}
    >
      {variant === "billboard" ? (
        <div className="grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
          <div className="flex flex-col justify-center px-6 py-8 sm:px-10 sm:py-11 lg:px-12 lg:py-14">
            <span className="flex items-center gap-2">
              <AdBadge />
              <TatvaOpsMark />
            </span>
            <span className="mt-6 block font-display text-[2.15rem] font-medium leading-[1.02] tracking-[-0.03em] text-foreground sm:text-5xl">
              {lead}
              {accent ? <span className="mt-1 block italic text-[#c2410c]">{accent}</span> : null}
            </span>
            <span className="mt-5 block max-w-md text-base leading-7 text-text-secondary">{copy.body}</span>
            <span className="mt-7 block">
              <OpenCta>{copy.cta}</OpenCta>
            </span>
            <ProofRow />
          </div>
          <Scene image={copy.image} frame="hero">
            <AdBadge tone="photo" size="lg" className="absolute right-4 top-4 z-10 sm:right-5 sm:top-5" />
          </Scene>
        </div>
      ) : null}

      {variant === "panel" ? (
        <div className="grid md:grid-cols-[minmax(0,1.15fr)_minmax(14rem,0.85fr)]">
          <div className="flex flex-col justify-center px-5 py-6 sm:px-7 sm:py-7">
            <span className="flex items-center gap-2">
              <AdBadge />
              <TatvaOpsMark />
            </span>
            <span className="mt-3 block font-display text-2xl font-medium leading-tight tracking-[-0.03em] text-foreground sm:text-[1.85rem]">
              {lead}
              {accent ? <span className="text-[#c2410c]"> {accent}</span> : null}
            </span>
            <span className="mt-3 block max-w-xl text-sm leading-relaxed text-text-secondary">{copy.body}</span>
            <span className="mt-5 flex flex-wrap items-center gap-3">
              <OpenCta size="sm">{copy.cta}</OpenCta>
              <span className="text-xs font-medium text-muted-foreground">Verified experts · milestone pay</span>
            </span>
          </div>
          <Scene image={copy.image} frame="side">
            <AdBadge tone="photo" className="absolute right-3 top-3 z-10" />
          </Scene>
        </div>
      ) : null}

      {variant === "strip" ? (
        <div className="flex flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:px-5">
          <Scene image={copy.image} frame="thumb" />
          <span className="flex items-center gap-2">
            <AdBadge />
            <TatvaOpsMark className="h-7" />
          </span>
          <div className="min-w-0 flex-1">
            <span className="block font-display text-lg font-semibold leading-snug tracking-tight text-foreground">
              {copy.title}
            </span>
            <span className="mt-1 block text-sm leading-relaxed text-text-secondary">{copy.body}</span>
          </div>
          <span className="shrink-0">
            <OpenCta size="sm">{copy.cta}</OpenCta>
          </span>
        </div>
      ) : null}
    </a>
  );
}

/** The home page's billboard, section and all (no empty band while the switch is off). */
export function TatvaOpsHomeAd({ opsOrigin }: Readonly<{ opsOrigin: string }>) {
  return (
    <ClientFeature flag={TATVAOPS_ADS_FEATURE}>
      <section className="page-wrap px-4 py-6 sm:px-6 sm:py-8 lg:px-8" aria-label="TatvaOps advertisement">
        <TatvaOpsAdCard placement="home" variant="billboard" opsOrigin={opsOrigin} />
      </section>
    </ClientFeature>
  );
}

/** The home page's mid-page panel, section and all. */
export function TatvaOpsHomeMidAd({ opsOrigin }: Readonly<{ opsOrigin: string }>) {
  return (
    <ClientFeature flag={TATVAOPS_ADS_FEATURE}>
      <section className="page-wrap px-4 py-6 sm:px-6 sm:py-8 lg:px-8" aria-label="TatvaOps advertisement">
        <TatvaOpsAdCard placement="home_mid" variant="panel" opsOrigin={opsOrigin} />
      </section>
    </ClientFeature>
  );
}
