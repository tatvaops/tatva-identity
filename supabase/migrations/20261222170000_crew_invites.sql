-- Crew invites: WhatsApp and QR join links, a team roster, and honest
-- "Employer confirmed" roles.
--
--   1. organisation_invites: one row per join link. Only the sha256 of the
--      link's secret is stored (token_hash), and no API role can read it.
--      Owners and admins read their organisation's links; nobody writes them
--      except through the crew_* functions below.
--   2. professional_experiences.confirmed_at: when the organisation confirmed
--      a role. crew_experience_guard pins `source` and `confirmed_at` for
--      members (closing the open residual where any member could mark their
--      own role organisation_verified through the table API), and drops a
--      confirmation when the confirmed facts are edited.
--   3. crew_close_role_on_leave: leaving or being removed from a team ends the
--      person's open role there today. Declining an invitation changes nothing.
--   4. crew_org_unverified_withdraw: when an operator clears an organisation's
--      last business check (GST or KYC), its confirmations are withdrawn.
--   5. Pending invitations are no longer publicly readable.
--   6. RPCs: crew_invite_create / _revoke / _preview / _accept,
--      crew_team_roles and crew_confirm_role. All are SECURITY DEFINER with a
--      pinned search_path, refuse everything they are not sure of, and write
--      audit_logs rows (shown in /admin).
--   7. One-time cleanup: organisation_verified labels that no organisation
--      gave (there was no write path for them) go back to self_declared.
--      Seeded demonstration rows are untouched.
--
-- Idempotent, and safe whether or not the project grants new objects to anon /
-- authenticated by default: every table and function gets explicit revokes and
-- grants. Regression tests: tests/db/crew-invites.test.ts.

-- ===========================================================================
-- 1. Invite links
-- ===========================================================================
create table if not exists public.organisation_invites (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  -- extensions.digest(token, 'sha256'). The token itself is never stored.
  token_hash bytea not null,
  -- The inviter's private note ("Andheri site - helpers"); only the organisation's admins read it.
  label text,
  role_title text not null,
  member_kind text not null default 'employee',
  max_uses smallint not null default 1,
  use_count smallint not null default 0,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint crew_invite_token_unique unique (token_hash),
  constraint crew_invite_token_length check (octet_length(token_hash) = 32),
  constraint crew_invite_label_length check (label is null or char_length(label) <= 80),
  constraint crew_invite_role_length check (char_length(btrim(role_title)) between 2 and 80),
  constraint crew_invite_member_kind check (member_kind in ('employee', 'contract_professional', 'associated_skilled_worker')),
  constraint crew_invite_max_uses check (max_uses between 1 and 50),
  constraint crew_invite_uses check (use_count between 0 and max_uses),
  constraint crew_invite_window check (expires_at > created_at and expires_at <= created_at + interval '30 days')
);

comment on table public.organisation_invites is
  'Join links an organisation shares with its crew. Only the sha256 of the secret is stored; writes go through the crew_* functions.';

create index if not exists crew_invites_org_idx on public.organisation_invites (organisation_id, created_at desc);

alter table public.organisation_invites enable row level security;

drop policy if exists "crew_invites_read_admin" on public.organisation_invites;
create policy "crew_invites_read_admin" on public.organisation_invites for select to authenticated
  using (public.trust_is_org_admin(organisation_id));
-- No insert, update or delete policy: links change only through the crew_* functions.

revoke all on public.organisation_invites from public, anon, authenticated;
-- token_hash is never granted to an API role.
grant select (id, organisation_id, created_by, label, role_title, member_kind, max_uses, use_count, expires_at, revoked_at, created_at)
  on public.organisation_invites to authenticated;
grant all on public.organisation_invites to service_role;

-- ===========================================================================
-- 2. Confirmation time and lookup indexes
-- ===========================================================================
alter table public.professional_experiences add column if not exists confirmed_at timestamptz;

comment on column public.professional_experiences.confirmed_at is
  'When the organisation named on the role confirmed it (source = organisation_verified). Set only by crew_confirm_role.';

