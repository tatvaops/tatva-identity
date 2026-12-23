import type { OrganisationType } from "@/lib/types/identity";

export type BusinessCredentialCategory = {
  id: string;
  label: string;
  explanation: string;
};

export const BUSINESS_CREDENTIAL_CATEGORIES: BusinessCredentialCategory[] = [
  { id: "registration", label: "Business registration", explanation: "Company or firm registration on public record." },
  { id: "gst", label: "GST", explanation: "GST registration state. Document numbers stay private." },
  { id: "pan", label: "PAN", explanation: "PAN verification state. The number is never shown." },
  { id: "office_address", label: "Office address", explanation: "Workplace address check. Home addresses are never used." },
  { id: "bank", label: "Bank verification", explanation: "Bank confirmation state only. Account details stay private." },
  { id: "insurance", label: "Insurance", explanation: "Coverage confirmation without policy documents." },
  { id: "trade_licence", label: "Trade licence", explanation: "Trade licence status when submitted." },
  { id: "clra", label: "CLRA", explanation: "Labour compliance state. Files stay private." },
  { id: "pf", label: "PF", explanation: "PF compliance state. Contribution data is never public." },
  { id: "esi", label: "ESI", explanation: "ESI compliance state. Medical and payroll data stay private." },
  { id: "professional", label: "Professional certifications", explanation: "Public certifications held by the organisation." },
];

function normaliseCategory(category: string): string {
  return category
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/**
 * Other ways people write a standard check in the free-text category field. Deliberately
 * narrow: a bare "licence" or "certificate" stays outside the standard list.
 */
const STANDARD_CATEGORY_ALIASES: Record<string, string> = {
  registered_business: "registration",
  company_registration: "registration",
  firm_registration: "registration",
  certificate_of_incorporation: "registration",
  incorporation: "registration",
  gst_registration: "gst",
  gst_certificate: "gst",
  gstin: "gst",
  pan_card: "pan",
  pan_verification: "pan",
  registered_office: "office_address",
  bank_account: "bank",
  insurance_cover: "insurance",
  trade_license: "trade_licence",
  clra_licence: "clra",
  clra_license: "clra",
  contract_labour: "clra",
  provident_fund: "pf",
  epf: "pf",
  esic: "esi",
  professional_certification: "professional",
  professional_certificate: "professional",
};

const STANDARD_CATEGORY_LOOKUP: Map<string, string> = new Map([
  ...BUSINESS_CREDENTIAL_CATEGORIES.flatMap((category): [string, string][] => [
    [category.id, category.id],
    [normaliseCategory(category.label), category.id],
  ]),
  ...Object.entries(STANDARD_CATEGORY_ALIASES),
]);

/**
 * The standard check a free-text credential category refers to, matched on the check's id,
 * its label ("Business registration") or a common alias ("GST registration"). Null when the
 * credential is outside the standard list.
 */
export function standardCategoryId(category: string): string | null {
  return STANDARD_CATEGORY_LOOKUP.get(normaliseCategory(category)) ?? null;
}

const ORGANISATION_TYPE_LABEL: Record<string, string> = {
  employer: "Employer",
  service_provider: "Service provider",
  vendor: "Vendor",
  subcontractor: "Subcontractor",
  staffing_agency: "Staffing agency",
  developer: "Developer",
  general_contractor: "General contractor",
  manufacturer: "Manufacturer",
  brand: "Brand",
  consultancy: "Consultancy",
  institution: "Institution",
  training_organisation: "Training organisation",
  recruitment_agency: "Recruitment agency",
};

export function organisationTypeLabel(type: OrganisationType | string): string {
  return ORGANISATION_TYPE_LABEL[type] ?? type.replaceAll("_", " ");
}

/**
 * The words for an organisation credential's state, the same on the public pages and on the
 * owner's edit page. Only a check by the Tatva team makes one "Verified": a credential listed
 * but not checked (the add form stores not_submitted) reads "Not verified", as that form
 * promises. A demonstration record's credentials arrive as self_declared (credentialState in
 * demo.ts) and read "Self declared", the word person credential badges use. Sentence case, so
 * show it as written, never with CSS capitalize.
 */
export function credentialStateLabel(state: string | null | undefined): string {
  switch (state) {
    case "verified":
      return "Verified";
    case "expired":
      return "Expired";
    case "revoked":
      return "Revoked";
    case "pending":
      return "Awaiting check";
    case "self_declared":
      return "Self declared";
    default:
      return "Not verified";
  }
}
