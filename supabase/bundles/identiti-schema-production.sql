-- Tatva IDENTITI: complete database schema (production), 28 migrations in order, for an empty or shared Supabase project.
-- Supabase Dashboard -> SQL Editor -> paste -> Run once. Generated from supabase/migrations.
-- Production: the demo network is NOT inserted.

-- ======== 20260902120000_identity_foundation.sql ========
-- Tatva Identity — Professional Network foundation
-- Vertex operational tables are NOT created here.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Updated-at helper
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Organisations (created before profiles for current_organisation_id)
-- ---------------------------------------------------------------------------
create table public.organisations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  tagline text,
  about text,
  organisation_type text not null default 'employer'
    check (organisation_type in (
      'employer','service_provider','vendor','subcontractor','staffing_agency',
      'developer','general_contractor','manufacturer','brand','consultancy',
      'institution','training_organisation','recruitment_agency'
    )),
  industry text,
  city text,
  state text,
  country text not null default 'India',
  locality text,
  founded_year integer,
  team_size_label text,
  website text,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger organisations_updated_at
before update on public.organisations
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Profiles = auth.users public identity
-- No Aadhaar, bank, payroll, PF, ESI, medical, home address columns.
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  handle text not null unique,
  full_name text not null,
  headline text,
  about text,
  avatar_path text,
  cover_path text,
  occupation_mode text not null default 'white_collar'
    check (occupation_mode in ('white_collar','blue_collar','freelancer','contractor')),
  classification text
    check (classification is null or classification in (
      'regular_employee','contract_labor','gig_spot_worker',
      'vendor_gang_member','vendor_subcontractor_gang'
    )),
  worker_passport_id uuid,
  current_organisation_id uuid references public.organisations (id) on delete set null,
  city text,
  state text,
  country text not null default 'India',
  locality text,
  languages text[] not null default '{}',
  preferred_work_locations text[] not null default '{}',
  work_preference text,
  availability_status text not null default 'not_looking'
    check (availability_status in (
      'not_looking','open_to_opportunities','open_to_jobs','open_to_gigs',
      'available_immediately','engaged','on_leave'
    )),
  willing_to_relocate boolean not null default false,
  willing_to_travel boolean not null default false,
  arrangement text not null default 'on_site'
    check (arrangement in ('on_site','hybrid','remote')),
  preferred_roles text[] not null default '{}',
  preferred_cities text[] not null default '{}',
  preferred_radius_km integer,
  shift_preference text,
  notice_period text,
  daily_rate_inr integer,
  monthly_salary_inr integer,
  email_visible_to text not null default 'none'
    check (email_visible_to in ('none','connections','recruiters')),
  website text,
  identity_verified boolean not null default false,
  employment_verified boolean not null default false,
  trade_verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint handle_format check (handle ~ '^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$')
);

create trigger profiles_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

create table public.profile_handles (
  handle text primary key references public.profiles (handle) on delete cascade,
  profile_id uuid not null unique references public.profiles (id) on delete cascade
);

create or replace function public.sync_profile_handle()
returns trigger
language plpgsql
as $$
begin
  insert into public.profile_handles (handle, profile_id)
  values (new.handle, new.id)
  on conflict (profile_id) do update set handle = excluded.handle;
  if tg_op = 'update' and old.handle is distinct from new.handle then
    delete from public.profile_handles where handle = old.handle;
  end if;
  return new;
end;
$$;

