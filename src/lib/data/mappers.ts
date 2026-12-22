import type {
  AvailabilityStatus,
  Experience,
  GigPost,
  JobPost,
  NetworkProject,
  OccupationMode,
  Organisation,
  OrganisationType,
  Post,
  ProfessionalTitle,
  ProfileCertification,
  ProfileSkill,
  PublicProfile,
  SkillVerificationLevel,
  VerificationState,
  VisibilityAudience,
} from "@/lib/types/identity";
import { completedCheck, credentialState, isDemoRecordId } from "@/lib/domain/demo";

export const ORGANISATION_SAFE_COLUMNS =
  "id, slug, name, tagline, about, organisation_type, industry, city, state, country, locality, founded_year, team_size_label, website, logo_path, cover_path, public_phone, public_email, office_locality, service_areas, created_at, updated_at" as const;

export const ORGANISATION_GRANTED_COLUMNS =
  "id, slug, name, tagline, about, organisation_type, industry, city, state, country, locality, founded_year, team_size_label, website, logo_path, cover_path, public_phone, public_email, office_locality, service_areas, created_at, updated_at, passport_kind, legal_entity_name, gst_verified, kyc_verified, typical_value_min_inr, typical_value_max_inr, delivery_slots, design_lead_weeks, active_cities, design_capability, execution_capability, capability_chips, category_label, serving_regions, average_rating, verified_review_count, manufacturer_or_importer" as const;

/**
 * Granted columns plus created_by, which only `authenticated` may select. Used
 * for signed-in callers so Organisation.isOwner is true for the creator; the
 * creator id itself is only returned to that creator (see mapOrganisation).
 */
export const ORGANISATION_OWNER_COLUMNS =
  "id, slug, name, tagline, about, organisation_type, industry, city, state, country, locality, founded_year, team_size_label, website, logo_path, cover_path, public_phone, public_email, office_locality, service_areas, created_at, updated_at, passport_kind, legal_entity_name, gst_verified, kyc_verified, typical_value_min_inr, typical_value_max_inr, delivery_slots, design_lead_weeks, active_cities, design_capability, execution_capability, capability_chips, category_label, serving_regions, average_rating, verified_review_count, manufacturer_or_importer, created_by" as const;

export function inferPassportKind(organisationType: string, stored?: string | null): Organisation["passportKind"] {
  if (stored === "service_brand" || stored === "product_brand" || stored === "other") return stored;
  if (["service_provider", "subcontractor", "general_contractor", "developer", "consultancy"].includes(organisationType)) {
    return "service_brand";
  }
  if (["manufacturer", "brand", "vendor"].includes(organisationType)) return "product_brand";
  return "other";
}

type ProfileRow = {
  id: string;
  handle: string;
  full_name: string;
  headline: string | null;
  about: string | null;
  avatar_path: string | null;
  cover_path: string | null;
  occupation_mode: string;
  professional_title?: string | null;
  classification: string | null;
  worker_passport_id: string | null;
  current_organisation_id: string | null;
  city: string | null;
  state: string | null;
  country: string;
  locality: string | null;
  languages: string[] | null;
  preferred_work_locations: string[] | null;
  work_preference: string | null;
  availability_status: string;
  willing_to_relocate: boolean;
  willing_to_travel: boolean;
  arrangement: string;
  preferred_roles: string[] | null;
  preferred_cities: string[] | null;
  website?: string | null;
  email_visible_to?: string | null;
  about_visible_to?: string | null;
  location_visible_to?: string | null;
  availability_visible_to?: string | null;
  connections_visible_to?: string | null;
  activity_visible_to?: string | null;
  projects_visible_to?: string | null;
  experience_visible_to?: string | null;
  years_experience?: number | null;
  specialisation?: string | null;
  industries_served?: string[] | null;
  professional_interests?: string[] | null;
  identity_verified: boolean;
  employment_verified: boolean;
  trade_verified: boolean;
};

