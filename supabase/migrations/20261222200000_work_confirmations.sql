-- Work confirmations by link.
--
-- A member asks a supervisor or client to confirm one self-declared role
-- (professional_experiences) or one claimed work photo (work_portfolio_items)
-- through a single-use link that expires after 14 days. The person asked signs
-- in, sees exactly what was asked, and confirms or declines. A confirmation is a
-- named peer statement. It never changes an existing label (Self declared,
-- Claimed work photo, Supervisor verified, Brand verified, Employer confirmed),
-- a passport flag or passport strength, and it stays apart from the checks
-- operators record.
--
--   1. work_confirmations: one row per link. Only the sha256 of the link's
--      secret is stored (token_hash). Neither the hash nor the item snapshot is
--      readable through the API.
--   2. work_confirmation_guard: members create links only for their own,
--      unchecked roles and photos, within caps (20 open links per member, 3 per
--      item). Afterwards the asker can change only whether an answer shows.
--   3. work_confirmation_lapse: editing a role or photo lapses its open links
--      and its confirmations, so a name never vouches for changed text.
--      work_confirmation_hide_on_block: a block between the two people takes
--      their confirmations off the asker's pages.
--   4. work_confirmation_open: what a link shows. Signed-out callers get the
--      asker's public name and the kind of item, never the item itself.
--   5. answer_work_confirmation: the only way to answer. It refuses the asker,
--      blocked pairs, hidden or unnamed people, expired and edited links, and
--      organisations the person does not belong to, and it caps answers (20 a
--      day per person, 5 confirmed items per pair, 1 confirmation per item).
--
-- Idempotent, and safe whether or not the project grants new objects to anon /
-- authenticated by default: the table and every function get explicit revokes
-- and grants. Regression tests: tests/db/work-confirmations.test.ts.

-- ===========================================================================
-- 1. Table
-- ===========================================================================
create table if not exists public.work_confirmations (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  experience_id uuid references public.professional_experiences (id) on delete cascade,
  portfolio_item_id uuid references public.work_portfolio_items (id) on delete cascade,
  -- sha256 (hex) of a 32-byte random token. The token itself is never stored.
  token_hash text not null,
  -- The item as it was when the link was made; written by the guard trigger only.
  item_snapshot jsonb not null default '{}'::jsonb,
  -- Private reminder for the asker ("Ravi, site supervisor"). Cleared on answer.
  sent_to_label text,
  status text not null default 'pending',
  expires_at timestamptz not null default (now() + interval '14 days'),
  confirmer_id uuid references public.profiles (id) on delete cascade,
  relationship text,
  confirmer_role text,
  confirmer_organisation_id uuid references public.organisations (id) on delete set null,
  confirmer_organisation_text text,
  -- Public with a confirmation; private to the two people with a decline.
  note text,
  shared_organisation_id uuid references public.organisations (id) on delete set null,
  shared_project_id uuid references public.network_projects (id) on delete set null,
  shown boolean not null default true,
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  constraint wc_token_hash_unique unique (token_hash),
  constraint wc_token_hash_format check (token_hash ~ '^[0-9a-f]{64}$'),
  constraint wc_sent_to_length check (sent_to_label is null or char_length(sent_to_label) <= 80),
  constraint wc_status_check check (status in ('pending', 'confirmed', 'declined', 'lapsed')),
  constraint wc_relationship_check check (
    relationship is null or relationship in ('supervisor', 'client', 'contractor', 'colleague')
  ),
  constraint wc_role_length check (confirmer_role is null or char_length(btrim(confirmer_role)) between 2 and 80),
  constraint wc_organisation_text_length check (
    confirmer_organisation_text is null or char_length(confirmer_organisation_text) <= 120
  ),
  constraint wc_note_length check (note is null or char_length(note) <= 280),
  constraint wc_one_item check (num_nonnulls(experience_id, portfolio_item_id) = 1),
  constraint wc_not_self check (confirmer_id is null or confirmer_id <> requester_id),
  constraint wc_answer_shape check (
    (status = 'pending' and confirmer_id is null and answered_at is null)
    or (status in ('confirmed', 'declined') and confirmer_id is not null and answered_at is not null)
    or status = 'lapsed'
  ),
  constraint wc_confirmed_fields check (status <> 'confirmed' or (relationship is not null and confirmer_role is not null))
);

