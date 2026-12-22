import Link from "next/link";
import { ChevronRight, MapPin } from "lucide-react";
import { DemoBadge } from "@/components/identity/demo-badge";
import { meaningfulSummary } from "@/features/identiti/directory-shared";
import { serviceTitles } from "@/features/search/service-titles";
import { OrgMark, SURFACE, SURFACE_HOVER } from "@/features/search/utility-kit";
import { brandPublicHref } from "@/lib/domain/identiti-routes";
import { cn } from "@/lib/utils";
import type { OrgService } from "@/lib/types/identity";

/** "annual" and "per_shift" read as labels; longer free text is left as written. */
export function pricingLabel(value: string | null | undefined) {
  const text = value?.replaceAll("_", " ").trim();
  if (!text) return null;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * One service as a compact card: the organisation's real logo (or the shared
 * monogram), the service, who provides it, and how it is priced and where.
 * `logo` overrides the logo path carried on the service itself.
 */
export function ServiceRow({
  service,
  logo,
  className,
}: Readonly<{ service: OrgService; logo?: string | null; className?: string }>) {
  const href = service.organisationSlug
    ? brandPublicHref(service.passportKind ?? "other", service.organisationSlug)
    : null;
  // Seed copy on demonstration records ("fictional offering", "(demonstration)") is not shown.
  const pricing = /demonstration|fictional/i.test(service.pricingModel ?? "") ? null : pricingLabel(service.pricingModel);
  const description = meaningfulSummary(service.description);
  // Generic demonstration names give way to the organisation, so the cards differ.
  const { title, secondary } = serviceTitles(service);
  const places = service.locations.slice(0, 3).join(", ");
  const more = service.locations.length - 3;
  return (
    <article className={cn(SURFACE, href && SURFACE_HOVER, "group relative flex min-w-0 items-start gap-3 p-3.5 sm:gap-3.5 sm:p-4", className)}>
      <OrgMark name={service.organisationName || service.name} src={logo ?? service.organisationLogoPath} />
      <div className="min-w-0 flex-1">
        <h3 className="min-w-0 text-[15px] font-semibold leading-snug tracking-[-0.01em] text-foreground">
          {href ? (
            <Link
              href={href}
              className="rounded-sm after:absolute after:inset-0 after:rounded-xl group-hover:text-brand focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
            >
              {title}
            </Link>
          ) : (
            title
          )}
        </h3>
        {secondary ? <p className="mt-0.5 truncate text-[13px] text-text-secondary">{secondary}</p> : null}
        {description ? (
          <p className="mt-1.5 line-clamp-2 text-sm leading-[1.45] text-text-secondary">{description}</p>
        ) : null}
        <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[13px] text-muted-foreground empty:hidden">
          <DemoBadge id={service.organisationId} />
          {pricing ? <span className="min-w-0 break-words">{pricing}</span> : null}
          {places ? (
            <span className="inline-flex min-w-0 items-center gap-1">
              <MapPin className="size-3.5 shrink-0" aria-hidden />
              <span className="min-w-0 break-words">
                {places}
                {more > 0 ? ` +${more}` : ""}
              </span>
            </span>
          ) : null}
        </div>
      </div>
      {href ? (
        <ChevronRight
          className="mt-1 size-4 shrink-0 text-muted-foreground/60 transition-[transform,color] duration-150 ease-out group-hover:translate-x-0.5 group-hover:text-brand motion-reduce:transition-none motion-reduce:group-hover:translate-x-0"
          aria-hidden
        />
      ) : null}
    </article>
  );
}