export function mapPublicProfile(row: ProfileRow): PublicProfile {
  return {
    id: row.id,
    handle: row.handle,
    fullName: row.full_name,
    headline: row.headline,
    about: row.about,
    avatarPath: row.avatar_path,
    coverPath: row.cover_path,
    occupationMode: row.occupation_mode as OccupationMode,
    professionalTitle: (row.professional_title as ProfessionalTitle | null) ?? null,
    classification: row.classification,
    workerPassportId: row.worker_passport_id,
    currentOrganisationId: row.current_organisation_id,
    city: row.city,
    state: row.state,
    country: row.country,
    locality: row.locality,
    languages: row.languages ?? [],
    preferredWorkLocations: row.preferred_work_locations ?? [],
    workPreference: row.work_preference,
    availabilityStatus: row.availability_status as AvailabilityStatus,
    willingToRelocate: row.willing_to_relocate,
    willingToTravel: row.willing_to_travel,
    arrangement: row.arrangement as PublicProfile["arrangement"],
    preferredRoles: row.preferred_roles ?? [],
    preferredCities: row.preferred_cities ?? [],
    website: row.website ?? null,
    emailVisibleTo: (row.email_visible_to as PublicProfile["emailVisibleTo"]) || "none",
    aboutVisibleTo: (row.about_visible_to as VisibilityAudience) || "public",
    locationVisibleTo: (row.location_visible_to as VisibilityAudience) || "public",
    availabilityVisibleTo: (row.availability_visible_to as VisibilityAudience) || "public",
    connectionsVisibleTo: (row.connections_visible_to as VisibilityAudience) || "public",
    activityVisibleTo: (row.activity_visible_to as VisibilityAudience) || "public",
    projectsVisibleTo: (row.projects_visible_to as VisibilityAudience) || "public",
    experienceVisibleTo: (row.experience_visible_to as VisibilityAudience) || "public",
    yearsExperience: row.years_experience ?? null,
    specialisation: row.specialisation ?? null,
    industriesServed: row.industries_served ?? [],
    professionalInterests: row.professional_interests ?? [],
    identityVerified: completedCheck(row.id, row.identity_verified),
    employmentVerified: completedCheck(row.id, row.employment_verified),
    tradeVerified: completedCheck(row.id, row.trade_verified),
  };
}

export function mapOrganisation(
  row: {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  about: string | null;
  organisation_type: string;
  industry: string | null;
  city: string | null;
  state: string | null;
  country: string;
  locality: string | null;
  founded_year: number | null;
  team_size_label: string | null;
  website: string | null;
  logo_path?: string | null;
  cover_path?: string | null;
  public_phone?: string | null;
  public_email?: string | null;
  office_locality?: string | null;
  service_areas?: string[] | null;
  created_by?: string | null;
  passport_kind?: string | null;
},
  viewerId?: string | null,
): Organisation {
  // created_by is only present when the caller selected ORGANISATION_OWNER_COLUMNS
  // (signed in); without it nobody is treated as the owner.
  const viewerOwns = Boolean(viewerId && row.created_by && viewerId === row.created_by);
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    tagline: row.tagline,
    about: row.about,
    type: row.organisation_type as OrganisationType,
    industry: row.industry,
    city: row.city,
    state: row.state,
    country: row.country,
    locality: row.locality,
    foundedYear: row.founded_year,
    teamSizeLabel: row.team_size_label,
    website: row.website,
    logoPath: row.logo_path ?? null,
    coverPath: row.cover_path ?? null,
    publicPhone: row.public_phone ?? null,
    publicEmail: row.public_email ?? null,
    officeLocality: row.office_locality ?? null,
    serviceAreas: row.service_areas ?? [],
    passportKind: inferPassportKind(row.organisation_type, row.passport_kind),
    isOwner: viewerOwns,
    createdBy: viewerOwns ? row.created_by ?? null : null,
  };
}

export function mapProject(row: {
  id: string;
  slug: string;
  name: string;
  summary: string | null;
  project_type: string | null;
  status: string;
  city: string | null;
  locality: string | null;
  verified: boolean;
  client_organisation_id: string | null;
  main_contractor_id: string | null;
  cover_image_url?: string | null;
  youtube_url?: string | null;
  value_label?: string | null;
  duration_label?: string | null;
  qc_notes?: string | null;
  testimonial?: string | null;
}): NetworkProject {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    summary: row.summary,
    type: row.project_type,
    status: row.status as NetworkProject["status"],
    city: row.city,
    locality: row.locality,
    verified: completedCheck(row.id, row.verified),
    clientOrganisationId: row.client_organisation_id,
    mainContractorId: row.main_contractor_id,
    coverImageUrl: row.cover_image_url ?? null,
    youtubeUrl: row.youtube_url ?? null,
    valueLabel: row.value_label ?? null,
    durationLabel: row.duration_label ?? null,
    qcNotes: row.qc_notes ?? null,
    testimonial: row.testimonial ?? null,
  };
}

export function mapJob(row: {
  id: string;
  organisation_id: string;
  recruiter_profile_id: string | null;
  title: string;
  city: string | null;
  employment_type: string;
  experience_label: string | null;
  salary_label: string | null;
  skills: string[] | null;
  description?: string | null;
  responsibilities?: string[] | null;
  requirements?: string[] | null;
  easy_apply: boolean;
  closed_at?: string | null;
  created_at: string;
}): JobPost {
  return {
    id: row.id,
    organisationId: row.organisation_id,
    recruiterProfileId: row.recruiter_profile_id,
    title: row.title,
    city: row.city,
    employmentType: row.employment_type as JobPost["employmentType"],
    experienceLabel: row.experience_label,
    salaryLabel: row.salary_label,
    skills: row.skills ?? [],
    description: row.description ?? null,
    responsibilities: row.responsibilities ?? [],
    requirements: row.requirements ?? [],
    easyApply: row.easy_apply,
    closedAt: row.closed_at ?? null,
    createdAt: row.created_at,
  };
}