comment on table public.work_confirmations is
  'Peer confirmations of one role or work photo, asked for by link. A named statement by a signed-in member, never an operator check; it changes no existing label.';

create index if not exists wc_requester_idx on public.work_confirmations (requester_id, status, created_at desc);
create index if not exists wc_confirmer_idx on public.work_confirmations (confirmer_id, answered_at desc)
  where confirmer_id is not null;
create index if not exists wc_experience_idx on public.work_confirmations (experience_id)
  where experience_id is not null;
create index if not exists wc_portfolio_item_idx on public.work_confirmations (portfolio_item_id)
  where portfolio_item_id is not null;
-- One confirmation per person per item.
create unique index if not exists wc_one_confirmation_per_experience
  on public.work_confirmations (confirmer_id, experience_id)
  where status = 'confirmed' and experience_id is not null;
create unique index if not exists wc_one_confirmation_per_photo
  on public.work_confirmations (confirmer_id, portfolio_item_id)
  where status = 'confirmed' and portfolio_item_id is not null;

-- ===========================================================================
-- 2. Row level security and column grants
-- ===========================================================================
alter table public.work_confirmations enable row level security;

-- The asker and the person who answered see their own rows, whatever the status.
drop policy if exists "wc_parties_read" on public.work_confirmations;
create policy "wc_parties_read" on public.work_confirmations for select to authenticated
  using (requester_id = auth.uid() or confirmer_id = auth.uid());

-- Everyone else sees a confirmation only while it shows, both people are
-- listed, neither has a block with the viewer, and the item itself is visible
-- to them. The sub-selects run under the item tables' own policies, so the
-- section audience (experience_visible_to), the demo switch and the
-- operator-hidden rules all carry over.
drop policy if exists "wc_public_read" on public.work_confirmations;
create policy "wc_public_read" on public.work_confirmations for select to anon, authenticated
  using (
    status = 'confirmed'
    and shown
    and public.social_profile_listed(requester_id)
    and public.social_profile_listed(confirmer_id)
    and not public.social_blocked(auth.uid(), requester_id)
    and not public.social_blocked(auth.uid(), confirmer_id)
    and (
      (
        work_confirmations.experience_id is not null
        and exists (select 1 from public.professional_experiences e where e.id = work_confirmations.experience_id)
      )
      or (
        work_confirmations.portfolio_item_id is not null
        and exists (select 1 from public.work_portfolio_items w where w.id = work_confirmations.portfolio_item_id)
      )
    )
  );

drop policy if exists "wc_insert_own" on public.work_confirmations;
create policy "wc_insert_own" on public.work_confirmations for insert to authenticated
  with check (requester_id = auth.uid());

drop policy if exists "wc_requester_update" on public.work_confirmations;
create policy "wc_requester_update" on public.work_confirmations for update to authenticated
  using (requester_id = auth.uid())
  with check (requester_id = auth.uid());

-- The asker withdraws a link or removes an answer; the person who answered withdraws it.
drop policy if exists "wc_party_delete" on public.work_confirmations;
create policy "wc_party_delete" on public.work_confirmations for delete to authenticated
  using (requester_id = auth.uid() or confirmer_id = auth.uid());

