import { isTatvaObjectId } from "@/lib/tatva-ops/paths";

export function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

export function pickString(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

export function pickNumber(...values: unknown[]) {
  for (const value of values) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  }
  return null;
}

export function lastTenDigits(value: string | null | undefined): string | null {
  const digits = (value ?? "").replace(/\D/g, "");
  if (digits.length < 10) return null;
  return digits.slice(-10);
}

const PRIVATE_BUCKET =
  /tatvaops-local\.s3\.amazonaws\.com|s3\.ap-south-1\.amazonaws\.com\/tatvaops-local|tatvaops-prod\.s3\.amazonaws\.com|s3\.amazonaws\.com\/tatvaops-/i;

/** Public image URL, or null when the value is a private bucket URL. */
export function publicTatvaImageUrl(value: unknown): string | null {
  const url = pickString(value);
  if (!url) return null;
  if (PRIVATE_BUCKET.test(url)) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function objectIdOf(value: unknown): string | null {
  if (typeof value === "string" && isTatvaObjectId(value)) return value.trim().toLowerCase();
  const row = asRecord(value);
  const id = pickString(row?._id, row?.id);
  return id && isTatvaObjectId(id) ? id.toLowerCase() : null;
}

export type TatvaPagination = {
  page: number;
  limit: number;
  total: number | null;
  pages: number | null;
};

export function parseTatvaPagination(payload: unknown): TatvaPagination | null {
  const root = asRecord(payload) ?? {};
  const data = asRecord(root.data);
  const raw = asRecord(root.pagination) ?? asRecord(data?.pagination);
  if (!raw) return null;
  const page = pickNumber(raw.page) ?? 1;
  const limit = pickNumber(raw.limit) ?? 0;
  const total = pickNumber(raw.total);
  const pages = pickNumber(raw.pages, raw.totalPages);
  return { page, limit, total, pages };
}

/** True when this page is the last one, using pagination.pages / totalPages. */
export function tatvaPageWalkDone(input: {
  page: number;
  received: number;
  limit: number;
  pagination: TatvaPagination | null;
}): boolean {
  if (input.pagination?.pages != null) return input.page >= input.pagination.pages;
  if (input.pagination?.total != null && input.limit > 0) {
    return input.page * input.limit >= input.pagination.total;
  }
  return input.received < input.limit;
}