export function mapGig(row: {
  id: string;
  organisation_id: string;
  title: string;
  site_name: string | null;
  project_id?: string | null;
  trade: string | null;
  shift_label: string | null;
  pay_label: string | null;
  distance_km: number | null;
  start_label: string | null;
  seats: number | null;
  duration: string | null;
  description?: string | null;
  closed_at?: string | null;
  created_at: string;
}): GigPost {
  return {
    id: row.id,
    organisationId: row.organisation_id,
    title: row.title,
    siteName: row.site_name,
    projectId: row.project_id ?? null,
    trade: row.trade,
    shiftLabel: row.shift_label,
    payLabel: row.pay_label,
    distanceKm: row.distance_km,
    startLabel: row.start_label,
    seats: row.seats,
    duration: row.duration,
    description: row.description ?? null,
    closedAt: row.closed_at ?? null,
    createdAt: row.created_at,
  };
}

export function mapPost(row: {
  id: string;
  post_type: string;
  author_profile_id: string | null;
  author_organisation_id: string | null;
  body: string;
  linked_project_id: string | null;
  linked_job_id: string | null;
  linked_gig_id: string | null;
  youtube_url?: string | null;
  created_at: string;
  post_media?: { storage_path: string }[] | { storage_path: string } | null;
}): Post {
  const media = Array.isArray(row.post_media) ? row.post_media[0] : row.post_media;
  return {
    id: row.id,
    postType: row.post_type,
    authorProfileId: row.author_profile_id,
    authorOrganisationId: row.author_organisation_id,
    body: row.body,
    linkedProjectId: row.linked_project_id,
    linkedJobId: row.linked_job_id,
    linkedGigId: row.linked_gig_id,
    mediaPath: media?.storage_path ?? null,
    youtubeUrl: row.youtube_url ?? null,
    createdAt: row.created_at,
  };
}

export function mapExperience(row: {
  id: string;
  profile_id: string;
  title: string;
  organisation_id: string | null;
  organisation_name_text: string | null;
  location_label: string | null;
  start_date: string | null;
  end_date: string | null;
  is_current?: boolean | null;
  source: string;
  responsibilities: string[] | null;
  /** Present once the crew migration (20261222170000) adds the column. */
  confirmed_at?: string | null;
}): Experience {
  // No organisation confirmed a role on a demonstration record (see lib/domain/demo.ts).
  const source: Experience["source"] = isDemoRecordId(row.profile_id) ? "self_declared" : (row.source as Experience["source"]);
  return {
    id: row.id,
    profileId: row.profile_id,
    title: row.title,
    organisationId: row.organisation_id,
    organisationNameText: row.organisation_name_text,
    locationLabel: row.location_label,
    startDate: row.start_date,
    endDate: row.end_date,
    isCurrent: Boolean(row.is_current) || (!row.end_date && Boolean(row.start_date)),
    source,
    responsibilities: row.responsibilities ?? [],
    confirmedAt: source === "organisation_verified" ? (row.confirmed_at ?? null) : null,
  };
}

export function mapSkill(row: {
  id: string;
  profile_id?: string | null;
  verification_level: string;
  rating: number | null;
  years_experience?: number | null;
  category?: string | null;
  skills: { name: string } | { name: string }[] | null;
}): ProfileSkill {
  const skill = Array.isArray(row.skills) ? row.skills[0] : row.skills;
  return {
    id: row.id,
    skillName: skill?.name ?? "Skill",
    verificationLevel: isDemoRecordId(row.profile_id) ? "self_declared" : (row.verification_level as SkillVerificationLevel),
    rating: row.rating,
    yearsExperience: row.years_experience ?? null,
    category: row.category ?? null,
  };
}

export function mapCert(row: {
  id: string;
  profile_id?: string | null;
  name: string;
  issuer: string | null;
  issue_date: string | null;
  expiry_date: string | null;
  credential_id_public: string | null;
  verification_state: string;
  category?: string | null;
}): ProfileCertification {
  return {
    id: row.id,
    name: row.name,
    issuer: row.issuer,
    issueDate: row.issue_date,
    expiryDate: row.expiry_date,
    credentialIdPublic: row.credential_id_public,
    verificationState: credentialState(row.profile_id, row.verification_state as VerificationState),
    category: (row.category as ProfileCertification["category"]) || "certification",
  };
}