revoke all on public.work_confirmations from public, anon, authenticated;
-- token_hash and item_snapshot are never granted to an API role.
grant select (
  id, requester_id, experience_id, portfolio_item_id, status, expires_at, confirmer_id, relationship,
  confirmer_role, confirmer_organisation_id, confirmer_organisation_text, note, shared_organisation_id,
  shared_project_id, shown, created_at, answered_at
) on public.work_confirmations to anon, authenticated;
grant select (sent_to_label) on public.work_confirmations to authenticated;
grant insert (requester_id, experience_id, portfolio_item_id, token_hash, sent_to_label)
  on public.work_confirmations to authenticated;
grant update (shown) on public.work_confirmations to authenticated;
grant delete on public.work_confirmations to authenticated;
grant all on public.work_confirmations to service_role;

-- ===========================================================================
-- 3. Guard: what a member may write
-- ===========================================================================
create or replace function public.work_confirmation_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_askable boolean;
  v_snapshot jsonb;
  v_open integer;
begin
  if public.security_is_privileged() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if v_uid is null or new.requester_id is distinct from v_uid then
      raise exception 'work_confirmation_not_owner' using errcode = '42501';
    end if;

    -- Read with the caller's own rights: a role or photo they cannot see is not theirs.
    if new.experience_id is not null and new.portfolio_item_id is null then
      select e.profile_id,
             e.source = 'self_declared',
             jsonb_build_object(
               'title', e.title,
               'organisation_name_text', e.organisation_name_text,
               'start_date', e.start_date,
               'end_date', e.end_date,
               'is_current', e.is_current,
               'location_label', e.location_label
             )
        into v_owner, v_askable, v_snapshot
        from public.professional_experiences e
       where e.id = new.experience_id;
    elsif new.portfolio_item_id is not null and new.experience_id is null then
      select w.profile_id,
             not w.supervisor_verified and not w.brand_verified,
             jsonb_build_object(
               'image_url', w.image_url,
               'caption', w.caption,
               'work_category', w.work_category,
               'location', w.location,
               'project_id', w.project_id
             )
        into v_owner, v_askable, v_snapshot
        from public.work_portfolio_items w
       where w.id = new.portfolio_item_id;
    else
      raise exception 'work_confirmation_one_item' using errcode = '23514';
    end if;

    if v_owner is null or v_owner <> v_uid then
      raise exception 'work_confirmation_not_owner' using errcode = '42501';
    end if;
    -- A role an organisation confirmed, or a photo a supervisor or brand checked, needs no peer.
    if not coalesce(v_askable, false) then
      raise exception 'work_confirmation_item_checked' using errcode = 'P0001';
    end if;

    -- One member's links are counted one at a time, so two tabs cannot both take the last place.
    perform pg_advisory_xact_lock(hashtextextended('work_confirmation_ask:' || v_uid::text, 0));
    select count(*) into v_open
      from public.work_confirmations c
     where c.requester_id = v_uid and c.status = 'pending' and c.expires_at > now();
    if v_open >= 20 then
      raise exception 'work_confirmation_member_cap' using errcode = 'P0001';
    end if;
    select count(*) into v_open
      from public.work_confirmations c
     where c.requester_id = v_uid and c.status = 'pending' and c.expires_at > now()
       and (c.experience_id = new.experience_id or c.portfolio_item_id = new.portfolio_item_id);
    if v_open >= 3 then
      raise exception 'work_confirmation_item_cap' using errcode = 'P0001';
    end if;

    new.item_snapshot := v_snapshot;
    new.sent_to_label := nullif(btrim(coalesce(new.sent_to_label, '')), '');
    new.status := 'pending';
    new.expires_at := now() + interval '14 days';
    new.confirmer_id := null;
    new.relationship := null;
    new.confirmer_role := null;
    new.confirmer_organisation_id := null;
    new.confirmer_organisation_text := null;
    new.note := null;
    new.shared_organisation_id := null;
    new.shared_project_id := null;
    new.shown := true;
    new.created_at := now();
    new.answered_at := null;
    return new;
  end if;

  -- UPDATE: only the asker, and only whether a confirmation shows on their pages.
  if v_uid is null or old.requester_id is distinct from v_uid then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  -- A confirmation hidden because of a block between the two people stays hidden.
  if coalesce(new.shown, false) and not old.shown and old.confirmer_id is not null
     and public.social_blocked(v_uid, old.confirmer_id) then
    raise exception 'work_confirmation_blocked' using errcode = 'P0001';
  end if;
  return jsonb_populate_record(old, jsonb_build_object('shown', coalesce(new.shown, old.shown)));
