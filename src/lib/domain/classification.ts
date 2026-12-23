/** Values allowed on profiles.classification, plus a few older spellings. */
const KNOWN: Record<string, string> = {
  regular_employee: "Employee",
  contract_labor: "Contract",
  contract_employee: "Contract",
  gig_spot_worker: "Gig worker",
  gig_worker: "Gig worker",
  vendor_gang_member: "Vendor gang",
  vendor_subcontractor_gang: "Subcontractor gang",
  freelancer: "Freelancer",
  contractor: "Contractor",
};

const OCCUPATION: Record<string, string> = {
  white_collar: "Professional",
  blue_collar: "Gig worker",
  freelancer: "Freelancer",
  contractor: "Contractor",
};

/** Public label for profiles.occupation_mode. */
export function occupationLabel(value: string | null | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  return OCCUPATION[raw.toLowerCase()] ?? raw.replaceAll("_", " ");
}

/**
 * Label for profiles.classification. Snake-case workforce enums never reach the page as stored.
 * It names how someone is engaged (Employee, Contract, Gig worker), not what they do, so it is
 * never shown as a person's trade or title.
 */
export function classificationLabel(value: string | null | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  const known = KNOWN[raw.toLowerCase()];
  if (known) return known;
  if (!raw.includes("_")) return raw;
  return raw
    .split("_")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}
