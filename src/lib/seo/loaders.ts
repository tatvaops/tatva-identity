import { cache } from "react";
import { createServerSupabase } from "@/lib/supabase/server";
import type { JournalSeo } from "@/lib/seo/metadata";

const JOURNAL_SEO_COLUMNS = "id, slug, title, description, cover_media, status, visibility, moderation_status";

type JournalSeoRow = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  cover_media: string | null;
  status: string;
  visibility: string;
  moderation_status: string | null;
};

function toJournalSeo(row: JournalSeoRow): JournalSeo {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    coverMedia: row.cover_media,
    status: row.status,
    visibility: row.visibility,
    moderationStatus: row.moderation_status,
  };
}

/**
 * The few journal fields metadata needs, read with the viewer's session so row
 * level security decides what is returned. getSiteJournalBySlug also loads
 * entries, notes, people and related journals, which metadata does not need.
 *
 * journal_get_by_slug (link-only access for unlisted journals) is tried first;
 * when that function is not deployed yet the table read is used instead.
 */
export const getJournalSeo = cache(async (slug: string): Promise<JournalSeo | null> => {
  const supabase = await createServerSupabase();
  if (!supabase) return null;
  const viaLink = await supabase.rpc("journal_get_by_slug", { p_slug: slug }).select(JOURNAL_SEO_COLUMNS).maybeSingle();
  if (!viaLink.error) return viaLink.data ? toJournalSeo(viaLink.data as unknown as JournalSeoRow) : null;
  const direct = await supabase.from("site_journals").select(JOURNAL_SEO_COLUMNS).eq("slug", slug).maybeSingle();
  if (direct.error || !direct.data) return null;
  return toJournalSeo(direct.data as unknown as JournalSeoRow);
});
