/**
 * Order and paging for the /services directory. The loader returns services
 * A to Z; most demonstration rows carry only seed filler, which the card hides,
 * so the few services that say something would otherwise be scattered through
 * a wall of identical cards.
 */

type ServiceLike = { name: string; description: string | null; pricingModel: string | null };

/** Seed copy the service card never shows as a description. Keep in step with meaningfulSummary(). */
const FILLER_DESCRIPTION = /fictional|demonstration network|demonstration organisation|demo[- ]?net/i;
/** Seed copy the service card never shows as pricing. Keep in step with ServiceRow. */
const FILLER_PRICING = /demonstration|fictional/i;

/** Whether the card for this service shows a description or a pricing line of its own. */
export function serviceHasDetail(service: ServiceLike): boolean {
  const description = service.description?.trim();
  if (description && !FILLER_DESCRIPTION.test(description)) return true;
  const pricing = service.pricingModel?.trim();
  return Boolean(pricing && !FILLER_PRICING.test(pricing));
}

/**
 * Services whose card carries a description or pricing first, then the rest.
 * Within each group the incoming order (A to Z from the loader) is kept.
 */
export function orderServicesDetailFirst<T extends ServiceLike>(services: readonly T[]): T[] {
  const detailed: T[] = [];
  const plain: T[] = [];
  for (const service of services) (serviceHasDetail(service) ? detailed : plain).push(service);
  return [...detailed, ...plain];
}

/** One page of an in-memory list. A page past the end is empty; `page` is taken as given (already parsed). */
export function pageSlice<T>(items: readonly T[], page: number, pageSize: number) {
  const size = Math.max(1, Math.floor(pageSize) || 1);
  const current = Math.max(1, Math.floor(page) || 1);
  const from = (current - 1) * size;
  const rows = items.slice(from, from + size);
  return {
    rows,
    page: current,
    pages: Math.max(1, Math.ceil(items.length / size)),
    /** 1-based position of the first and last row shown; 0 when the page is empty. */
    first: rows.length > 0 ? from + 1 : 0,
    last: rows.length > 0 ? from + rows.length : 0,
    hasMore: from + size < items.length,
  };
}
