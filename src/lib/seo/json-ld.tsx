import { serializeJsonLd, type JsonLdObject } from "@/lib/seo/structured-data";

export {
  jobPostingJsonLd,
  organizationJsonLd,
  personJsonLd,
  serializeJsonLd,
  type JsonLdObject,
} from "@/lib/seo/structured-data";

/**
 * Server component for schema.org JSON-LD. Renders nothing when the builder
 * returned null (demo records, closed jobs). The body is escaped so record text
 * containing "</script>" cannot end the tag.
 */
export function JsonLd({ data }: { data: JsonLdObject | null }) {
  if (!data) return null;
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />;
}
