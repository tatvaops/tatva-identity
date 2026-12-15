export type CatalogSkill = {
  id: string;
  name: string;
  category: string | null;
};

/** Groups a skill catalogue by category. Uncategorised skills sit last, under "Other". */
export function groupSkillsByCategory(skills: readonly CatalogSkill[]): Array<[string, CatalogSkill[]]> {
  const groups = new Map<string, CatalogSkill[]>();
  for (const skill of skills) {
    const key = skill.category?.trim() || "Other";
    const list = groups.get(key);
    if (list) list.push(skill);
    else groups.set(key, [skill]);
  }
  return [...groups.entries()].sort((a, b) => {
    if (a[0] === "Other") return 1;
    if (b[0] === "Other") return -1;
    return a[0].localeCompare(b[0], "en", { sensitivity: "base" });
  });
}
