import type { BrandProjectDelivery, BrandProjectRole } from "@/features/identiti/service-brand-view";
import type { NetworkProject } from "@/lib/types/identity";

/*
 * Pure facts for the service brand page, worked out on the server and passed to the
 * client view as plain data. No I/O here, so the rules are unit tested.
 */

/** India has one time zone and no daylight saving: UTC+5:30. */
const IST_OFFSET_MS = 330 * 60_000;

/**
 * Whole calendar years since the brand was founded, counted in India time. The page
 * works it out once on the server; the browser never recomputes it from its own clock,
 * which around New Year would disagree with the server's HTML. The founding year itself,
 * a year still to come or no year at all gives null: there is no history to show.
 */
export function operatingYears(foundedYear: number | null | undefined, now: Date): number | null {
  if (foundedYear == null || !Number.isInteger(foundedYear)) return null;
  const time = now.getTime();
  if (!Number.isFinite(time)) return null;
  const years = new Date(time + IST_OFFSET_MS).getUTCFullYear() - foundedYear;
  return years > 0 ? years : null;
}

export type ProjectFactRow = Pick<NetworkProject, "id" | "status" | "clientOrganisationId" | "mainContractorId">;

/**
 * The brand's role and the status of each project that names it. Only a completed
 * project the brand was main contractor on counts as delivered: work it commissioned
 * as the client, and work still running, is linked to it but not delivered by it.
 * Rows that do not name the brand are ignored. `total` is how many rows the read matched:
 * when the page held fewer, the result is marked incomplete and its count is only a floor.
 */
export function projectDelivery(organisationId: string, rows: readonly ProjectFactRow[], total?: number): BrandProjectDelivery {
  const byId: BrandProjectDelivery["byId"] = {};
  const deliveredIds: string[] = [];
  for (const row of rows) {
    const contractor = row.mainContractorId === organisationId;
    const client = row.clientOrganisationId === organisationId;
    if (!contractor && !client) continue;
    const role: BrandProjectRole = contractor && client ? "client_and_contractor" : contractor ? "main_contractor" : "client";
    byId[row.id] = { status: row.status, role };
    if (contractor && row.status === "completed" && !deliveredIds.includes(row.id)) deliveredIds.push(row.id);
  }
  return { deliveredIds, byId, complete: total == null || total <= rows.length };
}