create index if not exists crew_experiences_org_idx
  on public.professional_experiences (organisation_id, profile_id) where organisation_id is not null;
create index if not exists crew_org_members_profile_idx
  on public.organisation_members (profile_id, created_at desc);
-- Per-person daily join cap (crew_invite_accept) reads these rows only.
create index if not exists crew_audit_joins_idx
  on public.audit_logs (actor_id, created_at desc) where action = 'crew_joined';

-- ===========================================================================
-- 3. Role source pin
-- ===========================================================================
-- Members never set or keep a confirmation themselves: on insert a role is self
-- declared; on update source and confirmed_at keep their stored values, and a
-- confirmation is dropped when what was confirmed changes (person, title,
-- organisation, start date) or an ended role is reopened. Ending a confirmed role
-- keeps the label for the period worked. Privileged callers (operators, the
-- service role and the crew_* functions) pass through, except for the two rules
-- that hold for everyone: a confirmation needs an organisation, and a self
-- declared role carries no confirmation time. It only rewrites NEW, so triggers
-- that read these rows later (work confirmations) see the pinned values.
create or replace function public.crew_experience_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if not public.security_is_privileged() then
    if tg_op = 'INSERT' then
      new.source := 'self_declared';
      new.confirmed_at := null;
    else
      new.source := old.source;
      new.confirmed_at := old.confirmed_at;
      if new.source = 'organisation_verified' and (
           new.profile_id is distinct from old.profile_id
        or new.title is distinct from old.title
        or new.organisation_id is distinct from old.organisation_id
        or new.organisation_name_text is distinct from old.organisation_name_text
        or new.start_date is distinct from old.start_date
        or (old.end_date is not null and (new.end_date is null or new.end_date > old.end_date))
        or (not coalesce(old.is_current, false) and coalesce(new.is_current, false))
      ) then
        new.source := 'self_declared';
      end if;
    end if;
  end if;

  if new.source = 'organisation_verified' and new.organisation_id is null then
    new.source := 'self_declared';
  end if;
  if new.source is distinct from 'organisation_verified' then
    new.confirmed_at := null;
  end if;
  return new;
end;
$$;

revoke all on function public.crew_experience_guard() from public, anon, authenticated;
drop trigger if exists crew_experience_guard on public.professional_experiences;
create trigger crew_experience_guard before insert or update on public.professional_experiences
  for each row execute function public.crew_experience_guard();

-- ===========================================================================
-- 4. Leaving a team ends the open role there
-- ===========================================================================
-- Only for an active membership: declining or cancelling an invitation changes
-- nothing. A profile or organisation being deleted takes its rows with it, so
-- there is nothing to close then. "Today" is the date in India. The person's
-- current workplace is cleared too when it pointed at this organisation.
create or replace function public.crew_close_role_on_leave()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if old.invite_status is distinct from 'active' then
    return null;
  end if;
  if not exists (select 1 from public.profiles p where p.id = old.profile_id)
     or not exists (select 1 from public.organisations o where o.id = old.organisation_id) then
    return null;
  end if;
  update public.professional_experiences e
     set end_date = greatest(v_today, coalesce(e.start_date, v_today)),
         is_current = false
   where e.profile_id = old.profile_id
     and e.organisation_id = old.organisation_id
     and e.end_date is null;
  update public.profiles p
     set current_organisation_id = null
   where p.id = old.profile_id
     and p.current_organisation_id = old.organisation_id;
  return null;
end;
$$;

revoke all on function public.crew_close_role_on_leave() from public, anon, authenticated;
drop trigger if exists crew_close_role_on_leave on public.organisation_members;
create trigger crew_close_role_on_leave after delete on public.organisation_members
  for each row execute function public.crew_close_role_on_leave();

-- ===========================================================================
-- 5. Clearing the last business check withdraws the organisation's confirmations
-- ===========================================================================
create or replace function public.crew_org_unverified_withdraw()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
  v_actor uuid;
