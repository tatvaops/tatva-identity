-- Indexes for the queries the public directories and the signed-in shell run
-- on every page: people A–Z by occupation, open jobs and gigs, project status,
-- an applicant's own applications, unread notifications, and saved items.
-- All additive. No policies, grants or data change.

create index if not exists profiles_directory_name_idx
  on public.profiles (occupation_mode, full_name, id);

create index if not exists profiles_availability_name_idx
  on public.profiles (availability_status, full_name);

create index if not exists network_projects_status_name_idx
  on public.network_projects (status, name);

create index if not exists network_projects_client_idx
  on public.network_projects (client_organisation_id)
  where client_organisation_id is not null;

create index if not exists network_projects_contractor_idx
  on public.network_projects (main_contractor_id)
  where main_contractor_id is not null;

create index if not exists job_posts_open_created_idx
  on public.job_posts (created_at desc)
  where closed_at is null;

create index if not exists gig_posts_open_created_idx
  on public.gig_posts (created_at desc)
  where closed_at is null;

create index if not exists job_applications_profile_created_idx
  on public.job_applications (profile_id, created_at desc);

create index if not exists gig_applications_profile_created_idx
  on public.gig_applications (profile_id, created_at desc);

create index if not exists notifications_unread_profile_idx
  on public.notifications (profile_id)
  where read_at is null;

create index if not exists saved_items_profile_created_idx
  on public.saved_items (profile_id, created_at desc);
