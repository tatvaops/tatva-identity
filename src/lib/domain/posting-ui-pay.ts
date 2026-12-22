/**
 * Pay label helper for job and gig postings. Turns plain amounts ("45000",
 * "4.5L", "1.2 cr") into a short public label in Indian notation, for example
 * "₹4.5–6 L per year" or "₹900 per day". Pure, so it is shared by the form
 * and the tests.
 */

export type PayPeriod = "year" | "month" | "day" | "shift" | "hour" | "project";

export const PAY_PERIODS: ReadonlyArray<{ value: PayPeriod; label: string }> = [
  { value: "year", label: "Per year" },
  { value: "month", label: "Per month" },
  { value: "day", label: "Per day" },
  { value: "shift", label: "Per shift" },
  { value: "hour", label: "Per hour" },
  { value: "project", label: "For the project" },
];

const PERIOD_SUFFIX: Record<PayPeriod, string> = {
  year: "per year",
  month: "per month",
  day: "per day",
  shift: "per shift",
  hour: "per hour",
  project: "for the project",
};

const THOUSAND = 1_000;
const LAKH = 100_000;
const CRORE = 10_000_000;

/** Reads "45000", "45,000", "₹45k", "4.5L", "4.5 lakh", "1.2cr". Returns rupees or null. */
export function parseInrAmount(raw: string): number | null {
  const text = raw
    .trim()
    .toLowerCase()
    .replace(/^rs\.?/, "")
    .replace(/[₹,\s]/g, "");
  if (!text) return null;
  const match = /^(\d+(?:\.\d+)?)(k|l|lakh|lakhs|lac|lacs|cr|crore|crores)?$/.exec(text);
  if (!match) return null;
  const base = Number.parseFloat(match[1]);
  const unit = match[2];
  const multiplier = !unit ? 1 : unit === "k" ? THOUSAND : unit.startsWith("c") ? CRORE : LAKH;
  const value = Math.round(base * multiplier);
  return Number.isFinite(value) && value > 0 ? value : null;
}

/** Indian digit grouping: 450000 → "4,50,000". */
export function groupIndian(amount: number): string {
  const digits = String(Math.round(Math.abs(amount)));
  if (digits.length <= 3) return digits;
  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${rest},${last3}`;
}

type Unit = "L" | "Cr" | null;

/**
 * Picks lakh or crore only when two decimals show the amount exactly
 * (4,50,000 → 4.5 L). Anything else keeps full Indian grouping, so a label
 * never shows a rounded figure or the wrong unit (99,99,999 is not "100 L").
 */
function unitFor(amount: number): Unit {
  if (amount >= CRORE) return amount % (CRORE / 100) === 0 ? "Cr" : null;
  if (amount >= LAKH) return amount % (LAKH / 100) === 0 ? "L" : null;
  return null;
}

function trimDecimal(value: number) {
  return String(Number(value.toFixed(2)));
}

function compactNumber(amount: number, unit: Unit) {
  if (unit === "Cr") return trimDecimal(amount / CRORE);
  if (unit === "L") return trimDecimal(amount / LAKH);
  return groupIndian(amount);
}

/** "₹45,000", "₹4.5 L", "₹1.2 Cr"; "₹1,05,600" when a unit would round it. */
export function formatInrCompact(amount: number): string {
  const unit = unitFor(amount);
  return unit ? `₹${compactNumber(amount, unit)} ${unit}` : `₹${groupIndian(amount)}`;
}

/** "₹4,50,000" in full, for confirming what was typed. */
export function formatInrFull(amount: number): string {
  return `₹${groupIndian(amount)}`;
}

/**
 * Builds the public pay label. Swaps a reversed range, collapses an equal
 * range to one figure and shares the unit when both ends use it.
 */
export function buildPayLabel({
  min,
  max,
  period,
}: {
  min: number | null;
  max: number | null;
  period: PayPeriod;
}): string {
  let low = min;
  let high = max;
  if (low != null && high != null && high < low) [low, high] = [high, low];
  if (low != null && high != null && low === high) high = null;
  const suffix = PERIOD_SUFFIX[period];
  if (low == null && high == null) return "";
  if (low != null && high != null && formatInrCompact(low) === formatInrCompact(high)) high = null;
  if (low != null && high != null) {
    const lowUnit = unitFor(low);
    const highUnit = unitFor(high);
    const range =
      lowUnit === highUnit
        ? `₹${compactNumber(low, lowUnit)}–${compactNumber(high, highUnit)}${lowUnit ? ` ${lowUnit}` : ""}`
        : `${formatInrCompact(low)}–${formatInrCompact(high)}`;
    return `${range} ${suffix}`;
  }
  if (low != null) return `${formatInrCompact(low)} ${suffix}`;
  return `Up to ${formatInrCompact(high as number)} ${suffix}`;
}