begin
  if (coalesce(old.gst_verified, false) or coalesce(old.kyc_verified, false))
     and not (coalesce(new.gst_verified, false) or coalesce(new.kyc_verified, false)) then
    update public.professional_experiences e
       set source = 'self_declared', confirmed_at = null
     where e.organisation_id = new.id
       and e.source = 'organisation_verified'
       and not exists (
         select 1 from public.seed_manifest s where s.entity_kind = 'experience' and s.entity_id = e.id
       );
    get diagnostics v_count = row_count;
    if v_count > 0 then
      -- The operator console writes its own audit row; this one records the consequence.
      select p.id into v_actor from public.profiles p where p.id = auth.uid();
      insert into public.audit_logs (actor_id, action, entity_kind, entity_id, detail)
      values (v_actor, 'crew_confirmations_withdrawn', 'organisation', new.id,
              jsonb_build_object('roles', v_count, 'reason', 'business_checks_cleared'));
    end if;
  end if;
  return null;
end;
$$;

revoke all on function public.crew_org_unverified_withdraw() from public, anon, authenticated;
drop trigger if exists crew_org_unverified_withdraw on public.organisations;
create trigger crew_org_unverified_withdraw after update of gst_verified, kyc_verified on public.organisations
  for each row execute function public.crew_org_unverified_withdraw();

-- ===========================================================================
-- 6. Pending invitations are not public (rls-organisations-20)
-- ===========================================================================
-- Before: (visibility = 'public' or own row), whatever the invite status, so an
-- invitation someone had not accepted (or a legacy 'left' row) was readable by
-- anyone. Invitees still read their own rows; owners and admins keep
-- trust_org_members_read_admin.
drop policy if exists "org_members_read_public" on public.organisation_members;
create policy "org_members_read_public" on public.organisation_members for select
  using (
    ((visibility = 'public' and invite_status = 'active') or profile_id = auth.uid())
    and public.seed_visible('org_member', id)
  );

-- ===========================================================================
-- 7. RPCs
-- ===========================================================================

-- Is this organisation demonstration data?
create or replace function public.crew_org_is_demo(p_organisation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.seed_manifest s where s.entity_kind = 'organisation' and s.entity_id = p_organisation_id
  );
$$;

revoke all on function public.crew_org_is_demo(uuid) from public, anon, authenticated;
grant execute on function public.crew_org_is_demo(uuid) to service_role;

-- 7a. Create a link. Owners and admins of a live, non-demonstration organisation.
-- Statuses: ok, signed_out, not_allowed, unavailable, demo, invalid, too_many_open, daily_cap.
create or replace function public.crew_invite_create(
  p_organisation_id uuid,
  p_role_title text,
  p_member_kind text,
  p_label text,
  p_max_uses integer,
  p_valid_days integer
)
returns table (status text, invite_id uuid, token text, expires_at timestamptz)
language plpgsql
volatile
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_role text := btrim(coalesce(p_role_title, ''));
  v_label text := nullif(btrim(coalesce(p_label, '')), '');
  v_hidden boolean;
  v_count integer;
  v_token text;
  v_id uuid;
  v_expires timestamptz;