create trigger profiles_sync_handle
after insert or update of handle on public.profiles
for each row execute function public.sync_profile_handle();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  generated_handle text;
begin
  generated_handle := 'u-' || substr(replace(new.id::text, '-', ''), 1, 12);
  insert into public.profiles (id, handle, full_name)
  values (
    new.id,
    generated_handle,
    coalesce(new.raw_user_meta_data->>'full_name', 'New professional')
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Membership, graph, content
-- ---------------------------------------------------------------------------
create table public.organisation_members (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role_title text,
  department text,
  member_kind text not null default 'employee'
    check (member_kind in ('leadership','employee','contract_professional','associated_skilled_worker')),
  visibility text not null default 'public' check (visibility in ('public','private')),
  created_at timestamptz not null default now(),
  unique (organisation_id, profile_id)
);

create table public.connections (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);

create trigger connections_updated_at
before update on public.connections
for each row execute function public.set_updated_at();

create table public.follows (
  id uuid primary key default gen_random_uuid(),
  follower_id uuid not null references public.profiles (id) on delete cascade,
  person_id uuid references public.profiles (id) on delete cascade,
  organisation_id uuid references public.organisations (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (
    (person_id is not null and organisation_id is null)
    or (person_id is null and organisation_id is not null)
  )
);

create unique index follows_person_unique
  on public.follows (follower_id, person_id) where person_id is not null;
create unique index follows_org_unique
  on public.follows (follower_id, organisation_id) where organisation_id is not null;

create table public.skills (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  category text
);

create table public.profile_skills (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  skill_id uuid not null references public.skills (id) on delete cascade,
  verification_level text not null default 'self_declared'
    check (verification_level in (
      'self_declared','community_endorsed','employer_verified','certification_verified','tatva_verified'
    )),
  rating integer check (rating is null or (rating >= 1 and rating <= 5)),
  created_at timestamptz not null default now(),
  unique (profile_id, skill_id)
);

create table public.skill_verifications (
  id uuid primary key default gen_random_uuid(),
  profile_skill_id uuid not null references public.profile_skills (id) on delete cascade,
  kind text not null,
  verifier_profile_id uuid references public.profiles (id) on delete set null,
  verifier_organisation_id uuid references public.organisations (id) on delete set null,
  explanation text,
  created_at timestamptz not null default now()
);

create table public.endorsements (
  id uuid primary key default gen_random_uuid(),
  profile_skill_id uuid not null references public.profile_skills (id) on delete cascade,
  endorser_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (profile_skill_id, endorser_id)
);

create table public.profile_certifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  issuer text,
  issue_date date,
  expiry_date date,
  credential_id_public text,
  verification_state text not null default 'self_declared'
    check (verification_state in ('verified','pending','expired','not_submitted','self_declared')),
  public_visible boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.professional_experiences (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  title text not null,
  organisation_id uuid references public.organisations (id) on delete set null,
  organisation_name_text text,
  location_label text,
  start_date date,
  end_date date,
  source text not null default 'self_declared'
    check (source in ('self_declared','organisation_verified')),
  responsibilities text[] not null default '{}',
  created_at timestamptz not null default now()
);

create table public.network_projects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  summary text,
  project_type text,
  status text not null default 'in_progress'
    check (status in ('completed','in_progress','handover')),
  city text,
  state text,
  country text not null default 'India',
  locality text,
  client_organisation_id uuid references public.organisations (id) on delete set null,
  main_contractor_id uuid references public.organisations (id) on delete set null,
  vertex_site_id uuid,
  verified boolean not null default false,
  start_date date,
  end_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger network_projects_updated_at
before update on public.network_projects
for each row execute function public.set_updated_at();

create table public.project_contributors (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.network_projects (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  organisation_id uuid references public.organisations (id) on delete set null,
  role_title text,
  contribution text,
  opted_in boolean not null default false,
  unique (project_id, profile_id)
);

create table public.project_organisations (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.network_projects (id) on delete cascade,
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  role text not null check (role in ('client','main_contractor','subcontractor','vendor','consultant')),
  scope text,
  unique (project_id, organisation_id)
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  post_type text not null default 'update',
  author_profile_id uuid references public.profiles (id) on delete cascade,
  author_organisation_id uuid references public.organisations (id) on delete cascade,
  body text not null,
  linked_project_id uuid references public.network_projects (id) on delete set null,
  linked_job_id uuid,
  linked_gig_id uuid,
  created_at timestamptz not null default now(),
  check (
    (author_profile_id is not null and author_organisation_id is null)
    or (author_profile_id is null and author_organisation_id is not null)
  )
);

create table public.post_media (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  storage_path text not null,
  caption text
);

create table public.post_reactions (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null default 'like',
  created_at timestamptz not null default now(),
  unique (post_id, profile_id, kind)
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_profile_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create table public.job_posts (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  recruiter_profile_id uuid references public.profiles (id) on delete set null,
  title text not null,
  city text,
  state text,
  country text not null default 'India',
  locality text,
  employment_type text not null default 'permanent'
    check (employment_type in ('permanent','contract','part_time','temporary','internship')),
  experience_label text,
  salary_label text,
  skills text[] not null default '{}',
  description text,
  responsibilities text[] not null default '{}',
  requirements text[] not null default '{}',
  easy_apply boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.posts
  add constraint posts_linked_job_fk
  foreign key (linked_job_id) references public.job_posts (id) on delete set null;

create table public.job_applications (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.job_posts (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'submitted',
  created_at timestamptz not null default now(),
  unique (job_id, profile_id)
);

create table public.gig_posts (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  title text not null,
  site_name text,
  project_id uuid references public.network_projects (id) on delete set null,
  trade text,
  shift_label text,
  pay_label text,
  distance_km numeric,
  start_label text,
  seats integer,
  duration text check (duration in ('4_hours','1_shift','1_day','3_days','1_week','project')),
  description text,
  created_at timestamptz not null default now()
);

alter table public.posts
  add constraint posts_linked_gig_fk
  foreign key (linked_gig_id) references public.gig_posts (id) on delete set null;

create table public.gig_applications (
  id uuid primary key default gen_random_uuid(),
  gig_id uuid not null references public.gig_posts (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'submitted',
  created_at timestamptz not null default now(),
  unique (gig_id, profile_id)
);

create table public.organisation_services (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  name text not null,
  description text,
  locations text[] not null default '{}',
  pricing_model text
);

create table public.organisation_credentials (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  name text not null,
  category text not null,
  verification_state text not null default 'not_submitted'
    check (verification_state in ('verified','pending','expired','not_submitted')),
  public_visible boolean not null default true,
  expiry_label text
);

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  project_id uuid references public.network_projects (id) on delete set null,
  reviewer_profile_id uuid references public.profiles (id) on delete set null,
  reviewer_name text,
  reviewer_role text,
  relationship text not null check (relationship in ('verified_client','verified_employer')),
  rating numeric not null check (rating >= 0 and rating <= 5),
  body text,
  created_at timestamptz not null default now()
);

create table public.recommendations (
  id uuid primary key default gen_random_uuid(),
  from_profile_id uuid not null references public.profiles (id) on delete cascade,
  to_profile_id uuid not null references public.profiles (id) on delete cascade,
  relationship text,
  body text not null,
  created_at timestamptz not null default now()
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'person'
    check (kind in ('person','recruiter','organisation','enquiry','gig','job','quote')),
  title text,
  created_at timestamptz not null default now()
);

create table public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  organisation_id uuid references public.organisations (id) on delete cascade,
  primary key (conversation_id, profile_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  href text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.saved_items (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  entity_kind text not null,
  entity_id uuid not null,
  created_at timestamptz not null default now(),
  unique (profile_id, entity_kind, entity_id)
);

create table public.profile_views (
  id uuid primary key default gen_random_uuid(),
  viewed_profile_id uuid not null references public.profiles (id) on delete cascade,
  viewer_profile_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.profile_documents (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  label text not null,
  storage_path text not null,
  created_at timestamptz not null default now()
);

create table public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles (id) on delete cascade,
  organisation_id uuid references public.organisations (id) on delete cascade,
  kind text not null,
  status text not null default 'pending',
  created_at timestamptz not null default now()
);

-- Public-safe profile projection (no rates)
create or replace view public.public_profiles
with (security_invoker = true)
as
select
  id, handle, full_name, headline, about, avatar_path, cover_path,
  occupation_mode, classification, worker_passport_id, current_organisation_id,
  city, state, country, locality, languages, preferred_work_locations,
  work_preference, availability_status, willing_to_relocate, willing_to_travel,
  arrangement, preferred_roles, preferred_cities, preferred_radius_km,
  shift_preference, notice_period, email_visible_to, website,
  identity_verified, employment_verified, trade_verified, created_at, updated_at
from public.profiles;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.profile_handles enable row level security;
alter table public.organisations enable row level security;
alter table public.organisation_members enable row level security;
alter table public.connections enable row level security;
alter table public.follows enable row level security;
alter table public.skills enable row level security;
alter table public.profile_skills enable row level security;
alter table public.skill_verifications enable row level security;
alter table public.endorsements enable row level security;
alter table public.profile_certifications enable row level security;
alter table public.professional_experiences enable row level security;
alter table public.network_projects enable row level security;
alter table public.project_contributors enable row level security;
alter table public.project_organisations enable row level security;
alter table public.posts enable row level security;
alter table public.post_media enable row level security;
alter table public.post_reactions enable row level security;
alter table public.comments enable row level security;
alter table public.job_posts enable row level security;
alter table public.job_applications enable row level security;
alter table public.gig_posts enable row level security;
alter table public.gig_applications enable row level security;
alter table public.organisation_services enable row level security;
alter table public.organisation_credentials enable row level security;
alter table public.reviews enable row level security;
alter table public.recommendations enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.saved_items enable row level security;
alter table public.profile_views enable row level security;
alter table public.profile_documents enable row level security;
alter table public.verification_requests enable row level security;

-- Profiles: public can read non-sensitive columns via grants on the view + table select
-- Restrict table SELECT for anon to exclude rate columns using column grants.

grant usage on schema public to anon, authenticated;

grant select (
  id, handle, full_name, headline, about, avatar_path, cover_path,
  occupation_mode, classification, worker_passport_id, current_organisation_id,
  city, state, country, locality, languages, preferred_work_locations,
  work_preference, availability_status, willing_to_relocate, willing_to_travel,
  arrangement, preferred_roles, preferred_cities, preferred_radius_km,
  shift_preference, notice_period, email_visible_to, website,
  identity_verified, employment_verified, trade_verified, created_at, updated_at
) on public.profiles to anon, authenticated;

grant select (id, daily_rate_inr, monthly_salary_inr) on public.profiles to authenticated;

grant update (
  handle, full_name, headline, about, avatar_path, cover_path,
  occupation_mode, classification, current_organisation_id,
  city, state, country, locality, languages, preferred_work_locations,
  work_preference, availability_status, willing_to_relocate, willing_to_travel,
  arrangement, preferred_roles, preferred_cities, preferred_radius_km,
  shift_preference, notice_period, daily_rate_inr, monthly_salary_inr,
  email_visible_to, website
) on public.profiles to authenticated;

create policy "profiles_select_public_safe"
  on public.profiles for select
  using (true);

create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "profile_handles_read"
  on public.profile_handles for select using (true);

create policy "orgs_read"
  on public.organisations for select using (true);

create policy "orgs_insert_auth"
  on public.organisations for insert
  with check (auth.uid() = created_by);

create policy "orgs_update_creator"
  on public.organisations for update
  using (auth.uid() = created_by);

create policy "org_members_read_public"
  on public.organisation_members for select
  using (visibility = 'public' or profile_id = auth.uid());

create policy "connections_read_involved"
  on public.connections for select
  using (requester_id = auth.uid() or addressee_id = auth.uid());

create policy "connections_insert_self"
  on public.connections for insert
  with check (requester_id = auth.uid());

create policy "connections_update_involved"
  on public.connections for update
  using (requester_id = auth.uid() or addressee_id = auth.uid());

create policy "follows_read"
  on public.follows for select using (true);

create policy "follows_insert_self"
  on public.follows for insert with check (follower_id = auth.uid());

create policy "follows_delete_self"
  on public.follows for delete using (follower_id = auth.uid());

create policy "skills_read" on public.skills for select using (true);
create policy "profile_skills_read" on public.profile_skills for select using (true);
create policy "profile_skills_write_own"
  on public.profile_skills for all using (profile_id = auth.uid()) with check (profile_id = auth.uid());

create policy "skill_verifications_read" on public.skill_verifications for select using (true);
create policy "endorsements_read" on public.endorsements for select using (true);
create policy "endorsements_insert_self"
  on public.endorsements for insert with check (endorser_id = auth.uid());

create policy "certs_read_public"
  on public.profile_certifications for select
  using (public_visible = true or profile_id = auth.uid());

create policy "certs_write_own"
  on public.profile_certifications for all using (profile_id = auth.uid()) with check (profile_id = auth.uid());

create policy "experience_read" on public.professional_experiences for select using (true);
create policy "experience_write_own"
  on public.professional_experiences for all using (profile_id = auth.uid()) with check (profile_id = auth.uid());

create policy "projects_read" on public.network_projects for select using (true);
create policy "contributors_read_opted"
  on public.project_contributors for select
  using (opted_in = true or profile_id = auth.uid());
create policy "project_orgs_read" on public.project_organisations for select using (true);

create policy "posts_read" on public.posts for select using (true);
create policy "posts_insert_self"
  on public.posts for insert with check (author_profile_id = auth.uid());
create policy "post_media_read" on public.post_media for select using (true);
create policy "reactions_read" on public.post_reactions for select using (true);
create policy "reactions_write_self"
  on public.post_reactions for all using (profile_id = auth.uid()) with check (profile_id = auth.uid());
create policy "comments_read" on public.comments for select using (true);
create policy "comments_insert_self"
  on public.comments for insert with check (author_profile_id = auth.uid());

create policy "jobs_read" on public.job_posts for select using (true);
create policy "gigs_read" on public.gig_posts for select using (true);
create policy "job_apps_own"
  on public.job_applications for all using (profile_id = auth.uid()) with check (profile_id = auth.uid());
create policy "gig_apps_own"
  on public.gig_applications for all using (profile_id = auth.uid()) with check (profile_id = auth.uid());

create policy "services_read" on public.organisation_services for select using (true);
create policy "org_creds_read_public"
  on public.organisation_credentials for select
  using (public_visible = true);
create policy "reviews_read" on public.reviews for select using (true);
create policy "recommendations_read" on public.recommendations for select using (true);

create policy "conversations_member_read"
  on public.conversations for select
  using (
    exists (
      select 1 from public.conversation_members m
      where m.conversation_id = id and m.profile_id = auth.uid()
    )
  );

create policy "conversation_members_self"
  on public.conversation_members for select
  using (profile_id = auth.uid() or exists (
    select 1 from public.conversation_members m
    where m.conversation_id = conversation_members.conversation_id and m.profile_id = auth.uid()
  ));

create policy "messages_member_read"
  on public.messages for select
  using (
    exists (
      select 1 from public.conversation_members m
      where m.conversation_id = messages.conversation_id and m.profile_id = auth.uid()
    )
  );

create policy "messages_member_insert"
  on public.messages for insert
  with check (
    sender_id = auth.uid()
    and exists (
      select 1 from public.conversation_members m
      where m.conversation_id = conversation_id and m.profile_id = auth.uid()
    )
  );

create policy "notifications_own"
  on public.notifications for all
  using (profile_id = auth.uid()) with check (profile_id = auth.uid());

create policy "saved_own"
  on public.saved_items for all
  using (profile_id = auth.uid()) with check (profile_id = auth.uid());

create policy "profile_views_insert"
  on public.profile_views for insert
  with check (viewer_profile_id is null or viewer_profile_id = auth.uid());

create policy "profile_views_own"
  on public.profile_views for select
  using (viewed_profile_id = auth.uid());

create policy "documents_own"
  on public.profile_documents for all
  using (profile_id = auth.uid()) with check (profile_id = auth.uid());

create policy "verification_requests_own"
  on public.verification_requests for select
  using (profile_id = auth.uid());

grant select on public.public_profiles to anon, authenticated;
grant select on public.organisations, public.skills, public.profile_skills,
  public.profile_certifications, public.professional_experiences,
  public.network_projects, public.project_contributors, public.project_organisations,
  public.posts, public.post_media, public.post_reactions, public.comments,
  public.job_posts, public.gig_posts, public.organisation_services,
  public.organisation_credentials, public.reviews, public.recommendations,
  public.follows, public.skill_verifications, public.endorsements
  to anon, authenticated;

grant select, insert, update, delete on public.connections, public.follows,
  public.posts, public.post_reactions, public.comments, public.job_applications,
  public.gig_applications, public.saved_items, public.notifications,
  public.messages, public.conversation_members, public.conversations,
  public.profile_skills, public.profile_certifications, public.professional_experiences,
  public.profile_documents, public.endorsements
  to authenticated;

-- ======== 20260903100000_profile_write_grants.sql ========
-- Allow authenticated professionals to add skills and opted-in public projects.
-- Catalog rows are names only. Project files and Vertex sites are not created here.

create policy "skills_insert_auth"
  on public.skills for insert
  with check (auth.uid() is not null);

grant insert on public.skills to authenticated;

create policy "projects_insert_auth"
  on public.network_projects for insert
  with check (auth.uid() is not null);

create policy "contributors_write_own"
  on public.project_contributors for insert
  with check (profile_id = auth.uid());

create policy "contributors_update_own"
  on public.project_contributors for update
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

grant insert, update on public.network_projects, public.project_contributors to authenticated;

-- ======== 20260903120000_credential_wallet.sql ========
-- Phase 2: credential wallet categories and revoked state.
-- Does not store credential files or document numbers.

alter table public.profile_certifications
  add column if not exists category text not null default 'certification';

alter table public.profile_certifications
  drop constraint if exists profile_certifications_category_check;

alter table public.profile_certifications
  add constraint profile_certifications_category_check
  check (category in (
    'certification',
    'licence',
    'training',
    'safety',
    'professional_qualification'
  ));

alter table public.profile_certifications
  drop constraint if exists profile_certifications_verification_state_check;

alter table public.profile_certifications
  add constraint profile_certifications_verification_state_check
  check (verification_state in (
    'verified',
    'pending',
    'expired',
    'revoked',
    'not_submitted',
    'self_declared'
  ));

-- ======== 20260903140000_identity_write_paths.sql ========
-- Remaining Identity write paths. Vertex operational tables are still not created.

create or replace function public.is_org_creator(org_id uuid)
returns boolean
language sql
stable
as $$
  select exists (
    select 1 from public.organisations o
    where o.id = org_id and o.created_by = auth.uid()
  );
$$;

grant execute on function public.is_org_creator(uuid) to authenticated;

create policy "conversations_insert_auth"
  on public.conversations for insert
  with check (auth.uid() is not null);

create policy "conversation_members_insert_self"
  on public.conversation_members for insert
  with check (profile_id = auth.uid());

create policy "conversation_members_insert_peer"
  on public.conversation_members for insert
  with check (
    exists (
      select 1 from public.conversation_members m
      where m.conversation_id = conversation_id and m.profile_id = auth.uid()
    )
  );

create policy "org_members_insert_creator"
  on public.organisation_members for insert
  with check (public.is_org_creator(organisation_id));

create policy "services_write_creator"
  on public.organisation_services for all
  using (public.is_org_creator(organisation_id))
  with check (public.is_org_creator(organisation_id));

create policy "org_creds_write_creator"
  on public.organisation_credentials for all
  using (public.is_org_creator(organisation_id))
  with check (public.is_org_creator(organisation_id));

create policy "jobs_write_creator"
  on public.job_posts for insert
  with check (
    public.is_org_creator(organisation_id)
    and (recruiter_profile_id is null or recruiter_profile_id = auth.uid())
  );

create policy "gigs_write_creator"
  on public.gig_posts for insert
  with check (public.is_org_creator(organisation_id));

create policy "job_apps_recruiter_read"
  on public.job_applications for select
  using (
    exists (
      select 1 from public.job_posts j
      where j.id = job_id and public.is_org_creator(j.organisation_id)
    )
  );

create policy "job_apps_recruiter_update"
  on public.job_applications for update
  using (
    exists (
      select 1 from public.job_posts j
      where j.id = job_id and public.is_org_creator(j.organisation_id)
    )
  );

drop policy if exists "job_apps_own" on public.job_applications;
create policy "job_apps_insert_self"
  on public.job_applications for insert
  with check (profile_id = auth.uid());
create policy "job_apps_select_self"
  on public.job_applications for select
  using (profile_id = auth.uid());

create policy "gig_apps_recruiter_read"
  on public.gig_applications for select
  using (
    exists (
      select 1 from public.gig_posts g
      where g.id = gig_id and public.is_org_creator(g.organisation_id)
    )
  );

create policy "gig_apps_recruiter_update"
  on public.gig_applications for update
  using (
    exists (
      select 1 from public.gig_posts g
      where g.id = gig_id and public.is_org_creator(g.organisation_id)
    )
  );

drop policy if exists "gig_apps_own" on public.gig_applications;
create policy "gig_apps_insert_self"
  on public.gig_applications for insert
  with check (profile_id = auth.uid());
create policy "gig_apps_select_self"
  on public.gig_applications for select
  using (profile_id = auth.uid());

create policy "recommendations_insert_self"
  on public.recommendations for insert
  with check (from_profile_id = auth.uid() and from_profile_id <> to_profile_id);

grant select on public.organisation_members to anon, authenticated;
grant insert, update on public.organisations to authenticated;
grant insert, update, delete on public.organisation_members to authenticated;
grant insert, update, delete on public.organisation_services to authenticated;
grant insert, update, delete on public.organisation_credentials to authenticated;
grant insert on public.job_posts, public.gig_posts to authenticated;
grant insert on public.recommendations to authenticated;
grant select, insert on public.profile_views to authenticated;
grant select, update on public.job_applications, public.gig_applications to authenticated;

-- ======== 20260904120000_seed_toggle.sql ========
-- Demo-data switch. Hide without deleting:
--   update public.platform_settings set seed_data_enabled = false;
-- Show again:
--   update public.platform_settings set seed_data_enabled = true;
-- Delete demo rows:
--   select public.unseed_platform();

create table if not exists public.platform_settings (
  id integer primary key default 1 check (id = 1),
  seed_data_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.platform_settings (id, seed_data_enabled)
values (1, true)
on conflict (id) do nothing;

create table if not exists public.seed_manifest (
  entity_kind text not null,
  entity_id uuid not null,
  primary key (entity_kind, entity_id)
);

create or replace function public.mark_seed(kind text, row_id uuid)
returns void
language sql
as $$
  insert into public.seed_manifest (entity_kind, entity_id)
  values (kind, row_id)
  on conflict do nothing;
$$;

create or replace function public.seed_visible(kind text, row_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    coalesce((select s.seed_data_enabled from public.platform_settings s where s.id = 1), false)
    or not exists (
      select 1
      from public.seed_manifest m
      where m.entity_kind = kind
        and m.entity_id = row_id
    );
$$;

revoke all on function public.seed_visible(text, uuid) from public;
grant execute on function public.seed_visible(text, uuid) to anon, authenticated;
grant execute on function public.mark_seed(text, uuid) to postgres;
grant select on public.platform_settings to anon, authenticated;

alter table public.platform_settings enable row level security;
alter table public.seed_manifest enable row level security;

drop policy if exists "platform_settings_read" on public.platform_settings;
create policy "platform_settings_read"
  on public.platform_settings for select
  using (true);

create or replace function public.unseed_platform()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uid uuid;
begin
  delete from public.network_projects
  where id in (select entity_id from public.seed_manifest where entity_kind = 'project');
  delete from public.organisations
  where id in (select entity_id from public.seed_manifest where entity_kind = 'organisation');
  delete from public.posts
  where id in (select entity_id from public.seed_manifest where entity_kind = 'post');
  delete from public.skills
  where id in (select entity_id from public.seed_manifest where entity_kind = 'skill');
  for uid in select entity_id from public.seed_manifest where entity_kind = 'profile'
  loop
    delete from auth.identities where user_id = uid;
    delete from auth.users where id = uid;
  end loop;
  delete from public.seed_manifest;
  update public.platform_settings set seed_data_enabled = false, updated_at = now() where id = 1;
end;
$$;

revoke all on function public.unseed_platform() from public;

-- Hide demo rows from every public read when seed_data_enabled is false.
drop policy if exists "profiles_select_public_safe" on public.profiles;
create policy "profiles_select_public_safe"
  on public.profiles for select
  using (public.seed_visible('profile', id));

drop policy if exists "profile_handles_read" on public.profile_handles;
create policy "profile_handles_read"
  on public.profile_handles for select
  using (public.seed_visible('profile', profile_id));

drop policy if exists "orgs_read" on public.organisations;
create policy "orgs_read"
  on public.organisations for select
  using (public.seed_visible('organisation', id));

drop policy if exists "org_members_read_public" on public.organisation_members;
create policy "org_members_read_public"
  on public.organisation_members for select
  using (
    (visibility = 'public' or profile_id = auth.uid())
    and public.seed_visible('org_member', id)
  );

drop policy if exists "follows_read" on public.follows;
create policy "follows_read"
  on public.follows for select
  using (public.seed_visible('follow', id));

drop policy if exists "skills_read" on public.skills;
create policy "skills_read"
  on public.skills for select
  using (public.seed_visible('skill', id));

drop policy if exists "profile_skills_read" on public.profile_skills;
create policy "profile_skills_read"
  on public.profile_skills for select
  using (public.seed_visible('profile_skill', id));

drop policy if exists "skill_verifications_read" on public.skill_verifications;
create policy "skill_verifications_read"
  on public.skill_verifications for select
  using (public.seed_visible('skill_verification', id));

drop policy if exists "endorsements_read" on public.endorsements;
create policy "endorsements_read"
  on public.endorsements for select
  using (public.seed_visible('endorsement', id));

drop policy if exists "certs_read_public" on public.profile_certifications;
create policy "certs_read_public"
  on public.profile_certifications for select
  using (
    (public_visible = true or profile_id = auth.uid())
    and public.seed_visible('certification', id)
  );

drop policy if exists "experience_read" on public.professional_experiences;
create policy "experience_read"
  on public.professional_experiences for select
  using (public.seed_visible('experience', id));

drop policy if exists "projects_read" on public.network_projects;
create policy "projects_read"
  on public.network_projects for select
  using (public.seed_visible('project', id));

drop policy if exists "contributors_read_opted" on public.project_contributors;
create policy "contributors_read_opted"
  on public.project_contributors for select
  using (
    (opted_in = true or profile_id = auth.uid())
    and public.seed_visible('contributor', id)
  );

drop policy if exists "project_orgs_read" on public.project_organisations;
create policy "project_orgs_read"
  on public.project_organisations for select
  using (public.seed_visible('project_org', id));

drop policy if exists "posts_read" on public.posts;
create policy "posts_read"
  on public.posts for select
  using (public.seed_visible('post', id));

drop policy if exists "post_media_read" on public.post_media;
create policy "post_media_read"
  on public.post_media for select
  using (public.seed_visible('post_media', id));

drop policy if exists "reactions_read" on public.post_reactions;
create policy "reactions_read"
  on public.post_reactions for select
  using (public.seed_visible('reaction', id));

drop policy if exists "comments_read" on public.comments;
create policy "comments_read"
  on public.comments for select
  using (public.seed_visible('comment', id));

drop policy if exists "jobs_read" on public.job_posts;
create policy "jobs_read"
  on public.job_posts for select
  using (public.seed_visible('job', id));

drop policy if exists "gigs_read" on public.gig_posts;
create policy "gigs_read"
  on public.gig_posts for select
  using (public.seed_visible('gig', id));

drop policy if exists "services_read" on public.organisation_services;
create policy "services_read"
  on public.organisation_services for select
  using (public.seed_visible('service', id));

drop policy if exists "org_creds_read_public" on public.organisation_credentials;
create policy "org_creds_read_public"
  on public.organisation_credentials for select
  using (public_visible = true and public.seed_visible('org_credential', id));

drop policy if exists "reviews_read" on public.reviews;
create policy "reviews_read"
  on public.reviews for select
  using (public.seed_visible('review', id));

drop policy if exists "recommendations_read" on public.recommendations;
create policy "recommendations_read"
  on public.recommendations for select
  using (public.seed_visible('recommendation', id));

-- Allow handle changes; profile_handles rows otherwise block updates to profiles.handle.
alter table public.profile_handles
  drop constraint if exists profile_handles_handle_fkey;
alter table public.profile_handles
  add constraint profile_handles_handle_fkey
  foreign key (handle) references public.profiles (handle)
  on update cascade
  on delete cascade;

-- ======== 20260904130000_demo_seed_data.sql ========
-- Demonstration network. Re-runnable.
-- Hide:  update public.platform_settings set seed_data_enabled = false;
-- Show:  update public.platform_settings set seed_data_enabled = true;
-- Delete: select public.unseed_platform();

drop function if exists public.seed_auth_user(uuid, text, text);
drop function if exists public.seed_auth_user(uuid, text, text, text);

create or replace function public.seed_auth_user(uid uuid, email text, full_name text, profile_handle text)
returns void
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  ) values (
    '00000000-0000-0000-0000-000000000000',
    uid,
    'authenticated',
    'authenticated',
    email,
    extensions.crypt('SeedLogin-demo-only', extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', full_name, 'auth_provider', 'seed'),
    now() - interval '40 days',
    now(),
    '', '', '', ''
  ) on conflict (id) do nothing;

  -- Signup trigger uses the first 12 hex chars of the uuid as the handle.
  -- These seed ids share that prefix, so rename before the next insert.
  delete from public.profile_handles where profile_id = uid;
  update public.profiles
  set handle = profile_handle, full_name = seed_auth_user.full_name
  where id = uid;

  if not exists (select 1 from auth.identities where user_id = uid and provider = 'email') then
    insert into auth.identities (
      id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at
    ) values (
      uid,
      uid,
      jsonb_build_object('sub', uid::text, 'email', email),
      'email',
      uid::text,
      now(), now(), now()
    );
  end if;
end;
$$;

create or replace function public.seed_demo_data()
returns void
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  p1 uuid := 'a0000000-0000-4000-8000-000000000001';
  p2 uuid := 'a0000000-0000-4000-8000-000000000002';
  p3 uuid := 'a0000000-0000-4000-8000-000000000003';
  p4 uuid := 'a0000000-0000-4000-8000-000000000004';
  p5 uuid := 'a0000000-0000-4000-8000-000000000005';
  p6 uuid := 'a0000000-0000-4000-8000-000000000006';
  p7 uuid := 'a0000000-0000-4000-8000-000000000007';
  p8 uuid := 'a0000000-0000-4000-8000-000000000008';
  p9 uuid := 'a0000000-0000-4000-8000-000000000009';
  p10 uuid := 'a0000000-0000-4000-8000-000000000010';
  o1 uuid := 'b0000000-0000-4000-8000-000000000001';
  o2 uuid := 'b0000000-0000-4000-8000-000000000002';
  o3 uuid := 'b0000000-0000-4000-8000-000000000003';
  o4 uuid := 'b0000000-0000-4000-8000-000000000004';
  o5 uuid := 'b0000000-0000-4000-8000-000000000005';
  o6 uuid := 'b0000000-0000-4000-8000-000000000006';
  pr1 uuid := 'c0000000-0000-4000-8000-000000000001';
  pr2 uuid := 'c0000000-0000-4000-8000-000000000002';
  pr3 uuid := 'c0000000-0000-4000-8000-000000000003';
  pr4 uuid := 'c0000000-0000-4000-8000-000000000004';
  s1 uuid := 'd0000000-0000-4000-8000-000000000001';
  s2 uuid := 'd0000000-0000-4000-8000-000000000002';
  s3 uuid := 'd0000000-0000-4000-8000-000000000003';
  s4 uuid := 'd0000000-0000-4000-8000-000000000004';
  s5 uuid := 'd0000000-0000-4000-8000-000000000005';
  s6 uuid := 'd0000000-0000-4000-8000-000000000006';
  s7 uuid := 'd0000000-0000-4000-8000-000000000007';
  s8 uuid := 'd0000000-0000-4000-8000-000000000008';
  s9 uuid := 'd0000000-0000-4000-8000-000000000009';
  s10 uuid := 'd0000000-0000-4000-8000-000000000010';
  s11 uuid := 'd0000000-0000-4000-8000-000000000011';
  s12 uuid := 'd0000000-0000-4000-8000-000000000012';
  post1 uuid := 'e0000000-0000-4000-8000-000000000001';
  post2 uuid := 'e0000000-0000-4000-8000-000000000002';
  post3 uuid := 'e0000000-0000-4000-8000-000000000003';
  post4 uuid := 'e0000000-0000-4000-8000-000000000004';
  post5 uuid := 'e0000000-0000-4000-8000-000000000005';
  post6 uuid := 'e0000000-0000-4000-8000-000000000006';
  post7 uuid := 'e0000000-0000-4000-8000-000000000007';
  post8 uuid := 'e0000000-0000-4000-8000-000000000008';
  job1 uuid := 'f0000000-0000-4000-8000-000000000001';
  job2 uuid := 'f0000000-0000-4000-8000-000000000002';
  job3 uuid := 'f0000000-0000-4000-8000-000000000003';
  job4 uuid := 'f0000000-0000-4000-8000-000000000004';
  job5 uuid := 'f0000000-0000-4000-8000-000000000005';
  gig1 uuid := 'aa000000-0000-4000-8000-000000000001';
  gig2 uuid := 'aa000000-0000-4000-8000-000000000002';
  gig3 uuid := 'aa000000-0000-4000-8000-000000000003';
  gig4 uuid := 'aa000000-0000-4000-8000-000000000004';
  conv1 uuid := 'bb000000-0000-4000-8000-000000000001';
begin
  perform public.unseed_platform();
  update public.platform_settings set seed_data_enabled = true, updated_at = now() where id = 1;

  perform public.seed_auth_user(p1, 'seed-ananya@tatva.example', 'Ananya Iyer', 'seed-ananya');
  perform public.seed_auth_user(p2, 'seed-rohan@tatva.example', 'Rohan Mehta', 'seed-rohan');
  perform public.seed_auth_user(p3, 'seed-fatima@tatva.example', 'Fatima Sheikh', 'seed-fatima');
  perform public.seed_auth_user(p4, 'seed-vikram@tatva.example', 'Vikram Rao', 'seed-vikram');
  perform public.seed_auth_user(p5, 'seed-meera@tatva.example', 'Meera Nair', 'seed-meera');
  perform public.seed_auth_user(p6, 'seed-arjun@tatva.example', 'Arjun Patel', 'seed-arjun');
  perform public.seed_auth_user(p7, 'seed-sana@tatva.example', 'Sana Qureshi', 'seed-sana');
  perform public.seed_auth_user(p8, 'seed-kabir@tatva.example', 'Kabir Singh', 'seed-kabir');
  perform public.seed_auth_user(p9, 'seed-lakshmi@tatva.example', 'Lakshmi Reddy', 'seed-lakshmi');
  perform public.seed_auth_user(p10, 'seed-priya@tatva.example', 'Priya Sharma', 'seed-priya');

  perform public.mark_seed('profile', p1);
  perform public.mark_seed('profile', p2);
  perform public.mark_seed('profile', p3);
  perform public.mark_seed('profile', p4);
  perform public.mark_seed('profile', p5);
  perform public.mark_seed('profile', p6);
  perform public.mark_seed('profile', p7);
  perform public.mark_seed('profile', p8);
  perform public.mark_seed('profile', p9);
  perform public.mark_seed('profile', p10);

  insert into public.organisations (id, slug, name, tagline, about, organisation_type, industry, city, state, locality, founded_year, team_size_label, website, created_by)
  values
    (o1, 'meridian-axis', 'Meridian Axis Infra', 'Campus and transit development', 'Developer for mixed-use campuses and metro-adjacent work. Demonstration organisation.', 'developer', 'Infrastructure', 'Bengaluru', 'Karnataka', 'Whitefield', 2009, '200-500', 'https://example.invalid/meridian-axis', p1),
    (o2, 'coastal-grid', 'Coastal Grid Erectors', 'Structural steel and facade', 'Subcontractor for erection, decking and facade access. Demonstration organisation.', 'subcontractor', 'Construction', 'Mumbai', 'Maharashtra', 'Navi Mumbai', 2014, '50-200', 'https://example.invalid/coastal-grid', p2),
    (o3, 'lumen-atelier', 'Lumen Atelier', 'Architecture and workplace', 'Design studio for interiors and workplace programmes. Demonstration organisation.', 'consultancy', 'Design', 'Pune', 'Maharashtra', 'Kalyani Nagar', 2016, '20-50', 'https://example.invalid/lumen-atelier', p4),
    (o4, 'narmada-crew', 'Narmada Crew Staffing', 'Skilled crews for industrial sites', 'Staffing partner for welding, electrical and HSE crews. Demonstration organisation.', 'staffing_agency', 'Staffing', 'Ahmedabad', 'Gujarat', 'Naroda', 2011, '50-200', 'https://example.invalid/narmada-crew', p6),
    (o5, 'dakshin-ops', 'Dakshin Operations', 'Facilities and shift services', 'Operations partner for campuses and plants. Demonstration organisation.', 'service_provider', 'Facilities', 'Chennai', 'Tamil Nadu', 'Guindy', 2013, '200-500', 'https://example.invalid/dakshin-ops', p5),
    (o6, 'sahyadri-components', 'Sahyadri Components', 'Prefabricated building systems', 'Manufacturer of modular components for site assembly. Demonstration organisation.', 'manufacturer', 'Manufacturing', 'Pune', 'Maharashtra', 'Chakan', 2007, '200-500', 'https://example.invalid/sahyadri-components', p8)
  on conflict (id) do nothing;
  perform public.mark_seed('organisation', o1);
  perform public.mark_seed('organisation', o2);
  perform public.mark_seed('organisation', o3);
  perform public.mark_seed('organisation', o4);
  perform public.mark_seed('organisation', o5);
  perform public.mark_seed('organisation', o6);

  update public.profiles set
    handle = 'seed-ananya', full_name = 'Ananya Iyer',
    headline = 'Product designer for workplace and identity tools',
    about = 'Designs hiring and identity flows for professional networks. Demonstration profile — not a real person.',
    occupation_mode = 'white_collar', current_organisation_id = o1, city = 'Bengaluru', state = 'Karnataka', locality = 'Indiranagar',
    languages = array['English','Kannada','Hindi'], preferred_work_locations = array['Bengaluru','Hyderabad'],
    availability_status = 'open_to_opportunities', willing_to_relocate = false, willing_to_travel = true,
    arrangement = 'hybrid', preferred_roles = array['Product designer','Design lead'],
    identity_verified = true, employment_verified = true
  where id = p1;
  update public.profiles set
    handle = 'seed-rohan', full_name = 'Rohan Mehta',
    headline = 'Civil site engineer — transit and commercial frames',
    about = 'Runs site coordination for steel and RCC packages. Demonstration profile — not a real person.',
    occupation_mode = 'white_collar', classification = 'regular_employee', current_organisation_id = o2,
    city = 'Mumbai', state = 'Maharashtra', locality = 'Vashi',
    languages = array['English','Marathi','Hindi'], preferred_work_locations = array['Mumbai','Pune'],
    availability_status = 'engaged', willing_to_relocate = false, willing_to_travel = true,
    arrangement = 'on_site', preferred_roles = array['Site engineer'],
    identity_verified = true, employment_verified = true
  where id = p2;
  update public.profiles set
    handle = 'seed-fatima', full_name = 'Fatima Sheikh',
    headline = 'Electrical supervisor for industrial and campus work',
    about = 'Leads licensed electrical crews on occupied campuses. Demonstration profile — not a real person.',
    occupation_mode = 'blue_collar', classification = 'regular_employee', current_organisation_id = o5,
    city = 'Hyderabad', state = 'Telangana', locality = 'HITEC City',
    languages = array['English','Hindi','Telugu'], preferred_work_locations = array['Hyderabad','Bengaluru'],
    availability_status = 'open_to_gigs', willing_to_relocate = true, willing_to_travel = true,
    arrangement = 'on_site', preferred_roles = array['Electrical supervisor'],
    identity_verified = true, trade_verified = true, employment_verified = true
  where id = p3;
  update public.profiles set
    handle = 'seed-vikram', full_name = 'Vikram Rao',
    headline = 'Independent architect — interiors and adaptive reuse',
    about = 'Takes scoped architecture and workplace redesign. Demonstration profile — not a real person.',
    occupation_mode = 'freelancer', current_organisation_id = o3, city = 'Pune', state = 'Maharashtra', locality = 'Kothrud',
    languages = array['English','Marathi'], preferred_work_locations = array['Pune','Mumbai'],
    availability_status = 'open_to_jobs', willing_to_relocate = false, willing_to_travel = true,
    arrangement = 'hybrid', preferred_roles = array['Architect'],
    identity_verified = true
  where id = p4;
  update public.profiles set
    handle = 'seed-meera', full_name = 'Meera Nair',
    headline = 'Talent partner for operations and skilled trades',
    about = 'Recruits supervisors and campus operations roles. Demonstration profile — not a real person.',
    occupation_mode = 'white_collar', current_organisation_id = o5, city = 'Chennai', state = 'Tamil Nadu', locality = 'Adyar',
    languages = array['English','Tamil','Malayalam'], preferred_work_locations = array['Chennai'],
    availability_status = 'not_looking', arrangement = 'hybrid', preferred_roles = array['Talent partner'],
    identity_verified = true, employment_verified = true
  where id = p5;
  update public.profiles set
    handle = 'seed-arjun', full_name = 'Arjun Patel',
    headline = 'Structural welder — available for industrial shifts',
    about = 'Certified structural welder for plant and commercial frames. Demonstration profile — not a real person.',
    occupation_mode = 'blue_collar', classification = 'gig_spot_worker', current_organisation_id = o4,
    city = 'Ahmedabad', state = 'Gujarat', locality = 'Naroda',
    languages = array['Gujarati','Hindi','English'], preferred_work_locations = array['Ahmedabad','Surat','Vadodara'],
    availability_status = 'available_immediately', willing_to_relocate = true, willing_to_travel = true,
    arrangement = 'on_site', preferred_roles = array['Welder'], shift_preference = 'rotating',
    identity_verified = true, trade_verified = true
  where id = p6;
  update public.profiles set
    handle = 'seed-sana', full_name = 'Sana Qureshi',
    headline = 'Interior contractor for office fit-outs',
    about = 'Runs small contractor teams for interiors. Demonstration profile — not a real person.',
    occupation_mode = 'contractor', classification = 'vendor_subcontractor_gang', current_organisation_id = o3,
    city = 'Delhi', state = 'Delhi', locality = 'Okhla',
    languages = array['Hindi','English','Urdu'], preferred_work_locations = array['Delhi','Noida','Gurugram'],
    availability_status = 'open_to_opportunities', willing_to_relocate = false, willing_to_travel = true,
    arrangement = 'on_site', preferred_roles = array['Interior contractor'],
    identity_verified = true, employment_verified = true
  where id = p7;
  update public.profiles set
    handle = 'seed-kabir', full_name = 'Kabir Singh',
    headline = 'Project controls lead — schedule and cost',
    about = 'Owns look-ahead planning for multi-contractor sites. Demonstration profile — not a real person.',
    occupation_mode = 'white_collar', current_organisation_id = o1, city = 'Noida', state = 'Uttar Pradesh', locality = 'Sector 62',
    languages = array['English','Hindi','Punjabi'], preferred_work_locations = array['Noida','Delhi'],
    availability_status = 'engaged', arrangement = 'on_site', preferred_roles = array['Project controls'],
    identity_verified = true, employment_verified = true
  where id = p8;
  update public.profiles set
    handle = 'seed-lakshmi', full_name = 'Lakshmi Reddy',
    headline = 'HSE officer for plant and campus work',
    about = 'Safety officer for occupied sites. Demonstration profile — not a real person.',
    occupation_mode = 'blue_collar', classification = 'regular_employee', current_organisation_id = o4,
    city = 'Visakhapatnam', state = 'Andhra Pradesh', locality = 'Gajuwaka',
    languages = array['Telugu','English','Hindi'], preferred_work_locations = array['Visakhapatnam','Hyderabad'],
    availability_status = 'open_to_jobs', willing_to_relocate = true, arrangement = 'on_site',
    preferred_roles = array['HSE officer'], identity_verified = true, trade_verified = true
  where id = p9;
  update public.profiles set
    handle = 'seed-priya', full_name = 'Priya Sharma',
    headline = 'Workplace researcher and content lead',
    about = 'Documents how teams actually work on site and in offices. Demonstration profile — not a real person.',
    occupation_mode = 'freelancer', city = 'Jaipur', state = 'Rajasthan', locality = 'Malviya Nagar',
    languages = array['Hindi','English'], preferred_work_locations = array['Jaipur','Remote'],
    availability_status = 'open_to_opportunities', arrangement = 'remote', preferred_roles = array['Researcher'],
    identity_verified = true
  where id = p10;

  insert into public.organisation_members (organisation_id, profile_id, role_title, department, member_kind, visibility)
  values
    (o1, p1, 'Design lead', 'Product', 'leadership', 'public'),
    (o1, p8, 'Project controls', 'Delivery', 'employee', 'public'),
    (o2, p2, 'Site engineer', 'Projects', 'employee', 'public'),
    (o3, p4, 'Principal', 'Studio', 'leadership', 'public'),
    (o3, p7, 'Fit-out contractor', 'Delivery', 'contract_professional', 'public'),
    (o4, p6, 'Welder', 'Crew', 'associated_skilled_worker', 'public'),
    (o4, p9, 'HSE officer', 'Safety', 'employee', 'public'),
    (o5, p3, 'Electrical supervisor', 'Operations', 'employee', 'public'),
    (o5, p5, 'Talent partner', 'People', 'leadership', 'public')
  on conflict do nothing;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'org_member', id from public.organisation_members where organisation_id in (o1,o2,o3,o4,o5,o6);

  insert into public.skills (id, name, category) values
    (s1, 'Product design', 'design'),
    (s2, 'Site engineering', 'construction'),
    (s3, 'Electrical supervision', 'trades'),
    (s4, 'Architecture', 'design'),
    (s5, 'Talent acquisition', 'people'),
    (s6, 'Structural welding', 'trades'),
    (s7, 'Interior contracting', 'construction'),
    (s8, 'Project controls', 'delivery'),
    (s9, 'HSE', 'safety'),
    (s10, 'Workplace research', 'research'),
    (s11, 'Revit', 'software'),
    (s12, 'Bar bending schedule', 'construction')
  on conflict (id) do nothing;
  perform public.mark_seed('skill', s1); perform public.mark_seed('skill', s2); perform public.mark_seed('skill', s3);
  perform public.mark_seed('skill', s4); perform public.mark_seed('skill', s5); perform public.mark_seed('skill', s6);
  perform public.mark_seed('skill', s7); perform public.mark_seed('skill', s8); perform public.mark_seed('skill', s9);
  perform public.mark_seed('skill', s10); perform public.mark_seed('skill', s11); perform public.mark_seed('skill', s12);

  insert into public.profile_skills (profile_id, skill_id, verification_level, rating) values
    (p1, s1, 'employer_verified', 5),
    (p2, s2, 'employer_verified', 5),
    (p3, s3, 'tatva_verified', 5),
    (p4, s4, 'certification_verified', 5),
    (p4, s11, 'self_declared', 4),
    (p5, s5, 'employer_verified', 4),
    (p6, s6, 'tatva_verified', 5),
    (p7, s7, 'community_endorsed', 4),
    (p8, s8, 'employer_verified', 5),
    (p9, s9, 'certification_verified', 5),
    (p10, s10, 'self_declared', 4),
    (p2, s12, 'employer_verified', 4)
  on conflict do nothing;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'profile_skill', id from public.profile_skills where profile_id in (p1,p2,p3,p4,p5,p6,p7,p8,p9,p10);

  insert into public.endorsements (profile_skill_id, endorser_id)
  select ps.id, p8 from public.profile_skills ps where ps.profile_id = p1 and ps.skill_id = s1
  on conflict do nothing;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'endorsement', id from public.endorsements where endorser_id in (p1,p2,p3,p4,p5,p6,p7,p8,p9,p10);

  insert into public.profile_certifications (profile_id, name, issuer, issue_date, category, verification_state, public_visible)
  values
    (p3, 'Supervisory electrical competency', 'State licensing board (demo)', '2022-03-01', 'licence', 'verified', true),
    (p6, 'Structural welding qualification', 'Industrial training institute (demo)', '2021-11-12', 'safety', 'verified', true),
    (p9, 'NEBOSH General Certificate (demo label)', 'Training partner (demo)', '2023-06-20', 'safety', 'verified', true),
    (p4, 'Council of Architecture registration (demo)', 'Professional body (demo)', '2018-01-15', 'professional_qualification', 'verified', true)
  ;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'certification', id from public.profile_certifications where profile_id in (p1,p2,p3,p4,p5,p6,p7,p8,p9,p10);

  insert into public.professional_experiences (profile_id, title, organisation_id, organisation_name_text, location_label, start_date, end_date, source, responsibilities)
  values
    (p1, 'Product designer', o1, 'Meridian Axis Infra', 'Bengaluru', '2022-02-01', null, 'organisation_verified', array['Identity flows','Hiring screens']),
    (p2, 'Site engineer', o2, 'Coastal Grid Erectors', 'Mumbai', '2020-08-01', null, 'organisation_verified', array['Look-ahead planning','Contractor coordination']),
    (p3, 'Electrical supervisor', o5, 'Dakshin Operations', 'Hyderabad', '2019-04-01', null, 'organisation_verified', array['Crew briefing','Permit to work']),
    (p4, 'Principal architect', o3, 'Lumen Atelier', 'Pune', '2016-05-01', null, 'self_declared', array['Workplace programmes','Adaptive reuse']),
    (p6, 'Structural welder', o4, 'Narmada Crew Staffing', 'Ahmedabad', '2018-01-01', null, 'organisation_verified', array['Shop and site welding'])
  ;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'experience', id from public.professional_experiences where profile_id in (p1,p2,p3,p4,p5,p6,p7,p8,p9,p10);

  insert into public.network_projects (id, slug, name, summary, project_type, status, city, state, locality, client_organisation_id, main_contractor_id, verified, start_date, end_date)
  values
    (pr1, 'whitefield-campus-expansion', 'Whitefield campus expansion', 'Workplace campus block with opted-in professional identities. Demonstration project.', 'campus', 'in_progress', 'Bengaluru', 'Karnataka', 'Whitefield', o1, o2, true, '2025-01-15', null),
    (pr2, 'vashi-transit-deck', 'Vashi transit deck', 'Steel deck package beside a transit node. Demonstration project.', 'transit', 'completed', 'Mumbai', 'Maharashtra', 'Vashi', o1, o2, true, '2023-03-01', '2024-11-30'),
    (pr3, 'kalyani-workplace-refresh', 'Kalyani workplace refresh', 'Interior refresh for a design studio. Demonstration project.', 'interior', 'handover', 'Pune', 'Maharashtra', 'Kalyani Nagar', o3, o3, true, '2024-06-01', '2025-02-28'),
    (pr4, 'chakan-component-line', 'Chakan component line', 'Prefabrication line commissioning. Demonstration project.', 'plant', 'in_progress', 'Pune', 'Maharashtra', 'Chakan', o6, o4, true, '2025-09-01', null)
  on conflict (id) do nothing;
  perform public.mark_seed('project', pr1);
  perform public.mark_seed('project', pr2);
  perform public.mark_seed('project', pr3);
  perform public.mark_seed('project', pr4);

  insert into public.project_organisations (project_id, organisation_id, role, scope)
  values
    (pr1, o1, 'client', 'Developer'),
    (pr1, o2, 'main_contractor', 'Structure'),
    (pr1, o5, 'vendor', 'Electrical operations'),
    (pr2, o1, 'client', 'Developer'),
    (pr2, o2, 'main_contractor', 'Steel deck'),
    (pr3, o3, 'consultant', 'Design'),
    (pr4, o6, 'client', 'Manufacturer'),
    (pr4, o4, 'vendor', 'Crew supply')
  on conflict do nothing;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'project_org', id from public.project_organisations where project_id in (pr1,pr2,pr3,pr4);

  insert into public.project_contributors (project_id, profile_id, organisation_id, role_title, contribution, opted_in)
  values
    (pr1, p1, o1, 'Design lead', 'Workplace programme', true),
    (pr1, p8, o1, 'Controls', 'Look-ahead', true),
    (pr1, p3, o5, 'Electrical supervisor', 'Campus electrical', true),
    (pr2, p2, o2, 'Site engineer', 'Deck package', true),
    (pr2, p6, o4, 'Welder', 'Site welding', true),
    (pr3, p4, o3, 'Architect', 'Refresh design', true),
    (pr3, p7, o3, 'Contractor', 'Fit-out', true),
    (pr4, p9, o4, 'HSE officer', 'Line safety', true)
  on conflict do nothing;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'contributor', id from public.project_contributors where project_id in (pr1,pr2,pr3,pr4);

  insert into public.job_posts (id, organisation_id, recruiter_profile_id, title, city, state, locality, employment_type, experience_label, salary_label, skills, description, responsibilities, requirements, easy_apply)
  values
    (job1, o1, p5, 'Senior product designer', 'Bengaluru', 'Karnataka', 'Whitefield', 'permanent', '5+ years', 'Public band on request', array['Product design'], 'Design identity and hiring surfaces. Demonstration job.', array['Ship flows with engineering'], array['Portfolio of workplace tools'], true),
    (job2, o2, p2, 'Site engineer — steel', 'Mumbai', 'Maharashtra', 'Vashi', 'contract', '3+ years', 'Contract rate', array['Site engineering'], 'Own a steel package. Demonstration job.', array['Coordinate erection'], array['Site experience'], false),
    (job3, o5, p5, 'Electrical supervisor', 'Hyderabad', 'Telangana', 'HITEC City', 'permanent', '4+ years', 'Public band on request', array['Electrical supervision'], 'Lead campus electrical crews. Demonstration job.', array['Permits and briefing'], array['Supervisory licence'], true),
    (job4, o3, p4, 'Interior architect', 'Pune', 'Maharashtra', 'Kalyani Nagar', 'permanent', '4+ years', 'Public band on request', array['Architecture'], 'Workplace interiors. Demonstration job.', array['Draw and coordinate'], array['Portfolio'], false),
    (job5, o4, p5, 'HSE officer', 'Ahmedabad', 'Gujarat', 'Naroda', 'permanent', '3+ years', 'Public band on request', array['HSE'], 'Crew safety partner. Demonstration job.', array['Briefings and observation'], array['Recognised safety certificate'], true)
  on conflict (id) do nothing;
  perform public.mark_seed('job', job1); perform public.mark_seed('job', job2); perform public.mark_seed('job', job3);
  perform public.mark_seed('job', job4); perform public.mark_seed('job', job5);

  insert into public.gig_posts (id, organisation_id, title, site_name, project_id, trade, shift_label, pay_label, distance_km, start_label, seats, duration, description)
  values
    (gig1, o4, 'Night welding crew', 'Chakan component line', pr4, 'Welding', '20:00–04:00', 'Shift rate on request', 12, 'Next Monday', 6, '1_week', 'Demonstration gig for a prefabrication line.'),
    (gig2, o5, 'Campus electrical shutdown support', 'Whitefield campus', pr1, 'Electrical', 'Day shift', 'Day rate on request', 8, 'This Saturday', 4, '1_day', 'Demonstration gig for an occupied campus.'),
    (gig3, o2, 'Deck bolt-up crew', 'Vashi transit deck', pr2, 'Steel erection', 'Day shift', 'Shift rate on request', 5, 'Completed demo window', 8, '3_days', 'Demonstration gig.'),
    (gig4, o3, 'Joinery installers', 'Kalyani workplace refresh', pr3, 'Interiors', 'Day shift', 'Day rate on request', 3, 'Handover week', 3, '1_week', 'Demonstration gig.')
  on conflict (id) do nothing;
  perform public.mark_seed('gig', gig1); perform public.mark_seed('gig', gig2); perform public.mark_seed('gig', gig3); perform public.mark_seed('gig', gig4);

  insert into public.job_applications (job_id, profile_id, status) values
    (job1, p10, 'submitted'), (job3, p3, 'submitted'), (job5, p9, 'submitted')
  on conflict do nothing;
  insert into public.gig_applications (gig_id, profile_id, status) values
    (gig1, p6, 'submitted'), (gig2, p3, 'submitted')
  on conflict do nothing;

  insert into public.organisation_services (organisation_id, name, description, locations, pricing_model)
  values
    (o2, 'Structural steel erection', 'Erection crews and equipment. Demonstration service.', array['Mumbai','Pune'], 'project'),
    (o3, 'Workplace design', 'Interior and architecture packages. Demonstration service.', array['Pune','Mumbai'], 'retainer'),
    (o4, 'Skilled crew supply', 'Welders, electricians, HSE. Demonstration service.', array['Ahmedabad','Surat'], 'shift'),
    (o5, 'Campus electrical operations', 'Occupied-site electrical. Demonstration service.', array['Chennai','Hyderabad'], 'annual')
  ;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'service', id from public.organisation_services where organisation_id in (o1,o2,o3,o4,o5,o6);

  insert into public.organisation_credentials (organisation_id, name, category, verification_state, public_visible, expiry_label)
  values
    (o2, 'Contractor safety rating (demo)', 'safety', 'verified', true, '2027'),
    (o4, 'Staffing licence (demo)', 'licence', 'verified', true, '2026'),
    (o5, 'Facilities operations certificate (demo)', 'operations', 'pending', true, null)
  ;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'org_credential', id from public.organisation_credentials where organisation_id in (o1,o2,o3,o4,o5,o6);

  insert into public.reviews (organisation_id, project_id, reviewer_profile_id, reviewer_name, reviewer_role, relationship, rating, body)
  values
    (o2, pr2, p8, 'Kabir Singh', 'Project controls', 'verified_client', 4.5, 'Deck package closed on the agreed sequence. Demonstration review.'),
    (o3, pr3, p1, 'Ananya Iyer', 'Design lead', 'verified_client', 5, 'Clear drawings and calm site coordination. Demonstration review.')
  ;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'review', id from public.reviews where organisation_id in (o1,o2,o3,o4,o5,o6);

  insert into public.recommendations (from_profile_id, to_profile_id, relationship, body)
  values
    (p8, p1, 'Worked together on Whitefield campus', 'Ananya kept identity and hiring screens honest. Demonstration recommendation.'),
    (p2, p6, 'Same steel package', 'Arjun showed up prepared and left a clean joint. Demonstration recommendation.'),
    (p5, p3, 'Campus operations', 'Fatima ran occupied-site electrical without drama. Demonstration recommendation.')
  ;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'recommendation', id from public.recommendations where from_profile_id in (p1,p2,p3,p4,p5,p6,p7,p8,p9,p10);

  insert into public.connections (requester_id, addressee_id, status)
  values
    (p1, p2, 'accepted'), (p1, p4, 'accepted'), (p1, p8, 'accepted'),
    (p2, p6, 'accepted'), (p3, p5, 'accepted'), (p3, p9, 'accepted'),
    (p4, p7, 'accepted'), (p8, p10, 'pending'), (p6, p9, 'accepted')
  on conflict do nothing;
  insert into public.follows (follower_id, person_id) values
    (p1, p4), (p1, p8), (p10, p1), (p5, p3), (p2, p6)
  on conflict do nothing;
  insert into public.follows (follower_id, organisation_id) values
    (p1, o2), (p4, o1), (p10, o3)
  on conflict do nothing;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'follow', id from public.follows where follower_id in (p1,p2,p3,p4,p5,p6,p7,p8,p9,p10);

  insert into public.posts (id, post_type, author_profile_id, author_organisation_id, body, linked_project_id, created_at)
  values
    (post1, 'update', p1, null, 'Shipped a quieter hiring flow for campus roles. Demonstration post — not a real update.', pr1, now() - interval '2 days'),
    (post2, 'site_progress', p2, null, 'Transit deck bolt-up closed on the last grid. Demonstration post.', pr2, now() - interval '5 days'),
    (post3, 'skill_achievement', p3, null, 'Completed occupied-site electrical briefing with the campus team. Demonstration post.', pr1, now() - interval '1 day'),
    (post4, 'case_study', p4, null, 'Workplace refresh handed over with a smaller furniture set. Demonstration post.', pr3, now() - interval '8 days'),
    (post5, 'gig_requirement', null, o4, 'Need a night welding crew next week at Chakan. Demonstration post.', pr4, now() - interval '12 hours'),
    (post6, 'hiring', null, o5, 'Hiring an electrical supervisor for Hyderabad campus operations. Demonstration post.', null, now() - interval '3 days'),
    (post7, 'project_milestone', p8, null, 'Look-ahead locked for Whitefield block B. Demonstration post.', pr1, now() - interval '6 days'),
    (post8, 'certification', p9, null, 'Safety certificate renewed for plant work. Demonstration post.', pr4, now() - interval '10 days')
  on conflict (id) do nothing;
  perform public.mark_seed('post', post1); perform public.mark_seed('post', post2); perform public.mark_seed('post', post3);
  perform public.mark_seed('post', post4); perform public.mark_seed('post', post5); perform public.mark_seed('post', post6);
  perform public.mark_seed('post', post7); perform public.mark_seed('post', post8);

  insert into public.comments (post_id, author_profile_id, body, created_at) values
    (post1, p8, 'The empty states on hiring were the right call. Demonstration comment.', now() - interval '1 day'),
    (post1, p10, 'Would use this copy in onboarding. Demonstration comment.', now() - interval '20 hours'),
    (post2, p6, 'Grid 12 was clean when we left. Demonstration comment.', now() - interval '4 days'),
    (post2, p1, 'Photos of the deck would help the passport page. Demonstration comment.', now() - interval '4 days'),
    (post3, p5, 'Campus team confirmed the briefing window. Demonstration comment.', now() - interval '10 hours'),
    (post4, p7, 'Joinery set arrived in one load. Demonstration comment.', now() - interval '7 days'),
    (post5, p6, 'I can take the first three nights. Demonstration comment.', now() - interval '8 hours'),
    (post6, p3, 'Sharing with licensed supervisors in Hyderabad. Demonstration comment.', now() - interval '2 days'),
    (post7, p2, 'Steel package can meet that look-ahead. Demonstration comment.', now() - interval '5 days'),
    (post8, p6, 'We will keep the same briefing time. Demonstration comment.', now() - interval '9 days')
  ;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'comment', id from public.comments where post_id in (post1,post2,post3,post4,post5,post6,post7,post8);

  insert into public.post_reactions (post_id, profile_id, kind) values
    (post1, p8, 'like'), (post1, p10, 'like'), (post1, p4, 'like'),
    (post2, p1, 'like'), (post2, p6, 'like'), (post3, p5, 'like'),
    (post5, p6, 'like'), (post6, p3, 'like'), (post7, p2, 'like')
  on conflict do nothing;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'reaction', id from public.post_reactions where post_id in (post1,post2,post3,post4,post5,post6,post7,post8);

  insert into public.conversations (id, kind, title) values
    (conv1, 'person', 'Whitefield look-ahead')
  on conflict (id) do nothing;
  insert into public.conversation_members (conversation_id, profile_id) values
    (conv1, p1), (conv1, p8)
  on conflict do nothing;
  insert into public.messages (conversation_id, sender_id, body, created_at) values
    (conv1, p8, 'Block B look-ahead is in the shared folder. Demonstration message.', now() - interval '2 days'),
    (conv1, p1, 'I will mark the hiring screens that still look empty. Demonstration message.', now() - interval '1 day');

  insert into public.notifications (profile_id, kind, title, body, href)
  values
    (p1, 'comment', 'Kabir commented on your update', 'Demonstration notification.', '/feed'),
    (p6, 'gig', 'Night welding crew was posted', 'Demonstration notification.', '/gigs')
  ;
  insert into public.profile_views (viewed_profile_id, viewer_profile_id, created_at) values
    (p1, p10, now() - interval '3 hours'),
    (p3, p5, now() - interval '1 day'),
    (p6, p2, now() - interval '5 hours')
  ;
  insert into public.saved_items (profile_id, entity_kind, entity_id) values
    (p3, 'job', job3),
    (p6, 'gig', gig1)
  on conflict do nothing;
  insert into public.verification_requests (profile_id, kind, status) values
    (p10, 'identity', 'pending')
  ;
end;
$$;

-- demo data skipped: select public.seed_demo_data();

-- ======== 20260904160000_identity_gap_fill.sql ========
-- Identity gap-fill. Does not create Vertex operational tables.
-- Hide demo rows with seed_visible where those tables are listed in the seed toggle.

create or replace function public.is_org_creator(org_id uuid)
returns boolean
language sql
stable
as $$
  select exists (
    select 1 from public.organisations o
    where o.id = org_id and o.created_by = auth.uid()
  );
$$;

grant execute on function public.is_org_creator(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Profile completeness, professional titles, field visibility
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column if not exists professional_title text;

alter table public.profiles
  drop constraint if exists profiles_professional_title_check;

alter table public.profiles
  add constraint profiles_professional_title_check
  check (
    professional_title is null or professional_title in (
      'white_collar',
      'blue_collar',
      'skilled_trade',
      'gig_worker',
      'freelancer',
      'contractor',
      'technician',
      'supervisor',
      'engineer',
      'architect',
      'designer',
      'service_professional'
    )
  );

alter table public.profiles
  add column if not exists about_visible_to text not null default 'public';

alter table public.profiles
  drop constraint if exists profiles_about_visible_to_check;

alter table public.profiles
  add constraint profiles_about_visible_to_check
  check (about_visible_to in ('public', 'connections', 'recruiters', 'private'));

alter table public.profiles
  add column if not exists location_visible_to text not null default 'public';

alter table public.profiles
  drop constraint if exists profiles_location_visible_to_check;

alter table public.profiles
  add constraint profiles_location_visible_to_check
  check (location_visible_to in ('public', 'connections', 'recruiters', 'private'));

grant update (
  professional_title, about_visible_to, location_visible_to, email_visible_to
) on public.profiles to authenticated;

grant select (
  professional_title, about_visible_to, location_visible_to
) on public.profiles to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Organisation workplace contact (never a home address)
-- ---------------------------------------------------------------------------

alter table public.organisations
  add column if not exists logo_path text,
  add column if not exists cover_path text,
  add column if not exists public_phone text,
  add column if not exists public_email text,
  add column if not exists office_locality text,
  add column if not exists service_areas text[] not null default '{}';

alter table public.organisation_members
  add column if not exists org_role text not null default 'member',
  add column if not exists invite_status text not null default 'active';

alter table public.organisation_members
  drop constraint if exists organisation_members_org_role_check;

alter table public.organisation_members
  add constraint organisation_members_org_role_check
  check (org_role in ('owner', 'admin', 'recruiter', 'member'));

alter table public.organisation_members
  drop constraint if exists organisation_members_invite_status_check;

alter table public.organisation_members
  add constraint organisation_members_invite_status_check
  check (invite_status in ('invited', 'active', 'left'));

-- Hide owner uuid from anonymous grants. Authenticated still needs it for creator checks.
revoke select on public.organisations from anon;
grant select (
  id, slug, name, tagline, about, organisation_type, industry,
  city, state, country, locality, founded_year, team_size_label, website,
  logo_path, cover_path, public_phone, public_email, office_locality, service_areas,
  created_at, updated_at
) on public.organisations to anon;

grant select (
  id, slug, name, tagline, about, organisation_type, industry,
  city, state, country, locality, founded_year, team_size_label, website,
  logo_path, cover_path, public_phone, public_email, office_locality, service_areas,
  created_by, created_at, updated_at
) on public.organisations to authenticated;

-- ---------------------------------------------------------------------------
-- Jobs / gigs close + easy apply already on jobs
-- ---------------------------------------------------------------------------

alter table public.job_posts
  add column if not exists closed_at timestamptz;

alter table public.gig_posts
  add column if not exists closed_at timestamptz;

grant update on public.job_posts, public.gig_posts to authenticated;

drop policy if exists "jobs_update_creator" on public.job_posts;
create policy "jobs_update_creator"
  on public.job_posts for update
  using (public.is_org_creator(organisation_id));

drop policy if exists "gigs_update_creator" on public.gig_posts;
create policy "gigs_update_creator"
  on public.gig_posts for update
  using (public.is_org_creator(organisation_id));

-- Recruiter / admin can also write jobs
create or replace function public.is_org_staff(org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.is_org_creator(org_id)
    or exists (
      select 1
      from public.organisation_members m
      where m.organisation_id = org_id
        and m.profile_id = auth.uid()
        and m.invite_status = 'active'
        and m.org_role in ('owner', 'admin', 'recruiter')
    );
$$;

grant execute on function public.is_org_staff(uuid) to authenticated;

drop policy if exists "jobs_write_staff" on public.job_posts;
create policy "jobs_write_staff"
  on public.job_posts for insert
  with check (
    public.is_org_staff(organisation_id)
    and (recruiter_profile_id is null or recruiter_profile_id = auth.uid())
  );

drop policy if exists "gigs_write_staff" on public.gig_posts;
create policy "gigs_write_staff"
  on public.gig_posts for insert
  with check (public.is_org_staff(organisation_id));

-- ---------------------------------------------------------------------------
-- Conversation links (job / gig / enquiry) without Vertex quote fulfilment
-- ---------------------------------------------------------------------------

alter table public.conversations
  add column if not exists job_id uuid references public.job_posts (id) on delete set null,
  add column if not exists gig_id uuid references public.gig_posts (id) on delete set null,
  add column if not exists organisation_id uuid references public.organisations (id) on delete set null,
  add column if not exists service_id uuid,
  add column if not exists linked_profile_id uuid references public.profiles (id) on delete set null;

alter table public.messages
  add column if not exists read_at timestamptz;

-- ---------------------------------------------------------------------------
-- Graph / catalogue tables
-- ---------------------------------------------------------------------------

create table if not exists public.profile_services (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  name text not null,
  description text,
  locations text[] not null default '{}',
  availability_label text,
  created_at timestamptz not null default now()
);

create table if not exists public.project_milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.network_projects (id) on delete cascade,
  title text not null,
  body text,
  occurred_on date,
  created_at timestamptz not null default now()
);

create table if not exists public.project_media (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.network_projects (id) on delete cascade,
  storage_path text not null,
  caption text,
  kind text not null default 'photo' check (kind in ('photo', 'before', 'after')),
  created_at timestamptz not null default now()
);

create table if not exists public.project_skills (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.network_projects (id) on delete cascade,
  skill_id uuid not null references public.skills (id) on delete cascade,
  unique (project_id, skill_id)
);

create table if not exists public.project_services (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.network_projects (id) on delete cascade,
  organisation_service_id uuid references public.organisation_services (id) on delete cascade,
  profile_service_id uuid references public.profile_services (id) on delete cascade,
  check (
    (organisation_service_id is not null and profile_service_id is null)
    or (organisation_service_id is null and profile_service_id is not null)
  )
);

create table if not exists public.profile_blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table if not exists public.profile_mutes (
  id uuid primary key default gen_random_uuid(),
  muter_id uuid not null references public.profiles (id) on delete cascade,
  muted_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (muter_id, muted_id),
  check (muter_id <> muted_id)
);

create table if not exists public.organisation_views (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  viewer_profile_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.product_events (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid references public.profiles (id) on delete set null,
  name text not null,
  entity_kind text,
  entity_id uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity_kind text not null,
  entity_id uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.recommendation_requests (
  id uuid primary key default gen_random_uuid(),
  from_profile_id uuid not null references public.profiles (id) on delete cascade,
  to_profile_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'fulfilled', 'declined')),
  created_at timestamptz not null default now(),
  check (from_profile_id <> to_profile_id)
);

create table if not exists public.search_appearances (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  query text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Notify other people (security definer — RLS otherwise only allows self-insert)
-- ---------------------------------------------------------------------------

create or replace function public.notify_profile(
  target uuid,
  kind text,
  title text,
  body text default null,
  href text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if target is null or target = auth.uid() then
    return;
  end if;
  insert into public.notifications (profile_id, kind, title, body, href)
  values (target, kind, title, body, href);
end;
$$;

revoke all on function public.notify_profile(uuid, text, text, text, text) from public;
grant execute on function public.notify_profile(uuid, text, text, text, text) to authenticated;

create or replace function public.write_audit(
  action text,
  entity_kind text,
  entity_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.audit_logs (actor_id, action, entity_kind, entity_id)
  values (auth.uid(), action, entity_kind, entity_id);
end;
$$;

grant execute on function public.write_audit(text, text, uuid) to authenticated;

create or replace function public.record_product_event(
  name text,
  entity_kind text default null,
  entity_id uuid default null
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.product_events (profile_id, name, entity_kind, entity_id)
  values (auth.uid(), name, entity_kind, entity_id);
$$;

grant execute on function public.record_product_event(text, text, uuid) to authenticated, anon;

-- ---------------------------------------------------------------------------
-- Verified-project skill evidence (not a hidden score)
-- ---------------------------------------------------------------------------

create or replace function public.enrich_verified_project()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  contributor record;
  skill_row record;
begin
  if tg_op = 'update' and new.verified is true and (old.verified is distinct from true) then
    for contributor in
      select profile_id from public.project_contributors
      where project_id = new.id and opted_in = true
    loop
      for skill_row in
        select ps.id
        from public.profile_skills ps
        join public.project_skills psk on psk.skill_id = ps.skill_id
        where ps.profile_id = contributor.profile_id
          and psk.project_id = new.id
      loop
        if not exists (
          select 1 from public.skill_verifications v
          where v.profile_skill_id = skill_row.id and v.kind = 'project'
        ) then
          insert into public.skill_verifications (profile_skill_id, kind, explanation)
          values (skill_row.id, 'project', 'Opted-in contributor on a verified project.');
        end if;
        update public.profile_skills
        set verification_level = case
          when verification_level in ('tatva_verified', 'employer_verified', 'certification_verified') then verification_level
          else 'employer_verified'
        end
        where id = skill_row.id
          and verification_level in ('self_declared', 'community_endorsed');
      end loop;
    end loop;
  end if;
  return new;
end;
$$;

drop trigger if exists network_projects_enrich on public.network_projects;
create trigger network_projects_enrich
after update of verified on public.network_projects
for each row execute function public.enrich_verified_project();

-- Gig seats decrement when a recruiter accepts an applicant
create or replace function public.decrement_gig_seats()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'accepted' and (old.status is distinct from 'accepted') then
    update public.gig_posts
    set seats = greatest(coalesce(seats, 1) - 1, 0)
    where id = new.gig_id
      and seats is not null;
  end if;
  return new;
end;
$$;

drop trigger if exists gig_apps_decrement_seats on public.gig_applications;
create trigger gig_apps_decrement_seats
after update of status on public.gig_applications
for each row execute function public.decrement_gig_seats();

-- ---------------------------------------------------------------------------
-- Full-text search (simple config: names, not semantic vectors)
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column if not exists search_document tsvector
  generated always as (
    setweight(to_tsvector('simple', coalesce(full_name, '')), 'A')
    || setweight(to_tsvector('simple', coalesce(headline, '')), 'B')
    || setweight(to_tsvector('simple', coalesce(about, '')), 'C')
    || setweight(to_tsvector('simple', coalesce(city, '')), 'B')
  ) stored;

alter table public.organisations
  add column if not exists search_document tsvector
  generated always as (
    setweight(to_tsvector('simple', coalesce(name, '')), 'A')
    || setweight(to_tsvector('simple', coalesce(tagline, '')), 'B')
    || setweight(to_tsvector('simple', coalesce(industry, '')), 'B')
    || setweight(to_tsvector('simple', coalesce(about, '')), 'C')
    || setweight(to_tsvector('simple', coalesce(city, '')), 'B')
  ) stored;

alter table public.job_posts
  add column if not exists search_document tsvector
  generated always as (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A')
    || setweight(to_tsvector('simple', coalesce(city, '')), 'B')
    || setweight(to_tsvector('simple', coalesce(description, '')), 'C')
  ) stored;

alter table public.gig_posts
  add column if not exists search_document tsvector
  generated always as (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A')
    || setweight(to_tsvector('simple', coalesce(trade, '')), 'A')
    || setweight(to_tsvector('simple', coalesce(site_name, '')), 'B')
    || setweight(to_tsvector('simple', coalesce(description, '')), 'C')
  ) stored;

alter table public.network_projects
  add column if not exists search_document tsvector
  generated always as (
    setweight(to_tsvector('simple', coalesce(name, '')), 'A')
    || setweight(to_tsvector('simple', coalesce(summary, '')), 'B')
    || setweight(to_tsvector('simple', coalesce(city, '')), 'B')
  ) stored;

create index if not exists profiles_search_idx on public.profiles using gin (search_document);
create index if not exists organisations_search_idx on public.organisations using gin (search_document);
create index if not exists job_posts_search_idx on public.job_posts using gin (search_document);
create index if not exists gig_posts_search_idx on public.gig_posts using gin (search_document);
create index if not exists network_projects_search_idx on public.network_projects using gin (search_document);
create index if not exists profile_views_viewed_idx on public.profile_views (viewed_profile_id, created_at desc);
create index if not exists organisation_views_org_idx on public.organisation_views (organisation_id, created_at desc);
create index if not exists product_events_name_idx on public.product_events (name, created_at desc);
create index if not exists posts_created_idx on public.posts (created_at desc);
create index if not exists job_posts_closed_idx on public.job_posts (closed_at);
create index if not exists gig_posts_closed_idx on public.gig_posts (closed_at);

-- ---------------------------------------------------------------------------
-- Reviews: verified client = opted-in on a shared project with that organisation
-- ---------------------------------------------------------------------------

create or replace function public.can_review_organisation(org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.project_contributors c
    join public.project_organisations po on po.project_id = c.project_id
    where c.profile_id = auth.uid()
      and c.opted_in = true
      and po.organisation_id = org_id
  );
$$;

grant execute on function public.can_review_organisation(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Storage buckets
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'identity-public',
    'identity-public',
    true,
    5242880,
    array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  ),
  (
    'identity-private',
    'identity-private',
    false,
    10485760,
    array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
  )
on conflict (id) do nothing;

drop policy if exists "identity_public_read" on storage.objects;
create policy "identity_public_read"
  on storage.objects for select
  using (bucket_id = 'identity-public');

drop policy if exists "identity_public_write_own" on storage.objects;
create policy "identity_public_write_own"
  on storage.objects for insert
  with check (
    bucket_id = 'identity-public'
    and auth.uid() is not null
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "identity_public_update_own" on storage.objects;
create policy "identity_public_update_own"
  on storage.objects for update
  using (
    bucket_id = 'identity-public'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "identity_public_delete_own" on storage.objects;
create policy "identity_public_delete_own"
  on storage.objects for delete
  using (
    bucket_id = 'identity-public'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "identity_private_own" on storage.objects;
create policy "identity_private_own"
  on storage.objects for all
  using (
    bucket_id = 'identity-private'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'identity-private'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- ---------------------------------------------------------------------------
-- RLS for new tables
-- ---------------------------------------------------------------------------

alter table public.profile_services enable row level security;
alter table public.project_milestones enable row level security;
alter table public.project_media enable row level security;
alter table public.project_skills enable row level security;
alter table public.project_services enable row level security;
alter table public.profile_blocks enable row level security;
alter table public.profile_mutes enable row level security;
alter table public.organisation_views enable row level security;
alter table public.product_events enable row level security;
alter table public.audit_logs enable row level security;
alter table public.recommendation_requests enable row level security;
alter table public.search_appearances enable row level security;

drop policy if exists "profile_services_read" on public.profile_services;
create policy "profile_services_read"
  on public.profile_services for select using (true);
drop policy if exists "profile_services_write_own" on public.profile_services;
create policy "profile_services_write_own"
  on public.profile_services for all
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

drop policy if exists "project_milestones_read" on public.project_milestones;
create policy "project_milestones_read"
  on public.project_milestones for select using (true);
drop policy if exists "project_milestones_write_contributor" on public.project_milestones;
create policy "project_milestones_write_contributor"
  on public.project_milestones for insert
  with check (
    exists (
      select 1 from public.project_contributors c
      where c.project_id = project_id and c.profile_id = auth.uid()
    )
  );

drop policy if exists "project_media_read" on public.project_media;
create policy "project_media_read"
  on public.project_media for select using (true);
drop policy if exists "project_media_write_contributor" on public.project_media;
create policy "project_media_write_contributor"
  on public.project_media for insert
  with check (
    exists (
      select 1 from public.project_contributors c
      where c.project_id = project_id and c.profile_id = auth.uid()
    )
  );

drop policy if exists "project_skills_read" on public.project_skills;
create policy "project_skills_read"
  on public.project_skills for select using (true);
drop policy if exists "project_skills_write_contributor" on public.project_skills;
create policy "project_skills_write_contributor"
  on public.project_skills for insert
  with check (
    exists (
      select 1 from public.project_contributors c
      where c.project_id = project_id and c.profile_id = auth.uid()
    )
  );

drop policy if exists "project_services_read" on public.project_services;
create policy "project_services_read"
  on public.project_services for select using (true);

drop policy if exists "blocks_own" on public.profile_blocks;
create policy "blocks_own"
  on public.profile_blocks for all
  using (blocker_id = auth.uid())
  with check (blocker_id = auth.uid());

drop policy if exists "mutes_own" on public.profile_mutes;
create policy "mutes_own"
  on public.profile_mutes for all
  using (muter_id = auth.uid())
  with check (muter_id = auth.uid());

drop policy if exists "org_views_insert" on public.organisation_views;
create policy "org_views_insert"
  on public.organisation_views for insert
  with check (viewer_profile_id is null or viewer_profile_id = auth.uid());
drop policy if exists "org_views_owner" on public.organisation_views;
create policy "org_views_owner"
  on public.organisation_views for select
  using (public.is_org_creator(organisation_id) or public.is_org_staff(organisation_id));

drop policy if exists "product_events_insert" on public.product_events;
create policy "product_events_insert"
  on public.product_events for insert
  with check (profile_id is null or profile_id = auth.uid());
drop policy if exists "product_events_own" on public.product_events;
create policy "product_events_own"
  on public.product_events for select
  using (profile_id = auth.uid());

drop policy if exists "audit_logs_own" on public.audit_logs;
create policy "audit_logs_own"
  on public.audit_logs for select
  using (actor_id = auth.uid());

drop policy if exists "rec_requests_involved" on public.recommendation_requests;
create policy "rec_requests_involved"
  on public.recommendation_requests for select
  using (from_profile_id = auth.uid() or to_profile_id = auth.uid());
drop policy if exists "rec_requests_insert" on public.recommendation_requests;
create policy "rec_requests_insert"
  on public.recommendation_requests for insert
  with check (from_profile_id = auth.uid());
drop policy if exists "rec_requests_update" on public.recommendation_requests;
create policy "rec_requests_update"
  on public.recommendation_requests for update
  using (to_profile_id = auth.uid() or from_profile_id = auth.uid());

drop policy if exists "search_appearances_own" on public.search_appearances;
create policy "search_appearances_own"
  on public.search_appearances for select
  using (profile_id = auth.uid());
drop policy if exists "search_appearances_insert" on public.search_appearances;
create policy "search_appearances_insert"
  on public.search_appearances for insert
  with check (true);

drop policy if exists "reviews_insert_verified" on public.reviews;
create policy "reviews_insert_verified"
  on public.reviews for insert
  with check (
    reviewer_profile_id = auth.uid()
    and public.can_review_organisation(organisation_id)
  );

drop policy if exists "verification_requests_insert_self" on public.verification_requests;
create policy "verification_requests_insert_self"
  on public.verification_requests for insert
  with check (profile_id = auth.uid() or organisation_id is not null);

drop policy if exists "skill_verifications_insert_endorser" on public.skill_verifications;
create policy "skill_verifications_insert_endorser"
  on public.skill_verifications for insert
  with check (verifier_profile_id = auth.uid());

drop policy if exists "org_members_update_staff" on public.organisation_members;
create policy "org_members_update_staff"
  on public.organisation_members for update
  using (public.is_org_staff(organisation_id) or profile_id = auth.uid());

drop policy if exists "org_members_delete_staff" on public.organisation_members;
create policy "org_members_delete_staff"
  on public.organisation_members for delete
  using (public.is_org_staff(organisation_id) or profile_id = auth.uid());

drop policy if exists "connections_delete_involved" on public.connections;
create policy "connections_delete_involved"
  on public.connections for delete
  using (requester_id = auth.uid() or addressee_id = auth.uid());

drop policy if exists "messages_update_member" on public.messages;
create policy "messages_update_member"
  on public.messages for update
  using (
    exists (
      select 1 from public.conversation_members m
      where m.conversation_id = messages.conversation_id and m.profile_id = auth.uid()
    )
  );

grant select, insert, update, delete on public.profile_services to authenticated;
grant select on public.profile_services to anon;
grant select, insert on public.project_milestones, public.project_media, public.project_skills, public.project_services
  to authenticated;
grant select on public.project_milestones, public.project_media, public.project_skills, public.project_services
  to anon;
grant select, insert, delete on public.profile_blocks, public.profile_mutes to authenticated;
grant select, insert on public.organisation_views to authenticated;
grant insert on public.organisation_views to anon;
grant select, insert on public.product_events to authenticated;
grant insert on public.product_events to anon;
grant select on public.audit_logs to authenticated;
grant select, insert, update on public.recommendation_requests to authenticated;
grant select, insert on public.search_appearances to authenticated, anon;
grant insert on public.reviews to authenticated;
grant insert on public.verification_requests to authenticated;
grant insert on public.skill_verifications to authenticated;
grant insert, update, delete on public.post_media, public.comments, public.profile_documents to authenticated;
grant update on public.messages to authenticated;

-- public_profiles view: add new public columns (replace, do not rename in place)
drop view if exists public.public_profiles;
create view public.public_profiles
with (security_invoker = true)
as
select
  id, handle, full_name, headline, about, avatar_path, cover_path,
  occupation_mode, professional_title, classification, worker_passport_id, current_organisation_id,
  city, state, country, locality, languages, preferred_work_locations,
  work_preference, availability_status, willing_to_relocate, willing_to_travel,
  arrangement, preferred_roles, preferred_cities, preferred_radius_km,
  shift_preference, notice_period, email_visible_to, website,
  about_visible_to, location_visible_to,
  identity_verified, employment_verified, trade_verified, created_at, updated_at
from public.profiles;

grant select on public.public_profiles to anon, authenticated;

-- ======== 20260904180000_platform_admin.sql ========
-- Platform operations console. Does not create Vertex tables.
-- Bootstrap the first operator in SQL or via PLATFORM_ADMIN_HANDLES on the app server.

create table if not exists public.platform_admins (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  granted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles (id) on delete set null,
  entity_kind text not null,
  entity_id uuid not null,
  reason text,
  status text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  created_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists admin_hidden boolean not null default false;

alter table public.organisations
  add column if not exists admin_hidden boolean not null default false;

alter table public.posts
  add column if not exists hidden_at timestamptz;

alter table public.verification_requests
  add column if not exists reviewer_note text,
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references public.profiles (id) on delete set null;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.platform_admins a
    where a.profile_id = auth.uid()
  );
$$;

grant execute on function public.is_platform_admin() to authenticated, anon;

alter table public.platform_admins enable row level security;
alter table public.content_reports enable row level security;

drop policy if exists "platform_admins_self" on public.platform_admins;
create policy "platform_admins_self"
  on public.platform_admins for select
  using (profile_id = auth.uid());

drop policy if exists "content_reports_insert_self" on public.content_reports;
create policy "content_reports_insert_self"
  on public.content_reports for insert
  with check (reporter_id = auth.uid());

drop policy if exists "content_reports_own" on public.content_reports;
create policy "content_reports_own"
  on public.content_reports for select
  using (reporter_id = auth.uid());

grant select on public.platform_admins to authenticated;
grant insert on public.content_reports to authenticated;
grant select on public.content_reports to authenticated;

-- Public reads hide operator-held rows. Owners can still see their own profile.
drop policy if exists "profiles_select_public_safe" on public.profiles;
create policy "profiles_select_public_safe"
  on public.profiles for select
  using (
    public.seed_visible('profile', id)
    and (not admin_hidden or id = auth.uid())
  );

drop policy if exists "orgs_read" on public.organisations;
create policy "orgs_read"
  on public.organisations for select
  using (
    public.seed_visible('organisation', id)
    and (not admin_hidden or created_by = auth.uid())
  );

drop policy if exists "posts_read" on public.posts;
create policy "posts_read"
  on public.posts for select
  using (
    public.seed_visible('post', id)
    and (hidden_at is null or author_profile_id = auth.uid())
  );

create index if not exists verification_requests_status_idx
  on public.verification_requests (status, created_at desc);
create index if not exists content_reports_status_idx
  on public.content_reports (status, created_at desc);
create index if not exists platform_admins_granted_idx
  on public.platform_admins (created_at desc);

create unique index if not exists content_reports_open_unique
  on public.content_reports (reporter_id, entity_kind, entity_id)
  where status = 'open';

-- ======== 20260905120000_identiti_marketplace.sql ========
-- IDENTITI marketplace: service/product brands, products, portfolio, forum links, AI review.
-- Does not create Vertex tables. Sample rows are labelled demonstration data.

alter table public.organisations
  add column if not exists passport_kind text not null default 'other'
    check (passport_kind in ('service_brand', 'product_brand', 'other')),
  add column if not exists legal_entity_name text,
  add column if not exists gstin text,
  add column if not exists gst_verified boolean not null default false,
  add column if not exists kyc_verified boolean not null default false,
  add column if not exists typical_value_min_inr integer,
  add column if not exists typical_value_max_inr integer,
  add column if not exists delivery_slots integer,
  add column if not exists design_lead_weeks integer,
  add column if not exists active_cities integer,
  add column if not exists design_capability boolean not null default false,
  add column if not exists execution_capability boolean not null default false,
  add column if not exists capability_chips text[] not null default '{}',
  add column if not exists category_label text,
  add column if not exists serving_regions text,
  add column if not exists public_rate_visible boolean not null default false,
  add column if not exists average_rating numeric(3,2),
  add column if not exists verified_review_count integer not null default 0,
  add column if not exists manufacturer_or_importer text;

update public.organisations
set passport_kind = case
  when organisation_type in ('service_provider', 'subcontractor', 'general_contractor', 'developer', 'consultancy') then 'service_brand'
  when organisation_type in ('manufacturer', 'brand', 'vendor') then 'product_brand'
  else 'other'
end
where passport_kind = 'other';

alter table public.profiles
  add column if not exists public_rate_visible boolean not null default false,
  add column if not exists rehire_rate numeric(5,2);

alter table public.network_projects
  add column if not exists size_label text,
  add column if not exists value_label text,
  add column if not exists duration_label text,
  add column if not exists youtube_url text,
  add column if not exists youtube_duration text,
  add column if not exists scope_delivered text,
  add column if not exists materials_used text,
  add column if not exists qc_notes text,
  add column if not exists testimonial text,
  add column if not exists customer_verified boolean not null default false,
  add column if not exists cover_image_url text;

create table if not exists public.organisation_videos (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  kind text not null check (kind in ('intro', 'walkthrough', 'workshop', 'process', 'testimonial', 'qc')),
  title text not null,
  youtube_url text not null,
  duration_label text,
  created_at timestamptz not null default now()
);

create table if not exists public.organisation_performance (
  organisation_id uuid primary key references public.organisations (id) on delete cascade,
  on_time_pct numeric(5,2),
  quality_rating numeric(3,2),
  budget_adherence numeric(3,2),
  communication_rating numeric(3,2),
  issue_resolution numeric(3,2),
  repeat_customer_pct numeric(5,2),
  completed_projects integer,
  ongoing_projects integer,
  verification_state text not null default 'self_declared'
);

create table if not exists public.organisation_strengths (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  title text not null,
  metric_label text,
  body text
);

create table if not exists public.organisation_ai_review_settings (
  organisation_id uuid primary key references public.organisations (id) on delete cascade,
  ai_review_source text not null default 'vantage_forum'
    check (ai_review_source in ('google_reviews', 'vantage_forum')),
  ai_review_enabled boolean not null default true,
  minimum_source_count integer not null default 5,
  minimum_verified_source_count integer not null default 2,
  refresh_frequency text not null default 'weekly',
  last_generated_at timestamptz,
  confidence_score numeric(5,2),
  manual_review_required boolean not null default false
);

create table if not exists public.organisation_ai_reviews (
  organisation_id uuid primary key references public.organisations (id) on delete cascade,
  source_label text not null,
  source_kind text not null check (source_kind in ('google_reviews', 'vantage_forum')),
  overall_sentiment_pct numeric(5,2),
  strengths text[] not null default '{}',
  concerns text[] not null default '{}',
  themes text[] not null default '{}',
  brand_response_rate numeric(5,2),
  source_count integer not null default 0,
  date_range_label text,
  confidence_label text not null default 'low',
  summary text not null,
  source_href text,
  generated_at timestamptz not null default now()
);

create table if not exists public.brand_products (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  slug text not null,
  name text not null,
  variant text,
  application_family text not null,
  category text,
  description text,
  specifications jsonb not null default '{}',
  unit_label text,
  indicative_price_label text,
  availability text not null default 'in_stock',
  warranty_label text,
  certifications text[] not null default '{}',
  youtube_url text,
  photo_url text,
  created_at timestamptz not null default now(),
  unique (organisation_id, slug)
);

create table if not exists public.product_project_uses (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.brand_products (id) on delete cascade,
  project_id uuid references public.network_projects (id) on delete set null,
  installer_organisation_id uuid references public.organisations (id) on delete set null,
  worker_profile_id uuid references public.profiles (id) on delete set null,
  application text,
  location text,
  used_on date,
  endorsement text,
  customer_feedback text,
  verified boolean not null default false
);

create table if not exists public.work_portfolio_items (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('photo', 'video', 'before_after')),
  image_url text not null,
  caption text,
  work_category text,
  location text,
  product_used text,
  project_id uuid references public.network_projects (id) on delete set null,
  supervisor_verified boolean not null default false,
  brand_verified boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.supervisor_reviews (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  reviewer_name text not null,
  reviewer_designation text,
  company_name text,
  project_id uuid references public.network_projects (id) on delete set null,
  verified_relationship boolean not null default false,
  quality_rating numeric(3,2),
  reliability_rating numeric(3,2),
  attendance_rating numeric(3,2),
  safety_rating numeric(3,2),
  teamwork_rating numeric(3,2),
  body text,
  created_at timestamptz not null default now()
);

create table if not exists public.skill_passport_facts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  skill_name text not null,
  proficiency text,
  years_experience numeric(4,1),
  verified_projects integer not null default 0,
  assessment_label text,
  tools_owned text[] not null default '{}',
  safety_training text
);

create table if not exists public.forum_entity_links (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('service_brand', 'product_brand', 'product')),
  entity_id uuid not null,
  brand_id uuid,
  product_id uuid,
  forum_hub_id text,
  forum_thread_id text,
  thread_slug text,
  canonical_url text,
  status text not null default 'pending' check (status in ('pending', 'active', 'failed')),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists forum_entity_hub_unique
  on public.forum_entity_links (entity_type, entity_id)
  where forum_thread_id is null;
create unique index if not exists forum_entity_thread_unique
  on public.forum_entity_links (thread_slug)
  where thread_slug is not null;

create table if not exists public.forum_token_jti (
  jti text primary key,
  expires_at timestamptz not null,
  used_at timestamptz
);

create table if not exists public.api_credentials (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  token_hash text not null unique,
  scopes text[] not null default '{}',
  expires_at timestamptz,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.platform_evidence_settings (
  id integer primary key default 1 check (id = 1),
  minimum_source_count integer not null default 5,
  minimum_verified_source_count integer not null default 2,
  updated_at timestamptz not null default now()
);

insert into public.platform_evidence_settings (id)
values (1)
on conflict (id) do nothing;

alter table public.organisation_videos enable row level security;
alter table public.organisation_performance enable row level security;
alter table public.organisation_strengths enable row level security;
alter table public.organisation_ai_review_settings enable row level security;
alter table public.organisation_ai_reviews enable row level security;
alter table public.brand_products enable row level security;
alter table public.product_project_uses enable row level security;
alter table public.work_portfolio_items enable row level security;
alter table public.supervisor_reviews enable row level security;
alter table public.skill_passport_facts enable row level security;
alter table public.forum_entity_links enable row level security;
alter table public.forum_token_jti enable row level security;
alter table public.api_credentials enable row level security;
alter table public.platform_evidence_settings enable row level security;

drop policy if exists "identiti_videos_read" on public.organisation_videos;
create policy "identiti_videos_read" on public.organisation_videos for select
  using (public.seed_visible('organisation', organisation_id));
drop policy if exists "identiti_perf_read" on public.organisation_performance;
create policy "identiti_perf_read" on public.organisation_performance for select
  using (public.seed_visible('organisation', organisation_id));
drop policy if exists "identiti_strengths_read" on public.organisation_strengths;
create policy "identiti_strengths_read" on public.organisation_strengths for select
  using (public.seed_visible('organisation', organisation_id));
drop policy if exists "identiti_ai_settings_read" on public.organisation_ai_review_settings;
create policy "identiti_ai_settings_read" on public.organisation_ai_review_settings for select
  using (public.seed_visible('organisation', organisation_id));
drop policy if exists "identiti_ai_reviews_read" on public.organisation_ai_reviews;
create policy "identiti_ai_reviews_read" on public.organisation_ai_reviews for select
  using (public.seed_visible('organisation', organisation_id));
drop policy if exists "identiti_products_read" on public.brand_products;
create policy "identiti_products_read" on public.brand_products for select
  using (public.seed_visible('organisation', organisation_id));
drop policy if exists "identiti_product_uses_read" on public.product_project_uses;
create policy "identiti_product_uses_read" on public.product_project_uses for select using (true);
drop policy if exists "identiti_portfolio_read" on public.work_portfolio_items;
create policy "identiti_portfolio_read" on public.work_portfolio_items for select
  using (public.seed_visible('profile', profile_id));
drop policy if exists "identiti_supervisor_read" on public.supervisor_reviews;
create policy "identiti_supervisor_read" on public.supervisor_reviews for select
  using (public.seed_visible('profile', profile_id));
drop policy if exists "identiti_skill_facts_read" on public.skill_passport_facts;
create policy "identiti_skill_facts_read" on public.skill_passport_facts for select
  using (public.seed_visible('profile', profile_id));
drop policy if exists "identiti_forum_links_read" on public.forum_entity_links;
create policy "identiti_forum_links_read" on public.forum_entity_links for select
  using (brand_id is null or public.seed_visible('organisation', brand_id));
drop policy if exists "identiti_evidence_read" on public.platform_evidence_settings;
create policy "identiti_evidence_read" on public.platform_evidence_settings for select using (true);

grant select on
  public.organisation_videos,
  public.organisation_performance,
  public.organisation_strengths,
  public.organisation_ai_review_settings,
  public.organisation_ai_reviews,
  public.brand_products,
  public.product_project_uses,
  public.work_portfolio_items,
  public.supervisor_reviews,
  public.skill_passport_facts,
  public.forum_entity_links,
  public.platform_evidence_settings
to anon, authenticated;

-- ======== 20260905121000_identiti_seed.sql ========
-- Labelled IDENTITI demonstration: Aurum Habitat, one product brand, executive, carpenter.
-- Does not overwrite existing demo orgs. Hide with seed_data_enabled = false.

create or replace function public.seed_identiti_marketplace()
returns void
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  exec_id uuid := 'a0000000-0000-4000-8000-000000000011';
  carpenter_id uuid := 'a0000000-0000-4000-8000-000000000012';
  aurum_id uuid := 'b0000000-0000-4000-8000-000000000007';
  stone_id uuid := 'b0000000-0000-4000-8000-000000000008';
  sobha_id uuid := 'c0000000-0000-4000-8000-000000000005';
  villa_id uuid := 'c0000000-0000-4000-8000-000000000006';
  prod1 uuid := 'd1000000-0000-4000-8000-000000000001';
  prod2 uuid := 'd1000000-0000-4000-8000-000000000002';
  prod3 uuid := 'd1000000-0000-4000-8000-000000000003';
begin
  perform public.seed_auth_user(exec_id, 'seed-aditi@tatva.example', 'Aditi Menon', 'seed-aditi');
  perform public.seed_auth_user(carpenter_id, 'seed-ramesh@tatva.example', 'Ramesh Kulkarni', 'seed-ramesh');
  perform public.mark_seed('profile', exec_id);
  perform public.mark_seed('profile', carpenter_id);

  insert into public.organisations (
    id, slug, name, tagline, about, organisation_type, passport_kind, industry, city, state, locality,
    founded_year, team_size_label, website, created_by, legal_entity_name, gstin, gst_verified, kyc_verified,
    typical_value_min_inr, typical_value_max_inr, delivery_slots, design_lead_weeks, active_cities,
    design_capability, execution_capability, capability_chips, category_label, serving_regions,
    average_rating, verified_review_count
  ) values
    (
      aurum_id, 'aurum-habitat', 'Aurum Habitat', 'Turnkey interiors for homes that must last',
      'Demonstration service brand. Interior design and execution for apartments and villas. Not a live contractor listing.',
      'service_provider', 'service_brand', 'Interiors', 'Bengaluru', 'Karnataka', 'Indiranagar',
      2016, '50-200', 'https://example.invalid/aurum-habitat', exec_id, 'Aurum Habitat Private Limited (demo)',
      '29AAAAA0000A1Z5', true, true, 1500000, 18000000, 3, 4, 4, true, true,
      array['Turnkey interiors','Villa interiors','Material specification','Site QC'],
      'Interior contractor', 'Bengaluru, Mysuru, Hyderabad', 4.6, 18
    ),
    (
      stone_id, 'nandi-surfaces', 'Nandi Surfaces', 'Stone and tile for wet areas and facades',
      'Demonstration product brand. Natural stone and porcelain for residential interiors. Not a live catalogue.',
      'manufacturer', 'product_brand', 'Materials', 'Bengaluru', 'Karnataka', 'Peenya',
      2004, '200-500', 'https://example.invalid/nandi-surfaces', exec_id, 'Nandi Surfaces Private Limited (demo)',
      '29BBBBB0000B1Z5', true, true, null, null, null, null, 6, false, false,
      array['Porcelain','Natural stone','Wet-area systems'],
      'Material brand', 'South India', 4.4, 9
    )
  on conflict (id) do nothing;
  perform public.mark_seed('organisation', aurum_id);
  perform public.mark_seed('organisation', stone_id);

  update public.profiles set
    handle = 'seed-aditi', full_name = 'Aditi Menon',
    headline = 'Interiors director — villas and premium apartments',
    about = 'Leads design and delivery for turnkey homes. Demonstration profile — not a real person.',
    occupation_mode = 'white_collar', professional_title = 'designer',
    current_organisation_id = aurum_id, city = 'Bengaluru', state = 'Karnataka', locality = 'Indiranagar',
    languages = array['English','Kannada','Hindi'], preferred_work_locations = array['Bengaluru','Hyderabad'],
    availability_status = 'open_to_opportunities', arrangement = 'hybrid',
    preferred_roles = array['Interiors director'],
    identity_verified = true, employment_verified = true
  where id = exec_id;

  update public.profiles set
    handle = 'seed-ramesh', full_name = 'Ramesh Kulkarni',
    headline = 'Carpenter — joinery and site finishing',
    about = 'Site carpenter for wardrobes, panelling and door frames. Demonstration profile — not a real person.',
    occupation_mode = 'blue_collar', professional_title = 'skilled_trade', classification = 'gig_spot_worker',
    current_organisation_id = aurum_id, city = 'Bengaluru', state = 'Karnataka', locality = 'Mahadevapura',
    languages = array['Kannada','Hindi','English'], preferred_work_locations = array['Bengaluru'],
    availability_status = 'open_to_gigs', arrangement = 'on_site',
    preferred_roles = array['Carpenter'],
    identity_verified = true, trade_verified = true
  where id = carpenter_id;

  insert into public.network_projects (
    id, slug, name, summary, project_type, status, city, state, locality,
    client_organisation_id, main_contractor_id, verified, start_date, end_date,
    size_label, value_label, duration_label, youtube_url, youtube_duration, qc_notes, testimonial,
    customer_verified, cover_image_url
  ) values
    (
      sobha_id, 'sobha-royal-pavilion', 'Sobha Royal Pavilion',
      'Demonstration apartment interiors for a Bengaluru tower. Labelled sample data.',
      'interior', 'completed', 'Bengaluru', 'Karnataka', 'Sarjapur',
      aurum_id, aurum_id, true, '2024-01-10', '2024-11-20',
      '3 BHK · 1,860 sq ft', '₹42L interiors', '10 months',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ', '6:12',
      'Wet-area waterproofing photographed before tile. Demonstration QC note.',
      'Handover was on the agreed week. Demonstration testimonial.',
      true, 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=80'
    ),
    (
      villa_id, 'courtyard-villa', 'Courtyard Villa',
      'Demonstration villa interiors with courtyard joinery. Labelled sample data.',
      'villa', 'completed', 'Bengaluru', 'Karnataka', 'Whitefield',
      aurum_id, aurum_id, true, '2023-02-01', '2024-03-15',
      'Villa · 4,200 sq ft', '₹1.1Cr interiors', '13 months',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ', '8:40',
      'Teak moisture checks logged before polish. Demonstration QC note.',
      'The courtyard joinery is what we hired them for. Demonstration testimonial.',
      true, 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=80'
    )
  on conflict (id) do nothing;
  perform public.mark_seed('project', sobha_id);
  perform public.mark_seed('project', villa_id);

  insert into public.project_contributors (project_id, profile_id, organisation_id, role_title, contribution, opted_in)
  values
    (sobha_id, exec_id, aurum_id, 'Interiors director', 'Design and handover', true),
    (villa_id, exec_id, aurum_id, 'Interiors director', 'Villa programme', true),
    (villa_id, carpenter_id, aurum_id, 'Carpenter', 'Joinery and panelling', true)
  on conflict do nothing;

  insert into public.organisation_performance (organisation_id, on_time_pct, quality_rating, completed_projects, ongoing_projects, verification_state)
  values (aurum_id, 92, 4.6, 28, 4, 'self_declared')
  on conflict (organisation_id) do nothing;

  insert into public.organisation_strengths (organisation_id, title, metric_label, body)
  values
    (aurum_id, 'Material specification', '18 verified reviews mention this', 'Demonstration strength copied from labelled reviews.'),
    (aurum_id, 'Site finishing', 'QC notes on both featured projects', 'Demonstration strength. Not a live rating feed.')
  on conflict do nothing;

  insert into public.organisation_videos (organisation_id, kind, title, youtube_url, duration_label)
  values (aurum_id, 'walkthrough', 'Company showreel (demonstration)', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', '4:20')
  on conflict do nothing;

  insert into public.organisation_ai_review_settings (organisation_id, ai_review_source, ai_review_enabled, minimum_source_count)
  values
    (aurum_id, 'vantage_forum', true, 5),
    (stone_id, 'google_reviews', true, 5)
  on conflict (organisation_id) do nothing;

  insert into public.organisation_ai_reviews (
    organisation_id, source_label, source_kind, overall_sentiment_pct, strengths, concerns, themes,
    brand_response_rate, source_count, date_range_label, confidence_label, summary, source_href
  ) values
    (
      aurum_id, 'Source: Vantage Forum discussions', 'vantage_forum', 81,
      array['Material honesty','Site presence'], array['Lead time on imported stone'],
      array['Handover','Joinery'], 0.7, 12, 'Jan–Aug 2026', 'medium',
      'Demonstration AI pulse from labelled forum excerpts. Buyers praise site presence and material honesty. Lead times on imported stone come up often. This is not a live scrape.',
      '/forums'
    ),
    (
      stone_id, 'Source: Google Reviews', 'google_reviews', 74,
      array['Shade matching'], array['Crate damage'],
      array['Delivery'], 0.4, 2, '2026', 'low',
      'Stored demonstration summary. Public profile will hide this until the evidence threshold is met.',
      null
    )
  on conflict (organisation_id) do nothing;

  insert into public.brand_products (
    id, organisation_id, slug, name, application_family, category, description, indicative_price_label, warranty_label, unit_label
  ) values
    (prod1, stone_id, 'kota-honed-slab', 'Kota honed slab', 'Flooring', 'Natural stone', 'Demonstration Kota slab for wet-area floors.', 'Indicative ₹180 / sq ft', '1 year shade', 'sq ft'),
    (prod2, stone_id, 'matte-porcelain-600', 'Matte porcelain 600', 'Flooring', 'Porcelain', 'Demonstration porcelain for apartments.', 'Indicative ₹95 / sq ft', '5 year wear', 'sq ft'),
    (prod3, stone_id, 'fluted-cladding', 'Fluted cladding', 'Walls', 'Porcelain', 'Demonstration cladding for courtyards and feature walls.', 'Indicative ₹240 / sq ft', '5 year wear', 'sq ft')
  on conflict (id) do nothing;

  insert into public.work_portfolio_items (profile_id, kind, image_url, caption, work_category, location, product_used, supervisor_verified)
  values
    (carpenter_id, 'photo', 'https://images.unsplash.com/photo-1615873968403-89e068629265?auto=format&fit=crop&w=900&q=80', 'Wardrobe carcass before laminate', 'Joinery', 'Whitefield', 'BWR plywood', true),
    (carpenter_id, 'photo', 'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=900&q=80', 'Fluted wall panelling', 'Panelling', 'Sarjapur', 'Teak veneer', true),
    (carpenter_id, 'photo', 'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=900&q=80', 'Door frame after polish', 'Finishing', 'Whitefield', 'Teak', false)
  on conflict do nothing;

  insert into public.supervisor_reviews (profile_id, reviewer_name, reviewer_designation, company_name, verified_relationship, quality_rating, body)
  values (carpenter_id, 'Aditi Menon', 'Interiors director', 'Aurum Habitat (demo)', true, 4.7, 'Demonstration supervisor review. Site finishing was consistent on the villa package.')
  on conflict do nothing;

  insert into public.skill_passport_facts (profile_id, skill_name, proficiency, years_experience, verified_projects, tools_owned)
  values (carpenter_id, 'Site carpentry', 'advanced', 11, 2, array['Circular saw','Router','Domino'])
  on conflict do nothing;

  insert into public.forum_entity_links (entity_type, entity_id, brand_id, status)
  values
    ('service_brand', aurum_id, aurum_id, 'pending'),
    ('product_brand', stone_id, stone_id, 'pending')
  on conflict do nothing;
end;
$$;

revoke all on function public.seed_identiti_marketplace() from public;
grant execute on function public.seed_identiti_marketplace() to postgres;

-- demo data skipped: select public.seed_identiti_marketplace();

-- ======== 20260905130000_identiti_media_connect.sql ========
-- Connect IDENTITI demo rows with public photos, product uses, and older project covers.
-- All media is labelled demonstration data. Does not invent live Vantage threads.
-- gstin stays off the anonymous and authenticated column grants.

grant select (
  passport_kind, legal_entity_name, gst_verified, kyc_verified,
  typical_value_min_inr, typical_value_max_inr, delivery_slots, design_lead_weeks, active_cities,
  design_capability, execution_capability, capability_chips, category_label, serving_regions,
  public_rate_visible, average_rating, verified_review_count, manufacturer_or_importer
) on public.organisations to anon, authenticated;

create or replace function public.seed_identiti_media_connect()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  aurum_id uuid := 'b0000000-0000-4000-8000-000000000007';
  stone_id uuid := 'b0000000-0000-4000-8000-000000000008';
  o1 uuid := 'b0000000-0000-4000-8000-000000000001';
  o2 uuid := 'b0000000-0000-4000-8000-000000000002';
  o3 uuid := 'b0000000-0000-4000-8000-000000000003';
  o4 uuid := 'b0000000-0000-4000-8000-000000000004';
  o5 uuid := 'b0000000-0000-4000-8000-000000000005';
  o6 uuid := 'b0000000-0000-4000-8000-000000000006';
  sobha_id uuid := 'c0000000-0000-4000-8000-000000000005';
  villa_id uuid := 'c0000000-0000-4000-8000-000000000006';
  pr1 uuid := 'c0000000-0000-4000-8000-000000000001';
  pr2 uuid := 'c0000000-0000-4000-8000-000000000002';
  pr3 uuid := 'c0000000-0000-4000-8000-000000000003';
  pr4 uuid := 'c0000000-0000-4000-8000-000000000004';
  prod1 uuid := 'd1000000-0000-4000-8000-000000000001';
  prod2 uuid := 'd1000000-0000-4000-8000-000000000002';
  prod3 uuid := 'd1000000-0000-4000-8000-000000000003';
  exec_id uuid := 'a0000000-0000-4000-8000-000000000011';
  carpenter_id uuid := 'a0000000-0000-4000-8000-000000000012';
  p1 uuid := 'a0000000-0000-4000-8000-000000000001';
  p2 uuid := 'a0000000-0000-4000-8000-000000000002';
  p3 uuid := 'a0000000-0000-4000-8000-000000000003';
  p4 uuid := 'a0000000-0000-4000-8000-000000000004';
  p5 uuid := 'a0000000-0000-4000-8000-000000000005';
  p6 uuid := 'a0000000-0000-4000-8000-000000000006';
  p7 uuid := 'a0000000-0000-4000-8000-000000000007';
  p8 uuid := 'a0000000-0000-4000-8000-000000000008';
  p9 uuid := 'a0000000-0000-4000-8000-000000000009';
  p10 uuid := 'a0000000-0000-4000-8000-000000000010';
begin
  update public.organisations set
    cover_path = 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1400&q=80',
    logo_path = 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=200&q=80',
    category_label = coalesce(category_label, 'Interior contractor'),
    serving_regions = coalesce(serving_regions, 'Bengaluru, Mysuru, Hyderabad')
  where id = aurum_id;

  update public.organisations set
    cover_path = 'https://images.unsplash.com/photo-1615873968403-89e068629265?auto=format&fit=crop&w=1400&q=80',
    logo_path = 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=200&q=80',
    category_label = coalesce(category_label, 'Material brand'),
    serving_regions = coalesce(serving_regions, 'South India')
  where id = stone_id;

  update public.organisations set
    cover_path = case id
      when o1 then 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1400&q=80'
      when o2 then 'https://images.unsplash.com/photo-1541888946425-d81bb19240f5?auto=format&fit=crop&w=1400&q=80'
      when o3 then 'https://images.unsplash.com/photo-1497366811353-6870744d04b2?auto=format&fit=crop&w=1400&q=80'
      when o4 then 'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=1400&q=80'
      when o5 then 'https://images.unsplash.com/photo-1581094794329-c8112a89af12?auto=format&fit=crop&w=1400&q=80'
      when o6 then 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=1400&q=80'
    end,
    category_label = coalesce(category_label, case organisation_type
      when 'developer' then 'Campus developer'
      when 'subcontractor' then 'Structural contractor'
      when 'consultancy' then 'Design studio'
      when 'staffing_agency' then 'Crew partner'
      when 'service_provider' then 'Facilities operator'
      when 'manufacturer' then 'Building systems'
      else category_label
    end)
  where id in (o1, o2, o3, o4, o5, o6);

  update public.brand_products set photo_url = case id
    when prod1 then 'https://images.unsplash.com/photo-1615873968403-89e068629265?auto=format&fit=crop&w=1200&q=80'
    when prod2 then 'https://images.unsplash.com/photo-1615876234886-fd9a39fda97f?auto=format&fit=crop&w=1200&q=80'
    when prod3 then 'https://images.unsplash.com/photo-1600607687644-c7171b42498f?auto=format&fit=crop&w=1200&q=80'
  end
  where id in (prod1, prod2, prod3);

  update public.network_projects set
    cover_image_url = coalesce(cover_image_url, case id
      when pr1 then 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1400&q=80'
      when pr2 then 'https://images.unsplash.com/photo-1541888946425-d81bb19240f5?auto=format&fit=crop&w=1400&q=80'
      when pr3 then 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1400&q=80'
      when pr4 then 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=1400&q=80'
    end),
    value_label = coalesce(value_label, case id
      when pr1 then 'Campus block'
      when pr2 then 'Steel deck package'
      when pr3 then 'Studio refresh'
      when pr4 then 'Line commissioning'
    end),
    qc_notes = coalesce(qc_notes, 'Demonstration QC note. Photos are sample media, not a live site record.'),
    testimonial = coalesce(testimonial, 'Demonstration client note. Not a live endorsement.')
  where id in (pr1, pr2, pr3, pr4);

  insert into public.project_media (project_id, storage_path, caption, kind)
  select sobha_id, 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1400&q=80', 'Living room after handover (demo)', 'photo'
  where not exists (select 1 from public.project_media where project_id = sobha_id);
  insert into public.project_media (project_id, storage_path, caption, kind)
  select villa_id, 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1400&q=80', 'Courtyard joinery (demo)', 'photo'
  where not exists (select 1 from public.project_media where project_id = villa_id);
  insert into public.project_media (project_id, storage_path, caption, kind)
  select pr1, 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1400&q=80', 'Campus workplace (demo)', 'photo'
  where not exists (select 1 from public.project_media where project_id = pr1);

  insert into public.product_project_uses (product_id, project_id, installer_organisation_id, worker_profile_id, application, location, endorsement, verified)
  select prod1, villa_id, aurum_id, carpenter_id, 'Wet-area floors', 'Courtyard Villa bathrooms', 'Demonstration use. Kota laid after waterproofing photos.', true
  where not exists (select 1 from public.product_project_uses where product_id = prod1 and project_id = villa_id);
  insert into public.product_project_uses (product_id, project_id, installer_organisation_id, worker_profile_id, application, location, endorsement, verified)
  select prod2, sobha_id, aurum_id, exec_id, 'Apartment flooring', 'Sobha Royal Pavilion 3BHK', 'Demonstration use. Porcelain specified for living rooms.', true
  where not exists (select 1 from public.product_project_uses where product_id = prod2 and project_id = sobha_id);
  insert into public.product_project_uses (product_id, project_id, installer_organisation_id, worker_profile_id, application, location, endorsement, verified)
  select prod3, villa_id, aurum_id, carpenter_id, 'Feature wall', 'Courtyard Villa courtyard', 'Demonstration use. Fluted cladding on the courtyard wall.', true
  where not exists (select 1 from public.product_project_uses where product_id = prod3 and project_id = villa_id);

  update public.profiles set
    avatar_path = case id
      when exec_id then 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=400&q=80'
      when carpenter_id then 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80'
      when p1 then 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=400&q=80'
      when p2 then 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&q=80'
      when p3 then 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=400&q=80'
      when p4 then 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=400&q=80'
      when p5 then 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?auto=format&fit=crop&w=400&q=80'
      when p6 then 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=400&q=80'
      when p7 then 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=80'
      when p8 then 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=400&q=80'
      when p9 then 'https://images.unsplash.com/photo-1544723795-3fb6469f5b39?auto=format&fit=crop&w=400&q=80'
      when p10 then 'https://images.unsplash.com/photo-1487412720507-e7ab37603c6f?auto=format&fit=crop&w=400&q=80'
    end,
    cover_path = coalesce(cover_path, case occupation_mode
      when 'blue_collar' then 'https://images.unsplash.com/photo-1541888946425-d81bb19240f5?auto=format&fit=crop&w=1400&q=80'
      when 'contractor' then 'https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=1400&q=80'
      else 'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1400&q=80'
    end)
  where id in (exec_id, carpenter_id, p1, p2, p3, p4, p5, p6, p7, p8, p9, p10);

  insert into public.work_portfolio_items (profile_id, kind, image_url, caption, work_category, location, product_used, supervisor_verified)
  select p3, 'photo', 'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=900&q=80', 'Campus electrical board (demo)', 'Electrical', 'Whitefield', null, true
  where not exists (select 1 from public.work_portfolio_items where profile_id = p3 and caption = 'Campus electrical board (demo)');
  insert into public.work_portfolio_items (profile_id, kind, image_url, caption, work_category, location, product_used, supervisor_verified)
  select p6, 'photo', 'https://images.unsplash.com/photo-1541888946425-d81bb19240f5?auto=format&fit=crop&w=900&q=80', 'Site welding pass (demo)', 'Welding', 'Vashi', null, true
  where not exists (select 1 from public.work_portfolio_items where profile_id = p6 and caption = 'Site welding pass (demo)');
  insert into public.work_portfolio_items (profile_id, kind, image_url, caption, work_category, location, product_used, supervisor_verified)
  select p7, 'photo', 'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=900&q=80', 'Office fit-out after paint (demo)', 'Interiors', 'Kalyani Nagar', null, true
  where not exists (select 1 from public.work_portfolio_items where profile_id = p7 and caption = 'Office fit-out after paint (demo)');
  insert into public.work_portfolio_items (profile_id, kind, image_url, caption, work_category, location, product_used, supervisor_verified)
  select p9, 'photo', 'https://images.unsplash.com/photo-1581094794329-c8112a89af12?auto=format&fit=crop&w=900&q=80', 'Toolbox talk on line (demo)', 'HSE', 'Chakan', null, true
  where not exists (select 1 from public.work_portfolio_items where profile_id = p9 and caption = 'Toolbox talk on line (demo)');
end;
$$;

revoke all on function public.seed_identiti_media_connect() from public;
grant execute on function public.seed_identiti_media_connect() to postgres;

-- demo data skipped: select public.seed_identiti_media_connect();

-- ======== 20260905140000_identiti_ui_media_repair.sql ========
-- Replace seed Unsplash URLs that now 404, and keep IDENTITI columns readable.
-- gstin stays off anonymous and authenticated column grants.

grant select (
  passport_kind, legal_entity_name, gst_verified, kyc_verified,
  typical_value_min_inr, typical_value_max_inr, delivery_slots, design_lead_weeks, active_cities,
  design_capability, execution_capability, capability_chips, category_label, serving_regions,
  public_rate_visible, average_rating, verified_review_count, manufacturer_or_importer
) on public.organisations to anon, authenticated;

update public.organisations
set cover_path = replace(
  cover_path,
  'https://images.unsplash.com/photo-1615971677499-5467cb89d40f',
  'https://images.unsplash.com/photo-1615873968403-89e068629265'
)
where cover_path like '%photo-1615971677499-5467cb89d40f%';

update public.organisations
set cover_path = replace(
  cover_path,
  'https://images.unsplash.com/photo-1504307651254-35680f356988',
  'https://images.unsplash.com/photo-1541888946425-d81bb19240f5'
)
where cover_path like '%photo-1504307651254-35680f356988%';

update public.brand_products
set photo_url = replace(
  photo_url,
  'https://images.unsplash.com/photo-1615971677499-5467cb89d40f',
  'https://images.unsplash.com/photo-1615873968403-89e068629265'
)
where photo_url like '%photo-1615971677499-5467cb89d40f%';

update public.profiles
set cover_path = replace(
  cover_path,
  'https://images.unsplash.com/photo-1504307651254-35680f356988',
  'https://images.unsplash.com/photo-1541888946425-d81bb19240f5'
)
where cover_path like '%photo-1504307651254-35680f356988%';

update public.work_portfolio_items
set image_url = replace(
  image_url,
  'https://images.unsplash.com/photo-1504307651254-35680f356988',
  'https://images.unsplash.com/photo-1541888946425-d81bb19240f5'
)
where image_url like '%photo-1504307651254-35680f356988%';

-- ======== 20260907120000_identiti_self_service.sql ========
-- Owner writes for claimed evidence, staff application access, and feed media.

grant insert, update, delete on public.work_portfolio_items, public.skill_passport_facts to authenticated;

drop policy if exists "identiti_portfolio_owner_insert" on public.work_portfolio_items;
create policy "identiti_portfolio_owner_insert"
  on public.work_portfolio_items for insert
  with check (
    profile_id = auth.uid()
    and supervisor_verified = false
    and brand_verified = false
  );

drop policy if exists "identiti_portfolio_owner_update" on public.work_portfolio_items;
create policy "identiti_portfolio_owner_update"
  on public.work_portfolio_items for update
  using (profile_id = auth.uid())
  with check (
    profile_id = auth.uid()
    and supervisor_verified = false
    and brand_verified = false
  );

drop policy if exists "identiti_portfolio_owner_delete" on public.work_portfolio_items;
create policy "identiti_portfolio_owner_delete"
  on public.work_portfolio_items for delete
  using (profile_id = auth.uid());

drop policy if exists "identiti_skill_facts_owner_insert" on public.skill_passport_facts;
create policy "identiti_skill_facts_owner_insert"
  on public.skill_passport_facts for insert
  with check (profile_id = auth.uid() and verified_projects = 0);

drop policy if exists "identiti_skill_facts_owner_update" on public.skill_passport_facts;
create policy "identiti_skill_facts_owner_update"
  on public.skill_passport_facts for update
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid() and verified_projects = 0);

drop policy if exists "identiti_skill_facts_owner_delete" on public.skill_passport_facts;
create policy "identiti_skill_facts_owner_delete"
  on public.skill_passport_facts for delete
  using (profile_id = auth.uid());

drop policy if exists "post_media_author_insert" on public.post_media;
create policy "post_media_author_insert"
  on public.post_media for insert
  with check (
    exists (
      select 1 from public.posts p
      where p.id = post_id and p.author_profile_id = auth.uid()
    )
  );

drop policy if exists "orgs_update_staff" on public.organisations;
create policy "orgs_update_staff"
  on public.organisations for update
  using (public.is_org_staff(id));

drop policy if exists "job_apps_recruiter_read" on public.job_applications;
create policy "job_apps_recruiter_read"
  on public.job_applications for select
  using (
    exists (
      select 1 from public.job_posts j
      where j.id = job_id and public.is_org_staff(j.organisation_id)
    )
  );

drop policy if exists "job_apps_recruiter_update" on public.job_applications;
create policy "job_apps_recruiter_update"
  on public.job_applications for update
  using (
    exists (
      select 1 from public.job_posts j
      where j.id = job_id and public.is_org_staff(j.organisation_id)
    )
  );

drop policy if exists "gig_apps_recruiter_read" on public.gig_applications;
create policy "gig_apps_recruiter_read"
  on public.gig_applications for select
  using (
    exists (
      select 1 from public.gig_posts g
      where g.id = gig_id and public.is_org_staff(g.organisation_id)
    )
  );

drop policy if exists "gig_apps_recruiter_update" on public.gig_applications;
create policy "gig_apps_recruiter_update"
  on public.gig_applications for update
  using (
    exists (
      select 1 from public.gig_posts g
      where g.id = gig_id and public.is_org_staff(g.organisation_id)
    )
  );

drop policy if exists "services_write_staff" on public.organisation_services;
create policy "services_write_staff"
  on public.organisation_services for all
  using (public.is_org_staff(organisation_id))
  with check (public.is_org_staff(organisation_id));

drop policy if exists "org_creds_write_staff" on public.organisation_credentials;
create policy "org_creds_write_staff"
  on public.organisation_credentials for all
  using (public.is_org_staff(organisation_id))
  with check (public.is_org_staff(organisation_id));

-- ======== 20260907140000_identiti_product_complete.sql ========
-- Product-complete: profile repair, onboarding, education, evidence, privacy, applications.

-- ---------------------------------------------------------------------------
-- Repair missing profile rows for authenticated users
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  generated_handle text;
begin
  generated_handle := 'u-' || substr(replace(new.id::text, '-', ''), 1, 12);
  insert into public.profiles (id, handle, full_name)
  values (
    new.id,
    generated_handle,
    coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), 'New professional')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create or replace function public.ensure_own_profile()
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  result public.profiles;
  generated_handle text;
  display_name text;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;
  select * into result from public.profiles where id = auth.uid();
  if found then
    return result;
  end if;
  generated_handle := 'u-' || substr(replace(auth.uid()::text, '-', ''), 1, 12);
  select coalesce(nullif(raw_user_meta_data->>'full_name', ''), 'New professional')
    into display_name
  from auth.users
  where id = auth.uid();
  insert into public.profiles (id, handle, full_name)
  values (auth.uid(), generated_handle, coalesce(display_name, 'New professional'))
  on conflict (id) do update set full_name = public.profiles.full_name
  returning * into result;
  return result;
end;
$$;

revoke all on function public.ensure_own_profile() from public;
grant execute on function public.ensure_own_profile() to authenticated;

-- ---------------------------------------------------------------------------
-- Profile depth + privacy + notifications + onboarding
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists onboarding_completed_at timestamptz,
  add column if not exists years_experience integer,
  add column if not exists specialisation text,
  add column if not exists industries_served text[] not null default '{}',
  add column if not exists professional_interests text[] not null default '{}',
  add column if not exists activity_visible_to text not null default 'public',
  add column if not exists connections_visible_to text not null default 'public',
  add column if not exists availability_visible_to text not null default 'public',
  add column if not exists projects_visible_to text not null default 'public',
  add column if not exists experience_visible_to text not null default 'public',
  add column if not exists notify_connections boolean not null default true,
  add column if not exists notify_messages boolean not null default true,
  add column if not exists notify_applications boolean not null default true,
  add column if not exists notify_social boolean not null default true,
  add column if not exists notify_organisation boolean not null default true;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_activity_visible_to_check') then
    alter table public.profiles add constraint profiles_activity_visible_to_check
      check (activity_visible_to in ('public', 'connections', 'recruiters', 'private'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_connections_visible_to_check') then
    alter table public.profiles add constraint profiles_connections_visible_to_check
      check (connections_visible_to in ('public', 'connections', 'recruiters', 'private'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_availability_visible_to_check') then
    alter table public.profiles add constraint profiles_availability_visible_to_check
      check (availability_visible_to in ('public', 'connections', 'recruiters', 'private'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_projects_visible_to_check') then
    alter table public.profiles add constraint profiles_projects_visible_to_check
      check (projects_visible_to in ('public', 'connections', 'recruiters', 'private'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'profiles_experience_visible_to_check') then
    alter table public.profiles add constraint profiles_experience_visible_to_check
      check (experience_visible_to in ('public', 'connections', 'recruiters', 'private'));
  end if;
end $$;

alter table public.profile_skills
  add column if not exists years_experience numeric,
  add column if not exists category text;

alter table public.profile_services
  add column if not exists category text,
  add column if not exists pricing_model text;

-- ---------------------------------------------------------------------------
-- Education
-- ---------------------------------------------------------------------------
create table if not exists public.profile_education (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  institution text not null,
  qualification text,
  course text,
  field_of_study text,
  start_date date,
  end_date date,
  credential_id_public text,
  evidence_document_id uuid references public.profile_documents (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists profile_education_updated_at on public.profile_education;
create trigger profile_education_updated_at
before update on public.profile_education
for each row execute function public.set_updated_at();

alter table public.profile_education enable row level security;

drop policy if exists "education_public_read" on public.profile_education;
create policy "education_public_read"
  on public.profile_education for select
  using (true);

drop policy if exists "education_owner_write" on public.profile_education;
create policy "education_owner_write"
  on public.profile_education for all
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

grant select on public.profile_education to anon, authenticated;
grant insert, update, delete on public.profile_education to authenticated;

-- ---------------------------------------------------------------------------
-- Evidence items (claim ↔ proof)
-- ---------------------------------------------------------------------------
create table if not exists public.evidence_items (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  claim_kind text not null check (claim_kind in (
    'skill', 'experience', 'project', 'certification', 'education', 'service', 'portfolio'
  )),
  claim_id uuid,
  document_id uuid references public.profile_documents (id) on delete set null,
  media_path text,
  note text,
  verification_state text not null default 'self_declared',
  created_at timestamptz not null default now()
);

alter table public.evidence_items enable row level security;

drop policy if exists "evidence_public_read" on public.evidence_items;
create policy "evidence_public_read"
  on public.evidence_items for select
  using (document_id is null);

drop policy if exists "evidence_owner_all" on public.evidence_items;
create policy "evidence_owner_all"
  on public.evidence_items for all
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

grant select on public.evidence_items to anon, authenticated;
grant insert, update, delete on public.evidence_items to authenticated;

-- ---------------------------------------------------------------------------
-- Project views (real analytics)
-- ---------------------------------------------------------------------------
create table if not exists public.project_views (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.network_projects (id) on delete cascade,
  viewer_profile_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists project_views_project_idx on public.project_views (project_id, created_at desc);

alter table public.project_views enable row level security;

drop policy if exists "project_views_insert" on public.project_views;
create policy "project_views_insert"
  on public.project_views for insert
  with check (viewer_profile_id is null or viewer_profile_id = auth.uid());

drop policy if exists "project_views_read" on public.project_views;
create policy "project_views_read"
  on public.project_views for select
  using (
    viewer_profile_id = auth.uid()
    or exists (
      select 1 from public.project_contributors c
      where c.project_id = project_views.project_id and c.profile_id = auth.uid()
    )
  );

grant select, insert on public.project_views to authenticated;
grant insert on public.project_views to anon;

-- ---------------------------------------------------------------------------
-- Connections: one relationship per pair
-- ---------------------------------------------------------------------------
delete from public.connections a
using public.connections b
where a.id > b.id
  and least(a.requester_id, a.addressee_id) = least(b.requester_id, b.addressee_id)
  and greatest(a.requester_id, a.addressee_id) = greatest(b.requester_id, b.addressee_id);

create unique index if not exists connections_undirected_unique
  on public.connections (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

-- ---------------------------------------------------------------------------
-- Author can delete own posts
-- ---------------------------------------------------------------------------
drop policy if exists "posts_author_delete" on public.posts;
create policy "posts_author_delete"
  on public.posts for delete
  using (author_profile_id = auth.uid());

drop policy if exists "posts_author_update" on public.posts;
create policy "posts_author_update"
  on public.posts for update
  using (author_profile_id = auth.uid())
  with check (author_profile_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Privacy helpers for public_profiles
-- ---------------------------------------------------------------------------
create or replace function public.are_connected(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    a is not null and b is not null
    and auth.uid() is not null
    and (auth.uid() = a or auth.uid() = b)
    and exists (
      select 1 from public.connections
      where status = 'accepted'
        and (
          (requester_id = a and addressee_id = b)
          or (requester_id = b and addressee_id = a)
        )
    );
$$;

create or replace function public.viewer_is_recruiter()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.organisation_members
    where profile_id = auth.uid()
      and invite_status = 'active'
      and org_role in ('owner', 'admin', 'recruiter')
  );
$$;

create or replace function public.audience_allows(audience text, owner_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    owner_id = auth.uid()
    or audience is null
    or audience = 'public'
    or (audience = 'connections' and public.are_connected(owner_id, auth.uid()))
    or (audience = 'recruiters' and (public.viewer_is_recruiter() or public.are_connected(owner_id, auth.uid())))
    or (audience in ('private', 'none') and owner_id = auth.uid());
$$;

revoke all on function public.are_connected(uuid, uuid) from public;
revoke all on function public.viewer_is_recruiter() from public;
revoke all on function public.audience_allows(text, uuid) from public;
grant execute on function public.are_connected(uuid, uuid) to anon, authenticated;
grant execute on function public.viewer_is_recruiter() to anon, authenticated;
grant execute on function public.audience_allows(text, uuid) to anon, authenticated;

drop view if exists public.public_profiles;
create view public.public_profiles
with (security_invoker = true)
as
select
  id,
  handle,
  full_name,
  headline,
  case when public.audience_allows(about_visible_to, id) then about else null end as about,
  avatar_path,
  cover_path,
  occupation_mode,
  professional_title,
  classification,
  worker_passport_id,
  current_organisation_id,
  case when public.audience_allows(location_visible_to, id) then city else null end as city,
  case when public.audience_allows(location_visible_to, id) then state else null end as state,
  country,
  case when public.audience_allows(location_visible_to, id) then locality else null end as locality,
  languages,
  case when public.audience_allows(location_visible_to, id) then preferred_work_locations else '{}'::text[] end as preferred_work_locations,
  work_preference,
  case when public.audience_allows(availability_visible_to, id) then availability_status else 'not_looking' end as availability_status,
  willing_to_relocate,
  willing_to_travel,
  arrangement,
  preferred_roles,
  preferred_cities,
  preferred_radius_km,
  shift_preference,
  notice_period,
  email_visible_to,
  website,
  about_visible_to,
  location_visible_to,
  activity_visible_to,
  connections_visible_to,
  availability_visible_to,
  projects_visible_to,
  experience_visible_to,
  years_experience,
  specialisation,
  industries_served,
  professional_interests,
  identity_verified,
  employment_verified,
  trade_verified,
  created_at,
  updated_at
from public.profiles;

grant select on public.public_profiles to anon, authenticated;

create index if not exists profiles_city_idx on public.profiles (city);
create index if not exists profiles_occupation_idx on public.profiles (occupation_mode);
create index if not exists profile_education_profile_idx on public.profile_education (profile_id);
create index if not exists evidence_items_profile_idx on public.evidence_items (profile_id, claim_kind);

-- ======== 20260907160000_identiti_production_hardening.sql ========
-- Production hardening: onboarding progress, current roles, evidence visibility, indexes.

alter table public.profiles
  add column if not exists onboarding_step integer not null default 0;

alter table public.professional_experiences
  add column if not exists is_current boolean not null default false;

update public.professional_experiences
set is_current = true
where is_current = false and end_date is null;

alter table public.evidence_items
  add column if not exists is_public boolean not null default true;

drop policy if exists "evidence_public_read" on public.evidence_items;
create policy "evidence_public_read"
  on public.evidence_items for select
  using (
    document_id is null
    and is_public = true
  );

drop policy if exists "evidence_owner_all" on public.evidence_items;
create policy "evidence_owner_all"
  on public.evidence_items for all
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

create index if not exists job_applications_job_idx on public.job_applications (job_id);
create index if not exists gig_applications_gig_idx on public.gig_applications (gig_id);
create index if not exists job_posts_org_idx on public.job_posts (organisation_id);
create index if not exists gig_posts_org_idx on public.gig_posts (organisation_id);
create index if not exists project_views_viewer_idx on public.project_views (viewer_profile_id);
create index if not exists professional_experiences_profile_idx on public.professional_experiences (profile_id, start_date desc);
create index if not exists messages_conversation_created_idx on public.messages (conversation_id, created_at);
create index if not exists notifications_profile_created_idx on public.notifications (profile_id, created_at desc);

-- ======== 20260907180000_identiti_integrity.sql ========
-- Integrity: privacy RLS, notification prefs, search appearance attribution, media indexes.

alter table public.posts
  add column if not exists youtube_url text;

alter table public.search_appearances
  add column if not exists searcher_profile_id uuid references public.profiles (id) on delete set null;

create index if not exists search_appearances_profile_created_idx
  on public.search_appearances (profile_id, created_at desc);

create index if not exists search_appearances_searcher_idx
  on public.search_appearances (searcher_profile_id, created_at desc);

delete from public.profile_views a
using public.profile_views b
where a.ctid < b.ctid
  and a.viewer_profile_id is not null
  and a.viewed_profile_id = b.viewed_profile_id
  and a.viewer_profile_id = b.viewer_profile_id
  and (a.created_at at time zone 'UTC')::date = (b.created_at at time zone 'UTC')::date;

create unique index if not exists profile_views_daily_unique -- UTC day: a bare timestamptz::date cast is not immutable and cannot be indexed
  on public.profile_views (viewed_profile_id, viewer_profile_id, ((created_at at time zone 'UTC')::date))
  where viewer_profile_id is not null;

-- ---------------------------------------------------------------------------
-- Notification delivery honours owner preferences
-- ---------------------------------------------------------------------------
create or replace function public.notify_profile(
  target uuid,
  kind text,
  title text,
  body text default null,
  href text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  allowed boolean := true;
  prefs record;
begin
  if target is null or target = auth.uid() then
    return;
  end if;

  select
    notify_connections,
    notify_messages,
    notify_applications,
    notify_social,
    notify_organisation
  into prefs
  from public.profiles
  where id = target;

  if found then
    if kind in ('connection', 'follow') then
      allowed := prefs.notify_connections;
    elsif kind in ('message', 'enquiry') then
      allowed := prefs.notify_messages;
    elsif kind in ('application') then
      allowed := prefs.notify_applications;
    elsif kind in ('comment', 'reaction', 'recommendation', 'recommendation_request', 'mention') then
      allowed := prefs.notify_social;
    elsif kind in ('organisation', 'org_invite', 'invite') then
      allowed := prefs.notify_organisation;
    end if;
  end if;

  if not allowed then
    return;
  end if;

  insert into public.notifications (profile_id, kind, title, body, href)
  values (target, kind, title, body, href);
end;
$$;

revoke all on function public.notify_profile(uuid, text, text, text, text) from public;
grant execute on function public.notify_profile(uuid, text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Search appearances: authenticated, attributed, de-duplicated
-- ---------------------------------------------------------------------------
create or replace function public.record_search_appearances(profile_ids uuid[], search_query text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  pid uuid;
  q text;
begin
  if auth.uid() is null or profile_ids is null then
    return;
  end if;
  q := left(coalesce(search_query, ''), 120);
  foreach pid in array profile_ids[1:12]
  loop
    if pid is null or pid = auth.uid() then
      continue;
    end if;
    if exists (
      select 1
      from public.search_appearances
      where profile_id = pid
        and searcher_profile_id = auth.uid()
        and coalesce(query, '') = q
        and created_at > now() - interval '24 hours'
    ) then
      continue;
    end if;
    insert into public.search_appearances (profile_id, query, searcher_profile_id)
    values (pid, nullif(q, ''), auth.uid());
  end loop;
end;
$$;

revoke all on function public.record_search_appearances(uuid[], text) from public;
grant execute on function public.record_search_appearances(uuid[], text) to authenticated;

drop policy if exists "search_appearances_insert" on public.search_appearances;
create policy "search_appearances_insert"
  on public.search_appearances for insert
  to authenticated
  with check (searcher_profile_id = auth.uid() and searcher_profile_id is not null);

revoke insert on public.search_appearances from anon;
grant insert on public.search_appearances to authenticated;

-- ---------------------------------------------------------------------------
-- Privacy: experiences, activity, project associations, connections
-- ---------------------------------------------------------------------------
drop policy if exists "experience_read" on public.professional_experiences;
create policy "experience_read"
  on public.professional_experiences for select
  using (
    public.seed_visible('experience', id)
    and (
      profile_id = auth.uid()
      or exists (
        select 1 from public.profiles p
        where p.id = professional_experiences.profile_id
          and public.audience_allows(p.experience_visible_to, p.id)
      )
    )
  );

drop policy if exists "posts_read" on public.posts;
create policy "posts_read"
  on public.posts for select
  using (
    public.seed_visible('post', id)
    and (hidden_at is null or author_profile_id = auth.uid())
    and (
      author_profile_id is null
      or author_profile_id = auth.uid()
      or exists (
        select 1 from public.profiles p
        where p.id = posts.author_profile_id
          and public.audience_allows(p.activity_visible_to, p.id)
      )
    )
  );

drop policy if exists "contributors_read_opted" on public.project_contributors;
create policy "contributors_read_opted"
  on public.project_contributors for select
  using (
    (opted_in = true or profile_id = auth.uid())
    and public.seed_visible('contributor', id)
    and (
      profile_id = auth.uid()
      or exists (
        select 1 from public.profiles p
        where p.id = project_contributors.profile_id
          and public.audience_allows(p.projects_visible_to, p.id)
      )
    )
  );

drop policy if exists "connections_read_involved" on public.connections;
drop policy if exists "connections_read" on public.connections;
create policy "connections_read"
  on public.connections for select
  using (
    requester_id = auth.uid()
    or addressee_id = auth.uid()
    or (
      status = 'accepted'
      and (
        exists (
          select 1 from public.profiles p
          where p.id = connections.requester_id
            and public.audience_allows(p.connections_visible_to, p.id)
        )
        or exists (
          select 1 from public.profiles p
          where p.id = connections.addressee_id
            and public.audience_allows(p.connections_visible_to, p.id)
        )
      )
    )
  );

create index if not exists posts_created_idx on public.posts (created_at desc) where hidden_at is null;
create index if not exists messages_conversation_created_idx on public.messages (conversation_id, created_at desc);
create index if not exists connections_status_idx on public.connections (status, addressee_id);

-- ======== 20260907180000_profile_owner_grants.sql ========
-- Owner-writable profile columns added after the original column grants.
-- Without these, onboarding / privacy / notification saves fail with schema-cache errors.

alter table public.profiles
  add column if not exists onboarding_completed_at timestamptz,
  add column if not exists onboarding_step integer not null default 0,
  add column if not exists years_experience integer,
  add column if not exists specialisation text,
  add column if not exists industries_served text[] not null default '{}',
  add column if not exists professional_interests text[] not null default '{}',
  add column if not exists activity_visible_to text not null default 'public',
  add column if not exists connections_visible_to text not null default 'public',
  add column if not exists availability_visible_to text not null default 'public',
  add column if not exists projects_visible_to text not null default 'public',
  add column if not exists experience_visible_to text not null default 'public',
  add column if not exists notify_connections boolean not null default true,
  add column if not exists notify_messages boolean not null default true,
  add column if not exists notify_applications boolean not null default true,
  add column if not exists notify_social boolean not null default true,
  add column if not exists notify_organisation boolean not null default true;

alter table public.professional_experiences
  add column if not exists is_current boolean not null default false;

alter table public.evidence_items
  add column if not exists is_public boolean not null default true;

-- Public identity fields used by public_profiles (security_invoker).
grant select (
  specialisation,
  years_experience,
  industries_served,
  professional_interests,
  activity_visible_to,
  connections_visible_to,
  availability_visible_to,
  projects_visible_to,
  experience_visible_to
) on public.profiles to anon, authenticated;

-- Owner-only progress and notification preferences.
grant select (
  onboarding_step,
  onboarding_completed_at,
  notify_connections,
  notify_messages,
  notify_applications,
  notify_social,
  notify_organisation
) on public.profiles to authenticated;

grant update (
  specialisation,
  years_experience,
  industries_served,
  professional_interests,
  activity_visible_to,
  connections_visible_to,
  availability_visible_to,
  projects_visible_to,
  experience_visible_to,
  onboarding_step,
  onboarding_completed_at,
  notify_connections,
  notify_messages,
  notify_applications,
  notify_social,
  notify_organisation
) on public.profiles to authenticated;

-- Prevent self-connections at the database layer.
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'connections_no_self'
  ) then
    alter table public.connections
      add constraint connections_no_self check (requester_id <> addressee_id);
  end if;
end $$;

create or replace function public.existing_person_conversation(other_id uuid)
returns uuid
language sql
stable
security invoker
set search_path = public
as $$
  select me.conversation_id
  from public.conversation_members me
  join public.conversation_members peer on peer.conversation_id = me.conversation_id
  join public.conversations c on c.id = me.conversation_id
  where me.profile_id = auth.uid()
    and peer.profile_id = other_id
    and coalesce(c.kind, 'person') = 'person'
  limit 1;
$$;

revoke all on function public.existing_person_conversation(uuid) from public;
grant execute on function public.existing_person_conversation(uuid) to authenticated;

create or replace function public.unread_message_counts()
returns table (conversation_id uuid, unread bigint)
language sql
stable
security invoker
set search_path = public
as $$
  select m.conversation_id, count(*)::bigint as unread
  from public.messages m
  join public.conversation_members cm on cm.conversation_id = m.conversation_id
  where cm.profile_id = auth.uid()
    and m.sender_id <> auth.uid()
    and m.read_at is null
  group by m.conversation_id;
$$;

revoke all on function public.unread_message_counts() from public;
grant execute on function public.unread_message_counts() to authenticated;

-- ======== 20260907200000_identiti_security_repair.sql ========
-- Security repair: conversation IDOR, GSTIN grants, application withdraw,
-- staff job/gig updates, connection accept, message body protection.

-- ---------------------------------------------------------------------------
-- GSTIN and other operator-only organisation columns
-- Table-level SELECT on organisations still included gstin for authenticated.
-- ---------------------------------------------------------------------------
revoke select on public.organisations from anon, authenticated;

grant select (
  id, slug, name, tagline, about, organisation_type, industry,
  city, state, country, locality, founded_year, team_size_label, website,
  logo_path, cover_path, public_phone, public_email, office_locality, service_areas,
  created_at, updated_at,
  passport_kind, legal_entity_name, gst_verified, kyc_verified,
  typical_value_min_inr, typical_value_max_inr, delivery_slots, design_lead_weeks, active_cities,
  design_capability, execution_capability, capability_chips, category_label, serving_regions,
  public_rate_visible, average_rating, verified_review_count, manufacturer_or_importer
) on public.organisations to anon, authenticated;

grant select (created_by) on public.organisations to authenticated;

-- ---------------------------------------------------------------------------
-- Conversations: cannot join by guessing a UUID
-- ---------------------------------------------------------------------------
drop policy if exists "conversation_members_insert_self" on public.conversation_members;
drop policy if exists "conversation_members_insert_peer" on public.conversation_members;
drop policy if exists "conversation_members_insert_first" on public.conversation_members;

create policy "conversation_members_insert_first"
  on public.conversation_members for insert
  with check (
    profile_id = auth.uid()
    and not exists (
      select 1 from public.conversation_members m
      where m.conversation_id = conversation_members.conversation_id
    )
  );

create policy "conversation_members_insert_peer"
  on public.conversation_members for insert
  with check (
    profile_id <> auth.uid()
    and exists (
      select 1 from public.conversation_members m
      where m.conversation_id = conversation_members.conversation_id
        and m.profile_id = auth.uid()
    )
    and (
      select count(*) from public.conversation_members m2
      where m2.conversation_id = conversation_members.conversation_id
    ) = 1
  );

drop policy if exists "conversations_member_update" on public.conversations;
create policy "conversations_member_update"
  on public.conversations for update
  using (
    exists (
      select 1 from public.conversation_members m
      where m.conversation_id = conversations.id and m.profile_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.conversation_members m
      where m.conversation_id = conversations.id and m.profile_id = auth.uid()
    )
  );

revoke update on public.conversations from authenticated;
grant update (
  kind, title, job_id, gig_id, organisation_id, service_id, linked_profile_id
) on public.conversations to authenticated;

revoke update on public.messages from authenticated;
grant update (read_at) on public.messages to authenticated;

-- ---------------------------------------------------------------------------
-- Atomic 1:1 conversation start (bypasses insert race, not membership IDOR)
-- ---------------------------------------------------------------------------
create or replace function public.start_direct_conversation(other_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  existing uuid;
  new_id uuid;
  peer_name text;
begin
  if me is null then
    raise exception 'Sign in to continue.';
  end if;
  if other_id is null or other_id = me then
    raise exception 'You cannot message yourself.';
  end if;
  if exists (
    select 1 from public.profile_blocks
    where (blocker_id = me and blocked_id = other_id)
       or (blocker_id = other_id and blocked_id = me)
  ) then
    raise exception 'Messaging is not available with this person.';
  end if;
  if not exists (select 1 from public.profiles p where p.id = other_id) then
    raise exception 'That person is no longer available.';
  end if;

  select c.id into existing
  from public.conversations c
  join public.conversation_members a
    on a.conversation_id = c.id and a.profile_id = me
  join public.conversation_members b
    on b.conversation_id = c.id and b.profile_id = other_id
  where c.kind = 'person'
    and not exists (
      select 1 from public.conversation_members extra
      where extra.conversation_id = c.id
        and extra.profile_id not in (me, other_id)
    )
  limit 1;

  if existing is not null then
    return existing;
  end if;

  select full_name into peer_name from public.profiles where id = other_id;
  new_id := gen_random_uuid();
  insert into public.conversations (id, kind, title)
  values (new_id, 'person', coalesce(peer_name, 'Conversation'));
  insert into public.conversation_members (conversation_id, profile_id)
  values (new_id, me), (new_id, other_id);
  return new_id;
end;
$$;

revoke all on function public.start_direct_conversation(uuid) from public;
grant execute on function public.start_direct_conversation(uuid) to authenticated;

create or replace function public.conversation_previews(ids uuid[])
returns table (conversation_id uuid, body text, created_at timestamptz)
language sql
stable
security invoker
set search_path = public
as $$
  select distinct on (m.conversation_id)
    m.conversation_id,
    m.body,
    m.created_at
  from public.messages m
  where m.conversation_id = any(ids)
  order by m.conversation_id, m.created_at desc;
$$;

revoke all on function public.conversation_previews(uuid[]) from public;
grant execute on function public.conversation_previews(uuid[]) to authenticated;

-- ---------------------------------------------------------------------------
-- Connections: only the addressee can accept/decline
-- ---------------------------------------------------------------------------
delete from public.connections a
using public.connections b
where a.ctid < b.ctid
  and least(a.requester_id, a.addressee_id) = least(b.requester_id, b.addressee_id)
  and greatest(a.requester_id, a.addressee_id) = greatest(b.requester_id, b.addressee_id);

create unique index if not exists connections_pair_unique
  on public.connections (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

drop policy if exists "connections_update_involved" on public.connections;
drop policy if exists "connections_update_addressee" on public.connections;
create policy "connections_update_addressee"
  on public.connections for update
  using (addressee_id = auth.uid())
  with check (addressee_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Applications: applicants may only withdraw; cannot apply to closed listings
-- ---------------------------------------------------------------------------
drop policy if exists "job_apps_insert_self" on public.job_applications;
create policy "job_apps_insert_self"
  on public.job_applications for insert
  with check (
    profile_id = auth.uid()
    and exists (
      select 1 from public.job_posts j
      where j.id = job_id and j.closed_at is null
    )
  );

drop policy if exists "job_apps_withdraw_self" on public.job_applications;
create policy "job_apps_withdraw_self"
  on public.job_applications for update
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid() and status = 'withdrawn');

drop policy if exists "job_apps_restore_self" on public.job_applications;
create policy "job_apps_restore_self"
  on public.job_applications for update
  using (profile_id = auth.uid() and status = 'withdrawn')
  with check (
    profile_id = auth.uid()
    and status = 'submitted'
    and exists (
      select 1 from public.job_posts j
      where j.id = job_id and j.closed_at is null
    )
  );

drop policy if exists "gig_apps_insert_self" on public.gig_applications;
create policy "gig_apps_insert_self"
  on public.gig_applications for insert
  with check (
    profile_id = auth.uid()
    and exists (
      select 1 from public.gig_posts g
      where g.id = gig_id
        and g.closed_at is null
        and (g.seats is null or g.seats > 0)
    )
  );

drop policy if exists "gig_apps_withdraw_self" on public.gig_applications;
create policy "gig_apps_withdraw_self"
  on public.gig_applications for update
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid() and status = 'withdrawn');

drop policy if exists "gig_apps_restore_self" on public.gig_applications;
create policy "gig_apps_restore_self"
  on public.gig_applications for update
  using (profile_id = auth.uid() and status = 'withdrawn')
  with check (
    profile_id = auth.uid()
    and status = 'submitted'
    and exists (
      select 1 from public.gig_posts g
      where g.id = gig_id
        and g.closed_at is null
        and (g.seats is null or g.seats > 0)
    )
  );

-- ---------------------------------------------------------------------------
-- Staff (not only creator) can update jobs/gigs and invite members
-- ---------------------------------------------------------------------------
drop policy if exists "jobs_update_creator" on public.job_posts;
drop policy if exists "jobs_update_staff" on public.job_posts;
create policy "jobs_update_staff"
  on public.job_posts for update
  using (public.is_org_staff(organisation_id));

drop policy if exists "gigs_update_creator" on public.gig_posts;
drop policy if exists "gigs_update_staff" on public.gig_posts;
create policy "gigs_update_staff"
  on public.gig_posts for update
  using (public.is_org_staff(organisation_id));

drop policy if exists "org_members_insert_creator" on public.organisation_members;
drop policy if exists "org_members_insert_staff" on public.organisation_members;
create policy "org_members_insert_staff"
  on public.organisation_members for insert
  with check (public.is_org_staff(organisation_id));

-- ---------------------------------------------------------------------------
-- Hidden organisations stay off public job/gig discovery
-- ---------------------------------------------------------------------------
drop policy if exists "jobs_read" on public.job_posts;
create policy "jobs_read"
  on public.job_posts for select
  using (
    exists (
      select 1 from public.organisations o
      where o.id = job_posts.organisation_id
        and (not o.admin_hidden or public.is_org_staff(o.id))
    )
  );

drop policy if exists "gigs_read" on public.gig_posts;
create policy "gigs_read"
  on public.gig_posts for select
  using (
    exists (
      select 1 from public.organisations o
      where o.id = gig_posts.organisation_id
        and (not o.admin_hidden or public.is_org_staff(o.id))
    )
  );

-- ---------------------------------------------------------------------------
-- Community endorsement may raise verification_level on someone else's skill
-- ---------------------------------------------------------------------------
create or replace function public.apply_community_endorsement(skill_row_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    return;
  end if;
  update public.profile_skills
  set verification_level = 'community_endorsed'
  where id = skill_row_id
    and profile_id <> auth.uid()
    and verification_level = 'self_declared'
    and exists (
      select 1 from public.endorsements e
      where e.profile_skill_id = skill_row_id
        and e.endorser_id = auth.uid()
    );
end;
$$;

revoke all on function public.apply_community_endorsement(uuid) from public;
grant execute on function public.apply_community_endorsement(uuid) to authenticated;

-- ======== 20260908120000_identity_public_video.sql ========
-- Allow operators and members to store walkthrough videos next to photos.
update storage.buckets
set
  file_size_limit = 52428800,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm']
where id = 'identity-public';

-- ======== 20260908180000_site_journals.sql ========
-- Site journals: weekly construction execution diaries.
-- Separate from network_projects (verified project identity). Vertex stays disconnected.

create table public.site_journals (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null check (char_length(title) between 1 and 300),
  description text check (description is null or char_length(description) <= 10000),
  cover_media text,
  project_type text,
  city text,
  region text,
  budget_range text,
  timeline_start_date date not null,
  status text not null default 'draft'
    check (status in ('draft', 'pending_review', 'published', 'archived')),
  health_status text not null default 'stable'
    check (health_status in ('stable', 'watch_procurement', 'delay_risk', 'stabilized')),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  tags text[] not null default '{}',
  visibility text not null default 'public'
    check (visibility in ('public', 'unlisted', 'private')),
  ai_summary text,
  featured boolean not null default false,
  moderation_status text not null default 'clean'
    check (moderation_status in ('clean', 'flagged', 'restricted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger site_journals_updated_at
before update on public.site_journals
for each row execute function public.set_updated_at();

create table public.site_journal_contributors (
  journal_id uuid not null references public.site_journals (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role text,
  badge text,
  created_at timestamptz not null default now(),
  primary key (journal_id, profile_id)
);

create table public.site_journal_entries (
  id uuid primary key default gen_random_uuid(),
  journal_id uuid not null references public.site_journals (id) on delete cascade,
  week_number integer not null check (week_number between 1 and 500),
  entry_type text not null,
  title text not null check (char_length(title) between 1 and 300),
  content text not null check (char_length(content) between 1 and 20000),
  media jsonb not null default '[]'::jsonb,
  location_city text,
  location_region text,
  location_area text,
  risk_level text not null default 'low'
    check (risk_level in ('low', 'medium', 'high')),
  tags text[] not null default '{}',
  ai_insight text,
  related_discussion_ids text[] not null default '{}',
  created_by uuid not null references public.profiles (id) on delete cascade,
  moderation_status text not null default 'clean'
    check (moderation_status in ('clean', 'flagged', 'restricted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger site_journal_entries_updated_at
before update on public.site_journal_entries
for each row execute function public.set_updated_at();

create table public.site_journal_field_notes (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.site_journal_entries (id) on delete cascade,
  parent_id uuid references public.site_journal_field_notes (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  content text not null check (char_length(content) between 1 and 2000),
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

create index site_journals_owner_idx on public.site_journals (owner_id, created_at desc);
create index site_journals_public_idx on public.site_journals (status, visibility, city);
create index site_journal_entries_journal_idx on public.site_journal_entries (journal_id, week_number desc, created_at desc);
create index site_journal_field_notes_entry_idx on public.site_journal_field_notes (entry_id, created_at);

create or replace function public.is_site_journal_contributor(jid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.site_journals j
    where j.id = jid and j.owner_id = auth.uid()
  ) or exists (
    select 1 from public.site_journal_contributors c
    where c.journal_id = jid and c.profile_id = auth.uid()
  );
$$;

create or replace function public.site_journal_is_readable(jid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.site_journals j
    where j.id = jid
      and (
        public.is_site_journal_contributor(j.id)
        or (
          j.status = 'published'
          and j.visibility in ('public', 'unlisted')
          and j.moderation_status <> 'restricted'
        )
      )
  );
$$;

revoke all on function public.is_site_journal_contributor(uuid) from public;
revoke all on function public.site_journal_is_readable(uuid) from public;
grant execute on function public.is_site_journal_contributor(uuid) to authenticated, anon;
grant execute on function public.site_journal_is_readable(uuid) to authenticated, anon;

alter table public.site_journals enable row level security;
alter table public.site_journal_contributors enable row level security;
alter table public.site_journal_entries enable row level security;
alter table public.site_journal_field_notes enable row level security;

create policy "site_journals_select"
  on public.site_journals for select
  using (
    owner_id = auth.uid()
    or exists (
      select 1 from public.site_journal_contributors c
      where c.journal_id = site_journals.id and c.profile_id = auth.uid()
    )
    or (
      status = 'published'
      and visibility in ('public', 'unlisted')
      and moderation_status <> 'restricted'
    )
  );

create policy "site_journals_insert"
  on public.site_journals for insert
  with check (owner_id = auth.uid() and status = 'draft');

create policy "site_journals_update_owner"
  on public.site_journals for update
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and status in ('draft', 'pending_review'));

create policy "site_journal_contributors_select"
  on public.site_journal_contributors for select
  using (public.site_journal_is_readable(journal_id));

create policy "site_journal_contributors_insert"
  on public.site_journal_contributors for insert
  with check (public.is_site_journal_contributor(journal_id));

create policy "site_journal_entries_select"
  on public.site_journal_entries for select
  using (public.site_journal_is_readable(journal_id) and moderation_status <> 'restricted');

create policy "site_journal_entries_insert"
  on public.site_journal_entries for insert
  with check (created_by = auth.uid() and public.is_site_journal_contributor(journal_id));

create policy "site_journal_notes_select"
  on public.site_journal_field_notes for select
  using (
    exists (
      select 1 from public.site_journal_entries e
      where e.id = entry_id and public.site_journal_is_readable(e.journal_id)
    )
  );

create policy "site_journal_notes_insert"
  on public.site_journal_field_notes for insert
  with check (
    author_id = auth.uid()
    and exists (
      select 1 from public.site_journal_entries e
      where e.id = entry_id and public.site_journal_is_readable(e.journal_id)
    )
  );

create policy "site_journal_notes_update_own"
  on public.site_journal_field_notes for update
  using (author_id = auth.uid())
  with check (author_id = auth.uid());

grant select on public.site_journals, public.site_journal_contributors, public.site_journal_entries, public.site_journal_field_notes
  to anon, authenticated;
grant insert, update on public.site_journals to authenticated;
grant insert on public.site_journal_contributors, public.site_journal_entries, public.site_journal_field_notes to authenticated;
grant update on public.site_journal_field_notes to authenticated;

-- ======== 20261206090000_security_hardening.sql ========
-- Security and integrity hardening.
--
-- Every defect fixed here was reproduced by executing the previous migrations on
-- a local PostgreSQL database (see tests/db). Regression tests live in
-- tests/db/hardening.test.ts and tests/db/function-privileges.test.ts.
--
-- The file is idempotent and does not assume that
-- 20260907180000_identiti_integrity.sql applied on this database: that file
-- contained an index expression PostgreSQL rejects, so the objects it defines are
-- re-created here.
--
-- It must produce the same effective privileges whether or not the project grants
-- new public objects to anon / authenticated by default, so every function and
-- table touched here gets explicit REVOKEs from anon and authenticated, not only
-- from PUBLIC.

-- ===========================================================================
-- 0. Helper: is the current caller trusted code?
--    True for the service role (operator console, server jobs), the migration
--    owner, and SECURITY DEFINER functions owned by it (seed, notify, triggers).
--    Pinning triggers below let these callers through unchanged.
-- ===========================================================================
create or replace function public.security_is_privileged()
returns boolean
language sql
stable
set search_path = public
as $$
  select current_user in ('postgres', 'service_role', 'supabase_admin')
      or coalesce(auth.role(), '') = 'service_role';
$$;

revoke all on function public.security_is_privileged() from public, anon, authenticated;
grant execute on function public.security_is_privileged() to anon, authenticated, service_role;

-- Generic pinning trigger. Arguments are pairs written as 'column:jsonvalue'.
-- For callers that are not privileged: on INSERT the column is forced to the
-- given value; on UPDATE it keeps its previous value. Used for verification and
-- moderation columns that only operators may set.
create or replace function public.security_pin_columns()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  arg text;
  col text;
  patch jsonb := '{}'::jsonb;
begin
  if public.security_is_privileged() then
    return new;
  end if;
  foreach arg in array tg_argv loop
    col := split_part(arg, ':', 1);
    if tg_op = 'INSERT' then
      patch := patch || jsonb_build_object(col, substr(arg, length(col) + 2)::jsonb);
    else
      patch := patch || jsonb_build_object(col, to_jsonb(old) -> col);
    end if;
  end loop;
  return jsonb_populate_record(new, patch);
end;
$$;

revoke all on function public.security_pin_columns() from public, anon, authenticated;

-- ===========================================================================
-- 1. Demo seed helpers are maintenance code, not public RPCs.
--    Before: anyone holding the public anon key could call seed_auth_user() to
--    create a confirmed login with a known password or to rename any profile,
--    and could run seed_demo_data() / unseed_platform().
-- ===========================================================================
create or replace function public.seed_auth_user(uid uuid, email text, full_name text, profile_handle text)
returns void
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
begin
  -- Never touch an account that is not a demo account.
  if exists (
    select 1 from auth.users u
    where u.id = uid and coalesce(u.raw_user_meta_data ->> 'auth_provider', '') <> 'seed'
  ) then
    raise exception 'seed_auth_user refuses to modify a non-demo account';
  end if;

  -- Demo accounts have no password: they cannot be signed in to.
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, email_change, email_change_token_new, recovery_token
  ) values (
    '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', email, null, now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', full_name, 'auth_provider', 'seed'),
    now() - interval '40 days', now(), '', '', '', ''
  ) on conflict (id) do nothing;

  delete from public.profile_handles where profile_id = uid;
  update public.profiles
  set handle = profile_handle, full_name = seed_auth_user.full_name
  where id = uid;

  if not exists (select 1 from auth.identities where user_id = uid and provider = 'email') then
    insert into auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
    values (uid, uid, jsonb_build_object('sub', uid::text, 'email', email), 'email', uid::text, now(), now(), now());
  end if;
end;
$$;

-- Remove the shared demo password from accounts that already exist.
update auth.users
set encrypted_password = null
where raw_user_meta_data ->> 'auth_provider' = 'seed'
  and coalesce(encrypted_password, '') <> '';

-- unseed_platform() failed with a foreign-key violation once the marketplace
-- seed existed (product_project_uses -> brand_products). Remove dependants first.
create or replace function public.unseed_platform()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uid uuid;
begin
  delete from public.product_project_uses
  where project_id in (select entity_id from public.seed_manifest where entity_kind = 'project')
     or product_id in (
       select bp.id from public.brand_products bp
       where bp.organisation_id in (select entity_id from public.seed_manifest where entity_kind = 'organisation')
     );
  delete from public.network_projects
  where id in (select entity_id from public.seed_manifest where entity_kind = 'project');
  delete from public.organisations
  where id in (select entity_id from public.seed_manifest where entity_kind = 'organisation');
  delete from public.posts
  where id in (select entity_id from public.seed_manifest where entity_kind = 'post');
  -- Skills are a shared catalogue that real members also use: only remove seeded
  -- skills nobody outside the demo data references.
  delete from public.skills s
  where s.id in (select entity_id from public.seed_manifest where entity_kind = 'skill')
    and not exists (
      select 1 from public.profile_skills ps
      where ps.skill_id = s.id
        and ps.profile_id not in (select entity_id from public.seed_manifest where entity_kind = 'profile')
    );
  for uid in select entity_id from public.seed_manifest where entity_kind = 'profile'
  loop
    delete from auth.identities where user_id = uid;
    delete from auth.users where id = uid and coalesce(raw_user_meta_data ->> 'auth_provider', '') = 'seed';
  end loop;
  delete from public.seed_manifest;
  update public.platform_settings set seed_data_enabled = false, updated_at = now() where id = 1;
end;
$$;

do $$
declare
  fn text;
begin
  foreach fn in array array[
    'public.seed_auth_user(uuid, text, text, text)',
    'public.seed_demo_data()',
    'public.seed_identiti_marketplace()',
    'public.seed_identiti_media_connect()',
    'public.unseed_platform()',
    'public.mark_seed(text, uuid)',
    'public.write_audit(text, text, uuid)',
    -- trigger bodies are never RPCs
    'public.handle_new_user()',
    'public.decrement_gig_seats()',
    'public.enrich_verified_project()',
    'public.set_updated_at()',
    'public.sync_profile_handle()'
  ] loop
    if to_regprocedure(fn) is not null then
      execute format('revoke all on function %s from public, anon, authenticated', fn);
      execute format('grant execute on function %s to service_role', fn);
    end if;
  end loop;

  -- Signed-in only.
  foreach fn in array array[
    'public.ensure_own_profile()',
    'public.start_direct_conversation(uuid)',
    'public.apply_community_endorsement(uuid)',
    'public.record_search_appearances(uuid[], text)',
    'public.conversation_previews(uuid[])',
    'public.existing_person_conversation(uuid)',
    'public.unread_message_counts()'
  ] loop
    if to_regprocedure(fn) is not null then
      execute format('revoke all on function %s from public, anon, authenticated', fn);
      execute format('grant execute on function %s to authenticated, service_role', fn);
    end if;
  end loop;
end
$$;

-- ===========================================================================
-- 2. First-party product events: still writable by visitors (page views are
--    recorded for anonymous traffic), but names and kinds are validated.
-- ===========================================================================
create or replace function public.record_product_event(
  name text,
  entity_kind text default null,
  entity_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if name is null or name !~ '^[a-z][a-z0-9_]{2,63}$' then
    return;
  end if;
  if entity_kind is not null and entity_kind !~ '^[a-z][a-z0-9_]{1,39}$' then
    entity_kind := null;
  end if;
  insert into public.product_events (profile_id, name, entity_kind, entity_id)
  values (auth.uid(), record_product_event.name, record_product_event.entity_kind, record_product_event.entity_id);
end;
$$;

revoke all on function public.record_product_event(text, text, uuid) from public, anon, authenticated;
grant execute on function public.record_product_event(text, text, uuid) to anon, authenticated, service_role;

-- ===========================================================================
-- 3. Notifications: signed-in callers may still notify another person (the app
--    does this for connections, messages, applications and so on), but only with
--    a known kind, bounded text, a same-site link, and never across a block.
--    Before: any member could send any text and any external link to anyone.
-- ===========================================================================
alter table public.notifications add column if not exists actor_profile_id uuid references public.profiles (id) on delete set null;

create or replace function public.notify_profile(
  target uuid,
  kind text,
  title text,
  body text default null,
  href text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  actor uuid := auth.uid();
  allowed boolean := true;
  prefs record;
begin
  if target is null or target = actor then
    return;
  end if;
  if kind is null or kind not in (
    'connection', 'follow', 'message', 'enquiry', 'application', 'comment', 'reaction',
    'recommendation', 'recommendation_request', 'mention', 'organisation', 'org_invite', 'invite',
    'verification', 'endorsement', 'operator', 'admin', 'journal'
  ) then
    raise exception 'Unknown notification kind';
  end if;
  if title is null or length(btrim(title)) = 0 then
    return;
  end if;
  -- Same-site relative links only: no scheme, no protocol-relative, no backslash.
  if href is not null and (href !~ '^/[^/\\]' or href ~ '\s' or length(href) > 300) then
    href := null;
  end if;
  -- Ordinary members cannot pose as the operations team. (current_user is the
  -- function owner here, so decide on the caller's JWT role, not current_user.)
  if kind in ('operator', 'admin', 'verification')
     and coalesce(auth.role(), '') <> 'service_role'
     and not public.is_platform_admin() then
    raise exception 'Not allowed';
  end if;
  if actor is not null and exists (
    select 1 from public.profile_blocks b
    where (b.blocker_id = target and b.blocked_id = actor) or (b.blocker_id = actor and b.blocked_id = target)
  ) then
    return;
  end if;

  select notify_connections, notify_messages, notify_applications, notify_social, notify_organisation
  into prefs
  from public.profiles
  where id = target;
  if not found then
    return;
  end if;
  if kind in ('connection', 'follow') then
    allowed := prefs.notify_connections;
  elsif kind in ('message', 'enquiry') then
    allowed := prefs.notify_messages;
  elsif kind = 'application' then
    allowed := prefs.notify_applications;
  elsif kind in ('comment', 'reaction', 'recommendation', 'recommendation_request', 'mention', 'endorsement') then
    allowed := prefs.notify_social;
  elsif kind in ('organisation', 'org_invite', 'invite') then
    allowed := prefs.notify_organisation;
  end if;
  if not coalesce(allowed, true) then
    return;
  end if;

  insert into public.notifications (profile_id, kind, title, body, href, actor_profile_id)
  values (target, kind, left(btrim(title), 140), left(body, 600), href, actor);
end;
$$;

revoke all on function public.notify_profile(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.notify_profile(uuid, text, text, text, text) to authenticated, service_role;

-- Notifications are written only by notify_profile and the service role.
revoke insert, delete, truncate, references, trigger on public.notifications from anon, authenticated;
revoke all on public.notifications from anon;

-- ===========================================================================
-- 4. Organisation helpers.
--    is_org_creator() read organisations.created_by with the caller's rights;
--    anonymous callers may not read that column, so every policy that used it
--    (services, credentials, ...) failed with "permission denied".
-- ===========================================================================
create or replace function public.is_org_creator(org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and exists (
    select 1 from public.organisations o
    where o.id = org_id and o.created_by = auth.uid()
  );
$$;

revoke all on function public.is_org_creator(uuid) from public, anon, authenticated;
grant execute on function public.is_org_creator(uuid) to anon, authenticated, service_role;

-- Is this organisation publicly listed? (exists and not hidden by an operator;
-- its own staff still see it). Used by listing policies instead of a sub-select
-- on organisations.admin_hidden, which API roles may not read.
create or replace function public.security_org_listed(org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.organisations o
    where o.id = org_id and (not coalesce(o.admin_hidden, false) or public.is_org_staff(o.id))
  );
$$;

revoke all on function public.security_org_listed(uuid) from public, anon, authenticated;
grant execute on function public.security_org_listed(uuid) to anon, authenticated, service_role;

-- "Recruiters" audience: before, creating any organisation made you a recruiter
-- and unlocked every recruiter-only profile section. Now the organisation must
-- carry an operator-set KYC or GST verification.
create or replace function public.viewer_is_recruiter()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organisation_members m
    join public.organisations o on o.id = m.organisation_id
    where m.profile_id = auth.uid()
      and m.invite_status = 'active'
      and m.org_role in ('owner', 'admin', 'recruiter')
      and (o.kyc_verified or o.gst_verified)
      and not coalesce(o.admin_hidden, false)
  );
$$;

-- ===========================================================================
-- 5. Jobs, gigs and applications could not be read at all
--    ("permission denied for table organisations").
-- ===========================================================================
drop policy if exists "jobs_read" on public.job_posts;
create policy "jobs_read" on public.job_posts for select
  using (public.security_org_listed(organisation_id));

drop policy if exists "gigs_read" on public.gig_posts;
create policy "gigs_read" on public.gig_posts for select
  using (public.security_org_listed(organisation_id));

-- Listings keep their organisation and creation time.
drop trigger if exists security_pin_job_posts on public.job_posts;
create trigger security_pin_job_posts before update on public.job_posts
  for each row execute function public.security_pin_columns('organisation_id', 'created_at', 'id');
drop trigger if exists security_pin_gig_posts on public.gig_posts;
create trigger security_pin_gig_posts before update on public.gig_posts
  for each row execute function public.security_pin_columns('organisation_id', 'created_at', 'id');

-- Application lifecycle, enforced in the database (mirrors
-- src/lib/domain/application-lifecycle.ts). Before: an applicant could insert a
-- row already "accepted", reverse a rejection, and staff could re-point an
-- application to another person.
create or replace function public.security_application_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  listing_column text := case when tg_table_name = 'job_applications' then 'job_id' else 'gig_id' end;
  listing uuid := (to_jsonb(new) ->> listing_column)::uuid;
  org uuid;
  terminal text[] := array['accepted', 'rejected', 'withdrawn', 'hired', 'selected'];
  staff_targets text[] := array['submitted', 'reviewing', 'shortlisted', 'interview', 'accepted', 'rejected'];
  is_applicant boolean;
  is_staff boolean;
begin
  if public.security_is_privileged() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.status := 'submitted';
    new.created_at := now();
    return new;
  end if;

  -- Who and what an application is about never changes.
  new.id := old.id;
  new.profile_id := old.profile_id;
  new.created_at := old.created_at;
  new := jsonb_populate_record(new, jsonb_build_object(listing_column, to_jsonb(old) -> listing_column));

  if new.status is not distinct from old.status then
    return new;
  end if;

  if tg_table_name = 'job_applications' then
    select organisation_id into org from public.job_posts where id = listing;
  else
    select organisation_id into org from public.gig_posts where id = listing;
  end if;
  is_applicant := old.profile_id = auth.uid();
  is_staff := org is not null and public.is_org_staff(org);

  if is_applicant and not is_staff then
    -- Withdraw while still open, or re-apply after withdrawing (the listing
    -- must still be open; the insert policy rules are re-checked by RLS).
    if new.status = 'withdrawn' and not (old.status = any (terminal)) then
      return new;
    end if;
    if old.status = 'withdrawn' and new.status = 'submitted' then
      return new;
    end if;
    raise exception 'Applicants can only withdraw an application.' using errcode = '42501';
  end if;

  if is_staff then
    if old.status = any (terminal) then
      raise exception 'This application already has a final decision.' using errcode = '42501';
    end if;
    if not (new.status = any (staff_targets)) then
      raise exception 'Unknown application status.' using errcode = '42501';
    end if;
    return new;
  end if;

  raise exception 'Not allowed' using errcode = '42501';
end;
$$;

revoke all on function public.security_application_guard() from public, anon, authenticated;

drop trigger if exists security_job_application_guard on public.job_applications;
create trigger security_job_application_guard before insert or update on public.job_applications
  for each row execute function public.security_application_guard();
drop trigger if exists security_gig_application_guard on public.gig_applications;
create trigger security_gig_application_guard before insert or update on public.gig_applications
  for each row execute function public.security_application_guard();

-- Gig seats. Before: accepting when no seat was left still succeeded (seats were
-- clamped at 0), so the last seat could be oversold. The row lock taken by the
-- UPDATE serialises concurrent accepts; the second one finds no seat and fails.
create or replace function public.decrement_gig_seats()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  remaining integer;
begin
  if new.status = 'accepted' and old.status is distinct from 'accepted' then
    update public.gig_posts
    set seats = seats - 1
    where id = new.gig_id and seats is not null and seats > 0
    returning seats into remaining;
    if not found and exists (select 1 from public.gig_posts where id = new.gig_id and seats is not null) then
      raise exception 'No seats are left on this gig.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.decrement_gig_seats() from public, anon, authenticated;

-- ===========================================================================
-- 6. Messaging could not be read at all: the conversation_members SELECT policy
--    queried conversation_members ("infinite recursion detected in policy").
--    The message INSERT check also compared a column with itself, so it never
--    tied the message to a conversation the sender belongs to.
-- ===========================================================================
create or replace function public.security_is_conversation_member(conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and exists (
    select 1 from public.conversation_members m
    where m.conversation_id = conversation and m.profile_id = auth.uid()
  );
$$;

create or replace function public.security_conversation_member_count(conversation uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer from public.conversation_members m where m.conversation_id = conversation;
$$;

create or replace function public.security_conversation_peer_blocked(conversation uuid, peer uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.conversation_members m
    join public.profile_blocks b
      on (b.blocker_id = m.profile_id and b.blocked_id = peer)
      or (b.blocker_id = peer and b.blocked_id = m.profile_id)
    where m.conversation_id = conversation
  );
$$;

revoke all on function public.security_is_conversation_member(uuid) from public, anon, authenticated;
revoke all on function public.security_conversation_member_count(uuid) from public, anon, authenticated;
revoke all on function public.security_conversation_peer_blocked(uuid, uuid) from public, anon, authenticated;
grant execute on function public.security_is_conversation_member(uuid) to authenticated, service_role;
grant execute on function public.security_conversation_member_count(uuid) to authenticated, service_role;
grant execute on function public.security_conversation_peer_blocked(uuid, uuid) to authenticated, service_role;

revoke all on public.conversations, public.conversation_members, public.messages from anon;

drop policy if exists "conversation_members_self" on public.conversation_members;
create policy "conversation_members_self" on public.conversation_members for select to authenticated
  using (profile_id = auth.uid() or public.security_is_conversation_member(conversation_id));

-- The creator becomes the first member of a brand-new, empty conversation...
drop policy if exists "conversation_members_insert_first" on public.conversation_members;
create policy "conversation_members_insert_first" on public.conversation_members for insert to authenticated
  with check (
    profile_id = auth.uid()
    and public.security_conversation_member_count(conversation_id) = 0
  );

-- ...and may then add exactly one other person, who has not blocked them.
drop policy if exists "conversation_members_insert_peer" on public.conversation_members;
create policy "conversation_members_insert_peer" on public.conversation_members for insert to authenticated
  with check (
    profile_id <> auth.uid()
    and public.security_is_conversation_member(conversation_id)
    and public.security_conversation_member_count(conversation_id) = 1
    and not public.security_conversation_peer_blocked(conversation_id, profile_id)
  );

-- Membership rows are never moved to another person or conversation.
revoke update on public.conversation_members from authenticated;

drop policy if exists "conversations_member_read" on public.conversations;
create policy "conversations_member_read" on public.conversations for select to authenticated
  using (public.security_is_conversation_member(id));

drop policy if exists "conversations_member_update" on public.conversations;
create policy "conversations_member_update" on public.conversations for update to authenticated
  using (public.security_is_conversation_member(id))
  with check (public.security_is_conversation_member(id));

-- What a conversation is about is fixed once set; the only re-labelling the app
-- does is turning an organisation thread into a vendor enquiry.
create or replace function public.security_conversation_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.security_is_privileged() then
    return new;
  end if;
  new.id := old.id;
  new.created_at := old.created_at;
  if old.organisation_id is not null then new.organisation_id := old.organisation_id; end if;
  if old.job_id is not null then new.job_id := old.job_id; end if;
  if old.gig_id is not null then new.gig_id := old.gig_id; end if;
  if old.linked_profile_id is not null then new.linked_profile_id := old.linked_profile_id; end if;
  if new.kind is distinct from old.kind and not (old.kind = 'organisation' and new.kind = 'enquiry') then
    new.kind := old.kind;
  end if;
  return new;
end;
$$;

revoke all on function public.security_conversation_guard() from public, anon, authenticated;
drop trigger if exists security_conversation_guard on public.conversations;
create trigger security_conversation_guard before update on public.conversations
  for each row execute function public.security_conversation_guard();

drop policy if exists "messages_member_read" on public.messages;
create policy "messages_member_read" on public.messages for select to authenticated
  using (public.security_is_conversation_member(conversation_id));

drop policy if exists "messages_member_insert" on public.messages;
create policy "messages_member_insert" on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.security_is_conversation_member(conversation_id));

-- Only the read receipt is updatable, and only by someone who received the message.
drop policy if exists "messages_update_member" on public.messages;
create policy "messages_update_member" on public.messages for update to authenticated
  using (public.security_is_conversation_member(conversation_id) and sender_id <> auth.uid())
  with check (public.security_is_conversation_member(conversation_id) and sender_id <> auth.uid());
revoke update on public.messages from authenticated;
grant update (read_at) on public.messages to authenticated;

create or replace function public.security_message_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.security_is_privileged() then
    return new;
  end if;
  new.created_at := now();
  new.read_at := null;
  return new;
end;
$$;

revoke all on function public.security_message_guard() from public, anon, authenticated;
drop trigger if exists security_message_guard on public.messages;
create trigger security_message_guard before insert on public.messages
  for each row execute function public.security_message_guard();

-- ===========================================================================
-- 7. Connections. Before: a member could insert a row that was already
--    "accepted" with anyone, unlocking connections-only and recruiter-only
--    profile sections; the addressee could also rewrite requester_id.
-- ===========================================================================
drop policy if exists "connections_insert_self" on public.connections;
create policy "connections_insert_self" on public.connections for insert to authenticated
  with check (requester_id = auth.uid() and addressee_id <> auth.uid() and status = 'pending');

drop policy if exists "connections_update_addressee" on public.connections;
create policy "connections_update_addressee" on public.connections for update to authenticated
  using (addressee_id = auth.uid() or requester_id = auth.uid())
  with check (addressee_id = auth.uid() or requester_id = auth.uid());

create or replace function public.security_connection_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.security_is_privileged() then
    return new;
  end if;
  new.id := old.id;
  new.created_at := old.created_at;

  -- Asking again after a decline: either person may re-open the pair as the new requester.
  if old.status = 'declined' and new.status = 'pending' and new.requester_id = auth.uid()
     and least(new.requester_id, new.addressee_id) = least(old.requester_id, old.addressee_id)
     and greatest(new.requester_id, new.addressee_id) = greatest(old.requester_id, old.addressee_id) then
    return new;
  end if;

  new.requester_id := old.requester_id;
  new.addressee_id := old.addressee_id;
  if new.status is distinct from old.status then
    if not (old.status = 'pending' and old.addressee_id = auth.uid() and new.status in ('accepted', 'declined')) then
      raise exception 'Only the person who received a connection request can answer it.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.security_connection_guard() from public, anon, authenticated;
drop trigger if exists security_connection_guard on public.connections;
create trigger security_connection_guard before update on public.connections
  for each row execute function public.security_connection_guard();

-- Re-create the audience-aware read policy from 20260907180000 (may be missing).
drop policy if exists "connections_read_involved" on public.connections;
drop policy if exists "connections_read" on public.connections;
create policy "connections_read" on public.connections for select
  using (
    requester_id = auth.uid()
    or addressee_id = auth.uid()
    or (
      status = 'accepted'
      and exists (select 1 from public.profiles p where p.id = connections.requester_id and public.audience_allows(p.connections_visible_to, p.id))
      and exists (select 1 from public.profiles p where p.id = connections.addressee_id and public.audience_allows(p.connections_visible_to, p.id))
    )
  );

-- ===========================================================================
-- 8. Organisation membership. Before: any member (even one merely invited)
--    could update their own row to org_role = 'owner', invite_status = 'active'
--    and gain staff rights over the organisation, its jobs and applications.
-- ===========================================================================
create or replace function public.security_is_org_owner(org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_org_creator(org_id) or exists (
    select 1 from public.organisation_members m
    where m.organisation_id = org_id and m.profile_id = auth.uid()
      and m.invite_status = 'active' and m.org_role = 'owner'
  );
$$;

revoke all on function public.security_is_org_owner(uuid) from public, anon, authenticated;
grant execute on function public.security_is_org_owner(uuid) to authenticated, service_role;

create or replace function public.security_org_member_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  staff boolean;
  owner boolean;
begin
  if public.security_is_privileged() then
    return new;
  end if;
  staff := public.is_org_staff(new.organisation_id);
  owner := public.security_is_org_owner(new.organisation_id);

  if tg_op = 'INSERT' then
    if not staff then
      raise exception 'Only organisation staff can add members.' using errcode = '42501';
    end if;
    if new.org_role = 'owner' and not owner then
      raise exception 'Only an owner can add another owner.' using errcode = '42501';
    end if;
    -- People join by accepting an invitation; only the creator adds themselves directly.
    if not (new.profile_id = auth.uid() and public.is_org_creator(new.organisation_id)) then
      new.invite_status := 'invited';
    end if;
    return new;
  end if;

  new.id := old.id;
  new.organisation_id := old.organisation_id;
  new.profile_id := old.profile_id;
  new.created_at := old.created_at;

  if old.profile_id = auth.uid() and not staff then
    -- An invitee may only accept; declining or leaving is a delete.
    if new.invite_status is distinct from old.invite_status
       and not (old.invite_status = 'invited' and new.invite_status = 'active') then
      raise exception 'Not allowed' using errcode = '42501';
    end if;
    new.org_role := old.org_role;
    new.member_kind := old.member_kind;
    new.role_title := old.role_title;
    new.department := old.department;
    return new;
  end if;

  if not staff then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  -- Staff cannot accept an invitation on someone's behalf.
  if new.invite_status is distinct from old.invite_status
     and not (old.profile_id = auth.uid() and old.invite_status = 'invited' and new.invite_status = 'active') then
    new.invite_status := old.invite_status;
  end if;
  if (new.org_role = 'owner' or old.org_role = 'owner') and new.org_role is distinct from old.org_role and not owner then
    raise exception 'Only an owner can change owner roles.' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.security_org_member_guard() from public, anon, authenticated;
drop trigger if exists security_org_member_guard on public.organisation_members;
create trigger security_org_member_guard before insert or update on public.organisation_members
  for each row execute function public.security_org_member_guard();

-- ===========================================================================
-- 9. Verification, trust and moderation columns are operator-set.
--    Before: owners could mark their own profile, skills, credentials, evidence,
--    projects and organisation as verified, and undo an operator's hide.
-- ===========================================================================
drop trigger if exists security_pin_profiles on public.profiles;
create trigger security_pin_profiles before insert or update on public.profiles
  for each row execute function public.security_pin_columns(
    'identity_verified:false', 'employment_verified:false', 'trade_verified:false', 'admin_hidden:false'
  );

drop trigger if exists security_pin_organisations on public.organisations;
create trigger security_pin_organisations before insert or update on public.organisations
  for each row execute function public.security_pin_columns(
    'gst_verified:false', 'kyc_verified:false', 'admin_hidden:false', 'average_rating:null', 'verified_review_count:0'
  );

-- The creator of an organisation never changes.
create or replace function public.security_org_creator_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not public.security_is_privileged() then
    new.created_by := old.created_by;
    new.id := old.id;
  end if;
  return new;
end;
$$;
revoke all on function public.security_org_creator_guard() from public, anon, authenticated;
drop trigger if exists security_org_creator_guard on public.organisations;
create trigger security_org_creator_guard before update on public.organisations
  for each row execute function public.security_org_creator_guard();

drop trigger if exists security_pin_network_projects on public.network_projects;
create trigger security_pin_network_projects before insert or update on public.network_projects
  for each row execute function public.security_pin_columns('verified:false', 'customer_verified:false');

drop trigger if exists security_pin_profile_skills on public.profile_skills;
create trigger security_pin_profile_skills before insert or update on public.profile_skills
  for each row execute function public.security_pin_columns('verification_level:"self_declared"');

drop trigger if exists security_pin_profile_certifications on public.profile_certifications;
create trigger security_pin_profile_certifications before insert or update on public.profile_certifications
  for each row execute function public.security_pin_columns('verification_state:"self_declared"');

-- Evidence: a member may mark an item evidence-backed (media or a document is
-- attached); only an operator can mark it verified.
create or replace function public.security_evidence_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.security_is_privileged() then
    return new;
  end if;
  if new.verification_state not in ('self_declared', 'evidence_backed') then
    new.verification_state := case when tg_op = 'UPDATE' then old.verification_state else 'self_declared' end;
  end if;
  if tg_op = 'UPDATE' and old.verification_state not in ('self_declared', 'evidence_backed') then
    new.verification_state := old.verification_state;
  end if;
  return new;
end;
$$;
revoke all on function public.security_evidence_guard() from public, anon, authenticated;
drop trigger if exists security_pin_evidence_items on public.evidence_items;
create trigger security_pin_evidence_items before insert or update on public.evidence_items
  for each row execute function public.security_evidence_guard();

drop trigger if exists security_pin_organisation_credentials on public.organisation_credentials;
create trigger security_pin_organisation_credentials before insert or update on public.organisation_credentials
  for each row execute function public.security_pin_columns('verification_state:"not_submitted"');

do $$
begin
  if to_regclass('public.organisation_performance') is not null then
    execute 'drop trigger if exists security_pin_organisation_performance on public.organisation_performance';
    execute $t$create trigger security_pin_organisation_performance before insert or update on public.organisation_performance
      for each row execute function public.security_pin_columns('verification_state:"self_declared"')$t$;
  end if;
  if to_regclass('public.product_project_uses') is not null then
    execute 'drop trigger if exists security_pin_product_project_uses on public.product_project_uses';
    execute $t$create trigger security_pin_product_project_uses before insert or update on public.product_project_uses
      for each row execute function public.security_pin_columns('verified:false')$t$;
  end if;
end
$$;

-- Posts: an operator's hide cannot be undone by the author, nor the date forged.
drop trigger if exists security_pin_posts on public.posts;
create trigger security_pin_posts before update on public.posts
  for each row execute function public.security_pin_columns('hidden_at', 'created_at', 'author_profile_id', 'author_organisation_id');

-- Verification requests: filed only for yourself (or an organisation you staff),
-- and the decision fields belong to the reviewer.
drop policy if exists "verification_requests_insert_self" on public.verification_requests;
create policy "verification_requests_insert_self" on public.verification_requests for insert to authenticated
  with check (
    profile_id = auth.uid()
    and (organisation_id is null or public.is_org_staff(organisation_id))
  );
drop trigger if exists security_pin_verification_requests on public.verification_requests;
create trigger security_pin_verification_requests before insert or update on public.verification_requests
  for each row execute function public.security_pin_columns(
    'status:"pending"', 'reviewed_at:null', 'reviewed_by:null', 'reviewer_note:null'
  );

-- Project contributors: nobody attaches themselves to a project an operator has
-- already verified (operators add those contributors), and reviews of an
-- organisation require a shared project an operator has verified.
drop policy if exists "contributors_write_own" on public.project_contributors;
create policy "contributors_write_own" on public.project_contributors for insert to authenticated
  with check (
    profile_id = auth.uid()
    and not exists (select 1 from public.network_projects p where p.id = project_id and p.verified)
  );

create or replace function public.can_review_organisation(org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.project_contributors c
    join public.project_organisations po on po.project_id = c.project_id
    join public.network_projects p on p.id = c.project_id
    where c.profile_id = auth.uid()
      and c.opted_in = true
      and p.verified = true
      and po.organisation_id = org_id
      and not public.is_org_staff(org_id)
  );
$$;

-- ===========================================================================
-- 10. Profiles: private and audience-controlled columns.
--     Before: about, location and availability privacy was applied only inside
--     the public_profiles view, while the same columns (and private day rates)
--     could be selected straight from public.profiles with the public anon key.
--     Now the base table exposes only columns that are public for everyone, and
--     public_profiles (which applies the per-section audiences) runs with its
--     owner's rights and applies the row rules of the profiles policy itself.
-- ===========================================================================
revoke select on public.profiles from anon, authenticated;
grant select (
  id, handle, full_name, headline, avatar_path, cover_path, occupation_mode, classification,
  worker_passport_id, current_organisation_id, country, languages, work_preference,
  willing_to_relocate, willing_to_travel, arrangement, email_visible_to, website,
  identity_verified, employment_verified, trade_verified, created_at, updated_at,
  professional_title, about_visible_to, location_visible_to, admin_hidden, public_rate_visible,
  onboarding_completed_at, years_experience, specialisation, industries_served, professional_interests,
  activity_visible_to, connections_visible_to, availability_visible_to, projects_visible_to,
  experience_visible_to, notify_connections, notify_messages, notify_applications, notify_social,
  notify_organisation, onboarding_step
) on public.profiles to anon, authenticated;

create or replace view public.public_profiles as
select
  id,
  handle,
  full_name,
  headline,
  case when audience_allows(about_visible_to, id) then about else null::text end as about,
  avatar_path,
  cover_path,
  occupation_mode,
  professional_title,
  classification,
  worker_passport_id,
  current_organisation_id,
  case when audience_allows(location_visible_to, id) then city else null::text end as city,
  case when audience_allows(location_visible_to, id) then state else null::text end as state,
  country,
  case when audience_allows(location_visible_to, id) then locality else null::text end as locality,
  languages,
  case when audience_allows(location_visible_to, id) then preferred_work_locations else '{}'::text[] end as preferred_work_locations,
  work_preference,
  case when audience_allows(availability_visible_to, id) then availability_status else 'not_looking'::text end as availability_status,
  willing_to_relocate,
  willing_to_travel,
  arrangement,
  case when audience_allows(availability_visible_to, id) then preferred_roles else '{}'::text[] end as preferred_roles,
  case when audience_allows(availability_visible_to, id) then preferred_cities else '{}'::text[] end as preferred_cities,
  case when audience_allows(availability_visible_to, id) then preferred_radius_km else null end as preferred_radius_km,
  case when audience_allows(availability_visible_to, id) then shift_preference else null end as shift_preference,
  case when audience_allows(availability_visible_to, id) then notice_period else null end as notice_period,
  email_visible_to,
  website,
  about_visible_to,
  location_visible_to,
  activity_visible_to,
  connections_visible_to,
  availability_visible_to,
  projects_visible_to,
  experience_visible_to,
  years_experience,
  specialisation,
  industries_served,
  professional_interests,
  identity_verified,
  employment_verified,
  trade_verified,
  created_at,
  updated_at
from public.profiles
where public.seed_visible('profile', id)
  and (not admin_hidden or id = auth.uid());

alter view public.public_profiles set (security_invoker = false);
revoke all on public.public_profiles from anon, authenticated;
grant select on public.public_profiles to anon, authenticated, service_role;

-- Handles could never be changed: the sync trigger wrote profile_handles with the
-- caller's rights, and that table allows no writes. Run it as trusted code.
create or replace function public.sync_profile_handle()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profile_handles (handle, profile_id)
  values (new.handle, new.id)
  on conflict (profile_id) do update set handle = excluded.handle;
  return new;
end;
$$;
revoke all on function public.sync_profile_handle() from public, anon, authenticated;

-- ===========================================================================
-- 11. Platform tables: no direct access for API roles beyond what the app reads.
-- ===========================================================================
revoke all on public.audit_logs, public.api_credentials, public.forum_token_jti, public.seed_manifest
  from anon, authenticated;
revoke insert, update, delete, truncate, references, trigger on public.platform_admins, public.platform_settings
  from anon, authenticated;
revoke all on public.product_events from anon, authenticated;
revoke insert, update, delete, truncate on public.search_appearances from anon, authenticated;

-- ===========================================================================
-- 12. Objects defined by 20260907180000_identiti_integrity.sql, re-created
--     idempotently in case that file did not apply.
-- ===========================================================================
alter table public.posts add column if not exists youtube_url text;
alter table public.search_appearances add column if not exists searcher_profile_id uuid references public.profiles (id) on delete set null;
create index if not exists search_appearances_profile_created_idx on public.search_appearances (profile_id, created_at desc);
create index if not exists search_appearances_searcher_idx on public.search_appearances (searcher_profile_id, created_at desc);
create index if not exists posts_created_idx on public.posts (created_at desc) where hidden_at is null;
create index if not exists messages_conversation_created_idx on public.messages (conversation_id, created_at desc);
create index if not exists connections_status_idx on public.connections (status, addressee_id);

delete from public.profile_views a
using public.profile_views b
where a.ctid < b.ctid
  and a.viewer_profile_id is not null
  and a.viewed_profile_id = b.viewed_profile_id
  and a.viewer_profile_id = b.viewer_profile_id
  and (a.created_at at time zone 'UTC')::date = (b.created_at at time zone 'UTC')::date;
create unique index if not exists profile_views_daily_unique
  on public.profile_views (viewed_profile_id, viewer_profile_id, ((created_at at time zone 'UTC')::date))
  where viewer_profile_id is not null;

drop policy if exists "experience_read" on public.professional_experiences;
create policy "experience_read" on public.professional_experiences for select
  using (
    public.seed_visible('experience', id)
    and (
      profile_id = auth.uid()
      or exists (
        select 1 from public.profiles p
        where p.id = professional_experiences.profile_id
          and public.audience_allows(p.experience_visible_to, p.id)
      )
    )
  );

drop policy if exists "posts_read" on public.posts;
create policy "posts_read" on public.posts for select
  using (
    public.seed_visible('post', id)
    and (hidden_at is null or author_profile_id = auth.uid())
    and (
      author_profile_id is null
      or author_profile_id = auth.uid()
      or exists (
        select 1 from public.profiles p
        where p.id = posts.author_profile_id
          and not p.admin_hidden
          and public.audience_allows(p.activity_visible_to, p.id)
      )
    )
  );

drop policy if exists "contributors_read_opted" on public.project_contributors;
create policy "contributors_read_opted" on public.project_contributors for select
  using (
    (opted_in = true or profile_id = auth.uid())
    and public.seed_visible('contributor', id)
    and (
      profile_id = auth.uid()
      or exists (
        select 1 from public.profiles p
        where p.id = project_contributors.profile_id
          and public.audience_allows(p.projects_visible_to, p.id)
      )
    )
  );

-- service_role keeps full access whatever the project's default privileges.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant all on all functions in schema public to service_role;

-- ======== 20261206110000_site_journals_link_only.sql ========
-- Site journals: make "unlisted" truly link-only.
--
-- Before this migration the site_journals SELECT policy, and the
-- site_journal_is_readable() helper that gates entries, contributors and field
-- notes, let anyone (anon included) read every published journal whose
-- visibility was public OR unlisted. Unlisted journals and all their entries
-- could therefore be enumerated through the table API with the public anon key.
--
-- After it:
--   * Table reads by people who are not the owner or a contributor return only
--     published + public + not restricted journals (and their entries,
--     contributors and field notes).
--   * Unlisted published journals are reachable only by someone who already
--     holds the slug, through SECURITY DEFINER functions:
--       public.journal_get_by_slug(text)
--       public.journal_entries_for(uuid)
--       public.journal_field_notes_for(uuid[])
--   * Private journals stay readable only by their owner and contributors.
--   * Restricted journals and restricted entries are never returned to outsiders.
--   * Owner and contributor access is unchanged.
--
-- Idempotent: safe to apply more than once.

-- Table-level rule: published, public, not restricted (or yours).
create or replace function public.site_journal_is_readable(jid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.site_journals j
    where j.id = jid
      and (
        public.is_site_journal_contributor(j.id)
        or (
          j.status = 'published'
          and j.visibility = 'public'
          and j.moderation_status <> 'restricted'
        )
      )
  );
$$;

-- Link-holder rule: published, public or unlisted, not restricted (or yours).
create or replace function public.site_journal_is_link_readable(jid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.site_journals j
    where j.id = jid
      and (
        public.is_site_journal_contributor(j.id)
        or (
          j.status = 'published'
          and j.visibility in ('public', 'unlisted')
          and j.moderation_status <> 'restricted'
        )
      )
  );
$$;

-- Field notes may be posted on any entry a link holder can read. The entries
-- table itself is no longer readable for unlisted journals, so the check runs
-- with definer rights instead of through the entries policy.
create or replace function public.site_journal_entry_accepts_notes(eid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.site_journal_entries e
    where e.id = eid
      and e.moderation_status <> 'restricted'
      and public.site_journal_is_link_readable(e.journal_id)
  );
$$;

drop policy if exists "site_journals_select" on public.site_journals;
create policy "site_journals_select"
  on public.site_journals for select
  using (
    owner_id = auth.uid()
    or exists (
      select 1 from public.site_journal_contributors c
      where c.journal_id = site_journals.id and c.profile_id = auth.uid()
    )
    or (
      status = 'published'
      and visibility = 'public'
      and moderation_status <> 'restricted'
    )
  );

drop policy if exists "site_journal_notes_insert" on public.site_journal_field_notes;
create policy "site_journal_notes_insert"
  on public.site_journal_field_notes for insert
  with check (
    author_id = auth.uid()
    and public.site_journal_entry_accepts_notes(entry_id)
  );

-- Slug-holder reads.

create or replace function public.journal_get_by_slug(p_slug text)
returns setof public.site_journals
language sql
stable
security definer
set search_path = ''
as $$
  select j.*
  from public.site_journals j
  where j.slug = p_slug
    and (
      public.is_site_journal_contributor(j.id)
      or (
        j.status = 'published'
        and j.visibility in ('public', 'unlisted')
        and j.moderation_status <> 'restricted'
      )
    )
  limit 1;
$$;

create or replace function public.journal_entries_for(p_journal_id uuid)
returns setof public.site_journal_entries
language sql
stable
security definer
set search_path = ''
as $$
  select e.*
  from public.site_journal_entries e
  where e.journal_id = p_journal_id
    and e.moderation_status <> 'restricted'
    and public.site_journal_is_link_readable(p_journal_id)
  order by e.week_number desc, e.created_at desc
  limit 500;
$$;

create or replace function public.journal_field_notes_for(p_entry_ids uuid[])
returns setof public.site_journal_field_notes
language sql
stable
security definer
set search_path = ''
as $$
  select n.*
  from public.site_journal_field_notes n
  join public.site_journal_entries e on e.id = n.entry_id
  where n.entry_id = any (coalesce(p_entry_ids, '{}'::uuid[]))
    and e.moderation_status <> 'restricted'
    and public.site_journal_is_link_readable(e.journal_id)
  order by n.created_at
  limit 2000;
$$;

revoke all on function public.site_journal_is_readable(uuid) from public, anon, authenticated;
revoke all on function public.site_journal_is_link_readable(uuid) from public, anon, authenticated;
revoke all on function public.site_journal_entry_accepts_notes(uuid) from public, anon, authenticated;
revoke all on function public.journal_get_by_slug(text) from public, anon, authenticated;
revoke all on function public.journal_entries_for(uuid) from public, anon, authenticated;
revoke all on function public.journal_field_notes_for(uuid[]) from public, anon, authenticated;

-- Row level security policies call the helpers as the requesting role, so the
-- API roles need EXECUTE on them.
grant execute on function public.site_journal_is_readable(uuid) to anon, authenticated, service_role;
grant execute on function public.site_journal_is_link_readable(uuid) to anon, authenticated, service_role;
grant execute on function public.site_journal_entry_accepts_notes(uuid) to anon, authenticated, service_role;
grant execute on function public.journal_get_by_slug(text) to anon, authenticated, service_role;
grant execute on function public.journal_entries_for(uuid) to anon, authenticated, service_role;
grant execute on function public.journal_field_notes_for(uuid[]) to anon, authenticated, service_role;

-- ======== 20261206120000_profile_handle_history.sql ========
-- Profile handle history.
--
-- Changing a handle used to break every shared profile and passport link and
-- every printed QR code, and the old handle became free for anyone to claim
-- (including a handle listed for operator bootstrap). Now:
--   * every handle a profile gives up is kept in profile_handle_history;
--   * a retired handle stays reserved for the profile that used it (that
--     person may take it back; nobody else can claim it);
--   * identity_resolve_handle(text) maps a current or retired handle to the
--     profile id, case-insensitively, so pages can redirect old links.
-- Idempotent.

create table if not exists public.profile_handle_history (
  handle text primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  retired_at timestamptz not null default now()
);
create index if not exists profile_handle_history_profile_idx on public.profile_handle_history (profile_id);

alter table public.profile_handle_history enable row level security;
revoke all on public.profile_handle_history from public, anon, authenticated;
grant all on public.profile_handle_history to service_role;

-- Record the old handle, and refuse a handle someone else retired.
create or replace function public.identity_handle_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.handle is null then
    return new;
  end if;
  if exists (
    select 1 from public.profile_handle_history h
    where lower(h.handle) = lower(new.handle) and h.profile_id <> new.id
  ) then
    raise exception 'That handle is not available.' using errcode = '23505';
  end if;
  if tg_op = 'UPDATE' and old.handle is not null and lower(old.handle) is distinct from lower(new.handle) then
    insert into public.profile_handle_history (handle, profile_id)
    values (lower(old.handle), old.id)
    on conflict (handle) do update set profile_id = excluded.profile_id, retired_at = now()
    where public.profile_handle_history.profile_id = excluded.profile_id;
  end if;
  -- Taking your own old handle back: it is current again, not retired.
  delete from public.profile_handle_history h where lower(h.handle) = lower(new.handle) and h.profile_id = new.id;
  return new;
end;
$$;

revoke all on function public.identity_handle_guard() from public, anon, authenticated;

drop trigger if exists identity_handle_guard on public.profiles;
create trigger identity_handle_guard before insert or update of handle on public.profiles
  for each row execute function public.identity_handle_guard();

-- Current or retired handle -> profile id (only for profiles the public may see).
create or replace function public.identity_resolve_handle(p_handle text)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select p.id from public.profiles p where lower(p.handle) = lower(p_handle) limit 1),
    (select h.profile_id from public.profile_handle_history h where h.handle = lower(p_handle) limit 1)
  ) as id
  where exists (
    select 1 from public.profiles p
    where p.id = coalesce(
      (select p2.id from public.profiles p2 where lower(p2.handle) = lower(p_handle) limit 1),
      (select h.profile_id from public.profile_handle_history h where h.handle = lower(p_handle) limit 1)
    )
      and not p.admin_hidden
      and public.seed_visible('profile', p.id)
  );
$$;

revoke all on function public.identity_resolve_handle(text) from public, anon, authenticated;
grant execute on function public.identity_resolve_handle(text) to anon, authenticated, service_role;

-- ======== 20261206130000_recommendation_requests.sql ========
-- Recommendation requests become a real inbox.
--
-- Requests were written but never shown, the update policy had no WITH CHECK
-- (the requester could rewrite a request, including its target), duplicates
-- piled up, and without Supabase's default grants signed-in users could not
-- read the table at all. Idempotent.

grant select, insert, update on public.recommendation_requests to authenticated;
revoke delete, truncate, references, trigger on public.recommendation_requests from authenticated;
revoke all on public.recommendation_requests from anon;
grant all on public.recommendation_requests to service_role;

-- Only the person asked may answer, and only by fulfilling or declining.
drop policy if exists "rec_requests_update" on public.recommendation_requests;
create policy "rec_requests_update" on public.recommendation_requests for update to authenticated
  using (to_profile_id = auth.uid())
  with check (to_profile_id = auth.uid());

create or replace function public.identity_rec_request_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.security_is_privileged() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'pending';
    new.created_at := now();
    return new;
  end if;
  new.id := old.id;
  new.from_profile_id := old.from_profile_id;
  new.to_profile_id := old.to_profile_id;
  new.created_at := old.created_at;
  if new.status is distinct from old.status
     and not (old.status = 'pending' and new.status in ('fulfilled', 'declined')) then
    raise exception 'This request has already been answered.' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.identity_rec_request_guard() from public, anon, authenticated;
drop trigger if exists identity_rec_request_guard on public.recommendation_requests;
create trigger identity_rec_request_guard before insert or update on public.recommendation_requests
  for each row execute function public.identity_rec_request_guard();

-- One open request per pair: close older duplicates (kept, marked declined), then enforce.
update public.recommendation_requests r
set status = 'declined'
where r.status = 'pending'
  and exists (
    select 1 from public.recommendation_requests newer
    where newer.from_profile_id = r.from_profile_id
      and newer.to_profile_id = r.to_profile_id
      and newer.status = 'pending'
      and (newer.created_at, newer.id) > (r.created_at, r.id)
  );
create unique index if not exists recommendation_requests_one_pending
  on public.recommendation_requests (from_profile_id, to_profile_id)
  where status = 'pending';
create index if not exists recommendation_requests_to_idx on public.recommendation_requests (to_profile_id, status, created_at desc);

-- ======== 20261206160000_operator_console_trust.sql ========
-- Operator console: trust decisions carry evidence.
--
-- Findings: admin-console-security-07, -08, -09, -13, rls-organisations-16, -17.
-- Tests: tests/db/operator-console.test.ts.
--
-- 1. audit_logs rows can carry the operator's evidence note and a small detail
--    object describing what changed (operator-only table).
-- 2. Organisation GST / KYC checks are recorded with an evidence note in an
--    operator-only history table, optionally with the GSTIN, which never leaves
--    that table. One service-role function records or revokes a check, sets the
--    public flag and writes the audit row in one transaction.
-- 3. Verification requests are reviewed by one service-role function: only
--    pending requests, approval only for identity / employment / trade (the
--    kinds that map to a real passport flag) and only with a note, the flag and
--    the request change together, and the member's notice says what happened.
-- 4. organisation_ai_reviews rows record where their text came from
--    (origin 'operator' or 'model') and, for model rows, the source records they
--    were generated from. source_count is derived from those records and can no
--    longer be typed. Model rows below the organisation's evidence threshold are
--    not readable through the API at all.
-- 5. Operator-entered trust records (supervisor reviews, skill facts, product
--    uses, strengths, project client notes) are marked as operator-entered so
--    public pages can label them; members cannot set or keep that mark.
--    On first application, verified marks minted by the console without
--    evidence are cleared (demo rows are left as they are).
--
-- Idempotent. Every new function is revoked from public, anon and authenticated
-- and granted explicitly; nothing new is readable by anon or authenticated
-- except the provenance columns, which exist to be shown publicly.

-- ===========================================================================
-- 0. First application? Decides whether the one-off backfill in section 5 runs.
-- ===========================================================================
create temporary table if not exists console_trust_first_run (first boolean) on commit drop;
truncate console_trust_first_run;
insert into console_trust_first_run
select not exists (
  select 1 from information_schema.columns
  where table_schema = 'public' and table_name = 'organisation_strengths' and column_name = 'operator_entered'
);

-- ===========================================================================
-- 1. Audit rows with evidence.
-- ===========================================================================
alter table public.audit_logs add column if not exists evidence_note text;
alter table public.audit_logs add column if not exists detail jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'console_audit_evidence_note_length' and conrelid = 'public.audit_logs'::regclass
  ) then
    alter table public.audit_logs
      add constraint console_audit_evidence_note_length
      check (evidence_note is null or char_length(evidence_note) <= 2000);
  end if;
end
$$;

create index if not exists console_audit_logs_entity_idx on public.audit_logs (entity_id, created_at desc);

-- ===========================================================================
-- 2. Organisation GST / KYC checks.
-- ===========================================================================
create table if not exists public.organisation_verification_records (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  check_kind text not null,
  verified boolean not null,
  evidence_note text not null,
  gstin text,
  recorded_by uuid references public.profiles (id) on delete set null,
  recorded_at timestamptz not null default now(),
  constraint console_org_check_kind check (check_kind in ('gst', 'kyc')),
  constraint console_org_check_note check (char_length(btrim(evidence_note)) between 10 and 2000),
  constraint console_org_check_gstin check (
    gstin is null
    or (check_kind = 'gst' and gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$')
  )
);

create index if not exists console_org_verification_records_org_idx
  on public.organisation_verification_records (organisation_id, check_kind, recorded_at desc);

alter table public.organisation_verification_records enable row level security;
-- Operator-only: no policies, no grants for API roles. The GSTIN lives only here.
revoke all on public.organisation_verification_records from public, anon, authenticated;
grant all on public.organisation_verification_records to service_role;

create or replace function public.console_record_organisation_check(
  p_organisation_id uuid,
  p_check text,
  p_verified boolean,
  p_evidence_note text,
  p_gstin text,
  p_actor uuid
)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_note text := btrim(coalesce(p_evidence_note, ''));
  v_gstin text := nullif(upper(regexp_replace(coalesce(p_gstin, ''), '\s', '', 'g')), '');
  current_value boolean;
begin
  if not public.security_is_privileged() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_check is null or p_check not in ('gst', 'kyc') then
    return jsonb_build_object('ok', false, 'reason', 'unknown_check');
  end if;
  if p_verified is null then
    return jsonb_build_object('ok', false, 'reason', 'unknown_check');
  end if;
  if char_length(v_note) < 10 then
    return jsonb_build_object('ok', false, 'reason', 'evidence_required');
  end if;
  if char_length(v_note) > 2000 then
    return jsonb_build_object('ok', false, 'reason', 'evidence_too_long');
  end if;
  if v_gstin is not null and (p_check <> 'gst' or not p_verified
     or v_gstin !~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$') then
    return jsonb_build_object('ok', false, 'reason', 'invalid_gstin');
  end if;

  select case when p_check = 'gst' then o.gst_verified else o.kyc_verified end
  into current_value
  from public.organisations o
  where o.id = p_organisation_id
  for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if current_value = p_verified then
    return jsonb_build_object('ok', false, 'reason', 'unchanged');
  end if;

  insert into public.organisation_verification_records
    (organisation_id, check_kind, verified, evidence_note, gstin, recorded_by)
  values (p_organisation_id, p_check, p_verified, v_note, v_gstin, p_actor);

  if p_check = 'gst' then
    update public.organisations set gst_verified = p_verified where id = p_organisation_id;
  else
    update public.organisations set kyc_verified = p_verified where id = p_organisation_id;
  end if;

  insert into public.audit_logs (actor_id, action, entity_kind, entity_id, evidence_note, detail)
  values (
    p_actor,
    case when p_verified then 'record_' || p_check || '_verified' else 'revoke_' || p_check || '_verified' end,
    'organisation',
    p_organisation_id,
    v_note,
    jsonb_build_object('check', p_check, 'verified', p_verified, 'gstin_recorded', v_gstin is not null)
  );
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.console_record_organisation_check(uuid, text, boolean, text, text, uuid)
  from public, anon, authenticated;
grant execute on function public.console_record_organisation_check(uuid, text, boolean, text, text, uuid)
  to service_role;

-- ===========================================================================
-- 3. Verification review.
-- ===========================================================================
create or replace function public.console_review_verification_request(
  p_request_id uuid,
  p_approve boolean,
  p_note text,
  p_actor uuid
)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  req record;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_flag text;
  v_label text;
  next_status text := case when p_approve then 'approved' else 'declined' end;
begin
  if not public.security_is_privileged() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_approve is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if v_note is not null and char_length(v_note) > 1000 then
    return jsonb_build_object('ok', false, 'reason', 'note_too_long');
  end if;

  select * into req from public.verification_requests where id = p_request_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if req.status <> 'pending' then
    return jsonb_build_object('ok', false, 'reason', 'not_pending', 'status', req.status);
  end if;

  v_flag := case req.kind
    when 'identity' then 'identity_verified'
    when 'employment' then 'employment_verified'
    when 'trade' then 'trade_verified'
  end;
  v_label := case req.kind
    when 'identity' then 'Identity'
    when 'employment' then 'Employment'
    when 'trade' then 'Trade'
    when 'skill' then 'Skill'
    when 'credential' then 'Credential'
    when 'project' then 'Project'
    when 'tatva' then 'Tatva'
    else 'Verification'
  end;

  if p_approve then
    if req.profile_id is null then
      return jsonb_build_object('ok', false, 'reason', 'no_profile');
    end if;
    if v_flag is null then
      return jsonb_build_object('ok', false, 'reason', 'unsupported_kind', 'kind', req.kind);
    end if;
    if v_note is null or char_length(v_note) < 10 then
      return jsonb_build_object('ok', false, 'reason', 'evidence_required');
    end if;
  end if;

  update public.verification_requests
  set status = next_status, reviewer_note = v_note, reviewed_at = now(), reviewed_by = p_actor
  where id = p_request_id;

  if p_approve then
    execute format('update public.profiles set %I = true where id = $1', v_flag) using req.profile_id;
  end if;

  insert into public.audit_logs (actor_id, action, entity_kind, entity_id, evidence_note, detail)
  values (
    p_actor,
    'verification_' || next_status,
    'verification_request',
    p_request_id,
    v_note,
    jsonb_build_object(
      'kind', req.kind,
      'profile_id', req.profile_id,
      'organisation_id', req.organisation_id,
      'flag_set', case when p_approve then v_flag end
    )
  );

  if req.profile_id is not null then
    insert into public.notifications (profile_id, kind, title, body, href)
    values (
      req.profile_id,
      'verification',
      case when p_approve then v_label || ' check approved' else v_label || ' verification request declined' end,
      case
        when p_approve then
          'TatvaOps operations approved your ' || lower(v_label) || ' verification request. The '
          || v_label || ' verified mark now shows on your passport.'
        else
          left(
            'TatvaOps operations declined your ' || lower(v_label)
            || ' verification request. Nothing on your passport changed.'
            || coalesce(' Reviewer note: ' || v_note, ''),
            600
          )
      end,
      '/passport'
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'status', next_status,
    'kind', req.kind,
    'profile_id', req.profile_id,
    'flag_set', case when p_approve then v_flag end
  );
end;
$$;

revoke all on function public.console_review_verification_request(uuid, boolean, text, uuid)
  from public, anon, authenticated;
grant execute on function public.console_review_verification_request(uuid, boolean, text, uuid)
  to service_role;

-- ===========================================================================
-- 4. AI review provenance.
-- ===========================================================================
alter table public.organisation_ai_reviews add column if not exists origin text not null default 'operator';
alter table public.organisation_ai_reviews add column if not exists source_refs text[] not null default '{}';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'console_ai_review_origin' and conrelid = 'public.organisation_ai_reviews'::regclass
  ) then
    alter table public.organisation_ai_reviews
      add constraint console_ai_review_origin check (origin in ('operator', 'model'));
  end if;
end
$$;

-- source_count is the number of distinct linked source records, never a typed
-- number. Operator rows have no sources.
create or replace function public.console_ai_review_provenance()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.origin = 'model' then
    new.source_refs := coalesce(
      (select array_agg(distinct btrim(r) order by btrim(r))
       from unnest(coalesce(new.source_refs, '{}'::text[])) as r
       where btrim(r) <> ''),
      '{}'::text[]
    );
    new.source_count := cardinality(new.source_refs);
  else
    new.source_refs := '{}'::text[];
    new.source_count := 0;
  end if;
  return new;
end;
$$;

revoke all on function public.console_ai_review_provenance() from public, anon, authenticated;

drop trigger if exists console_ai_review_provenance on public.organisation_ai_reviews;
create trigger console_ai_review_provenance
  before insert or update on public.organisation_ai_reviews
  for each row execute function public.console_ai_review_provenance();

-- Existing rows were all written by hand (seed or console): they are operator rows.
update public.organisation_ai_reviews set source_count = source_count
where origin = 'operator' and (source_count <> 0 or cardinality(source_refs) <> 0);

-- The two seeded demonstration rows call themselves an "AI pulse" in their text;
-- as operator rows they would be shown as an operator note that claims to be AI.
delete from public.organisation_ai_reviews r
where r.origin = 'operator'
  and (r.summary like 'Demonstration AI pulse%' or r.summary like 'Stored demonstration summary%')
  and exists (
    select 1 from public.seed_manifest m where m.entity_kind = 'organisation' and m.entity_id = r.organisation_id
  );

-- Model summaries below the organisation's threshold are not readable at all.
-- Operator notes are readable: public pages label them as operator notes.
drop policy if exists "identiti_ai_reviews_read" on public.organisation_ai_reviews;
create policy "identiti_ai_reviews_read" on public.organisation_ai_reviews for select
  using (
    public.seed_visible('organisation', organisation_id)
    and (
      origin = 'operator'
      or exists (
        select 1
        from public.organisation_ai_review_settings s
        where s.organisation_id = organisation_ai_reviews.organisation_id
          and s.ai_review_enabled
          and s.ai_review_source = organisation_ai_reviews.source_kind
          and not s.manual_review_required
          and organisation_ai_reviews.source_count >= greatest(s.minimum_source_count, 1)
      )
    )
  );

revoke insert, update, delete, truncate, references, trigger on public.organisation_ai_reviews from anon, authenticated;
grant select on public.organisation_ai_reviews to anon, authenticated;
grant all on public.organisation_ai_reviews to service_role;

-- ===========================================================================
-- 5. Operator-entered provenance.
-- ===========================================================================
alter table public.supervisor_reviews add column if not exists operator_entered boolean not null default false;
alter table public.skill_passport_facts add column if not exists operator_entered boolean not null default false;
alter table public.product_project_uses add column if not exists operator_entered boolean not null default false;
alter table public.organisation_strengths add column if not exists operator_entered boolean not null default false;
alter table public.network_projects add column if not exists testimonial_operator_entered boolean not null default false;

-- Members never write operator-entered rows: anything they insert or change is theirs.
create or replace function public.console_operator_provenance_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.security_is_privileged() then
    return new;
  end if;
  new.operator_entered := false;
  return new;
end;
$$;

revoke all on function public.console_operator_provenance_guard() from public, anon, authenticated;

-- A project's client note keeps its operator mark only while its text is unchanged.
create or replace function public.console_project_testimonial_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.security_is_privileged() then
    return new;
  end if;
  if tg_op = 'INSERT' or new.testimonial is distinct from old.testimonial then
    new.testimonial_operator_entered := false;
  else
    new.testimonial_operator_entered := old.testimonial_operator_entered;
  end if;
  return new;
end;
$$;

revoke all on function public.console_project_testimonial_guard() from public, anon, authenticated;

drop trigger if exists console_provenance_supervisor_reviews on public.supervisor_reviews;
create trigger console_provenance_supervisor_reviews before insert or update on public.supervisor_reviews
  for each row execute function public.console_operator_provenance_guard();
drop trigger if exists console_provenance_skill_passport_facts on public.skill_passport_facts;
create trigger console_provenance_skill_passport_facts before insert or update on public.skill_passport_facts
  for each row execute function public.console_operator_provenance_guard();
drop trigger if exists console_provenance_product_project_uses on public.product_project_uses;
create trigger console_provenance_product_project_uses before insert or update on public.product_project_uses
  for each row execute function public.console_operator_provenance_guard();
drop trigger if exists console_provenance_organisation_strengths on public.organisation_strengths;
create trigger console_provenance_organisation_strengths before insert or update on public.organisation_strengths
  for each row execute function public.console_operator_provenance_guard();
drop trigger if exists console_provenance_project_testimonial on public.network_projects;
create trigger console_provenance_project_testimonial before insert or update on public.network_projects
  for each row execute function public.console_project_testimonial_guard();

-- One-off backfill, first application only. These tables have no member write
-- path (or, for skill facts, members cannot set verified_projects), so their
-- non-demo rows were written by the console without any evidence record:
-- mark them operator-entered and clear the verified marks the console minted.
do $$
declare
  first_run boolean := coalesce((select first from console_trust_first_run limit 1), false);
begin
  if not first_run then
    return;
  end if;

  update public.supervisor_reviews r
  set operator_entered = true, verified_relationship = false
  where not exists (
    select 1 from public.seed_manifest m where m.entity_kind = 'profile' and m.entity_id = r.profile_id
  );

  update public.organisation_strengths s
  set operator_entered = true
  where not exists (
    select 1 from public.seed_manifest m where m.entity_kind = 'organisation' and m.entity_id = s.organisation_id
  );

  update public.product_project_uses u
  set operator_entered = true, verified = false
  where not exists (
    select 1
    from public.brand_products p
    join public.seed_manifest m on m.entity_kind = 'organisation' and m.entity_id = p.organisation_id
    where p.id = u.product_id
  );

  update public.skill_passport_facts f
  set operator_entered = true
  where f.verified_projects > 0
    and not exists (
      select 1 from public.seed_manifest m where m.entity_kind = 'profile' and m.entity_id = f.profile_id
    );

  update public.network_projects p
  set testimonial_operator_entered = true
  where p.testimonial is not null
    and exists (
      select 1 from public.audit_logs a
      where a.action = 'set_project_media' and a.entity_id = p.id
    );

  -- Performance figures were typed in the console and stored as 'self_declared'.
  update public.organisation_performance perf
  set verification_state = 'operator_entered'
  where perf.verification_state = 'self_declared'
    and not exists (
      select 1 from public.seed_manifest m where m.entity_kind = 'organisation' and m.entity_id = perf.organisation_id
    );
end
$$;

drop table if exists console_trust_first_run;

-- ======== 20261207090000_trust_and_listings.sql ========
-- Trust, projects, organisations and listings.
--
-- Fixes (audit ids in brackets; regression tests in tests/db/trust-listings.test.ts):
--   1. Project milestones, media and skills: the insert policies compared
--      project_contributors.project_id with itself, so a contributor on any
--      project could write to every project.                 [rls-organisations-06]
--   2. Project <-> organisation links had no writer. Organisation admins and
--      project creators can now ask for a link; the other side (or an operator)
--      confirms it. Operator-set client / main contractor ids are mirrored.
--                                                            [rls-organisations-12]
--   3. Member-created projects cannot carry a client testimonial, name another
--      organisation as client or main contractor, or claim a Vertex site.
--                                                            [rls-organisations-03]
--   4. People named on a project by someone else stay hidden until they opt in,
--      and anyone can remove themselves from a project.     [rls-organisations-15]
--   5. Reviews: one per reviewer per organisation, label derived from evidence,
--      editable and removable by the author, never by the organisation's own
--      people.                              [rls-organisations-13, actions-content-17]
--   6. Organisation roles: recruiters run listings only; admins manage
--      non-owner members and organisation details; only owners manage owners
--      and roles; the last active owner cannot be removed or demoted.
--                                           [actions-content-08, rls-organisations-01]
--   7. Operator takedown of single jobs and gigs (admin_hidden).
--                                                            [rls-opportunities-12]
--   8. Demonstration listings do not accept real applications.
--                                                            [rls-opportunities-11]
--
-- Idempotent; safe whether or not the project grants new objects to anon /
-- authenticated by default. Every new function, trigger and index is prefixed
-- trust_. Reuses security_is_privileged(), security_pin_columns(),
-- security_is_org_owner(), is_org_staff(), is_org_creator(), seed_visible().

-- ===========================================================================
-- 0. Helpers
-- ===========================================================================

-- The caller's effective role in an organisation: 'owner' for its creator,
-- otherwise the role of their active membership, otherwise null.
create or replace function public.trust_org_role(org_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when auth.uid() is null or org_id is null then null
    when exists (select 1 from public.organisations o where o.id = org_id and o.created_by = auth.uid()) then 'owner'
    else (
      select m.org_role from public.organisation_members m
      where m.organisation_id = org_id and m.profile_id = auth.uid() and m.invite_status = 'active'
    )
  end;
$$;

-- Owners and admins manage organisation details, credentials, services and members.
create or replace function public.trust_is_org_admin(org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.trust_org_role(org_id) in ('owner', 'admin'), false);
$$;

-- Is this membership row the only active owner of its organisation?
create or replace function public.trust_is_last_active_owner(member_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.organisation_members m
    where m.id = member_id and m.org_role = 'owner' and m.invite_status = 'active'
      and not exists (
        select 1 from public.organisation_members other
        where other.organisation_id = m.organisation_id and other.id <> m.id
          and other.org_role = 'owner' and other.invite_status = 'active'
      )
  );
$$;

-- Is the person an active member (any role) of the organisation?
create or replace function public.trust_is_active_member(org_id uuid, person uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.organisation_members m
    where m.organisation_id = org_id and m.profile_id = person and m.invite_status = 'active'
  );
$$;

revoke all on function public.trust_org_role(uuid) from public, anon, authenticated;
revoke all on function public.trust_is_org_admin(uuid) from public, anon, authenticated;
revoke all on function public.trust_is_last_active_owner(uuid) from public, anon, authenticated;
revoke all on function public.trust_is_active_member(uuid, uuid) from public, anon, authenticated;
grant execute on function public.trust_org_role(uuid) to anon, authenticated, service_role;
grant execute on function public.trust_is_org_admin(uuid) to anon, authenticated, service_role;
grant execute on function public.trust_is_last_active_owner(uuid) to authenticated, service_role;
grant execute on function public.trust_is_active_member(uuid, uuid) to authenticated, service_role;

-- Who created a member-created project. Kept out of network_projects so that a
-- private passport's projects section is not revealed through a public column.
create table if not exists public.project_creators (
  project_id uuid primary key references public.network_projects (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.project_creators enable row level security;
create index if not exists trust_project_creators_profile_idx on public.project_creators (profile_id);
revoke all on public.project_creators from anon, authenticated;
grant select on public.project_creators to authenticated;
grant all on public.project_creators to service_role;
drop policy if exists "trust_project_creators_read_own" on public.project_creators;
create policy "trust_project_creators_read_own" on public.project_creators for select to authenticated
  using (profile_id = auth.uid());

create or replace function public.trust_is_project_creator(project uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and exists (
    select 1 from public.project_creators c where c.project_id = project and c.profile_id = auth.uid()
  );
$$;

create or replace function public.trust_project_is_verified(project uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select p.verified from public.network_projects p where p.id = project), false);
$$;

revoke all on function public.trust_is_project_creator(uuid) from public, anon, authenticated;
revoke all on function public.trust_project_is_verified(uuid) from public, anon, authenticated;
grant execute on function public.trust_is_project_creator(uuid) to anon, authenticated, service_role;
grant execute on function public.trust_project_is_verified(uuid) to anon, authenticated, service_role;

-- Record the creator of a project inserted by a signed-in person.
create or replace function public.trust_record_project_creator()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and coalesce(auth.role(), '') <> 'service_role' then
    insert into public.project_creators (project_id, profile_id)
    values (new.id, auth.uid())
    on conflict (project_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.trust_record_project_creator() from public, anon, authenticated;
drop trigger if exists trust_record_project_creator on public.network_projects;
create trigger trust_record_project_creator after insert on public.network_projects
  for each row execute function public.trust_record_project_creator();

-- ===========================================================================
-- 1. Project milestones, media and skills [rls-organisations-06]
--    Before: `c.project_id = project_id` inside the sub-select bound both sides
--    to c, so any contributor anywhere could write to every project. Now the
--    writer must be an opted-in contributor of that very project, and evidence
--    on an operator-verified project changes only through operators.
-- ===========================================================================
create or replace function public.trust_can_add_project_evidence(project uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and exists (
      select 1 from public.project_contributors c
      where c.project_id = project and c.profile_id = auth.uid() and c.opted_in
    )
    and not public.trust_project_is_verified(project);
$$;
revoke all on function public.trust_can_add_project_evidence(uuid) from public, anon, authenticated;
grant execute on function public.trust_can_add_project_evidence(uuid) to authenticated, service_role;

alter table public.project_media add column if not exists created_by uuid references public.profiles (id) on delete set null;
alter table public.project_milestones add column if not exists created_by uuid references public.profiles (id) on delete set null;

-- created_by is the caller, never a value they choose.
create or replace function public.trust_set_created_by()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.security_is_privileged() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
  else
    new.created_by := old.created_by;
    new.project_id := old.project_id;
  end if;
  return new;
end;
$$;
revoke all on function public.trust_set_created_by() from public, anon, authenticated;
drop trigger if exists trust_project_media_created_by on public.project_media;
create trigger trust_project_media_created_by before insert or update on public.project_media
  for each row execute function public.trust_set_created_by();
drop trigger if exists trust_project_milestones_created_by on public.project_milestones;
create trigger trust_project_milestones_created_by before insert or update on public.project_milestones
  for each row execute function public.trust_set_created_by();

drop policy if exists "project_milestones_write_contributor" on public.project_milestones;
create policy "project_milestones_write_contributor" on public.project_milestones for insert to authenticated
  with check (public.trust_can_add_project_evidence(project_milestones.project_id));
drop policy if exists "project_media_write_contributor" on public.project_media;
create policy "project_media_write_contributor" on public.project_media for insert to authenticated
  with check (public.trust_can_add_project_evidence(project_media.project_id));
drop policy if exists "project_skills_write_contributor" on public.project_skills;
create policy "project_skills_write_contributor" on public.project_skills for insert to authenticated
  with check (public.trust_can_add_project_evidence(project_skills.project_id));

-- Authors can remove what they added.
drop policy if exists "trust_project_media_delete_own" on public.project_media;
create policy "trust_project_media_delete_own" on public.project_media for delete to authenticated
  using (created_by = auth.uid());
drop policy if exists "trust_project_milestones_delete_own" on public.project_milestones;
create policy "trust_project_milestones_delete_own" on public.project_milestones for delete to authenticated
  using (created_by = auth.uid());

grant select, insert, delete on public.project_media, public.project_milestones to authenticated;
grant select, insert on public.project_skills to authenticated;
revoke insert, update, delete, truncate, references, trigger
  on public.project_media, public.project_milestones, public.project_skills, public.project_services from anon;
-- project_services has no write policy: nobody but operators writes it.
revoke insert, update, delete, truncate, references, trigger on public.project_services from authenticated;

-- ===========================================================================
-- 2. Member-created projects [rls-organisations-03 residual]
--    Testimonial, client / main contractor and Vertex site are operator-set.
--    Members name organisations through project_organisations instead, which
--    the named organisation must confirm.
-- ===========================================================================
drop trigger if exists trust_pin_network_projects on public.network_projects;
create trigger trust_pin_network_projects before insert or update on public.network_projects
  for each row execute function public.security_pin_columns(
    'testimonial:null', 'client_organisation_id:null', 'main_contractor_id:null', 'vertex_site_id:null'
  );

-- ===========================================================================
-- 3. Project <-> organisation links [rls-organisations-12]
-- ===========================================================================
alter table public.project_organisations add column if not exists status text not null default 'confirmed';
alter table public.project_organisations add column if not exists initiated_by text;
alter table public.project_organisations add column if not exists requested_by uuid references public.profiles (id) on delete set null;
alter table public.project_organisations add column if not exists confirmed_by uuid references public.profiles (id) on delete set null;
alter table public.project_organisations add column if not exists created_at timestamptz not null default now();
alter table public.project_organisations add column if not exists confirmed_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'trust_project_organisations_status_check') then
    alter table public.project_organisations add constraint trust_project_organisations_status_check
      check (status in ('pending', 'confirmed'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'trust_project_organisations_initiated_by_check') then
    alter table public.project_organisations add constraint trust_project_organisations_initiated_by_check
      check (initiated_by is null or initiated_by in ('organisation', 'project'));
  end if;
end
$$;

create index if not exists trust_project_organisations_org_idx
  on public.project_organisations (organisation_id, status);

-- Who may confirm a pending link: the side that did not ask. On a project an
-- operator has verified, only operators change the organisations it names.
create or replace function public.trust_can_confirm_project_link(project uuid, org uuid, initiator text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and not public.trust_project_is_verified(project)
    and case
      when initiator = 'organisation' then public.trust_is_project_creator(project)
      else public.trust_is_org_admin(org)
    end;
$$;
revoke all on function public.trust_can_confirm_project_link(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.trust_can_confirm_project_link(uuid, uuid, text) to authenticated, service_role;

create or replace function public.trust_project_org_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.security_is_privileged() then
    if tg_op = 'UPDATE' and new.status = 'confirmed' and old.status = 'pending' and new.confirmed_at is null then
      new.confirmed_at := now();
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.initiated_by is null then
      raise exception 'Say whether the organisation or the project is asking for this link.' using errcode = '42501';
    end if;
    new.status := 'pending';
    new.requested_by := auth.uid();
    new.confirmed_by := null;
    new.confirmed_at := null;
    new.created_at := now();
    return new;
  end if;

  -- What a link is about never changes; only a pending link can be confirmed.
  new.id := old.id;
  new.project_id := old.project_id;
  new.organisation_id := old.organisation_id;
  new.role := old.role;
  new.scope := old.scope;
  new.initiated_by := old.initiated_by;
  new.requested_by := old.requested_by;
  new.created_at := old.created_at;
  if new.status is not distinct from old.status then
    new.confirmed_by := old.confirmed_by;
    new.confirmed_at := old.confirmed_at;
    return new;
  end if;
  if not (old.status = 'pending' and new.status = 'confirmed') then
    raise exception 'A confirmed link can only be removed.' using errcode = '42501';
  end if;
  if not public.trust_can_confirm_project_link(old.project_id, old.organisation_id, old.initiated_by) then
    raise exception 'Only the other side of this link can confirm it.' using errcode = '42501';
  end if;
  new.confirmed_by := auth.uid();
  new.confirmed_at := now();
  return new;
end;
$$;
revoke all on function public.trust_project_org_guard() from public, anon, authenticated;
drop trigger if exists trust_project_org_guard on public.project_organisations;
create trigger trust_project_org_guard before insert or update on public.project_organisations
  for each row execute function public.trust_project_org_guard();

-- Tell the side that has to answer. Best effort: a notification never blocks the link.
create or replace function public.trust_project_org_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  project_name text;
  project_slug text;
  org_name text;
  org_slug text;
  target uuid;
begin
  if new.status <> 'pending' or auth.uid() is null then
    return new;
  end if;
  select p.name, p.slug into project_name, project_slug from public.network_projects p where p.id = new.project_id;
  select o.name, o.slug into org_name, org_slug from public.organisations o where o.id = new.organisation_id;
  begin
    if new.initiated_by = 'organisation' then
      select c.profile_id into target from public.project_creators c where c.project_id = new.project_id;
      perform public.notify_profile(
        target, 'organisation', 'Project link request',
        coalesce(org_name, 'An organisation') || ' asked to be shown on ' || coalesce(project_name, 'your project') || '.',
        '/projects/' || project_slug
      );
    else
      for target in
        select m.profile_id from public.organisation_members m
        where m.organisation_id = new.organisation_id and m.invite_status = 'active' and m.org_role in ('owner', 'admin')
        union
        select o.created_by from public.organisations o where o.id = new.organisation_id and o.created_by is not null
      loop
        perform public.notify_profile(
          target, 'organisation', 'Project link request',
          coalesce(project_name, 'A project') || ' names ' || coalesce(org_name, 'your organisation') || '. Confirm or decline it.',
          '/companies/' || org_slug || '/edit'
        );
      end loop;
    end if;
  exception when others then
    null;
  end;
  return new;
end;
$$;
revoke all on function public.trust_project_org_notify() from public, anon, authenticated;
drop trigger if exists trust_project_org_notify on public.project_organisations;
create trigger trust_project_org_notify after insert on public.project_organisations
  for each row execute function public.trust_project_org_notify();

-- Operators (the console sets client / main contractor on network_projects)
-- produce confirmed links. Non-privileged writers cannot set those columns.
create or replace function public.trust_mirror_project_organisations()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.client_organisation_id is not null then
    insert into public.project_organisations (project_id, organisation_id, role, status)
    values (new.id, new.client_organisation_id, 'client', 'confirmed')
    on conflict (project_id, organisation_id) do nothing;
  end if;
  if new.main_contractor_id is not null then
    insert into public.project_organisations (project_id, organisation_id, role, status)
    values (new.id, new.main_contractor_id, 'main_contractor', 'confirmed')
    on conflict (project_id, organisation_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.trust_mirror_project_organisations() from public, anon, authenticated;
drop trigger if exists trust_mirror_project_organisations on public.network_projects;
create trigger trust_mirror_project_organisations
  after insert or update of client_organisation_id, main_contractor_id on public.network_projects
  for each row execute function public.trust_mirror_project_organisations();

-- Backfill from the existing columns. Links on verified, seeded or
-- operator-created projects are confirmed; others (which any member could have
-- written before this migration) wait for the named organisation to confirm.
insert into public.project_organisations (project_id, organisation_id, role, status, initiated_by)
select p.id, x.org_id, x.role,
       case when trusted.ok then 'confirmed' else 'pending' end,
       case when trusted.ok then null else 'project' end
from public.network_projects p
cross join lateral (
  values (p.client_organisation_id, 'client'), (p.main_contractor_id, 'main_contractor')
) as x (org_id, role)
cross join lateral (
  select p.verified
    or exists (select 1 from public.seed_manifest s where s.entity_kind = 'project' and s.entity_id = p.id)
    or exists (select 1 from public.audit_logs a where a.action = 'create_project' and a.entity_id = p.id) as ok
) as trusted
where x.org_id is not null
on conflict (project_id, organisation_id) do nothing;

drop policy if exists "project_orgs_read" on public.project_organisations;
create policy "project_orgs_read" on public.project_organisations for select
  using (
    public.seed_visible('project_org', id)
    and (
      status = 'confirmed'
      or (
        auth.uid() is not null
        and (
          requested_by = auth.uid()
          or public.is_org_staff(organisation_id)
          or public.trust_is_project_creator(project_id)
        )
      )
    )
  );

drop policy if exists "trust_project_orgs_request" on public.project_organisations;
create policy "trust_project_orgs_request" on public.project_organisations for insert to authenticated
  with check (
    (initiated_by = 'organisation' and public.trust_is_org_admin(organisation_id))
    or (initiated_by = 'project' and public.trust_is_project_creator(project_id))
  );

drop policy if exists "trust_project_orgs_confirm" on public.project_organisations;
create policy "trust_project_orgs_confirm" on public.project_organisations for update to authenticated
  using (status = 'pending' and public.trust_can_confirm_project_link(project_id, organisation_id, initiated_by))
  with check (public.trust_can_confirm_project_link(project_id, organisation_id, initiated_by));

-- Decline, withdraw or remove. An organisation can always withdraw a request;
-- on a verified project confirmed links are operator-managed.
drop policy if exists "trust_project_orgs_remove" on public.project_organisations;
create policy "trust_project_orgs_remove" on public.project_organisations for delete to authenticated
  using (
    (status = 'pending' and (
      requested_by = auth.uid()
      or public.trust_is_org_admin(organisation_id)
      or public.trust_is_project_creator(project_id)
    ))
    or (
      not public.trust_project_is_verified(project_id)
      and (public.trust_is_org_admin(organisation_id) or public.trust_is_project_creator(project_id))
    )
  );

grant select, insert, update, delete on public.project_organisations to authenticated;
revoke insert, update, delete, truncate, references, trigger on public.project_organisations from anon;
revoke truncate, references, trigger on public.project_organisations from authenticated;

-- ===========================================================================
-- 4. Project contributors and consent [rls-organisations-15]
-- ===========================================================================
create or replace function public.trust_contributor_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  -- Migrations and seed functions run as the owner without an API role.
  trusted boolean := current_user in ('postgres', 'supabase_admin') and coalesce(auth.role(), '') <> 'service_role';
  is_self boolean;
begin
  if trusted then
    return new;
  end if;

  if tg_op = 'INSERT' then
    -- Named by someone else (organisation staff, or an operator through the
    -- service role): hidden until the person opts in.
    if auth.uid() is distinct from new.profile_id then
      new.opted_in := false;
    end if;
    return new;
  end if;

  new.id := old.id;
  new.project_id := old.project_id;
  new.profile_id := old.profile_id;
  is_self := auth.uid() is not distinct from old.profile_id;

  if not is_self and new.opted_in and not old.opted_in then
    -- Only the person can opt in. Operators may still hide a row.
    new.opted_in := false;
  end if;

  -- On a verified project the role and organisation are operator evidence.
  if not public.security_is_privileged() and public.trust_project_is_verified(old.project_id) then
    new.organisation_id := old.organisation_id;
    new.role_title := old.role_title;
    new.contribution := old.contribution;
  end if;
  return new;
end;
$$;
revoke all on function public.trust_contributor_guard() from public, anon, authenticated;
drop trigger if exists trust_contributor_guard on public.project_contributors;
create trigger trust_contributor_guard before insert or update on public.project_contributors
  for each row execute function public.trust_contributor_guard();

-- Organisation owners and admins can name an active member of their
-- organisation on an unverified project their organisation is confirmed on.
create or replace function public.trust_can_name_contributor(project uuid, org uuid, person uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select org is not null
    and public.trust_is_org_admin(org)
    and public.trust_is_active_member(org, person)
    and not public.trust_project_is_verified(project)
    and exists (
      select 1 from public.project_organisations po
      where po.project_id = project and po.organisation_id = org and po.status = 'confirmed'
    );
$$;
revoke all on function public.trust_can_name_contributor(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.trust_can_name_contributor(uuid, uuid, uuid) to authenticated, service_role;

drop policy if exists "trust_contributors_named_by_org" on public.project_contributors;
create policy "trust_contributors_named_by_org" on public.project_contributors for insert to authenticated
  with check (
    profile_id <> auth.uid()
    and opted_in = false
    and public.trust_can_name_contributor(project_id, organisation_id, profile_id)
  );

-- A person can always take themselves off a project (decline or leave).
drop policy if exists "trust_contributors_delete_self" on public.project_contributors;
create policy "trust_contributors_delete_self" on public.project_contributors for delete to authenticated
  using (profile_id = auth.uid());

drop policy if exists "contributors_update_own" on public.project_contributors;
create policy "contributors_update_own" on public.project_contributors for update to authenticated
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

grant select, insert, update, delete on public.project_contributors to authenticated;
revoke insert, update, delete, truncate, references, trigger on public.project_contributors from anon;

-- ===========================================================================
-- 5. Reviews [rls-organisations-13, actions-content-17]
-- ===========================================================================
alter table public.reviews add column if not exists edited_at timestamptz;

-- How a project role ranks along the contract chain: a client engages the
-- main contractor, who engages subcontractors, vendors and consultants.
create or replace function public.trust_project_role_rank(role text)
returns integer
language sql
immutable
set search_path = public
as $$
  select case role when 'client' then 0 when 'main_contractor' then 1 else 2 end;
$$;
revoke all on function public.trust_project_role_rank(text) from public, anon, authenticated;
grant execute on function public.trust_project_role_rank(text) to authenticated, service_role;

-- The evidence on which the caller may review an organisation: an
-- operator-verified project the caller opted into, which the organisation is
-- confirmed on, and a relationship that follows from it:
--   verified_employer: the caller worked on it for this organisation;
--   verified_client:   the caller worked on it for an organisation higher up
--                      the contract chain (client above main contractor above
--                      subcontractors, vendors and consultants).
-- Nobody reviews an organisation they created, belong to or are invited to.
create or replace function public.trust_review_basis(org_id uuid)
returns table (project_id uuid, relationship text)
language sql
stable
security definer
set search_path = public
as $$
  select distinct on (c.project_id) c.project_id,
         case when c.organisation_id = org_id then 'verified_employer' else 'verified_client' end
  from public.project_contributors c
  join public.network_projects p on p.id = c.project_id and p.verified
  join public.project_organisations target
    on target.project_id = c.project_id and target.organisation_id = org_id and target.status = 'confirmed'
  where auth.uid() is not null
    and c.profile_id = auth.uid()
    and c.opted_in
    and (
      c.organisation_id = org_id
      or exists (
        select 1 from public.project_organisations mine
        where mine.project_id = c.project_id
          and mine.organisation_id = c.organisation_id
          and mine.status = 'confirmed'
          and public.trust_project_role_rank(mine.role) < public.trust_project_role_rank(target.role)
      )
    )
    and not exists (select 1 from public.organisations o where o.id = org_id and o.created_by = auth.uid())
    and not exists (
      select 1 from public.organisation_members m
      where m.organisation_id = org_id and m.profile_id = auth.uid() and m.invite_status in ('invited', 'active')
    )
  order by c.project_id, (c.organisation_id = org_id) desc;
$$;
revoke all on function public.trust_review_basis(uuid) from public, anon, authenticated;
grant execute on function public.trust_review_basis(uuid) to authenticated, service_role;

create or replace function public.can_review_organisation(org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.trust_review_basis(org_id));
$$;
revoke all on function public.can_review_organisation(uuid) from public, anon, authenticated;
grant execute on function public.can_review_organisation(uuid) to anon, authenticated, service_role;

-- Reviewer details for the trigger (profiles columns may not be readable by the caller).
create or replace function public.trust_reviewer_details(project uuid)
returns table (full_name text, role_title text)
language sql
stable
security definer
set search_path = public
as $$
  select pr.full_name,
         (select c.role_title from public.project_contributors c where c.project_id = project and c.profile_id = auth.uid())
  from public.profiles pr
  where pr.id = auth.uid();
$$;
revoke all on function public.trust_reviewer_details(uuid) from public, anon, authenticated;
grant execute on function public.trust_reviewer_details(uuid) to authenticated, service_role;

create or replace function public.trust_review_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  basis record;
  details record;
begin
  if public.security_is_privileged() then
    return new;
  end if;

  if new.rating is null or new.rating <> trunc(new.rating) or new.rating < 1 or new.rating > 5 then
    raise exception 'Choose a whole-star rating from 1 to 5.' using errcode = '23514';
  end if;

  if tg_op = 'INSERT' then
    new.reviewer_profile_id := auth.uid();
    select b.project_id, b.relationship into basis
    from public.trust_review_basis(new.organisation_id) b
    where new.project_id is null or b.project_id = new.project_id
    order by (b.relationship = 'verified_client') desc, b.project_id
    limit 1;
    if basis.project_id is null then
      raise exception 'You can review an organisation only after working with it on a project an operator has verified.'
        using errcode = '42501';
    end if;
    new.project_id := basis.project_id;
    new.relationship := basis.relationship;
    select d.full_name, d.role_title into details from public.trust_reviewer_details(basis.project_id) d;
    new.reviewer_name := details.full_name;
    new.reviewer_role := details.role_title;
    new.created_at := now();
    new.edited_at := null;
    return new;
  end if;

  -- Only the rating and the words change; the evidence stays as derived.
  new.id := old.id;
  new.organisation_id := old.organisation_id;
  new.reviewer_profile_id := old.reviewer_profile_id;
  new.project_id := old.project_id;
  new.relationship := old.relationship;
  new.reviewer_name := old.reviewer_name;
  new.reviewer_role := old.reviewer_role;
  new.created_at := old.created_at;
  if public.trust_org_role(old.organisation_id) is not null
     or public.trust_is_active_member(old.organisation_id, auth.uid()) then
    raise exception 'People from this organisation cannot edit a review of it.' using errcode = '42501';
  end if;
  if new.rating is distinct from old.rating or new.body is distinct from old.body then
    new.edited_at := now();
  else
    new.edited_at := old.edited_at;
  end if;
  return new;
end;
$$;
revoke all on function public.trust_review_guard() from public, anon, authenticated;
drop trigger if exists trust_review_guard on public.reviews;
create trigger trust_review_guard before insert or update on public.reviews
  for each row execute function public.trust_review_guard();

-- One review per reviewer per organisation: keep the newest, then enforce.
delete from public.reviews r
where r.reviewer_profile_id is not null
  and exists (
    select 1 from public.reviews newer
    where newer.organisation_id = r.organisation_id
      and newer.reviewer_profile_id = r.reviewer_profile_id
      and (newer.created_at, newer.id) > (r.created_at, r.id)
  );
create unique index if not exists trust_reviews_one_per_reviewer
  on public.reviews (organisation_id, reviewer_profile_id)
  where reviewer_profile_id is not null;

drop policy if exists "reviews_insert_verified" on public.reviews;
create policy "reviews_insert_verified" on public.reviews for insert to authenticated
  with check (reviewer_profile_id = auth.uid() and public.can_review_organisation(organisation_id));

drop policy if exists "trust_reviews_update_own" on public.reviews;
create policy "trust_reviews_update_own" on public.reviews for update to authenticated
  using (reviewer_profile_id = auth.uid())
  with check (reviewer_profile_id = auth.uid());

drop policy if exists "trust_reviews_delete_own" on public.reviews;
create policy "trust_reviews_delete_own" on public.reviews for delete to authenticated
  using (reviewer_profile_id = auth.uid());

grant select, insert, update, delete on public.reviews to authenticated;
revoke insert, update, delete, truncate, references, trigger on public.reviews from anon;
revoke truncate, references, trigger on public.reviews from authenticated;

-- ===========================================================================
-- 6. Organisation roles [actions-content-08, rls-organisations-01 residual]
--    owner     everything, including other owners and every role change
--    admin     organisation details, credentials, services, non-owner members
--    recruiter jobs, gigs and their applications only
--    member    nothing beyond their own membership
-- ===========================================================================
drop policy if exists "orgs_update_staff" on public.organisations;
create policy "orgs_update_staff" on public.organisations for update to authenticated
  using (public.trust_is_org_admin(id))
  with check (public.trust_is_org_admin(id));

drop policy if exists "org_creds_write_staff" on public.organisation_credentials;
create policy "org_creds_write_staff" on public.organisation_credentials for all to authenticated
  using (public.trust_is_org_admin(organisation_id))
  with check (public.trust_is_org_admin(organisation_id));

drop policy if exists "services_write_staff" on public.organisation_services;
create policy "services_write_staff" on public.organisation_services for all to authenticated
  using (public.trust_is_org_admin(organisation_id))
  with check (public.trust_is_org_admin(organisation_id));

drop policy if exists "org_members_insert_staff" on public.organisation_members;
create policy "org_members_insert_staff" on public.organisation_members for insert to authenticated
  with check (public.trust_is_org_admin(organisation_id));

drop policy if exists "org_members_update_staff" on public.organisation_members;
create policy "org_members_update_staff" on public.organisation_members for update to authenticated
  using (public.trust_is_org_admin(organisation_id) or profile_id = auth.uid())
  with check (public.trust_is_org_admin(organisation_id) or profile_id = auth.uid());

drop policy if exists "org_members_delete_staff" on public.organisation_members;
create policy "org_members_delete_staff" on public.organisation_members for delete to authenticated
  using (public.trust_is_org_admin(organisation_id) or profile_id = auth.uid());

-- Owners and admins see every membership row, including private ones and invitations.
drop policy if exists "trust_org_members_read_admin" on public.organisation_members;
create policy "trust_org_members_read_admin" on public.organisation_members for select to authenticated
  using (public.trust_is_org_admin(organisation_id));

-- Runs after security_org_member_guard (triggers fire in name order).
create or replace function public.trust_org_member_roles()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  is_owner boolean;
  is_self boolean;
begin
  if public.security_is_privileged() then
    return new;
  end if;
  is_owner := public.security_is_org_owner(new.organisation_id);

  if tg_op = 'INSERT' then
    if not public.trust_is_org_admin(new.organisation_id) then
      raise exception 'Only organisation owners and admins can add members.' using errcode = '42501';
    end if;
    return new;
  end if;

  is_self := old.profile_id = auth.uid();
  if not is_self then
    if old.org_role = 'owner' and not is_owner then
      raise exception 'Only an owner can change another owner''s membership.' using errcode = '42501';
    end if;
    if new.org_role is distinct from old.org_role and not is_owner then
      raise exception 'Only an owner can change roles.' using errcode = '42501';
    end if;
  elsif new.org_role is distinct from old.org_role and not is_owner then
    -- Anyone may step down; only owners raise a role.
    if not (
      (old.org_role = 'admin' and new.org_role in ('recruiter', 'member'))
      or (old.org_role = 'recruiter' and new.org_role = 'member')
    ) then
      raise exception 'Only an owner can change roles.' using errcode = '42501';
    end if;
  end if;

  if old.org_role = 'owner' and old.invite_status = 'active'
     and (new.org_role <> 'owner' or new.invite_status <> 'active')
     and public.trust_is_last_active_owner(old.id) then
    raise exception 'An organisation needs at least one owner. Make someone else an owner first.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.trust_org_member_roles() from public, anon, authenticated;
drop trigger if exists trust_org_member_roles on public.organisation_members;
create trigger trust_org_member_roles before insert or update on public.organisation_members
  for each row execute function public.trust_org_member_roles();

create or replace function public.trust_org_member_delete_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.security_is_privileged() then
    return old;
  end if;
  if old.profile_id <> auth.uid() and old.org_role = 'owner' and not public.security_is_org_owner(old.organisation_id) then
    raise exception 'Only an owner can remove another owner.' using errcode = '42501';
  end if;
  if public.trust_is_last_active_owner(old.id) then
    raise exception 'An organisation needs at least one owner. Make someone else an owner first.' using errcode = '42501';
  end if;
  return old;
end;
$$;
revoke all on function public.trust_org_member_delete_guard() from public, anon, authenticated;
drop trigger if exists trust_org_member_delete_guard on public.organisation_members;
create trigger trust_org_member_delete_guard before delete on public.organisation_members
  for each row execute function public.trust_org_member_delete_guard();

-- ===========================================================================
-- 7. Operator takedown of listings [rls-opportunities-12]
-- ===========================================================================
alter table public.job_posts add column if not exists admin_hidden boolean not null default false;
alter table public.gig_posts add column if not exists admin_hidden boolean not null default false;

drop trigger if exists trust_pin_job_posts on public.job_posts;
create trigger trust_pin_job_posts before insert or update on public.job_posts
  for each row execute function public.security_pin_columns('admin_hidden:false');
drop trigger if exists trust_pin_gig_posts on public.gig_posts;
create trigger trust_pin_gig_posts before insert or update on public.gig_posts
  for each row execute function public.security_pin_columns('admin_hidden:false');

-- Restrictive: applies on top of whatever permissive read policy exists.
drop policy if exists "trust_jobs_takedown" on public.job_posts;
create policy "trust_jobs_takedown" on public.job_posts as restrictive for select
  using (not admin_hidden or public.is_org_staff(organisation_id));
drop policy if exists "trust_gigs_takedown" on public.gig_posts;
create policy "trust_gigs_takedown" on public.gig_posts as restrictive for select
  using (not admin_hidden or public.is_org_staff(organisation_id));

create index if not exists trust_job_posts_hidden_idx on public.job_posts (id) where admin_hidden;
create index if not exists trust_gig_posts_hidden_idx on public.gig_posts (id) where admin_hidden;

-- ===========================================================================
-- 8. Applications only to live, real listings
--    [rls-opportunities-12, rls-opportunities-11 residual]
-- ===========================================================================
-- Why a listing refuses this applicant: 'hidden', 'demo' or null.
create or replace function public.trust_listing_refusal(kind text, listing uuid, applicant uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  with l as (
    select j.id, j.organisation_id, j.admin_hidden from public.job_posts j where kind = 'job' and j.id = listing
    union all
    select g.id, g.organisation_id, g.admin_hidden from public.gig_posts g where kind = 'gig' and g.id = listing
  )
  select case
    when l.admin_hidden then 'hidden'
    when (
      exists (select 1 from public.seed_manifest s where s.entity_kind = kind and s.entity_id = l.id)
      or exists (select 1 from public.seed_manifest s where s.entity_kind = 'organisation' and s.entity_id = l.organisation_id)
    ) and not exists (select 1 from public.seed_manifest s where s.entity_kind = 'profile' and s.entity_id = applicant)
      then 'demo'
  end
  from l;
$$;
revoke all on function public.trust_listing_refusal(text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.trust_listing_refusal(text, uuid, uuid) to authenticated, service_role;

create or replace function public.trust_application_listing_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  kind text := case when tg_table_name = 'job_applications' then 'job' else 'gig' end;
  listing uuid := (to_jsonb(new) ->> (kind || '_id'))::uuid;
  refusal text;
begin
  if public.security_is_privileged() then
    return new;
  end if;
  -- New applications, and re-applying after a withdrawal.
  if tg_op = 'UPDATE' and not (old.status = 'withdrawn' and new.status = 'submitted') then
    return new;
  end if;
  refusal := public.trust_listing_refusal(kind, listing, new.profile_id);
  if refusal = 'hidden' then
    raise exception 'This listing was removed by the platform and no longer accepts applications.' using errcode = '42501';
  elsif refusal = 'demo' then
    raise exception 'This is a demonstration listing. Applications are disabled.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.trust_application_listing_guard() from public, anon, authenticated;
drop trigger if exists trust_job_application_listing on public.job_applications;
create trigger trust_job_application_listing before insert or update on public.job_applications
  for each row execute function public.trust_application_listing_guard();
drop trigger if exists trust_gig_application_listing on public.gig_applications;
create trigger trust_gig_application_listing before insert or update on public.gig_applications
  for each row execute function public.trust_application_listing_guard();

-- service_role keeps full access whatever the project's default privileges.
grant all on public.project_creators, public.project_organisations, public.reviews, public.project_contributors,
  public.project_media, public.project_milestones, public.project_skills, public.project_services,
  public.job_posts, public.gig_posts, public.organisation_members to service_role;

-- ======== 20261207091000_social_and_journals.sql ========
-- Social integrity, privacy of viewers, the operator-hidden cascade, and site
-- journals end to end.
--
-- Every defect fixed here was reproduced on a local PostgreSQL database built
-- from the previous migrations; regression tests live in
-- tests/db/social-journals.test.ts.
--
--   1. Blocks are enforced by the database, in both directions, for connection
--      requests, follows, comments, reactions, recommendations, recommendation
--      requests, skill endorsements and messages in existing threads. One
--      helper, social_blocked(a, b), answers for the two people involved only.
--      Blocking also removes the connection and follows between the two people.
--   2. Profile owners no longer read who viewed them or who searched for what.
--      profile_views and search_appearances are readable by the service role
--      only; owners get counts through social_profile_view_stats() and
--      social_search_appearance_stats().
--   3. An operator-hidden profile or organisation hides its dependent rows too
--      (skills, certifications, education, services, evidence, portfolio,
--      supervisor reviews, skill facts, experiences, recommendations, comments,
--      reactions, endorsements; organisation services, credentials, products,
--      videos, posts, members and reviews). Owners and staff keep access.
--      Implemented as RESTRICTIVE policies so they hold whatever permissive
--      policy other migrations define.
--   4. Recommendations: one per author per recipient, editable and deletable by
--      the author, hideable and removable by the recipient.
--   5. Site journals: operator-only and AI-labelled columns are pinned, the only
--      owner status change is draft -> pending_review, contributors join by
--      accepting an invitation from the owner, owners edit while draft or in
--      review and delete drafts, entry authors edit and delete their entries
--      while the journal is open, and field notes stay one level deep.
--
-- Idempotent, and safe whether or not the project grants new objects to anon /
-- authenticated by default: every function gets explicit revokes and grants.

-- ===========================================================================
-- 1. Blocks.
-- ===========================================================================

-- Is there a block, in either direction, between a and b? Answers only for a
-- caller who is one of the two people (or the service role), so nobody can probe
-- who blocked whom.
create or replace function public.social_blocked(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select a is not null
    and b is not null
    and a <> b
    and (coalesce(auth.uid() in (a, b), false) or coalesce(auth.role(), '') = 'service_role')
    and exists (
      select 1 from public.profile_blocks pb
      where (pb.blocker_id = a and pb.blocked_id = b)
         or (pb.blocker_id = b and pb.blocked_id = a)
    );
$$;

-- Is the caller blocked with the author of this post? (Posts may be hidden from
-- the caller by audience rules, so the author is resolved with definer rights.)
create or replace function public.social_post_blocked(post uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.posts p
    where p.id = post
      and p.author_profile_id is not null
      and public.social_blocked(auth.uid(), p.author_profile_id)
  );
$$;

-- Is the caller blocked with the owner of this profile skill?
create or replace function public.social_skill_blocked(skill uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profile_skills ps
    where ps.id = skill
      and public.social_blocked(auth.uid(), ps.profile_id)
  );
$$;

-- Is the caller blocked with anyone else in this conversation?
create or replace function public.social_conversation_blocked(conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.security_is_conversation_member(conversation)
    and exists (
      select 1 from public.conversation_members m
      where m.conversation_id = conversation
        and m.profile_id <> auth.uid()
        and public.social_blocked(auth.uid(), m.profile_id)
    );
$$;

revoke all on function public.social_blocked(uuid, uuid) from public, anon, authenticated;
revoke all on function public.social_post_blocked(uuid) from public, anon, authenticated;
revoke all on function public.social_skill_blocked(uuid) from public, anon, authenticated;
revoke all on function public.social_conversation_blocked(uuid) from public, anon, authenticated;
-- Policies run these as the requesting role.
grant execute on function public.social_blocked(uuid, uuid) to anon, authenticated, service_role;
grant execute on function public.social_post_blocked(uuid) to anon, authenticated, service_role;
grant execute on function public.social_skill_blocked(uuid) to anon, authenticated, service_role;
grant execute on function public.social_conversation_blocked(uuid) to anon, authenticated, service_role;

-- RESTRICTIVE write policies: AND-ed with whatever permissive policy exists.
drop policy if exists "social_block_connections_insert" on public.connections;
create policy "social_block_connections_insert" on public.connections
  as restrictive for insert to anon, authenticated
  with check (not public.social_blocked(requester_id, addressee_id));

-- Re-opening a declined request or accepting one is refused across a block.
drop policy if exists "social_block_connections_update" on public.connections;
create policy "social_block_connections_update" on public.connections
  as restrictive for update to anon, authenticated
  using (true)
  with check (status not in ('pending', 'accepted') or not public.social_blocked(requester_id, addressee_id));

drop policy if exists "social_block_follows_insert" on public.follows;
create policy "social_block_follows_insert" on public.follows
  as restrictive for insert to anon, authenticated
  with check (person_id is null or not public.social_blocked(follower_id, person_id));

drop policy if exists "social_block_comments_insert" on public.comments;
create policy "social_block_comments_insert" on public.comments
  as restrictive for insert to anon, authenticated
  with check (not public.social_post_blocked(post_id));

drop policy if exists "social_block_reactions_insert" on public.post_reactions;
create policy "social_block_reactions_insert" on public.post_reactions
  as restrictive for insert to anon, authenticated
  with check (not public.social_post_blocked(post_id));

drop policy if exists "social_block_recommendations_insert" on public.recommendations;
create policy "social_block_recommendations_insert" on public.recommendations
  as restrictive for insert to anon, authenticated
  with check (not public.social_blocked(from_profile_id, to_profile_id));

-- An author cannot keep rewriting a recommendation about someone who blocked them.
drop policy if exists "social_block_recommendations_update" on public.recommendations;
create policy "social_block_recommendations_update" on public.recommendations
  as restrictive for update to anon, authenticated
  using (true)
  with check (from_profile_id <> auth.uid() or not public.social_blocked(from_profile_id, to_profile_id));

drop policy if exists "social_block_rec_requests_insert" on public.recommendation_requests;
create policy "social_block_rec_requests_insert" on public.recommendation_requests
  as restrictive for insert to anon, authenticated
  with check (not public.social_blocked(from_profile_id, to_profile_id));

drop policy if exists "social_block_endorsements_insert" on public.endorsements;
create policy "social_block_endorsements_insert" on public.endorsements
  as restrictive for insert to anon, authenticated
  with check (not public.social_skill_blocked(profile_skill_id));

drop policy if exists "social_block_skill_verifications_insert" on public.skill_verifications;
create policy "social_block_skill_verifications_insert" on public.skill_verifications
  as restrictive for insert to anon, authenticated
  with check (not public.social_skill_blocked(profile_skill_id));

-- Existing threads: nobody writes into a conversation with someone they blocked
-- or who blocked them. (Adding a blocked peer was already refused.)
drop policy if exists "social_block_messages_insert" on public.messages;
create policy "social_block_messages_insert" on public.messages
  as restrictive for insert to anon, authenticated
  with check (not public.social_conversation_blocked(conversation_id));

-- Blocking someone ends the connection and the follows between the two people,
-- and closes open recommendation requests between them.
create or replace function public.social_block_cascade()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.connections c
  where (c.requester_id = new.blocker_id and c.addressee_id = new.blocked_id)
     or (c.requester_id = new.blocked_id and c.addressee_id = new.blocker_id);
  delete from public.follows f
  where (f.follower_id = new.blocker_id and f.person_id = new.blocked_id)
     or (f.follower_id = new.blocked_id and f.person_id = new.blocker_id);
  update public.recommendation_requests r
  set status = 'declined'
  where r.status = 'pending'
    and ((r.from_profile_id = new.blocker_id and r.to_profile_id = new.blocked_id)
      or (r.from_profile_id = new.blocked_id and r.to_profile_id = new.blocker_id));
  return null;
end;
$$;

revoke all on function public.social_block_cascade() from public, anon, authenticated;
drop trigger if exists social_block_cascade on public.profile_blocks;
create trigger social_block_cascade after insert on public.profile_blocks
  for each row execute function public.social_block_cascade();

-- Blocks that already exist: apply the same clean-up once.
delete from public.connections c
using public.profile_blocks b
where (c.requester_id = b.blocker_id and c.addressee_id = b.blocked_id)
   or (c.requester_id = b.blocked_id and c.addressee_id = b.blocker_id);
delete from public.follows f
using public.profile_blocks b
where (f.follower_id = b.blocker_id and f.person_id = b.blocked_id)
   or (f.follower_id = b.blocked_id and f.person_id = b.blocker_id);

-- ===========================================================================
-- 2. Who viewed me / who searched: counts only.
-- ===========================================================================
revoke select, update, delete, truncate, references, trigger on public.profile_views from anon, authenticated;
drop policy if exists "profile_views_own" on public.profile_views;

revoke all on public.search_appearances from anon, authenticated;
drop policy if exists "search_appearances_own" on public.search_appearances;
drop policy if exists "search_appearances_insert" on public.search_appearances;

grant all on public.profile_views, public.search_appearances to service_role;

create or replace function public.social_profile_view_stats()
returns table (total_views integer, unique_viewers integer, views_last_30_days integer)
language sql
stable
security definer
set search_path = public
as $$
  select
    count(*)::integer,
    count(distinct v.viewer_profile_id)::integer,
    (count(*) filter (where v.created_at > now() - interval '30 days'))::integer
  from public.profile_views v
  where auth.uid() is not null
    and v.viewed_profile_id = auth.uid();
$$;

create or replace function public.social_search_appearance_stats()
returns table (total_appearances integer, appearances_last_7_days integer, appearances_last_30_days integer)
language sql
stable
security definer
set search_path = public
as $$
  select
    count(*)::integer,
    (count(*) filter (where s.created_at > now() - interval '7 days'))::integer,
    (count(*) filter (where s.created_at > now() - interval '30 days'))::integer
  from public.search_appearances s
  where auth.uid() is not null
    and s.profile_id = auth.uid();
$$;

revoke all on function public.social_profile_view_stats() from public, anon, authenticated;
revoke all on function public.social_search_appearance_stats() from public, anon, authenticated;
grant execute on function public.social_profile_view_stats() to authenticated, service_role;
grant execute on function public.social_search_appearance_stats() to authenticated, service_role;

-- ===========================================================================
-- 3. Operator-hidden profiles and organisations hide their dependent rows.
-- ===========================================================================

-- Is this profile publicly listed? (exists, not hidden by an operator, and not
-- demo data that is switched off). Always true for the profile's own owner.
create or replace function public.social_profile_listed(pid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select pid is not null and (
    pid = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = pid
        and not coalesce(p.admin_hidden, false)
        and public.seed_visible('profile', p.id)
    )
  );
$$;

revoke all on function public.social_profile_listed(uuid) from public, anon, authenticated;
grant execute on function public.social_profile_listed(uuid) to anon, authenticated, service_role;

do $$
declare
  spec text[];
begin
  foreach spec slice 1 in array array[
    -- Profiles: the owner keeps access (social_profile_listed is true for them).
    ['profile_skills', 'social_hidden_profile_skills', 'public.social_profile_listed(profile_id)'],
    ['profile_certifications', 'social_hidden_profile_certifications', 'public.social_profile_listed(profile_id)'],
    ['profile_education', 'social_hidden_profile_education', 'public.social_profile_listed(profile_id)'],
    ['profile_services', 'social_hidden_profile_services', 'public.social_profile_listed(profile_id)'],
    ['evidence_items', 'social_hidden_profile_evidence', 'public.social_profile_listed(profile_id)'],
    ['work_portfolio_items', 'social_hidden_profile_portfolio', 'public.social_profile_listed(profile_id)'],
    ['supervisor_reviews', 'social_hidden_profile_supervisor_reviews', 'public.social_profile_listed(profile_id)'],
    ['skill_passport_facts', 'social_hidden_profile_skill_facts', 'public.social_profile_listed(profile_id)'],
    ['professional_experiences', 'social_hidden_profile_experiences', 'public.social_profile_listed(profile_id)'],
    ['recommendations', 'social_hidden_profile_recommendations',
      'public.social_profile_listed(from_profile_id) and public.social_profile_listed(to_profile_id)'],
    ['comments', 'social_hidden_profile_comments', 'public.social_profile_listed(author_profile_id)'],
    ['post_reactions', 'social_hidden_profile_reactions', 'public.social_profile_listed(profile_id)'],
    ['endorsements', 'social_hidden_profile_endorsements', 'public.social_profile_listed(endorser_id)'],
    -- Organisations: staff keep access (security_org_listed is true for them).
    ['organisation_services', 'social_hidden_org_services', 'public.security_org_listed(organisation_id)'],
    ['organisation_credentials', 'social_hidden_org_credentials', 'public.security_org_listed(organisation_id)'],
    ['brand_products', 'social_hidden_org_products', 'public.security_org_listed(organisation_id)'],
    ['organisation_videos', 'social_hidden_org_videos', 'public.security_org_listed(organisation_id)'],
    ['posts', 'social_hidden_org_posts', 'author_organisation_id is null or public.security_org_listed(author_organisation_id)'],
    ['organisation_members', 'social_hidden_org_members', 'profile_id = auth.uid() or public.security_org_listed(organisation_id)'],
    ['reviews', 'social_hidden_org_reviews',
      'public.security_org_listed(organisation_id) and (reviewer_profile_id is null or public.social_profile_listed(reviewer_profile_id))']
  ] loop
    if to_regclass('public.' || spec[1]) is not null then
      execute format('drop policy if exists %I on public.%I', spec[2], spec[1]);
      execute format(
        'create policy %I on public.%I as restrictive for select to anon, authenticated using (%s)',
        spec[2], spec[1], spec[3]
      );
    end if;
  end loop;
end
$$;

-- ===========================================================================
-- 4. Recommendations: one per author per recipient; the author edits or
--    deletes, the recipient hides or removes.
-- ===========================================================================
alter table public.recommendations add column if not exists status text not null default 'published';
alter table public.recommendations add column if not exists updated_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.recommendations'::regclass and conname = 'social_recommendations_status_check'
  ) then
    alter table public.recommendations
      add constraint social_recommendations_status_check check (status in ('published', 'hidden'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.recommendations'::regclass and conname = 'social_recommendations_size_check'
  ) then
    alter table public.recommendations
      add constraint social_recommendations_size_check
      check (char_length(body) between 1 and 2000 and (relationship is null or char_length(relationship) <= 120)) not valid;
  end if;
end
$$;

-- Keep the newest recommendation of each author for each recipient.
delete from public.recommendations r
using public.recommendations newer
where newer.from_profile_id = r.from_profile_id
  and newer.to_profile_id = r.to_profile_id
  and (newer.created_at, newer.id) > (r.created_at, r.id);
create unique index if not exists social_recommendations_pair_unique
  on public.recommendations (from_profile_id, to_profile_id);
create index if not exists social_recommendations_to_idx
  on public.recommendations (to_profile_id, created_at desc);

create or replace function public.social_recommendation_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.security_is_privileged() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'published';
    new.created_at := now();
    new.updated_at := null;
    return new;
  end if;

  new.id := old.id;
  new.from_profile_id := old.from_profile_id;
  new.to_profile_id := old.to_profile_id;
  new.created_at := old.created_at;

  if old.to_profile_id = auth.uid() then
    -- The recipient decides whether it shows; the words stay the author's.
    new.relationship := old.relationship;
    new.body := old.body;
    new.updated_at := old.updated_at;
    return new;
  end if;
  if old.from_profile_id = auth.uid() then
    -- The author may correct the words, never the recipient's decision.
    new.status := old.status;
    if new.body is distinct from old.body or new.relationship is distinct from old.relationship then
      new.updated_at := now();
    else
      new.updated_at := old.updated_at;
    end if;
    return new;
  end if;
  raise exception 'Not allowed' using errcode = '42501';
end;
$$;

revoke all on function public.social_recommendation_guard() from public, anon, authenticated;
drop trigger if exists social_recommendation_guard on public.recommendations;
create trigger social_recommendation_guard before insert or update on public.recommendations
  for each row execute function public.social_recommendation_guard();

drop policy if exists "social_recommendations_update_author" on public.recommendations;
create policy "social_recommendations_update_author" on public.recommendations for update to authenticated
  using (from_profile_id = auth.uid())
  with check (from_profile_id = auth.uid());

drop policy if exists "social_recommendations_update_recipient" on public.recommendations;
create policy "social_recommendations_update_recipient" on public.recommendations for update to authenticated
  using (to_profile_id = auth.uid())
  with check (to_profile_id = auth.uid());

drop policy if exists "social_recommendations_delete" on public.recommendations;
create policy "social_recommendations_delete" on public.recommendations for delete to authenticated
  using (from_profile_id = auth.uid() or to_profile_id = auth.uid());

-- Hidden recommendations are seen only by the two people involved.
drop policy if exists "social_recommendations_published" on public.recommendations;
create policy "social_recommendations_published" on public.recommendations
  as restrictive for select to anon, authenticated
  using (status = 'published' or from_profile_id = auth.uid() or to_profile_id = auth.uid());

revoke all on public.recommendations from anon, authenticated;
grant select on public.recommendations to anon, authenticated;
grant insert (from_profile_id, to_profile_id, relationship, body) on public.recommendations to authenticated;
grant update (relationship, body, status) on public.recommendations to authenticated;
grant delete on public.recommendations to authenticated;

-- ===========================================================================
-- 5. Site journals.
-- ===========================================================================

-- 5a. Contributors join by invitation. Existing rows: the owner's row and rows of
--     people who already wrote an entry stay accepted; anyone else was added
--     without consent (any contributor could add anyone) and becomes invited.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'site_journal_contributors' and column_name = 'status'
  ) then
    alter table public.site_journal_contributors add column status text not null default 'accepted';
    update public.site_journal_contributors c
    set status = 'invited'
    where not exists (select 1 from public.site_journals j where j.id = c.journal_id and j.owner_id = c.profile_id)
      and not exists (
        select 1 from public.site_journal_entries e
        where e.journal_id = c.journal_id and e.created_by = c.profile_id
      );
  end if;
end
$$;

alter table public.site_journal_contributors add column if not exists invited_by uuid references public.profiles (id) on delete set null;
alter table public.site_journal_contributors add column if not exists accepted_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.site_journal_contributors'::regclass and conname = 'journal_contributors_status_check'
  ) then
    alter table public.site_journal_contributors
      add constraint journal_contributors_status_check check (status in ('invited', 'accepted'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.site_journal_contributors'::regclass and conname = 'journal_contributors_label_check'
  ) then
    alter table public.site_journal_contributors
      add constraint journal_contributors_label_check
      check ((badge is null or badge in ('Owner', 'Contributor')) and (role is null or char_length(role) <= 80)) not valid;
  end if;
end
$$;

create index if not exists journal_contributors_profile_idx on public.site_journal_contributors (profile_id, status);

-- Every journal has its owner's row.
update public.site_journal_contributors c
set status = 'accepted'
from public.site_journals j
where j.id = c.journal_id and j.owner_id = c.profile_id and c.status <> 'accepted';
insert into public.site_journal_contributors (journal_id, profile_id, role, badge, status, accepted_at)
select j.id, j.owner_id, 'owner', 'Owner', 'accepted', now()
from public.site_journals j
on conflict (journal_id, profile_id) do nothing;

-- 5b. Helpers.

-- Owner or accepted contributor (invitations do not count).
create or replace function public.is_site_journal_contributor(jid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and (
    exists (select 1 from public.site_journals j where j.id = jid and j.owner_id = auth.uid())
    or exists (
      select 1 from public.site_journal_contributors c
      where c.journal_id = jid and c.profile_id = auth.uid() and c.status = 'accepted'
    )
  );
$$;

create or replace function public.journal_is_owner(jid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and exists (select 1 from public.site_journals j where j.id = jid and j.owner_id = auth.uid());
$$;

-- Not archived: entries may still be corrected or removed.
create or replace function public.journal_is_open(jid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.site_journals j where j.id = jid and j.status <> 'archived');
$$;

-- Not archived and not restricted by an operator: new entries and invitations allowed.
create or replace function public.journal_accepts_entries(jid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.site_journals j
    where j.id = jid and j.status <> 'archived' and j.moderation_status <> 'restricted'
  );
$$;

-- A reply's parent must be a live top-level note on the same entry.
create or replace function public.journal_note_parent_ok(parent uuid, entry uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.site_journal_field_notes n
    where n.id = parent and n.entry_id = entry and n.parent_id is null and n.deleted_at is null
  );
$$;

-- Table-level read rule (unchanged meaning, plus: a hidden owner's journal is not public).
create or replace function public.site_journal_is_readable(jid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.site_journals j
    where j.id = jid
      and (
        public.is_site_journal_contributor(j.id)
        or (
          j.status = 'published'
          and j.visibility = 'public'
          and j.moderation_status <> 'restricted'
          and public.social_profile_listed(j.owner_id)
        )
      )
  );
$$;

create or replace function public.site_journal_is_link_readable(jid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.site_journals j
    where j.id = jid
      and (
        public.is_site_journal_contributor(j.id)
        or (
          j.status = 'published'
          and j.visibility in ('public', 'unlisted')
          and j.moderation_status <> 'restricted'
          and public.social_profile_listed(j.owner_id)
        )
      )
  );
$$;

create or replace function public.journal_get_by_slug(p_slug text)
returns setof public.site_journals
language sql
stable
security definer
set search_path = ''
as $$
  select j.*
  from public.site_journals j
  where j.slug = p_slug
    and (
      public.is_site_journal_contributor(j.id)
      or (
        j.status = 'published'
        and j.visibility in ('public', 'unlisted')
        and j.moderation_status <> 'restricted'
        and public.social_profile_listed(j.owner_id)
      )
    )
  limit 1;
$$;

-- Pending invitations of the caller (the journal itself stays closed until accepted).
create or replace function public.journal_my_invitations()
returns table (
  journal_id uuid,
  slug text,
  title text,
  status text,
  owner_name text,
  role text,
  invited_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select j.id, j.slug, j.title, j.status, p.full_name, c.role, c.created_at
  from public.site_journal_contributors c
  join public.site_journals j on j.id = c.journal_id
  join public.profiles p on p.id = j.owner_id
  where auth.uid() is not null
    and c.profile_id = auth.uid()
    and c.status = 'invited'
    and j.status <> 'archived'
    and public.social_profile_listed(j.owner_id)
  order by c.created_at desc
  limit 50;
$$;

revoke all on function public.is_site_journal_contributor(uuid) from public, anon, authenticated;
revoke all on function public.journal_is_owner(uuid) from public, anon, authenticated;
revoke all on function public.journal_is_open(uuid) from public, anon, authenticated;
revoke all on function public.journal_accepts_entries(uuid) from public, anon, authenticated;
revoke all on function public.journal_note_parent_ok(uuid, uuid) from public, anon, authenticated;
revoke all on function public.site_journal_is_readable(uuid) from public, anon, authenticated;
revoke all on function public.site_journal_is_link_readable(uuid) from public, anon, authenticated;
revoke all on function public.journal_get_by_slug(text) from public, anon, authenticated;
revoke all on function public.journal_my_invitations() from public, anon, authenticated;
grant execute on function public.is_site_journal_contributor(uuid) to anon, authenticated, service_role;
grant execute on function public.journal_is_owner(uuid) to anon, authenticated, service_role;
grant execute on function public.journal_is_open(uuid) to anon, authenticated, service_role;
grant execute on function public.journal_accepts_entries(uuid) to anon, authenticated, service_role;
grant execute on function public.journal_note_parent_ok(uuid, uuid) to authenticated, service_role;
grant execute on function public.site_journal_is_readable(uuid) to anon, authenticated, service_role;
grant execute on function public.site_journal_is_link_readable(uuid) to anon, authenticated, service_role;
grant execute on function public.journal_get_by_slug(text) to anon, authenticated, service_role;
grant execute on function public.journal_my_invitations() to authenticated, service_role;

-- 5c. site_journals: owner-writable descriptive columns only.
create or replace function public.journal_site_journal_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.security_is_privileged() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'draft';
    new.featured := false;
    new.moderation_status := 'clean';
    new.health_status := 'stable';
    new.ai_summary := null;
    new.created_at := now();
    new.updated_at := now();
    return new;
  end if;

  new.id := old.id;
  new.slug := old.slug;
  new.owner_id := old.owner_id;
  new.featured := old.featured;
  new.moderation_status := old.moderation_status;
  new.health_status := old.health_status;
  new.ai_summary := old.ai_summary;
  new.created_at := old.created_at;
  if new.status is distinct from old.status
     and not (old.status = 'draft' and new.status = 'pending_review') then
    raise exception 'Only operators can change the status of this journal.' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.journal_site_journal_guard() from public, anon, authenticated;
drop trigger if exists journal_site_journal_guard on public.site_journals;
create trigger journal_site_journal_guard before insert or update on public.site_journals
  for each row execute function public.journal_site_journal_guard();

-- A member creating a journal gets their owner row in the same statement.
create or replace function public.journal_owner_row()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and auth.uid() = new.owner_id then
    insert into public.site_journal_contributors (journal_id, profile_id, role, badge, status, accepted_at)
    values (new.id, new.owner_id, 'owner', 'Owner', 'accepted', now())
    on conflict (journal_id, profile_id) do nothing;
  end if;
  return null;
end;
$$;

revoke all on function public.journal_owner_row() from public, anon, authenticated;
drop trigger if exists journal_owner_row on public.site_journals;
create trigger journal_owner_row after insert on public.site_journals
  for each row execute function public.journal_owner_row();

drop policy if exists "site_journals_select" on public.site_journals;
create policy "site_journals_select" on public.site_journals for select
  using (
    owner_id = auth.uid()
    or public.is_site_journal_contributor(id)
    or (
      status = 'published'
      and visibility = 'public'
      and moderation_status <> 'restricted'
      and public.social_profile_listed(owner_id)
    )
  );

drop policy if exists "site_journals_insert" on public.site_journals;
create policy "site_journals_insert" on public.site_journals for insert to authenticated
  with check (owner_id = auth.uid() and status = 'draft');

-- Descriptive edits while draft or in review; published and archived journals
-- change only through operators.
drop policy if exists "site_journals_update_owner" on public.site_journals;
create policy "site_journals_update_owner" on public.site_journals for update to authenticated
  using (owner_id = auth.uid() and status in ('draft', 'pending_review'))
  with check (owner_id = auth.uid() and status in ('draft', 'pending_review'));

drop policy if exists "journal_site_journals_delete_draft" on public.site_journals;
create policy "journal_site_journals_delete_draft" on public.site_journals for delete to authenticated
  using (owner_id = auth.uid() and status = 'draft');

revoke all on public.site_journals from anon, authenticated;
grant select on public.site_journals to anon, authenticated;
grant insert (
  slug, title, description, cover_media, project_type, city, region, budget_range,
  timeline_start_date, tags, visibility, owner_id, status
) on public.site_journals to authenticated;
grant update (
  title, description, cover_media, project_type, city, region, budget_range,
  timeline_start_date, tags, visibility, status
) on public.site_journals to authenticated;
grant delete on public.site_journals to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.site_journals'::regclass and conname = 'journal_site_journals_size_check'
  ) then
    alter table public.site_journals
      add constraint journal_site_journals_size_check check (
        (cover_media is null or char_length(cover_media) <= 2000)
        and (project_type is null or char_length(project_type) <= 120)
        and (city is null or char_length(city) <= 80)
        and (region is null or char_length(region) <= 80)
        and (budget_range is null or char_length(budget_range) <= 80)
        and cardinality(tags) <= 20
        and (ai_summary is null or char_length(ai_summary) <= 4000)
      ) not valid;
  end if;
end
$$;

-- 5d. Contributors.
create or replace function public.journal_contributor_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.security_is_privileged() then
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  if tg_op = 'DELETE' then
    if old.profile_id = auth.uid() and public.journal_is_owner(old.journal_id) then
      raise exception 'The journal owner cannot be removed.' using errcode = '42501';
    end if;
    return old;
  end if;

  if tg_op = 'INSERT' then
    new.created_at := now();
    new.invited_by := auth.uid();
    if new.profile_id = auth.uid() and public.journal_is_owner(new.journal_id) then
      new.status := 'accepted';
      new.role := 'owner';
      new.badge := 'Owner';
      new.accepted_at := now();
    else
      new.status := 'invited';
      new.badge := 'Contributor';
      new.accepted_at := null;
      new.role := nullif(left(btrim(coalesce(new.role, '')), 80), '');
    end if;
    return new;
  end if;

  new.journal_id := old.journal_id;
  new.profile_id := old.profile_id;
  new.created_at := old.created_at;
  new.invited_by := old.invited_by;
  new.role := old.role;
  new.badge := old.badge;
  if new.status is distinct from old.status then
    if not (old.status = 'invited' and new.status = 'accepted' and old.profile_id = auth.uid()) then
      raise exception 'Only the invited person can accept an invitation.' using errcode = '42501';
    end if;
    new.accepted_at := now();
  else
    new.accepted_at := old.accepted_at;
  end if;
  return new;
end;
$$;

revoke all on function public.journal_contributor_guard() from public, anon, authenticated;
drop trigger if exists journal_contributor_guard on public.site_journal_contributors;
create trigger journal_contributor_guard before insert or update or delete on public.site_journal_contributors
  for each row execute function public.journal_contributor_guard();

drop policy if exists "site_journal_contributors_select" on public.site_journal_contributors;
create policy "site_journal_contributors_select" on public.site_journal_contributors for select
  using (
    profile_id = auth.uid()
    or public.journal_is_owner(journal_id)
    or (status = 'accepted' and public.site_journal_is_readable(journal_id))
  );

-- Only the owner invites, never someone they are blocked with or a hidden profile.
drop policy if exists "site_journal_contributors_insert" on public.site_journal_contributors;
drop policy if exists "journal_contributors_insert_owner" on public.site_journal_contributors;
create policy "journal_contributors_insert_owner" on public.site_journal_contributors for insert to authenticated
  with check (
    public.journal_is_owner(journal_id)
    and public.journal_accepts_entries(journal_id)
    and public.social_profile_listed(profile_id)
    and not public.social_blocked(auth.uid(), profile_id)
  );

-- The invited person accepts (the guard allows nothing else).
drop policy if exists "journal_contributors_accept" on public.site_journal_contributors;
create policy "journal_contributors_accept" on public.site_journal_contributors for update to authenticated
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

-- Decline / leave (yourself) or remove (owner). The owner row stays (guard).
drop policy if exists "journal_contributors_delete" on public.site_journal_contributors;
create policy "journal_contributors_delete" on public.site_journal_contributors for delete to authenticated
  using (profile_id = auth.uid() or public.journal_is_owner(journal_id));

revoke all on public.site_journal_contributors from anon, authenticated;
grant select on public.site_journal_contributors to anon, authenticated;
grant insert (journal_id, profile_id, role) on public.site_journal_contributors to authenticated;
grant update (status) on public.site_journal_contributors to authenticated;
grant delete on public.site_journal_contributors to authenticated;

-- 5e. Entries.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.site_journal_entries'::regclass and conname = 'journal_entries_shape_check'
  ) then
    alter table public.site_journal_entries
      add constraint journal_entries_shape_check check (
        jsonb_typeof(media) = 'array'
        and jsonb_array_length(media) <= 12
        and cardinality(tags) <= 20
        and (location_city is null or char_length(location_city) <= 80)
        and (location_region is null or char_length(location_region) <= 80)
        and (location_area is null or char_length(location_area) <= 80)
        and (ai_insight is null or char_length(ai_insight) <= 4000)
      ) not valid;
  end if;
end
$$;

-- Entry types a member may choose (src/lib/domain/site-journal.ts
-- MEMBER_ENTRY_TYPES). "AI Observation" is operator-published, labelled AI text.
create or replace function public.journal_entry_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  member_types text[] := array[
    'Execution Update', 'Procurement Insight', 'Labor Update', 'Vendor Change', 'Risk Alert',
    'Milestone', 'Cost Change', 'Material Delivery', 'Field Note'
  ];
begin
  if public.security_is_privileged() then
    return new;
  end if;
  if (tg_op = 'INSERT' or new.entry_type is distinct from old.entry_type)
     and not (new.entry_type = any (member_types)) then
    raise exception 'Choose one of the listed entry types. AI observations are published by operators only.'
      using errcode = '42501';
  end if;
  if tg_op = 'INSERT' then
    new.ai_insight := null;
    new.related_discussion_ids := '{}';
    new.moderation_status := 'clean';
    new.created_at := now();
    new.updated_at := now();
    return new;
  end if;

  new.id := old.id;
  new.journal_id := old.journal_id;
  new.created_by := old.created_by;
  new.moderation_status := old.moderation_status;
  new.related_discussion_ids := old.related_discussion_ids;
  new.created_at := old.created_at;
  -- An AI note describes the entry as it was; once the author changes what it
  -- says, the note is no longer grounded in the entry and is withdrawn.
  if new.title is distinct from old.title
     or new.content is distinct from old.content
     or new.entry_type is distinct from old.entry_type
     or new.risk_level is distinct from old.risk_level
     or new.media is distinct from old.media then
    new.ai_insight := null;
  else
    new.ai_insight := old.ai_insight;
  end if;
  return new;
end;
$$;

revoke all on function public.journal_entry_guard() from public, anon, authenticated;
drop trigger if exists journal_entry_guard on public.site_journal_entries;
create trigger journal_entry_guard before insert or update on public.site_journal_entries
  for each row execute function public.journal_entry_guard();

drop policy if exists "site_journal_entries_insert" on public.site_journal_entries;
create policy "site_journal_entries_insert" on public.site_journal_entries for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.is_site_journal_contributor(journal_id)
    and public.journal_accepts_entries(journal_id)
  );

drop policy if exists "journal_entries_update_author" on public.site_journal_entries;
create policy "journal_entries_update_author" on public.site_journal_entries for update to authenticated
  using (created_by = auth.uid() and public.journal_is_open(journal_id))
  with check (created_by = auth.uid() and public.journal_is_open(journal_id));

drop policy if exists "journal_entries_delete" on public.site_journal_entries;
create policy "journal_entries_delete" on public.site_journal_entries for delete to authenticated
  using ((created_by = auth.uid() or public.journal_is_owner(journal_id)) and public.journal_is_open(journal_id));

revoke all on public.site_journal_entries from anon, authenticated;
grant select on public.site_journal_entries to anon, authenticated;
grant insert (
  journal_id, week_number, entry_type, title, content, media, location_city, location_region,
  location_area, risk_level, tags, created_by
) on public.site_journal_entries to authenticated;
grant update (
  week_number, entry_type, title, content, media, location_city, location_region, location_area,
  risk_level, tags
) on public.site_journal_entries to authenticated;
grant delete on public.site_journal_entries to authenticated;

-- 5f. Field notes: one level of replies, and the only edit is removal.
create or replace function public.journal_field_note_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.security_is_privileged() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.parent_id is not null and not public.journal_note_parent_ok(new.parent_id, new.entry_id) then
      raise exception 'Replies are one level only, on a note of the same entry.' using errcode = '42501';
    end if;
    new.deleted_at := null;
    new.created_at := now();
    return new;
  end if;

  new.id := old.id;
  new.entry_id := old.entry_id;
  new.parent_id := old.parent_id;
  new.author_id := old.author_id;
  new.created_at := old.created_at;
  if old.deleted_at is not null then
    raise exception 'This field note was already removed.' using errcode = '42501';
  end if;
  if new.deleted_at is null then
    raise exception 'Field notes cannot be edited. Remove the note instead.' using errcode = '42501';
  end if;
  new.deleted_at := now();
  new.content := 'Removed';
  return new;
end;
$$;

-- Authors always see their own notes, so a reader of an unlisted (link-only)
-- journal can still remove a note they wrote (an UPDATE must see the row).
drop policy if exists "site_journal_notes_select" on public.site_journal_field_notes;
create policy "site_journal_notes_select" on public.site_journal_field_notes for select
  using (
    (author_id = auth.uid() and public.site_journal_entry_accepts_notes(entry_id))
    or exists (
      select 1 from public.site_journal_entries e
      where e.id = entry_id and public.site_journal_is_readable(e.journal_id)
    )
  );

revoke all on function public.journal_field_note_guard() from public, anon, authenticated;
drop trigger if exists journal_field_note_guard on public.site_journal_field_notes;
create trigger journal_field_note_guard before insert or update on public.site_journal_field_notes
  for each row execute function public.journal_field_note_guard();

revoke all on public.site_journal_field_notes from anon, authenticated;
grant select on public.site_journal_field_notes to anon, authenticated;
grant insert (entry_id, parent_id, author_id, content) on public.site_journal_field_notes to authenticated;
grant update (content, deleted_at) on public.site_journal_field_notes to authenticated;

-- ===========================================================================
-- 6. service_role keeps full access whatever the project's default privileges.
-- ===========================================================================
grant all on public.recommendations, public.profile_views, public.search_appearances,
  public.site_journals, public.site_journal_contributors, public.site_journal_entries,
  public.site_journal_field_notes
  to service_role;
grant execute on function public.social_block_cascade() to service_role;
grant execute on function public.social_recommendation_guard() to service_role;
grant execute on function public.journal_site_journal_guard() to service_role;
grant execute on function public.journal_owner_row() to service_role;
grant execute on function public.journal_contributor_guard() to service_role;
grant execute on function public.journal_entry_guard() to service_role;
grant execute on function public.journal_field_note_guard() to service_role;

-- ======== 20261207120000_identiti_signup_scope.sql ========
-- Create IDENTITI profiles only for IDENTITI accounts.
--
-- handle_new_user used to create a profile for every row in auth.users. When
-- the Supabase project also serves another application (for example one that
-- signs people in with Google), each of its users became an empty IDENTITI
-- profile named "New professional". IDENTITI accounts are always created by
-- the app with a synthetic phone_91<digits>@tatvaops.local email and an
-- auth_provider of whatsapp-otp (sign-in and the operator console) or seed
-- (demonstration data). Anyone else is left alone. If an IDENTITI account
-- ever reaches the app without a profile, ensure_own_profile() still repairs
-- it on first use. Idempotent.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  generated_handle text;
begin
  if not (
    coalesce(new.email, '') like 'phone\_91%@tatvaops.local'
    or coalesce(new.raw_user_meta_data ->> 'auth_provider', '') in ('whatsapp-otp', 'seed')
  ) then
    return new;
  end if;
  generated_handle := 'u-' || substr(replace(new.id::text, '-', ''), 1, 12);
  insert into public.profiles (id, handle, full_name)
  values (
    new.id,
    generated_handle,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), 'New professional')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.handle_new_user() to service_role;
