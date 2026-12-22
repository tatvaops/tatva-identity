import { tatvaFetch, tatvaServiceTokenHeaders } from "@/lib/tatva-ops/http";
import {
  asRecord,
  objectIdOf,
  parseTatvaPagination,
  pickNumber,
  pickString,
  tatvaPageWalkDone,
} from "@/lib/tatva-ops/parse";
import { TATVA_MAX_LIST_PAGES, TATVA_SERVICE_LIST_LIMIT, tatvaServiceListPath } from "@/lib/tatva-ops/paths";

export type TatvaCatalogService = {
  id: string;
  name: string;
  serviceCode: string | null;
  description: string | null;
  categoryId: string | null;
  displayOrder: number | null;
};

function serviceRows(payload: unknown): unknown[] {
  const root = asRecord(payload);
  if (!root) return [];
  if (Array.isArray(root.data)) return root.data;
  const data = asRecord(root.data);
  if (Array.isArray(data?.services)) return data.services;
  if (Array.isArray(root.services)) return root.services;
  return [];
}

/** Keep a catalog row only when it has a 24-hex id and a name, is active, and is not deleted. */
export function parseTatvaCatalogService(payload: unknown): TatvaCatalogService | null {
  const row = asRecord(payload);
  if (!row) return null;
  const id = objectIdOf(row._id) ?? objectIdOf(row.id);
  const name = pickString(row.name);
  if (!id || !name) return null;
  if (row.isActive === false) return null;
  if (row.isDeleted === true) return null;
  return {
    id,
    name,
    serviceCode: pickString(row.serviceCode),
    description: pickString(row.description),
    categoryId: objectIdOf(row.categoryId),
    displayOrder: pickNumber(row.displayOrder),
  };
}

export async function listTatvaServices(page = 1, limit = TATVA_SERVICE_LIST_LIMIT) {
  const result = await tatvaFetch(tatvaServiceListPath(page, limit), { headers: tatvaServiceTokenHeaders() });
  if (!result.ok) return { ok: false as const, error: "upstream" as const, status: result.status };
  const items = serviceRows(result.json)
    .map(parseTatvaCatalogService)
    .filter((row): row is TatvaCatalogService => Boolean(row));
  return { ok: true as const, items, pagination: parseTatvaPagination(result.json) };
}

export async function listAllTatvaServices() {
  const items: TatvaCatalogService[] = [];
  for (let page = 1; page <= TATVA_MAX_LIST_PAGES; page += 1) {
    const listed = await listTatvaServices(page, TATVA_SERVICE_LIST_LIMIT);
    if (!listed.ok) return listed;
    items.push(...listed.items);
    if (
      tatvaPageWalkDone({
        page,
        received: listed.items.length,
        limit: TATVA_SERVICE_LIST_LIMIT,
        pagination: listed.pagination,
      })
    ) {
      break;
    }
  }
  items.sort((a, b) => (a.displayOrder ?? 999) - (b.displayOrder ?? 999) || a.name.localeCompare(b.name));
  return { ok: true as const, items };
}