end;
$$;

revoke all on function public.work_confirmation_guard() from public, anon, authenticated;
drop trigger if exists work_confirmation_guard on public.work_confirmations;
create trigger work_confirmation_guard before insert or update on public.work_confirmations
  for each row execute function public.work_confirmation_guard();

-- ===========================================================================
-- 4. Lapse on edit
-- ===========================================================================
-- Runs with the owner's rights because members may not write answer columns.
-- Fires only for the columns a confirmer was shown; an operator setting
-- supervisor_verified or brand_verified does not touch confirmations.
create or replace function public.work_confirmation_lapse()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_table_name = 'professional_experiences' then
    if (new.title, new.organisation_id, new.organisation_name_text, new.start_date, new.end_date, new.is_current, new.location_label)
       is distinct from
       (old.title, old.organisation_id, old.organisation_name_text, old.start_date, old.end_date, old.is_current, old.location_label) then
      update public.work_confirmations
         set status = 'lapsed', sent_to_label = null
       where experience_id = new.id and status in ('pending', 'confirmed');
    end if;
  elsif tg_table_name = 'work_portfolio_items' then
    if (new.image_url, new.caption, new.work_category, new.location, new.project_id)
       is distinct from
       (old.image_url, old.caption, old.work_category, old.location, old.project_id) then
      update public.work_confirmations
         set status = 'lapsed', sent_to_label = null
       where portfolio_item_id = new.id and status in ('pending', 'confirmed');
    end if;
  end if;
  return null;
end;
$$;

revoke all on function public.work_confirmation_lapse() from public, anon, authenticated;

drop trigger if exists work_confirmation_lapse on public.professional_experiences;
create trigger work_confirmation_lapse
  after update of title, organisation_id, organisation_name_text, start_date, end_date, is_current, location_label
  on public.professional_experiences
  for each row execute function public.work_confirmation_lapse();

drop trigger if exists work_confirmation_lapse on public.work_portfolio_items;
create trigger work_confirmation_lapse
  after update of image_url, caption, work_category, location, project_id
  on public.work_portfolio_items
  for each row execute function public.work_confirmation_lapse();

-- A block between the two people takes their confirmations off the asker's
-- pages. The asker cannot show them again while the block stands (guard above).
create or replace function public.work_confirmation_hide_on_block()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.work_confirmations
     set shown = false
   where status = 'confirmed'
     and shown
     and (
       (requester_id = new.blocker_id and confirmer_id = new.blocked_id)
       or (requester_id = new.blocked_id and confirmer_id = new.blocker_id)
     );
  return null;
end;
$$;

revoke all on function public.work_confirmation_hide_on_block() from public, anon, authenticated;

drop trigger if exists work_confirmation_hide_on_block on public.profile_blocks;
create trigger work_confirmation_hide_on_block
  after insert on public.profile_blocks
  for each row execute function public.work_confirmation_hide_on_block();

