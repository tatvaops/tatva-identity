-- Supabase blocks bare DELETE without a WHERE clause when running RPCs from the API.
-- unseed_platform() must still clear the manifest fully.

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
  delete from public.seed_manifest where true;
  update public.platform_settings set seed_data_enabled = false, updated_at = now() where id = 1;
end;
$$;