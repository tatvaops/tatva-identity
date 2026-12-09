import Link from "next/link";
import { MessagesSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/states/empty-state";
import { DemoBadge } from "@/components/identity/demo-badge";
import { InitialsAvatar } from "@/components/identity/visuals";
import {
  DirectoryList,
  DirectoryListItem,
  DirectoryMeta,
  DIRECTORY_ABOVE,
  DIRECTORY_ROW,
  DIRECTORY_TITLE,
} from "@/components/cards/directory-list";
import { existingThreadUrl, vantageForumsOrigin } from "@/lib/domain/forum";
import { IdentitiChip, IdentitiSection } from "@/features/identiti/identiti-chrome";
import { brandPublicHref } from "@/lib/domain/identiti-routes";
import { hueFromId, initialsFromName } from "@/lib/domain/passport-strength";
import { cn } from "@/lib/utils";
import type { IdentitiBrand } from "@/lib/data/identiti";

type ForumRow = {
  entity_type: string;
  entity_id: string;
  thread_slug: string | null;
  canonical_url: string | null;
  status: string;
};

const ROW_BUTTON = "h-9 px-3 text-sm font-semibold";

export function ForumsHubView({
  brands,
  products,
  links,
  signedIn,
  discussLive = true,
}: Readonly<{
  brands: IdentitiBrand[];
  products: { id: string; slug: string; name: string; organisation_id: string }[];
  links: ForumRow[];
  signedIn: boolean;
  /** False when VANTAGE_* / signing keys are missing — never invent live threads. */
  discussLive?: boolean;
}>) {
  const byEntity = new Map(links.map((row) => [`${row.entity_type}:${row.entity_id}`, row]));
  const featured = brands[0] ?? null;
  const featuredType = featured?.passportKind === "product_brand" ? "product_brand" : "service_brand";
  let startHref = "/auth/sign-in?next=/forums";
  if (signedIn) startHref = featured ? `/forum/new/${featuredType}/${featured.id}` : "/forums";
  return (
    <div className="space-y-4 pb-8 sm:space-y-5 sm:pb-10">
      {!discussLive ? (
        <p
          className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm leading-6 text-amber-950 sm:px-4"
          role="status"
        >
          Discuss is not connected here. Mapped threads stay operator-only until Vantage API and IDENTITI signing keys
          are set — IDENTITI does not invent forum threads.
        </p>
      ) : null}
      <section className="overflow-hidden rounded-2xl border border-border bg-white/95 shadow-[var(--shadow-card)] motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500">
        <div className="grid gap-3 p-4 sm:gap-3.5 sm:p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start lg:gap-4">
          <div className="min-w-0">
            <IdentitiChip active>Vantage</IdentitiChip>
            <h1 className="type-display mt-2 break-words text-[1.65rem] text-foreground sm:mt-2.5 sm:text-[2.05rem]">
              {featured ? `${featured.name} discussions` : "Brand forum"}
            </h1>
            {featured ? <DemoBadge id={featured.id} className="mt-1.5" /> : null}
            <p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary sm:text-[15px] sm:leading-7">
              Ask about quality, pricing, timelines, and after-sales. Conversations stay on Vantage Forums; IDENTITI
              maps a brand or product to an existing thread, or starts a signed draft.
            </p>
            <div className="mt-3 flex flex-col gap-2 min-[420px]:flex-row min-[420px]:flex-wrap sm:mt-3.5 sm:gap-2.5">
              {discussLive ? (
                <Button asChild className="h-11 px-5 font-semibold sm:h-10">
                  <Link href={startHref}>Start a discussion</Link>
                </Button>
              ) : (
                <Button type="button" disabled className="h-11 px-5 font-semibold sm:h-10">
                  Discuss unavailable
                </Button>
              )}
              {featured ? (
                <Button asChild variant="outline" className="h-11 px-5 font-semibold sm:h-10">
                  <Link href={brandPublicHref(featured.passportKind, featured.slug)}>View brand profile</Link>
                </Button>
              ) : null}
            </div>
          </div>
          <span
            className="hidden size-11 place-items-center rounded-2xl bg-secondary text-brand ring-1 ring-border/80 lg:grid"
            aria-hidden
          >
            <MessagesSquare className="size-4" />
          </span>
        </div>
        <p className="border-t border-border bg-surface-muted/60 px-3.5 py-2 text-xs leading-5 text-muted-foreground sm:px-5 sm:py-2.5">
          AI summaries are community discussion, not TatvaOps endorsement. Open cited threads before deciding.{" "}
          <span className="break-all">Destination: {vantageForumsOrigin()}/forums</span>
        </p>
      </section>

      <IdentitiSection eyebrow="Community threads" title="Brand discussions">
        <p className="-mt-2 mb-3 text-sm leading-6 text-muted-foreground sm:mb-3.5">
          Browse mapped Vantage threads or start a signed discussion for a brand or product.
        </p>
        {brands.length === 0 ? (
          <EmptyState
            title="No brand hubs yet"
            body="Forum entries appear when a service or product brand is published. Threads map only when one exists on Vantage."
          />
        ) : (
          <DirectoryList aria-label="Brand discussions">
            {brands.map((brand) => {
              const entityType = brand.passportKind === "product_brand" ? "product_brand" : "service_brand";
              const link = byEntity.get(`${entityType}:${brand.id}`);
              const existing = existingThreadUrl(
                link
                  ? {
                      entityType,
                      entityId: brand.id,
                      brandId: brand.id,
                      productId: null,
                      forumHubId: null,
                      forumThreadId: null,
                      threadSlug: link.thread_slug,
                      canonicalUrl: link.canonical_url,
                      status: (link.status as "pending" | "active" | "failed") ?? "pending",
                    }
                  : null,
              );
              return (
                <DirectoryListItem key={brand.id}>
                  <ForumEntry
                    id={brand.id}
                    logoSrc={brand.logoPath}
                    kind={entityType === "product_brand" ? "Product brand" : "Service brand"}
                    mapped={Boolean(existing)}
                    name={brand.name}
                    detail={brand.tagline || brand.city}
                    goHref={`/forum/go/${entityType}/${brand.id}`}
                    startHref={signedIn ? `/forum/new/${entityType}/${brand.id}` : `/auth/sign-in?next=/forums`}
                    discussLive={discussLive}
                  />
                </DirectoryListItem>
              );
            })}
            {products.map((product) => {
              const brand = brands.find((row) => row.id === product.organisation_id);
              const link = byEntity.get(`product:${product.id}`);
              const existing = existingThreadUrl(
                link
                  ? {
                      entityType: "product",
                      entityId: product.id,
                      brandId: brand?.id ?? product.organisation_id,
                      productId: product.id,
                      forumHubId: null,
                      forumThreadId: null,
                      threadSlug: link.thread_slug,
                      canonicalUrl: link.canonical_url,
                      status: (link.status as "pending" | "active" | "failed") ?? "pending",
                    }
                  : null,
              );
              return (
                <DirectoryListItem key={product.id}>
                  <ForumEntry
                    id={product.id}
                    logoSrc={brand?.logoPath}
                    kind="Product"
                    mapped={Boolean(existing)}
                    name={product.name}
                    detail={brand?.name ?? "Product"}
                    goHref={`/forum/go/product/${product.id}`}
                    startHref={signedIn ? `/forum/new/product/${product.id}` : `/auth/sign-in?next=/forums`}
                    discussLive={discussLive}
                  />
                </DirectoryListItem>
              );
            })}
          </DirectoryList>
        )}
      </IdentitiSection>
    </div>
  );
}

function ForumEntry({
  id,
  logoSrc,
  kind,
  mapped,
  name,
  detail,
  goHref,
  startHref,
  discussLive,
}: Readonly<{
  id: string;
  logoSrc: string | null | undefined;
  kind: string;
  mapped: boolean;
  name: string;
  detail: string | null;
  goHref: string;
  startHref: string;
  discussLive: boolean;
}>) {
  return (
    <article className={cn(DIRECTORY_ROW, "items-start sm:items-center")}>
      <InitialsAvatar
        initials={initialsFromName(name)}
        hue={hueFromId(id)}
        size={36}
        src={logoSrc}
        className="mt-0.5 rounded-md sm:mt-0"
      />
      <div className="min-w-0 flex-1">
        <div className={cn("flex flex-wrap items-center gap-1.5", DIRECTORY_ABOVE)}>
          <DemoBadge id={id} />
          <IdentitiChip>{kind}</IdentitiChip>
          {mapped ? (
            <IdentitiChip active>Thread mapped</IdentitiChip>
          ) : (
            <span className="type-meta text-muted-foreground">Not mapped yet</span>
          )}
        </div>
        <h3 className={cn(DIRECTORY_TITLE, "mt-1")}>{name}</h3>
        <DirectoryMeta items={[detail, mapped ? "Open on Vantage" : "Start a signed draft to map"]} />
      </div>
      <div className={cn("flex w-full shrink-0 flex-wrap gap-2 sm:ml-auto sm:w-auto sm:justify-end", DIRECTORY_ABOVE)}>
        <Button asChild variant="outline" className={ROW_BUTTON}>
          <Link href={goHref}>{mapped ? "Open discussion" : "View status"}</Link>
        </Button>
        {discussLive ? (
          <Button asChild className={ROW_BUTTON}>
            <Link href={startHref}>Start a discussion</Link>
          </Button>
        ) : (
          <Button type="button" disabled className={ROW_BUTTON}>
            Discuss unavailable
          </Button>
        )}
      </div>
    </article>
  );
}
