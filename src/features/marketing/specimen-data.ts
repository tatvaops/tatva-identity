import { unstable_cache } from "next/cache";
import QRCode from "qrcode";
import { DirectoryReadError, recoverFailedRead } from "@/lib/data/list-guards";
import { mapPublicProfile } from "@/lib/data/mappers";
import { GIG_OCCUPATIONS, PROFESSIONAL_OCCUPATIONS } from "@/lib/data/network";
import { personPublicHref } from "@/lib/domain/identiti-routes";
import { seedIdExclusionFilters, seedIdOnlyFilter } from "@/lib/domain/sample-records";
import { UNNAMED_PROFILE_FILTER } from "@/lib/domain/unnamed-profile";
import { absoluteUrl } from "@/lib/seo/site";
import { createAnonSupabase } from "@/lib/supabase/anon";
import type { PublicProfile } from "@/lib/types/identity";
import { buildSpecimen, pickSpecimen, summariseSpecimenEvidence, type PassportSpecimen } from "./specimen";

/**
 * Server read behind the passport specimen on the visitor home page.
 *
 * Runs with the cookie-less anon client inside the data cache, so it sees
 * exactly what any visitor may see: Row Level Security leaves out hidden
 * profiles, private roles and projects, and credentials that are not public.
 * Never the service role.
 *
 * A failed read is thrown inside the cache (so it is not stored) and comes
 * back as null: the page then keeps a hero without a specimen. It never
 * prints a passport whose counts were cut short.
 */

/** Recently updated live passports considered. */
const LIVE_POOL = 40;
/** Curated demonstration people considered (there are about a dozen). */
const CURATED_POOL = 24;
/**
 * A read that fills this cap may have been cut short by the API's row limit,
 * which would understate someone's record, so it is treated as a failed read.
 */
const ROW_CAP = 1000;

const SPECIMEN_REVALIDATE = 300;

const OCCUPATIONS = [...PROFESSIONAL_OCCUPATIONS, ...GIG_OCCUPATIONS];

type Client = NonNullable<ReturnType<typeof createAnonSupabase>>;

/** The rows the people directories list: their occupations, named profiles only. */
function people(supabase: Client) {
  return supabase
    .from("public_profiles")
    .select("*")
    .in("occupation_mode", OCCUPATIONS)
    .not("full_name", "in", UNNAMED_PROFILE_FILTER);
}

async function readCandidates(supabase: Client) {
  let live = people(supabase);
  for (const group of seedIdExclusionFilters()) live = live.or(group);
  const [liveRead, curatedRead] = await Promise.all([
    live.order("updated_at", { ascending: false }).order("id").limit(LIVE_POOL),
    people(supabase).or(seedIdOnlyFilter()).order("id").limit(CURATED_POOL),
  ]);
  if (liveRead.error || curatedRead.error) throw new DirectoryReadError();
  const byId = new Map<string, PublicProfile>();
  for (const row of [...(liveRead.data ?? []), ...(curatedRead.data ?? [])]) {
    const profile = mapPublicProfile(row);
    if (!byId.has(profile.id)) byId.set(profile.id, profile);
  }
  return [...byId.values()];
}

/** Everything the passport pages list for these people, in one grouped read per table. */
async function readEvidence(supabase: Client, ids: string[]) {
  const reads = await Promise.all([
    supabase.from("profile_skills").select("id, profile_id, verification_level").in("profile_id", ids).limit(ROW_CAP),
    supabase.from("skill_passport_facts").select("id, profile_id").in("profile_id", ids).limit(ROW_CAP),
    supabase.from("professional_experiences").select("id, profile_id, source").in("profile_id", ids).limit(ROW_CAP),
    supabase
      .from("profile_certifications")
      .select("id, profile_id, verification_state, expiry_date")
      .in("profile_id", ids)
      .eq("public_visible", true)
      .limit(ROW_CAP),
    // Inner join: a project the visitor cannot see drops the row, so it is never counted.
    supabase
      .from("project_contributors")
      .select("profile_id, project_id, network_projects!inner(id, name, verified, cover_image_url)")
      .in("profile_id", ids)
      .eq("opted_in", true)
      .limit(ROW_CAP),
    supabase
      .from("work_portfolio_items")
      .select("id, profile_id, image_url, caption, supervisor_verified, brand_verified")
      .in("profile_id", ids)
      .order("created_at", { ascending: false })
      .limit(ROW_CAP),
    // Peer endorsements, keyed by the person they are about. Row Level Security leaves hidden ones out.
    supabase.from("recommendations").select("id, profile_id:to_profile_id").in("to_profile_id", ids).limit(ROW_CAP),
  ]);
  for (const read of reads) {
    if (read.error || (read.data?.length ?? 0) >= ROW_CAP) throw new DirectoryReadError();
  }
  const [skills, facts, roles, credentials, projects, photos, endorsements] = reads.map((read) => read.data ?? []);
  return { skills, facts, roles, credentials, projects, photos, endorsements };
}

/** The QR code as an SVG document, hidden from assistive technology (the card's link says where it goes). */
async function drawQr(url: string): Promise<string | null> {
  try {
    const svg = await QRCode.toString(url, {
      type: "svg",
      margin: 0,
      color: { dark: "#0f172a", light: "#ffffff" },
      errorCorrectionLevel: "M",
    });
    return svg.replace("<svg", '<svg aria-hidden="true" focusable="false"');
  } catch {
    return null;
  }
}

async function readSpecimen(): Promise<PassportSpecimen | null> {
  const supabase = createAnonSupabase();
  // Not configured: there is nothing to show, and nothing to retry.
  if (!supabase) return null;
  try {
    const profiles = await readCandidates(supabase);
    if (profiles.length === 0) return null;
    const ids = profiles.map((profile) => profile.id);
    const evidence = summariseSpecimenEvidence(ids, await readEvidence(supabase, ids), Date.now());
    const picked = pickSpecimen(
      profiles.flatMap((profile) => {
        const found = evidence[profile.id];
        return found ? [{ profile, evidence: found }] : [];
      }),
    );
    if (!picked) return null;
    const href = personPublicHref(picked.profile.handle, picked.profile.occupationMode);
    const qrUrl = absoluteUrl(href);
    return buildSpecimen(picked, { href, qrUrl, qrSvg: await drawQr(qrUrl) });
  } catch {
    throw new DirectoryReadError();
  }
}

// v3: peer endorsements count, and a live member's demonstration projects do not.
const cachedSpecimen = unstable_cache(readSpecimen, ["home-passport-specimen", "v3"], {
  revalidate: SPECIMEN_REVALIDATE,
  tags: ["home-passport-specimen", "people-directory-professionals", "people-directory-gig_workers"],
});

/**
 * The passport the visitor home page leads with, or null when there is none
 * to show or it could not be read. Shared by every visitor for five minutes.
 */
export function getPassportSpecimen(): Promise<PassportSpecimen | null> {
  return recoverFailedRead<PassportSpecimen | null>(cachedSpecimen(), () => null);
}
