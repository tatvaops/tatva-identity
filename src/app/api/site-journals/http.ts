import type { JournalListFilters } from "@/lib/data/site-journals";

/** Pure request helpers shared by the /api/site-journals route handlers. */

export type JsonBody = { ok: true; body: unknown } | { ok: false; error: string };

export const MALFORMED_JSON = "Send a valid JSON request body.";

/** Reads the request body as JSON. A missing, empty or malformed body is an error, never `null` input. */
export async function readJsonBody(request: Request): Promise<JsonBody> {
  let text: string;
  try {
    text = await request.text();
  } catch {
    return { ok: false, error: MALFORMED_JSON };
  }
  if (!text.trim()) return { ok: false, error: MALFORMED_JSON };
  try {
    return { ok: true, body: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, error: MALFORMED_JSON };
  }
}

/**
 * Cross-site check for write requests. Browsers send Origin on every
 * cross-origin POST / DELETE; a request whose Origin (or, failing that,
 * Sec-Fetch-Site) says it came from another site is refused. Requests without
 * either header (server-to-server clients) pass and still need a session.
 */
export function isCrossSiteWrite(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      return new URL(origin).host !== new URL(request.url).host;
    } catch {
      return true;
    }
  }
  const site = request.headers.get("sec-fetch-site");
  return site === "cross-site";
}

/** JSON writes must say so: a form post from another site cannot set this type without a preflight. */
export function isJsonRequest(request: Request): boolean {
  const type = request.headers.get("content-type") ?? "";
  return type.split(";")[0]?.trim().toLowerCase() === "application/json";
}

const RISK_FILTERS = ["stable", "watch", "risk", "all"] as const;
type RiskFilter = (typeof RISK_FILTERS)[number];

function isRiskFilter(value: string): value is RiskFilter {
  return (RISK_FILTERS as readonly string[]).includes(value);
}

export type ListQuery = { ok: true; filters: JournalListFilters } | { ok: false; error: string };

/**
 * Turns GET /api/site-journals query parameters into list filters.
 * `includeUnpublished=true` only ever lists the caller's own journals; an
 * `ownerId` is refused outright so another person's drafts and unlisted
 * journals can never be requested.
 */
export function parseListQuery(searchParams: URLSearchParams): ListQuery {
  if (searchParams.has("ownerId")) {
    return { ok: false, error: "ownerId is not supported. Use includeUnpublished=true to list your own journals." };
  }
  const riskParam = searchParams.get("risk");
  let risk: RiskFilter | undefined;
  if (riskParam !== null) {
    if (!isRiskFilter(riskParam)) return { ok: false, error: "risk must be one of stable, watch, risk or all." };
    risk = riskParam;
  }
  const text = (name: string) => {
    const value = searchParams.get(name)?.trim();
    return value || undefined;
  };
  return {
    ok: true,
    filters: {
      q: text("q"),
      city: text("city"),
      projectType: text("projectType"),
      risk,
      includeUnpublished: searchParams.get("includeUnpublished") === "true",
    },
  };
}
