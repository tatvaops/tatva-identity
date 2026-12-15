import Link from "next/link";
import { MessagesSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/states/empty-state";
import { DemoBadge } from "@/components/identity/demo-badge";
import {
  DirectoryList,
  DirectoryListItem,
  DirectoryMeta,
  DIRECTORY_ABOVE,
  DIRECTORY_ROW,
  DIRECTORY_TITLE,
} from "@/components/cards/directory-list";
import { BrandMark } from "@/features/identiti/brand-mark";
import { existingThreadUrl, vantageForumsOrigin } from "@/lib/domain/forum";
import { IdentitiChip, IdentitiSection } from "@/features/identiti/identiti-chrome";
import { brandPublicHref } from "@/lib/domain/identiti-routes";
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
  vantageOrigin,
  hubApiLive = false,
  writeTokenSet = false,
}: Readonly<{
  brands: IdentitiBrand[];
  products: { id: string; slug: string; name: string; organisation_id: string }[];
  links: ForumRow[];
  signedIn: boolean;
  /** False when IDENTITI_FORUM_PRIVATE_KEY is missing — never invent live threads. */
  discussLive?: boolean;
  vantageOrigin?: string;
  hubApiLive?: boolean;
  writeTokenSet?: boolean;
}>) {
  const byEntity = new Map(links.map((row) => [`${row.entity_type}:${row.entity_id}`, row]));
  const origin = vantageOrigin || vantageForumsOrigin();
  const mappedCount = brands.reduce((count, brand) => {
    const entityType = brand.passportKind === "product_brand" ? "product_brand" : "service_brand";
    const link = byEntity.get(`${entityType}:${brand.id}`);
    return (
      count +
      (existingThreadUrl(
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
        origin,
      )
        ? 1
        : 0)
    );
  }, 0);
  const featured = brands.find((brand) => {
    const entityType = brand.passportKind === "product_brand" ? "product_brand" : "service_brand";
    const link = byEntity.get(`${entityType}:${brand.id}`);
    return Boolean(
      existingThreadUrl(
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
        origin,
      ),
    );
  }) ?? brands[0] ?? null;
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
          Discuss is not connected here. Set <code className="rounded bg-white/70 px-1">IDENTITI_FORUM_PRIVATE_KEY</code>{" "}
          (and give Vantage the same value) then redeploy. Mapped threads stay operator-only until signing works —
          IDENTITI does not invent forum threads.
        </p>
      ) : null}

      <section className="overflow-hidden rounded-2xl border border-border bg-white/95 shadow-[var(--shadow-card)] motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500">
        <div className="grid gap-3 p-4 sm:gap-3.5 sm:p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start lg:gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <IdentitiChip active>Vantage</IdentitiChip>
              {discussLive ? <IdentitiChip>Discuss live</IdentitiChip> : <IdentitiChip>Discuss offline</IdentitiChip>}
              {hubApiLive ? <IdentitiChip>Hub API</IdentitiChip> : null}
            </div>
            <h1 className="type-display mt-2 break-words text-[1.65rem] text-foreground sm:mt-2.5 sm:text-[2.05rem]">
              Brand forum
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary sm:text-[15px] sm:leading-7">
              Ask about quality, pricing, timelines, and after-sales. Conversations stay on Vantage Forums; IDENTITI
              maps a brand or product to an existing thread, or starts a signed draft.
            </p>
            <div className="mt-3 flex flex-col gap-2 min-[420px]:flex-row min-[420px]:flex-wrap sm:mt-3.5 sm:gap-2.5">
              {discussLive && featured ? (
                <Button asChild className="h-11 px-5 font-semibold sm:h-10">
                  <Link href={startHref}>Start a discussion</Link>
                </Button>
              ) : (
                <Button type="button" disabled className="h-11 px-5 font-semibold sm:h-10">
                  {discussLive ? "No brand to discuss yet" : "Discuss unavailable"}
                </Button>
              )}
              {featured ? (
                <Button asChild variant="outline" className="h-11 px-5 font-semibold sm:h-10">
                  <Link href={brandPublicHref(featured.passportKind, featured.slug)}>View {featured.name}</Link>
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
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border bg-surface-muted/60 px-3.5 py-2 text-xs leading-5 text-muted-foreground sm:px-5 sm:py-2.5">
          <span>
            {mappedCount} mapped · {brands.length} brand{brands.length === 1 ? "" : "s"}
            {products.length > 0 ? ` · ${products.length} product${products.length === 1 ? "" : "s"}` : ""}
          </span>
          <span className="break-all">Destination: {origin}/forums</span>
          {!writeTokenSet ? <span>Webhook write token not set (inbound maps stay manual).</span> : null}
        </div>
      </section>

      <IdentitiSection eyebrow="Community threads" title="Brand discussions">
        <p className="-mt-2 mb-3 text-sm leading-6 text-muted-foreground sm:mb-3.5">
          Open a mapped Vantage thread, check mapping status, or start a signed discussion for a brand or product.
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
                origin,
              );
              return (
                <DirectoryListItem key={brand.id}>
                  <ForumEntry
                    id={brand.id}
                    logoSrc={brand.logoPath}
                    kind={entityType === "product_brand" ? "Product brand" : "Service brand"}
                    status={link?.status ?? null}
                    mapped={Boolean(existing)}
                    threadSlug={link?.thread_slug}
                    name={brand.name}
                    detail={brand.tagline || brand.city}
                    goHref={`/forum/go/${entityType}/${brand.id}`}
                    startHref={
                      signedIn
                        ? `/forum/new/${entityType}/${brand.id}`
                        : `/auth/sign-in?next=/forum/new/${entityType}/${brand.id}`
                    }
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
                origin,
              );
              return (
                <DirectoryListItem key={product.id}>
                  <ForumEntry
                    id={product.id}
                    logoSrc={brand?.logoPath}
                    kind="Product"
                    status={link?.status ?? null}
                    mapped={Boolean(existing)}
                    threadSlug={link?.thread_slug}
                    name={product.name}
                    detail={brand?.name ?? "Product"}
                    goHref={`/forum/go/product/${product.id}`}
                    startHref={
                      signedIn
                        ? `/forum/new/product/${product.id}`
                        : `/auth/sign-in?next=/forum/new/product/${product.id}`
                    }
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
  status,
  mapped,
  threadSlug,
  name,
  detail,
  goHref,
  startHref,
  discussLive,
}: Readonly<{
  id: string;
  logoSrc: string | null | undefined;
  kind: string;
  status: string | null;
  mapped: boolean;
  threadSlug: string | null | undefined;
  name: string;
  detail: string | null;
  goHref: string;
  startHref: string;
  discussLive: boolean;
}>) {
  const statusLabel = mapped
    ? "Thread mapped"
    : status === "pending"
      ? "Pending map"
      : status === "failed"
        ? "Map failed"
        : "Not mapped";

  return (
    <article className={cn(DIRECTORY_ROW, "items-start sm:items-center")}>
      <BrandMark id={id} name={name} src={logoSrc} size="sm" className="mt-0.5 sm:mt-0" />
      <div className="min-w-0 flex-1">
        <div className={cn("flex flex-wrap items-center gap-1.5", DIRECTORY_ABOVE)}>
          <DemoBadge id={id} />
          <IdentitiChip>{kind}</IdentitiChip>
          {mapped ? (
            <IdentitiChip active>{statusLabel}</IdentitiChip>
          ) : (
            <span className="type-meta text-muted-foreground">{statusLabel}</span>
          )}
        </div>
        <h3 className={cn(DIRECTORY_TITLE, "mt-1")}>{name}</h3>
        <DirectoryMeta
          items={[
            detail,
            mapped && threadSlug ? threadSlug : null,
            mapped ? "Open on Vantage" : discussLive ? "Start a signed draft to map" : "Discuss offline",
          ]}
        />
      </div>
      <div className={cn("flex w-full shrink-0 flex-wrap gap-2 sm:ml-auto sm:w-auto sm:justify-end", DIRECTORY_ABOVE)}>
        <Button asChild variant="outline" className={ROW_BUTTON}>
          <Link href={goHref}>{mapped ? "Open discussion" : "View status"}</Link>
        </Button>
        {discussLive ? (
          <Button asChild className={ROW_BUTTON}>
            <Link href={startHref}>Start discussion</Link>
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