begin
  if v_uid is null then
    return query select 'signed_out'::text, null::uuid, null::text, null::timestamptz;
    return;
  end if;
  if p_organisation_id is null or not public.trust_is_org_admin(p_organisation_id) then
    return query select 'not_allowed'::text, null::uuid, null::text, null::timestamptz;
    return;
  end if;
  select coalesce(o.admin_hidden, false) into v_hidden from public.organisations o where o.id = p_organisation_id;
  if not found or v_hidden then
    return query select 'unavailable'::text, null::uuid, null::text, null::timestamptz;
    return;
  end if;
  if public.crew_org_is_demo(p_organisation_id) then
    return query select 'demo'::text, null::uuid, null::text, null::timestamptz;
    return;
  end if;
  if char_length(v_role) < 2 or char_length(v_role) > 80
     or p_member_kind is null or p_member_kind not in ('employee', 'contract_professional', 'associated_skilled_worker')
     or (v_label is not null and char_length(v_label) > 80)
     or p_max_uses is null or p_max_uses < 1 or p_max_uses > 50
     or p_valid_days is null or p_valid_days < 1 or p_valid_days > 30 then
    return query select 'invalid'::text, null::uuid, null::text, null::timestamptz;
    return;
  end if;

  -- One organisation's links are counted one at a time, so the caps hold under concurrency.
  perform pg_advisory_xact_lock(hashtextextended('crew_invite_org:' || p_organisation_id::text, 0));
  select count(*) into v_count
    from public.organisation_invites i
   where i.organisation_id = p_organisation_id
     and i.revoked_at is null
     and i.expires_at > now()
     and i.use_count < i.max_uses;
  if v_count >= 20 then
    return query select 'too_many_open'::text, null::uuid, null::text, null::timestamptz;
    return;
  end if;
  select count(*) into v_count
    from public.organisation_invites i
   where i.organisation_id = p_organisation_id
     and i.created_at > now() - interval '1 day';
  if v_count >= 40 then
    return query select 'daily_cap'::text, null::uuid, null::text, null::timestamptz;
    return;
  end if;

  -- 24 random bytes: 32 base64url characters, 192 bits.
  v_token := translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/', '-_');
  v_expires := now() + make_interval(days => p_valid_days);
  insert into public.organisation_invites
    (organisation_id, created_by, token_hash, label, role_title, member_kind, max_uses, expires_at)
  values
    (p_organisation_id, v_uid, extensions.digest(v_token, 'sha256'), v_label, v_role, p_member_kind, p_max_uses, v_expires)
  returning id into v_id;

  insert into public.audit_logs (actor_id, action, entity_kind, entity_id, detail)
  values (v_uid, 'crew_invite_created', 'organisation_invite', v_id,
          jsonb_build_object('organisation_id', p_organisation_id, 'max_uses', p_max_uses, 'valid_days', p_valid_days));

  return query select 'ok'::text, v_id, v_token, v_expires;
end;
$$;

