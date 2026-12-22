/**
 * How a service's stored pricing model reads on a card. The column is free
 * text: a bare token such as "project" or "per_shift" is spelled out, seed
 * filler is dropped, and anything longer is shown as the organisation typed it.
 * Pure wording only: no amount or rate is ever added.
 */

const BILLING_UNITS: Record<string, string> = {
  project: "project",
  hour: "hour",
  hourly: "hour",
  day: "day",
  daily: "day",
  shift: "shift",
  week: "week",
  weekly: "week",
  month: "month",
  monthly: "month",
  year: "year",
  yearly: "year",
  visit: "visit",
  unit: "unit",
  sqft: "sq ft",
  "sq ft": "sq ft",
  "square foot": "sq ft",
};

const NAMED_MODELS: Record<string, string> = {
  annual: "Annual contract",
  retainer: "Retainer",
  fixed: "Fixed price",
  "fixed price": "Fixed price",
  quote: "Price on request",
  "on request": "Price on request",
  milestone: "Priced by milestone",
};

/** Seed copy on demonstration records. Keep in step with FILLER_PRICING in src/lib/domain/service-order.ts. */
const FILLER_PRICING = /demonstration|fictional/i;

export function servicePricingLabel(value: string | null | undefined): string | null {
  const text = value?.replaceAll("_", " ").replace(/\s+/g, " ").trim();
  if (!text || FILLER_PRICING.test(text)) return null;
  const key = text.toLowerCase();
  if (NAMED_MODELS[key]) return NAMED_MODELS[key];
  const unit = BILLING_UNITS[key.replace(/^per /, "")];
  if (unit) return `Priced per ${unit}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
