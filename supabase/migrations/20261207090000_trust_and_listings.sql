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