revoke all on function public.crew_invite_create(uuid, text, text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.crew_invite_create(uuid, text, text, text, integer, integer) to authenticated, service_role;

-- 7b. Turn a link off. Statuses: revoked, unchanged, not_found, not_allowed, signed_out.
create or replace function public.crew_invite_revoke(p_invite_id uuid)
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_org uuid;
  v_revoked timestamptz;
begin
  if v_uid is null then
    return 'signed_out';
  end if;
  select i.organisation_id, i.revoked_at into v_org, v_revoked
    from public.organisation_invites i where i.id = p_invite_id for update;
  if not found then
    return 'not_found';
  end if;
  if not public.trust_is_org_admin(v_org) then
    return 'not_allowed';
  end if;
  if v_revoked is not null then
    return 'unchanged';
  end if;
  update public.organisation_invites set revoked_at = now() where id = p_invite_id;
  insert into public.audit_logs (actor_id, action, entity_kind, entity_id, detail)
  values (v_uid, 'crew_invite_revoked', 'organisation_invite', p_invite_id, jsonb_build_object('organisation_id', v_org));
  return 'revoked';
end;
$$;

revoke all on function public.crew_invite_revoke(uuid) from public, anon, authenticated;
grant execute on function public.crew_invite_revoke(uuid) to authenticated, service_role;

-- 7c. What a link shows. Opening a link never uses it up.
-- status: ok, invalid, expired, revoked, used_up, unavailable. invalid and
-- unavailable carry no organisation fields.
-- viewer_state: signed_out, can_join, member, staff, pending.
create or replace function public.crew_invite_preview(p_token text)
returns table (
  status text,
  organisation_id uuid,
  slug text,
  name text,
  logo_path text,
  cover_path text,
  city text,
  organisation_type text,
  passport_kind text,
  gst_verified boolean,
  kyc_verified boolean,
  role_title text,
  member_kind text,
  expires_at timestamptz,
  viewer_state text
)
language plpgsql
stable
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  i record;
  o record;
  v_status text;
  v_viewer text := 'signed_out';
  v_member_status text;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{32}$' then
    return query select 'invalid'::text, null::uuid, null::text, null::text, null::text, null::text, null::text,
      null::text, null::text, null::boolean, null::boolean, null::text, null::text, null::timestamptz, null::text;
    return;
  end if;
  select inv.organisation_id, inv.role_title, inv.member_kind, inv.max_uses, inv.use_count, inv.expires_at, inv.revoked_at
    into i
    from public.organisation_invites inv
   where inv.token_hash = extensions.digest(p_token, 'sha256');
  if not found then
    return query select 'invalid'::text, null::uuid, null::text, null::text, null::text, null::text, null::text,
      null::text, null::text, null::boolean, null::boolean, null::text, null::text, null::timestamptz, null::text;
    return;
  end if;
  select org.id, org.slug, org.name, org.logo_path, org.cover_path, org.city, org.organisation_type,
         org.passport_kind, org.gst_verified, org.kyc_verified, coalesce(org.admin_hidden, false) as hidden
    into o
    from public.organisations org
   where org.id = i.organisation_id;
  if not found or o.hidden or public.crew_org_is_demo(o.id) then
    return query select 'unavailable'::text, null::uuid, null::text, null::text, null::text, null::text, null::text,
      null::text, null::text, null::boolean, null::boolean, null::text, null::text, null::timestamptz, null::text;
    return;
  end if;

  v_status := case
    when i.revoked_at is not null then 'revoked'
    when i.use_count >= i.max_uses then 'used_up'
    when i.expires_at <= now() then 'expired'
    else 'ok'
  end;

  if v_uid is not null then
    if public.trust_is_org_admin(o.id) then
      v_viewer := 'staff';
    else
      select m.invite_status into v_member_status
        from public.organisation_members m
       where m.organisation_id = o.id and m.profile_id = v_uid;
      v_viewer := case
        when public.trust_org_role(o.id) is not null or v_member_status = 'active' then 'member'
        when v_member_status = 'invited' then 'pending'
        else 'can_join'
      end;
    end if;
  end if;

  return query select v_status, o.id, o.slug, o.name, o.logo_path, o.cover_path, o.city, o.organisation_type,
    o.passport_kind, coalesce(o.gst_verified, false), coalesce(o.kyc_verified, false), i.role_title, i.member_kind,
    i.expires_at, v_viewer;
end;
$$;

revoke all on function public.crew_invite_preview(text) from public, anon, authenticated;
grant execute on function public.crew_invite_preview(text) to anon, authenticated, service_role;

-- 7d. Join with a link.
-- Statuses: joined, already_member, signed_out, invalid, unavailable, revoked,
-- used_up, expired, caller_hidden, unnamed, daily_cap.
-- A link join always gives plain 'member' access; a pending invitation from the
-- same organisation is accepted instead and keeps the access it was given.
create or replace function public.crew_invite_accept(
  p_token text,
  p_start_month date default null,
  p_show_on_page boolean default true,
  p_make_current boolean default false
)
returns table (
  status text,
  organisation_id uuid,
  slug text,
  org_name text,
  role_title text,
  membership_id uuid,
  experience_id uuid,
  notify_profile_id uuid
)
language plpgsql
volatile
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  inv public.organisation_invites%rowtype;
  o record;
  me record;
  m record;
  v_membership uuid;
  v_experience uuid;
  v_start date;
  v_count integer;
  v_notify uuid;
  v_has_row boolean;
  v_visibility text := case when coalesce(p_show_on_page, true) then 'public' else 'private' end;
begin
  if v_uid is null then
    return query select 'signed_out'::text, null::uuid, null::text, null::text, null::text, null::uuid, null::uuid, null::uuid;
    return;
  end if;
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{32}$' then
    return query select 'invalid'::text, null::uuid, null::text, null::text, null::text, null::uuid, null::uuid, null::uuid;
    return;
  end if;

  -- One person's joins are taken one at a time, so the daily cap and the
  -- one-membership-per-organisation rule hold when two arrive together.
  perform pg_advisory_xact_lock(hashtextextended('crew_join:' || v_uid::text, 0));

  select * into inv
    from public.organisation_invites x
   where x.token_hash = extensions.digest(p_token, 'sha256')
   for update;
  if not found then
    return query select 'invalid'::text, null::uuid, null::text, null::text, null::text, null::uuid, null::uuid, null::uuid;
    return;
  end if;

  select org.id, org.slug, org.name, org.created_by, coalesce(org.admin_hidden, false) as hidden
    into o
    from public.organisations org
   where org.id = inv.organisation_id;
  if not found or o.hidden or public.crew_org_is_demo(o.id) then
    return query select 'unavailable'::text, null::uuid, null::text, null::text, null::text, null::uuid, null::uuid, null::uuid;
    return;
  end if;

  select p.full_name, coalesce(p.admin_hidden, false) as hidden into me from public.profiles p where p.id = v_uid;
  if not found then
    return query select 'unnamed'::text, o.id, o.slug, o.name, inv.role_title, null::uuid, null::uuid, null::uuid;
    return;
  end if;
  if me.hidden or exists (select 1 from public.seed_manifest s where s.entity_kind = 'profile' and s.entity_id = v_uid) then
    return query select 'caller_hidden'::text, o.id, o.slug, o.name, inv.role_title, null::uuid, null::uuid, null::uuid;
    return;
  end if;
  if me.full_name is null or btrim(me.full_name) in ('', 'New professional') then
    return query select 'unnamed'::text, o.id, o.slug, o.name, inv.role_title, null::uuid, null::uuid, null::uuid;
    return;
  end if;

  select mm.id, mm.invite_status, mm.org_role into m
    from public.organisation_members mm
   where mm.organisation_id = o.id and mm.profile_id = v_uid
   for update;
  v_has_row := found;
  -- Already on the team (or its creator): nothing changes and no use is consumed.
  if (v_has_row and m.invite_status = 'active') or o.created_by = v_uid then
    return query select 'already_member'::text, o.id, o.slug, o.name, inv.role_title,
      (case when v_has_row then m.id else null end)::uuid, null::uuid, null::uuid;
    return;
  end if;

  if inv.revoked_at is not null then
    return query select 'revoked'::text, o.id, o.slug, o.name, inv.role_title, null::uuid, null::uuid, null::uuid;
    return;
  end if;
  if inv.use_count >= inv.max_uses then
    return query select 'used_up'::text, o.id, o.slug, o.name, inv.role_title, null::uuid, null::uuid, null::uuid;
    return;
  end if;
  if inv.expires_at <= now() then
    return query select 'expired'::text, o.id, o.slug, o.name, inv.role_title, null::uuid, null::uuid, null::uuid;
    return;
  end if;

  select count(*) into v_count
    from public.audit_logs a
   where a.actor_id = v_uid and a.action = 'crew_joined' and a.created_at > now() - interval '1 day';
  if v_count >= 5 then
    return query select 'daily_cap'::text, o.id, o.slug, o.name, inv.role_title, null::uuid, null::uuid, null::uuid;
    return;
  end if;

  if v_has_row then
    -- A pending invitation keeps its access; a legacy 'left' row comes back as a plain member.
    update public.organisation_members mm
       set org_role = case when mm.invite_status = 'invited' then mm.org_role else 'member' end,
           member_kind = case when mm.invite_status = 'invited' then mm.member_kind else inv.member_kind end,
           role_title = coalesce(nullif(btrim(coalesce(mm.role_title, '')), ''), inv.role_title),
           visibility = v_visibility,
           invite_status = 'active'
     where mm.id = m.id;
    v_membership := m.id;
  else
    insert into public.organisation_members
      (organisation_id, profile_id, role_title, member_kind, visibility, org_role, invite_status)
    values
      (o.id, v_uid, inv.role_title, inv.member_kind, v_visibility, 'member', 'active')
    returning id into v_membership;
  end if;

  -- The role on the passport: an open role at this organisation is reused,
  -- otherwise one is added as self declared. A start month is never in the future.
  select e.id into v_experience
    from public.professional_experiences e
   where e.profile_id = v_uid and e.organisation_id = o.id and e.end_date is null
   order by e.is_current desc, e.created_at desc
   limit 1;
  if v_experience is null then
    v_start := case
      when p_start_month is null or p_start_month < date '1950-01-01' then null
      else least(date_trunc('month', p_start_month)::date, date_trunc('month', v_today)::date)
    end;
    insert into public.professional_experiences
      (profile_id, title, organisation_id, organisation_name_text, start_date, end_date, is_current, source)
    values
      (v_uid, inv.role_title, o.id, o.name, v_start, null, true, 'self_declared')
    returning id into v_experience;
  end if;

  update public.organisation_invites x set use_count = x.use_count + 1 where x.id = inv.id;

  if coalesce(p_make_current, false) then
    update public.profiles p set current_organisation_id = o.id where p.id = v_uid;
  end if;

  insert into public.audit_logs (actor_id, action, entity_kind, entity_id, detail)
  values (v_uid, 'crew_joined', 'organisation', o.id,
          jsonb_build_object('invite_id', inv.id, 'membership_id', v_membership, 'experience_id', v_experience));

  -- Tell the link's creator while they still manage the team; otherwise the organisation's creator.
  v_notify := case
    when inv.created_by = o.created_by or exists (
      select 1 from public.organisation_members a
       where a.organisation_id = o.id and a.profile_id = inv.created_by
         and a.invite_status = 'active' and a.org_role in ('owner', 'admin')
    ) then inv.created_by
    else o.created_by
  end;

  return query select 'joined'::text, o.id, o.slug, o.name, inv.role_title, v_membership, v_experience, v_notify;
end;
$$;

revoke all on function public.crew_invite_accept(text, date, boolean, boolean) from public, anon, authenticated;
grant execute on function public.crew_invite_accept(text, date, boolean, boolean) to authenticated, service_role;

-- 7e. The roles of a team's active members at that organisation, for its owners
-- and admins only. A member's other roles, and their own audience settings for
-- the rest of their passport, stay as they are.
create or replace function public.crew_team_roles(p_organisation_id uuid)
returns table (
  membership_id uuid,
  profile_id uuid,
  experience_id uuid,
  title text,
  start_date date,
  end_date date,
  confirmed boolean,
  confirmed_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select m.id, m.profile_id, e.id, e.title, e.start_date, e.end_date,
         e.source = 'organisation_verified', e.confirmed_at
    from public.organisation_members m
    join public.professional_experiences e
      on e.profile_id = m.profile_id and e.organisation_id = m.organisation_id
   where m.organisation_id = p_organisation_id
     and m.invite_status = 'active'
     and public.trust_is_org_admin(p_organisation_id)
   order by e.end_date desc nulls first, e.start_date desc nulls last, e.created_at desc;
$$;

revoke all on function public.crew_team_roles(uuid) from public, anon, authenticated;
grant execute on function public.crew_team_roles(uuid) to authenticated, service_role;

-- 7f. Confirm a role (or withdraw a confirmation).
-- Statuses: confirmed, withdrawn, unchanged, signed_out, not_found, not_allowed,
-- unavailable, not_verified, own_role, not_member, role_ended, changed, daily_cap.
create or replace function public.crew_confirm_role(
  p_experience_id uuid,
  p_confirm boolean,
  p_expected_title text default null,
  p_expected_start date default null
)
returns table (status text, profile_id uuid, organisation_id uuid, slug text, org_name text, title text)
language plpgsql
volatile
security definer
set search_path = public
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  e record;
  o record;
  v_count integer;
begin
  if v_uid is null then
    return query select 'signed_out'::text, null::uuid, null::uuid, null::text, null::text, null::text;
    return;
  end if;
  select x.id, x.profile_id, x.organisation_id, x.title, x.start_date, x.end_date, x.source
    into e
    from public.professional_experiences x
   where x.id = p_experience_id
   for update;
  if not found or e.organisation_id is null then
    return query select 'not_found'::text, null::uuid, null::uuid, null::text, null::text, null::text;
    return;
  end if;
  if not public.trust_is_org_admin(e.organisation_id) then
    return query select 'not_allowed'::text, null::uuid, null::uuid, null::text, null::text, null::text;
    return;
  end if;
  select org.id, org.slug, org.name, coalesce(org.gst_verified, false) or coalesce(org.kyc_verified, false) as checked,
         coalesce(org.admin_hidden, false) as hidden
    into o
    from public.organisations org
   where org.id = e.organisation_id;

  if coalesce(p_confirm, false) then
    if o.hidden or public.crew_org_is_demo(o.id) then
      return query select 'unavailable'::text, e.profile_id, o.id, o.slug, o.name, e.title;
      return;
    end if;
    if not o.checked then
      return query select 'not_verified'::text, e.profile_id, o.id, o.slug, o.name, e.title;
      return;
    end if;
    if e.profile_id = v_uid then
      return query select 'own_role'::text, e.profile_id, o.id, o.slug, o.name, e.title;
      return;
    end if;
    if not exists (
      select 1 from public.organisation_members mm
       where mm.organisation_id = o.id and mm.profile_id = e.profile_id and mm.invite_status = 'active'
    ) then
      return query select 'not_member'::text, e.profile_id, o.id, o.slug, o.name, e.title;
      return;
    end if;
    if e.end_date is not null then
      return query select 'role_ended'::text, e.profile_id, o.id, o.slug, o.name, e.title;
      return;
    end if;
    if e.title is distinct from p_expected_title or e.start_date is distinct from p_expected_start then
      return query select 'changed'::text, e.profile_id, o.id, o.slug, o.name, e.title;
      return;
    end if;
    if e.source = 'organisation_verified' then
      return query select 'unchanged'::text, e.profile_id, o.id, o.slug, o.name, e.title;
      return;
    end if;
    perform pg_advisory_xact_lock(hashtextextended('crew_confirm_org:' || o.id::text, 0));
    select count(*) into v_count
      from public.audit_logs a
     where a.entity_id = o.id and a.action = 'crew_role_confirmed' and a.created_at > now() - interval '1 day';
    if v_count >= 200 then
      return query select 'daily_cap'::text, e.profile_id, o.id, o.slug, o.name, e.title;
      return;
    end if;
    update public.professional_experiences x
       set source = 'organisation_verified', confirmed_at = now()
     where x.id = e.id;
    insert into public.audit_logs (actor_id, action, entity_kind, entity_id, detail)
    values (v_uid, 'crew_role_confirmed', 'organisation', o.id,
            jsonb_build_object('experience_id', e.id, 'profile_id', e.profile_id));
    return query select 'confirmed'::text, e.profile_id, o.id, o.slug, o.name, e.title;
    return;
  end if;

  if e.source is distinct from 'organisation_verified' then
    return query select 'unchanged'::text, e.profile_id, o.id, o.slug, o.name, e.title;
    return;
  end if;
  update public.professional_experiences x
     set source = 'self_declared', confirmed_at = null
   where x.id = e.id;
  insert into public.audit_logs (actor_id, action, entity_kind, entity_id, detail)
  values (v_uid, 'crew_role_withdrawn', 'organisation', o.id,
          jsonb_build_object('experience_id', e.id, 'profile_id', e.profile_id));
  return query select 'withdrawn'::text, e.profile_id, o.id, o.slug, o.name, e.title;
end;
$$;

revoke all on function public.crew_confirm_role(uuid, boolean, text, date) from public, anon, authenticated;
grant execute on function public.crew_confirm_role(uuid, boolean, text, date) to authenticated, service_role;

-- ===========================================================================
-- 8. One-time cleanup
-- ===========================================================================
-- No screen ever let an organisation confirm a role, so a non-seed row marked
-- organisation_verified was set some other way (the table API). Seeded
-- demonstration rows keep their stored value; the app shows them as self
-- declared anyway. Before applying on a live project, count with:
--   select count(*) from public.professional_experiences e
--    where e.source = 'organisation_verified'
--      and not exists (select 1 from public.seed_manifest s
--                       where s.entity_kind = 'experience' and s.entity_id = e.id);
update public.professional_experiences e
   set source = 'self_declared', confirmed_at = null
 where e.source = 'organisation_verified'
   and e.confirmed_at is null
   and not exists (
     select 1 from public.seed_manifest s where s.entity_kind = 'experience' and s.entity_id = e.id
   );