-- ===========================================================================
-- 5. Opening a link
-- ===========================================================================
-- States: open, yours, answered_by_you, answered, expired, lapsed, blocked,
-- unavailable, not_found. The asker's public name, handle, headline and photo
-- are returned while they are listed. The item snapshot is returned only to a
-- signed-in caller other than the asker while the link is open, to the person
-- who answered it, and to the asker. Anonymous callers never get the item.
create or replace function public.work_confirmation_open(p_token_hash text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  r public.work_confirmations%rowtype;
  p record;
  v_kind text;
  v_state text;
  v_result jsonb;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('state', 'not_found');
  end if;
  select * into r from public.work_confirmations c where c.token_hash = p_token_hash;
  if not found then
    return jsonb_build_object('state', 'not_found');
  end if;
  v_kind := case when r.experience_id is not null then 'experience' else 'photo' end;

  select pr.id, pr.handle, pr.full_name, pr.headline, pr.avatar_path, pr.occupation_mode
    into p
    from public.profiles pr
   where pr.id = r.requester_id
     and (pr.id = v_uid or (not coalesce(pr.admin_hidden, false) and public.seed_visible('profile', pr.id)));
  if not found then
    return jsonb_build_object('state', 'unavailable', 'kind', v_kind);
  end if;

  if v_uid is not null and v_uid = r.requester_id then
    v_state := 'yours';
  elsif v_uid is not null and r.confirmer_id = v_uid and r.status in ('confirmed', 'declined') then
    v_state := 'answered_by_you';
  elsif r.status in ('confirmed', 'declined') then
    v_state := 'answered';
  elsif r.status = 'lapsed' then
    v_state := 'lapsed';
  elsif r.expires_at <= now() then
    v_state := 'expired';
  elsif v_uid is not null and public.social_blocked(v_uid, r.requester_id) then
    v_state := 'blocked';
  else
    v_state := 'open';
  end if;

  v_result := jsonb_build_object(
    'state', v_state,
    'kind', v_kind,
    'signed_in', v_uid is not null,
    'created_at', r.created_at,
    'expires_at', r.expires_at,
    'requester', jsonb_build_object(
      'id', p.id,
      'handle', p.handle,
      'full_name', p.full_name,
      'headline', p.headline,
      'avatar_path', p.avatar_path,
      'occupation_mode', p.occupation_mode
    )
  );

  if v_state = 'yours' or v_state = 'answered_by_you' or (v_state = 'open' and v_uid is not null) then
    v_result := v_result || jsonb_build_object('item', r.item_snapshot);
  end if;
  if v_state = 'yours' then
    v_result := v_result || jsonb_build_object(
      'link_status',
      case
        when r.status = 'pending' and r.expires_at <= now() then 'expired'
        else r.status
      end
    );
  end if;
  if v_state = 'answered_by_you' then
    v_result := v_result || jsonb_build_object('answer', jsonb_build_object(
      'id', r.id,
      'status', r.status,
      'relationship', r.relationship,
      'role', r.confirmer_role,
      'organisation_id', r.confirmer_organisation_id,
      'organisation_text', r.confirmer_organisation_text,
      'note', r.note,
      'answered_at', r.answered_at
    ));
  end if;
  return v_result;
end;
$$;

revoke all on function public.work_confirmation_open(text) from public, anon, authenticated;
grant execute on function public.work_confirmation_open(text) to anon, authenticated, service_role;

-- ===========================================================================
-- 6. Answering a link
-- ===========================================================================
-- Returns {ok: true, status, requester_handle, requester_name, occupation_mode,
-- kind} or {ok: false, reason}. Reasons: signed_out, not_found, unnamed,
-- caller_hidden, yours, answered, already_answered, lapsed, expired,
-- unavailable, blocked, invalid, organisation, daily_cap, pair_cap,
-- already_confirmed.
create or replace function public.answer_work_confirmation(
  p_token_hash text,
  p_confirm boolean,
  p_relationship text default null,
  p_role text default null,
  p_organisation_id uuid default null,
  p_organisation_text text default null,
  p_note text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  r public.work_confirmations%rowtype;
  v_me record;
  v_requester record;
  v_role text := nullif(btrim(coalesce(p_role, '')), '');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_org uuid := p_organisation_id;
  v_org_text text := nullif(btrim(coalesce(p_organisation_text, '')), '');
  v_count integer;
  v_kind text;
  v_title text;
  v_item_org uuid;
  v_item_project uuid;
  v_shared_org uuid;
  v_shared_project uuid;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'reason', 'signed_out');
  end if;
  if p_confirm is null then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  -- One person's answers are taken one at a time, so the caps hold when two arrive together.
  perform pg_advisory_xact_lock(hashtextextended('work_confirmation_answer:' || v_uid::text, 0));

  select * into r from public.work_confirmations c where c.token_hash = p_token_hash for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  select pr.full_name, coalesce(pr.admin_hidden, false) as hidden
    into v_me
    from public.profiles pr
   where pr.id = v_uid;
  if not found or v_me.full_name is null or btrim(v_me.full_name) in ('', 'New professional') then
    return jsonb_build_object('ok', false, 'reason', 'unnamed');
  end if;
  if v_me.hidden or not public.seed_visible('profile', v_uid) then
    return jsonb_build_object('ok', false, 'reason', 'caller_hidden');
  end if;
  if r.requester_id = v_uid then
    return jsonb_build_object('ok', false, 'reason', 'yours');
  end if;
  if r.status in ('confirmed', 'declined') then
    return jsonb_build_object('ok', false, 'reason', case when r.confirmer_id = v_uid then 'already_answered' else 'answered' end);
  end if;
  if r.status = 'lapsed' then
    return jsonb_build_object('ok', false, 'reason', 'lapsed');
  end if;
  if r.expires_at <= now() then
    return jsonb_build_object('ok', false, 'reason', 'expired');
  end if;

  select pr.id, pr.handle, pr.full_name, pr.occupation_mode
    into v_requester
    from public.profiles pr
   where pr.id = r.requester_id
     and not coalesce(pr.admin_hidden, false)
     and public.seed_visible('profile', pr.id);
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'unavailable');
  end if;
  if public.social_blocked(v_uid, r.requester_id) then
    return jsonb_build_object('ok', false, 'reason', 'blocked');
  end if;

  select count(*) into v_count
    from public.work_confirmations c
   where c.confirmer_id = v_uid and c.answered_at > now() - interval '24 hours';
  if v_count >= 20 then
    return jsonb_build_object('ok', false, 'reason', 'daily_cap');
  end if;

  if v_note is not null and char_length(v_note) > 280 then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  v_kind := case when r.experience_id is not null then 'experience' else 'photo' end;

  if not p_confirm then
    update public.work_confirmations
       set status = 'declined',
           confirmer_id = v_uid,
           relationship = null,
           confirmer_role = null,
           confirmer_organisation_id = null,
           confirmer_organisation_text = null,
           note = v_note,
           answered_at = now(),
           sent_to_label = null
     where id = r.id;
    return jsonb_build_object(
      'ok', true,
      'status', 'declined',
      'kind', v_kind,
      'requester_handle', v_requester.handle,
      'requester_name', v_requester.full_name,
      'occupation_mode', v_requester.occupation_mode
    );
  end if;

  if p_relationship is null or p_relationship not in ('supervisor', 'client', 'contractor', 'colleague') then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  if v_role is null or char_length(v_role) < 2 or char_length(v_role) > 80 then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;
  if v_org is not null then
    -- Named only by a real member or owner of a live, non-demonstration organisation.
    if public.trust_org_role(v_org) is null
       or exists (select 1 from public.seed_manifest s where s.entity_kind = 'organisation' and s.entity_id = v_org)
       or not exists (select 1 from public.organisations o where o.id = v_org and not coalesce(o.admin_hidden, false)) then
      return jsonb_build_object('ok', false, 'reason', 'organisation');
    end if;
    v_org_text := null;
  elsif v_org_text is not null and char_length(v_org_text) > 120 then
    return jsonb_build_object('ok', false, 'reason', 'invalid');
  end if;

  select count(*) into v_count
    from public.work_confirmations c
   where c.confirmer_id = v_uid and c.requester_id = r.requester_id and c.status = 'confirmed';
  if v_count >= 5 then
    return jsonb_build_object('ok', false, 'reason', 'pair_cap');
  end if;
  if exists (
    select 1 from public.work_confirmations c
     where c.confirmer_id = v_uid
       and c.status = 'confirmed'
       and (c.experience_id = r.experience_id or c.portfolio_item_id = r.portfolio_item_id)
  ) then
    return jsonb_build_object('ok', false, 'reason', 'already_confirmed');
  end if;

  if v_kind = 'experience' then
    select e.title, e.organisation_id into v_title, v_item_org
      from public.professional_experiences e where e.id = r.experience_id;
  else
    select coalesce(nullif(btrim(w.caption), ''), nullif(btrim(w.work_category), ''), 'Work photo'), w.project_id
      into v_title, v_item_project
      from public.work_portfolio_items w where w.id = r.portfolio_item_id;
  end if;

  -- Basis, from real rows only: both people are public, active members of the
  -- same listed, non-demonstration organisation ...
  select m1.organisation_id into v_shared_org
    from public.organisation_members m1
    join public.organisation_members m2 on m2.organisation_id = m1.organisation_id
    join public.organisations o on o.id = m1.organisation_id
   where m1.profile_id = r.requester_id and m1.invite_status = 'active' and m1.visibility = 'public'
     and m2.profile_id = v_uid and m2.invite_status = 'active' and m2.visibility = 'public'
     and not coalesce(o.admin_hidden, false)
     and not exists (select 1 from public.seed_manifest s where s.entity_kind = 'organisation' and s.entity_id = o.id)
   order by (m1.organisation_id = v_org) desc nulls last,
            (m1.organisation_id = v_item_org) desc nulls last,
            m1.organisation_id
   limit 1;

  -- ... or both opted in to the same non-demonstration project, with projects shown publicly.
  select c1.project_id into v_shared_project
    from public.project_contributors c1
    join public.project_contributors c2 on c2.project_id = c1.project_id
    join public.profiles p1 on p1.id = c1.profile_id
    join public.profiles p2 on p2.id = c2.profile_id
   where c1.profile_id = r.requester_id and c1.opted_in
     and c2.profile_id = v_uid and c2.opted_in
     and coalesce(p1.projects_visible_to, 'public') = 'public'
     and coalesce(p2.projects_visible_to, 'public') = 'public'
     and not exists (select 1 from public.seed_manifest s where s.entity_kind = 'project' and s.entity_id = c1.project_id)
   order by (c1.project_id = v_item_project) desc nulls last, c1.project_id
   limit 1;

  begin
    update public.work_confirmations
       set status = 'confirmed',
           confirmer_id = v_uid,
           relationship = p_relationship,
           confirmer_role = v_role,
           confirmer_organisation_id = v_org,
           confirmer_organisation_text = v_org_text,
           note = v_note,
           shared_organisation_id = v_shared_org,
           shared_project_id = v_shared_project,
           answered_at = now(),
           sent_to_label = null
     where id = r.id;
  exception
    when unique_violation then
      return jsonb_build_object('ok', false, 'reason', 'already_confirmed');
  end;

  perform public.notify_profile(
    r.requester_id,
    'endorsement',
    left(btrim(v_me.full_name), 100) || ' confirmed your work',
    v_title,
    case when v_kind = 'experience' then '/passport?section=employment' else '/passport?section=evidence' end
  );

  return jsonb_build_object(
    'ok', true,
    'status', 'confirmed',
    'kind', v_kind,
    'requester_handle', v_requester.handle,
    'requester_name', v_requester.full_name,
    'occupation_mode', v_requester.occupation_mode
  );
end;
$$;

revoke all on function public.answer_work_confirmation(text, boolean, text, text, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.answer_work_confirmation(text, boolean, text, text, uuid, text, text)
  to authenticated, service_role;
