/**
 * Stat heading for the stored project "value" field. Pure, so it is unit tested.
 * The field is free text: some records hold an amount ("₹1.1Cr interiors"),
 * some hold a scope ("Line commissioning") and some hold a size ("2 lakh sq ft").
 * Only text that clearly reads as money is headed "Project value".
 */

// A currency mark or word directly followed by a number: "₹42L", "Rs 3,00,000", "INR 5 lakh", "$2M", "USD 1.2 million", "AED 3m".
const CURRENCY_AMOUNT = /(?:[₹$€£]|(?<![a-z])(?:rs\.?|inr|rupees?|usd|aed|eur|gbp))\s*\d/i;
// What follows a lakh/crore figure when it counts things, not money: "2 lakh sq ft", "5 lakh litres", "1 crore bricks".
const QUANTITY_UNIT =
  "sq|sft|sqft|sqm|square|m2|m²|cu\\b|cubic|cft|cum\\b|l(?:itres?|iters?)?\\b|kl\\b|units?\\b|nos\\b|kg|tonnes?|tons?\\b|mt\\b|acres?|hectares?|bricks?|blocks?\\b|man[\\s-]?hours?|hours?\\b|hrs\\b";
// "1.1 Cr", "5 lakh", "2 crores" — a number followed by lakh/crore, unless a quantity unit comes next.
// A bare "L" is not accepted: "20 L tank" and "G+4 L block" are not amounts ("₹42L" is caught by the currency test).
const LAKH_CRORE_AMOUNT = new RegExp(
  `\\d[\\d,.]*\\s*(?:lac|lacs|lakh|lakhs|cr|crore|crores)(?![a-z])(?!\\+?\\s*(?:${QUANTITY_UNIT}))`,
  "i",
);

/** True when the label reads like an amount of money (₹42L, ₹1.1Cr, Rs 3,00,000, INR 5 lakh, $2M). */
export function isMonetaryValueLabel(value: string | null | undefined): boolean {
  const text = (value ?? "").trim();
  if (!text) return false;
  return CURRENCY_AMOUNT.test(text) || LAKH_CRORE_AMOUNT.test(text);
}

/** Stat heading for the stored value field: an amount is a "Project value", anything else is a "Scope". */
export function projectValueStatLabel(value: string | null | undefined): "Project value" | "Scope" {
  return isMonetaryValueLabel(value) ? "Project value" : "Scope";
}
