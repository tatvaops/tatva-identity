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
