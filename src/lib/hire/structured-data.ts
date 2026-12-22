import type { PublicProfile } from "@/lib/types/identity";
import { personJsonLd, type JsonLdObject, type JsonLdValue } from "@/lib/seo/structured-data";
import { absoluteUrl, siteOrigin } from "@/lib/seo/site";

/**
 * schema.org ItemList of the live people listed on a hiring page, in page
 * order. Each item is the same Person object the profile page emits, so
 * nothing is added here. personJsonLd returns null for demonstration records,
 * which keeps them out; an empty list produces null and nothing is rendered.
 */
export function hireItemListJsonLd(
  input: {
    name: string;
    path: string;
    people: ReadonlyArray<Pick<PublicProfile, "id" | "handle" | "fullName" | "headline" | "occupationMode">>;
  },
  origin: string = siteOrigin(),
): JsonLdObject | null {
  const items: JsonLdValue[] = [];
  for (const profile of input.people) {
    const person = personJsonLd(profile, origin);
    if (!person) continue;
    const { ["@context"]: _context, ...item } = person;
    void _context;
    items.push({ "@type": "ListItem", position: items.length + 1, item });
  }
  if (items.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: input.name,
    url: absoluteUrl(input.path, origin),
    numberOfItems: items.length,
    itemListElement: items,
  };
}
