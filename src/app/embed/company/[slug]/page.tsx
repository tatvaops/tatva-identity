import { notFound } from "next/navigation";
import { loadEmbedCompany } from "@/lib/embed/load";
import { EmbedCard, EmbedNotice, parseEmbedTheme } from "../../embed-card";
import { isFeatureEnabled } from "@/lib/features/flags";
import { SURFACE_FLAGS } from "@/lib/features/surfaces";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ theme?: string | string[] }>;
};

/** Iframe card for an organisation. ?theme=dark. noindex comes from the embed layout. See docs/embed-badges.md. */
export default async function EmbedCompanyPage({ params, searchParams }: PageProps) {
  if (!(await isFeatureEnabled(SURFACE_FLAGS.embedBadges))) notFound();
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const theme = parseEmbedTheme(query.theme);
  const loaded = await loadEmbedCompany(slug);
  if (loaded.status === "missing") notFound();
  if (loaded.status === "unavailable") {
    return (
      <EmbedNotice
        title="Temporarily unavailable"
        detail="This card could not be loaded. Please try again shortly."
        theme={theme}
      />
    );
  }
  return <EmbedCard subject={loaded.subject} theme={theme} />;
}
