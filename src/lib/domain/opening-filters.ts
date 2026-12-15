const EMPLOYMENT = new Set(["permanent", "contract", "part_time", "temporary", "internship"]);

const EMPLOYMENT_LABEL: Record<string, string> = {
  permanent: "Permanent",
  contract: "Contract",
  part_time: "Part time",
  temporary: "Temporary",
  internship: "Internship",
};

export function parseEmploymentType(raw?: string | null) {
  return raw && EMPLOYMENT.has(raw) ? raw : undefined;
}

export function employmentTypeLabel(value: string) {
  return EMPLOYMENT_LABEL[value] ?? value.replaceAll("_", " ");
}

/** Only an explicit easy-apply flag narrows the board. Anything else means all roles. */
export function parseEasyApply(raw?: string | null) {
  return raw === "1" || raw === "true";
}
