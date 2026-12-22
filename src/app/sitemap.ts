import type { MetadataRoute } from "next";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { UNNAMED_PROFILE_FILTER } from "@/lib/domain/unnamed-profile";
import { resilientClientOptions } from "@/lib/supabase/client-options";
import { supabaseAnonKey, supabaseUrl } from "@/lib/supabase/env";
import {
  SITEMAP_LIMIT_PER_TYPE,
  journalEntries,
  openingEntries,
  organisationEntries,
  personEntries,
  projectEntries,
  staticEntries,
  uniqueEntries,
  type JournalRow,
  type OpeningRow,
  type OrganisationRow,
  type PersonRow,
  type ProjectRow,
} from "@/lib/seo/sitemap-entries";
import { absoluteUrl, siteOrigin } from "@/lib/seo/site";
import { listHireSitemapPaths } from "@/lib/hire/data";
import { isFeatureEnabled } from "@/lib/features/flags";

export const revalidate = 3600;

/**
 * Reads with the anon key and no cookies, so row level security returns only
 * what a signed-out visitor may see. Any failed section is left out; with no
 * Supabase configuration the sitemap lists the static public routes only.
 */
function anonClient(): SupabaseClient | null {
  const url = supabaseUrl();
  const key = supabaseAnonKey();
  if (!url || !key) return null;
  return createClient(url, key, {
    ...resilientClientOptions(5000),
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

async function rows<T>(query: PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  try {
    const { data, error } = await query;
    if (error || !Array.isArray(data)) return [];
    return data as T[];
  } catch {
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin();
  // With one roles board (posting-single-board) /jobs forwards to /careers, so only /careers is listed.
  const redirected = (await isFeatureEnabled("posting-single-board")) ? ["/jobs"] : [];
  // Static editorial pages outside the directory list in sitemap-entries.
  const base = [...staticEntries(origin, redirected), { url: absoluteUrl("/trust", origin) }];
  const supabase = anonClient();
  if (!supabase) return base;

  const limit = SITEMAP_LIMIT_PER_TYPE;
  const [people, organisations, projects, journals, jobs, gigs, hirePaths] = await Promise.all([
    rows<PersonRow>(
      supabase
        .from("public_profiles")
        .select("id, handle, occupation_mode, updated_at")
        .not("full_name", "in", UNNAMED_PROFILE_FILTER)
        .order("updated_at", { ascending: false })
        .limit(limit),
    ),
    rows<OrganisationRow>(
      supabase
        .from("organisations")
        .select("id, slug, organisation_type, passport_kind, updated_at")
        .order("updated_at", { ascending: false })
        .limit(limit),
    ),
    rows<ProjectRow>(
      supabase
        .from("network_projects")
        .select("id, slug, verified, updated_at")
        .eq("verified", true)
        .order("updated_at", { ascending: false })
        .limit(limit),
    ),
    rows<JournalRow>(
      supabase
        .from("site_journals")
        .select("id, slug, status, visibility, moderation_status, updated_at")
        .eq("status", "published")
        .eq("visibility", "public")
        .neq("moderation_status", "restricted")
        .order("updated_at", { ascending: false })
        .limit(limit),
    ),
    rows<OpeningRow>(
      supabase.from("job_posts").select("id, closed_at, created_at").is("closed_at", null).order("created_at", { ascending: false }).limit(limit),
    ),
    rows<OpeningRow>(
      supabase.from("gig_posts").select("id, closed_at, created_at").is("closed_at", null).order("created_at", { ascending: false }).limit(limit),
    ),
    // Trade-and-city pages: only curated trades with enough live members, and none after a failed read.
    listHireSitemapPaths(),
  ]);

  return uniqueEntries([
    ...base,
    ...personEntries(origin, people),
    ...organisationEntries(origin, organisations),
    ...projectEntries(origin, projects),
    ...journalEntries(origin, journals),
    ...openingEntries(origin, "job", jobs),
    ...openingEntries(origin, "gig", gigs),
    ...hirePaths.map((path) => ({ url: absoluteUrl(path, origin), changeFrequency: "daily" as const, priority: path === "/hire" ? 0.6 : 0.5 })),
  ]);
}
