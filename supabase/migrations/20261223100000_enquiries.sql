-- Enquiries that convert.
--
-- A buyer asks an organisation, or a professional or gig worker, for a
-- callback, a site visit or details. The request itself is delivered as an
-- ordinary conversation (conversations, conversation_members, messages and
-- notify_profile, all unchanged); this migration adds what turns those
-- requests into a pipeline the owner can work:
--
--   1. enquiries: one row per request, with what was asked, where, when, an
--      optional budget band and how to reach the buyer. Readable only by the
--      two people involved. No member inserts or deletes a row directly.
--   2. enquiry_guard: the only change a member may make is closing an open
--      request; closed_at and closed_by are stamped, every other column keeps
--      its stored value, and a closed request is never reopened.
--   3. create_enquiry: the only way to create a row. It decides the
--      recipient itself (the organisation's creator, otherwise an active owner
--      who is the other person in the conversation; for a person, that person)
--      and refuses demonstration records, hidden records, the organisation's
--      own team, the person themselves, conversations the caller is not in or
--      that are not about this target, and blocked pairs. A second open
--      request to the same target fails on a unique index.
--   4. enquiry_note_reply: the recipient's first message after a request
--      marks it replied, with the time. Nobody sets that by hand.
--   5. enquiry_close_on_block: a block closes open requests between the two.
--   6. enquiry_reply_median: the public "usually replies within" figure. It
--      returns a median in seconds or null, never counts or rows: null unless
--      at least 5 requests from different people in the last 90 days qualify
--      and at least half of them got a first reply. Requests the sender closed
--      before any reply, and unanswered ones under 7 days old, do not count.
--
-- Quotes, bookings and hiring belong to Tatva Vertex, not here.
-- Idempotent, and safe whether or not the project grants new objects to anon /
-- authenticated by default. Regression tests: tests/db/enquiries.test.ts.

-- ===========================================================================
-- 1. Requests
-- ===========================================================================
create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  -- Exactly one target: an organisation, or a person's own page.
  organisation_id uuid references public.organisations (id) on delete cascade,
  profile_id uuid references public.profiles (id) on delete cascade,
  -- What the request was about, when it started from a service, product or person service.
  service_id uuid references public.organisation_services (id) on delete set null,
  product_id uuid references public.brand_products (id) on delete set null,
  profile_service_id uuid references public.profile_services (id) on delete set null,
  ask text not null,
  need text not null,
  city text,
  timing text not null default 'flexible',
  budget_band text,
  reply_via text not null default 'identiti',
  -- Only when the buyer chose a call or WhatsApp. E.164, for example +919845012345.
  callback_phone text,
  note text,
  status text not null default 'new',
  first_reply_at timestamptz,
  closed_at timestamptz,
  closed_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint enquiries_ask_check check (ask in ('callback', 'site_visit', 'details')),
  constraint enquiries_need_length check (char_length(btrim(need)) between 3 and 160),
  constraint enquiries_city_length check (city is null or char_length(btrim(city)) between 2 and 80),
  constraint enquiries_timing_check check (timing in ('this_week', 'this_month', 'within_3_months', 'flexible')),
  constraint enquiries_budget_check check (
    budget_band is null or budget_band in ('under_50k', '50k_2l', '2l_10l', '10l_50l', 'over_50l')
  ),
  constraint enquiries_reply_via_check check (reply_via in ('identiti', 'call', 'whatsapp')),
  constraint enquiries_phone_shape check (callback_phone is null or callback_phone ~ '^\+[1-9][0-9]{7,14}$'),
  -- A number is stored exactly when the buyer asked to be called or messaged on WhatsApp.
  constraint enquiries_phone_matches_reply check ((reply_via = 'identiti') = (callback_phone is null)),
  constraint enquiries_note_length check (note is null or char_length(note) <= 1000),
  constraint enquiries_status_check check (status in ('new', 'replied', 'closed')),
  constraint enquiries_replied_has_time check (status <> 'replied' or first_reply_at is not null),
  constraint enquiries_closed_has_time check ((status = 'closed') = (closed_at is not null)),
  constraint enquiries_one_target check (num_nonnulls(organisation_id, profile_id) = 1),
  constraint enquiries_two_people check (sender_id <> recipient_id)
);

comment on table public.enquiries is
  'Callback, site-visit and details requests. Created only by create_enquiry; members may only close one. Not a quote or booking.';

-- One open request per buyer per target.
create unique index if not exists enquiries_one_open_per_organisation
  on public.enquiries (sender_id, organisation_id)
  where status <> 'closed' and organisation_id is not null;
create unique index if not exists enquiries_one_open_per_person
  on public.enquiries (sender_id, profile_id)
  where status <> 'closed' and profile_id is not null;
create index if not exists enquiries_recipient_idx on public.enquiries (recipient_id, status, created_at desc);
create index if not exists enquiries_sender_idx on public.enquiries (sender_id, created_at desc);
create index if not exists enquiries_conversation_idx on public.enquiries (conversation_id);
create index if not exists enquiries_organisation_idx
  on public.enquiries (organisation_id, created_at desc) where organisation_id is not null;
create index if not exists enquiries_profile_idx
  on public.enquiries (profile_id, created_at desc) where profile_id is not null;

alter table public.enquiries enable row level security;

drop policy if exists "enquiries_party_read" on public.enquiries;
create policy "enquiries_party_read" on public.enquiries for select to authenticated
  using (sender_id = auth.uid() or recipient_id = auth.uid());

drop policy if exists "enquiries_party_close" on public.enquiries;
create policy "enquiries_party_close" on public.enquiries for update to authenticated
  using (sender_id = auth.uid() or recipient_id = auth.uid())
  with check (sender_id = auth.uid() or recipient_id = auth.uid());
-- No insert or delete policy: rows are created only by create_enquiry.

revoke all on public.enquiries from public, anon, authenticated;
grant select on public.enquiries to authenticated;
grant update (status) on public.enquiries to authenticated;
grant all on public.enquiries to service_role;

-- ===========================================================================
-- 2. Guard: closing is the only change a member makes
-- ===========================================================================
create or replace function public.enquiry_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Operators, the service role and the enquiry_* functions below pass through.
  if public.security_is_privileged() then
    return new;
  end if;
  if old.status = 'closed' then
    -- Closing twice changes nothing; anything else on a closed request is refused.
    if new.status = 'closed' then
      return old;
    end if;
    raise exception 'enquiry_closed' using errcode = '42501';
  end if;
  if new.status is distinct from 'closed' then
    raise exception 'enquiry_update_not_allowed' using errcode = '42501';
  end if;
  new := old;
  new.status := 'closed';
  new.closed_at := now();
  new.closed_by := auth.uid();
  return new;
end;
$$;

revoke all on function public.enquiry_guard() from public, anon, authenticated;

drop trigger if exists enquiry_guard on public.enquiries;
create trigger enquiry_guard before update on public.enquiries
  for each row execute function public.enquiry_guard();

-- ===========================================================================
-- 3. Creating a request
-- ===========================================================================
-- Called by the app right after it delivered the request as a message in
-- p_conversation. Errors are raised with a short code as the message:
--   enquiry_signed_out, enquiry_invalid, enquiry_not_member, enquiry_unavailable,
--   enquiry_demo, enquiry_own_organisation, enquiry_self, enquiry_no_recipient,
--   enquiry_wrong_conversation, enquiry_blocked.
-- A second open request to the same target fails with 23505.
create or replace function public.create_enquiry(
  p_conversation uuid,
  p_organisation uuid,
  p_profile uuid,
  p_service uuid,
  p_product uuid,
  p_profile_service uuid,
  p_ask text,
  p_need text,
  p_city text,
  p_timing text,
  p_budget text,
  p_reply_via text,
  p_phone text,
  p_note text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_recipient uuid;
  v_org record;
  v_profile record;
  v_conversation_org uuid;
  v_members integer;
  v_service uuid := p_service;
  v_product uuid := p_product;
  v_profile_service uuid := p_profile_service;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'enquiry_signed_out' using errcode = '42501';
  end if;
  if p_conversation is null or num_nonnulls(p_organisation, p_profile) <> 1 then
    raise exception 'enquiry_invalid' using errcode = '22023';
  end if;

  -- The caller is in the conversation the request was delivered in.
  select c.organisation_id into v_conversation_org from public.conversations c where c.id = p_conversation;
  if not found or not exists (
    select 1 from public.conversation_members m where m.conversation_id = p_conversation and m.profile_id = v_uid
  ) then
    raise exception 'enquiry_not_member' using errcode = '42501';
  end if;

  if p_organisation is not null then
    select o.id, o.created_by, coalesce(o.admin_hidden, false) as hidden
      into v_org
      from public.organisations o
     where o.id = p_organisation;
    if not found then
      raise exception 'enquiry_unavailable' using errcode = 'P0001';
    end if;
    if v_org.hidden then
      raise exception 'enquiry_unavailable' using errcode = 'P0001';
    end if;
    -- Demonstration organisations are owned by seed accounts nobody reads.
    if p_organisation::text like '%-0000-4000-8000-%' or exists (
      select 1 from public.seed_manifest s where s.entity_kind = 'organisation' and s.entity_id = p_organisation
    ) then
      raise exception 'enquiry_demo' using errcode = 'P0001';
    end if;
    -- Nobody on the organisation's own team sends it a request.
    if v_org.created_by = v_uid or exists (
      select 1 from public.organisation_members m
       where m.organisation_id = p_organisation and m.profile_id = v_uid and m.invite_status = 'active'
    ) then
      raise exception 'enquiry_own_organisation' using errcode = 'P0001';
    end if;
    if v_conversation_org is distinct from p_organisation then
      raise exception 'enquiry_wrong_conversation' using errcode = 'P0001';
    end if;
    -- The creator receives requests. Without one, any active owner may, as long
    -- as they are the other person in this conversation.
    v_recipient := coalesce(
      v_org.created_by,
      (
        select m.profile_id
          from public.conversation_members cm
          join public.organisation_members m
            on m.profile_id = cm.profile_id
           and m.organisation_id = p_organisation
           and m.org_role = 'owner'
           and m.invite_status = 'active'
         where cm.conversation_id = p_conversation
           and cm.profile_id <> v_uid
         order by m.created_at, m.id
         limit 1
      )
    );
    if v_recipient is null then
      raise exception 'enquiry_no_recipient' using errcode = 'P0001';
    end if;
    v_profile_service := null;
    if v_service is not null and not exists (
      select 1 from public.organisation_services s where s.id = v_service and s.organisation_id = p_organisation
    ) then
      v_service := null;
    end if;
    if v_product is not null and not exists (
      select 1 from public.brand_products b where b.id = v_product and b.organisation_id = p_organisation
    ) then
      v_product := null;
    end if;
  else
    select p.id, coalesce(p.admin_hidden, false) as hidden into v_profile from public.profiles p where p.id = p_profile;
    if not found then
      raise exception 'enquiry_unavailable' using errcode = 'P0001';
    end if;
    if v_profile.hidden then
      raise exception 'enquiry_unavailable' using errcode = 'P0001';
    end if;
    if p_profile = v_uid then
      raise exception 'enquiry_self' using errcode = 'P0001';
    end if;
    if p_profile::text like '%-0000-4000-8000-%' or exists (
      select 1 from public.seed_manifest s where s.entity_kind = 'profile' and s.entity_id = p_profile
    ) then
      raise exception 'enquiry_demo' using errcode = 'P0001';
    end if;
    v_recipient := p_profile;
    v_service := null;
    v_product := null;
    if v_profile_service is not null and not exists (
      select 1 from public.profile_services s where s.id = v_profile_service and s.profile_id = p_profile
    ) then
      v_profile_service := null;
    end if;
  end if;

  -- The recipient is the other person in a two-person conversation.
  select count(*) into v_members from public.conversation_members m where m.conversation_id = p_conversation;
  if v_members <> 2 or not exists (
    select 1 from public.conversation_members m where m.conversation_id = p_conversation and m.profile_id = v_recipient
  ) then
    raise exception 'enquiry_wrong_conversation' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.profile_blocks b
     where (b.blocker_id = v_uid and b.blocked_id = v_recipient)
        or (b.blocker_id = v_recipient and b.blocked_id = v_uid)
  ) then
    raise exception 'enquiry_blocked' using errcode = 'P0001';
  end if;

  insert into public.enquiries (
    conversation_id, sender_id, recipient_id, organisation_id, profile_id,
    service_id, product_id, profile_service_id,
    ask, need, city, timing, budget_band, reply_via, callback_phone, note
  )
  values (
    p_conversation, v_uid, v_recipient, p_organisation, p_profile,
    v_service, v_product, v_profile_service,
    p_ask,
    btrim(coalesce(p_need, '')),
    nullif(btrim(coalesce(p_city, '')), ''),
    coalesce(p_timing, 'flexible'),
    p_budget,
    coalesce(p_reply_via, 'identiti'),
    case when coalesce(p_reply_via, 'identiti') = 'identiti' then null else p_phone end,
    nullif(btrim(coalesce(p_note, '')), '')
  )
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.create_enquiry(uuid, uuid, uuid, uuid, uuid, uuid, text, text, text, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.create_enquiry(uuid, uuid, uuid, uuid, uuid, uuid, text, text, text, text, text, text, text, text)
  to authenticated, service_role;

-- ===========================================================================
-- 4. The recipient's first message marks a request replied
-- ===========================================================================
create or replace function public.enquiry_note_reply()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  begin
    update public.enquiries e
       set status = 'replied',
           first_reply_at = new.created_at
     where e.conversation_id = new.conversation_id
       and e.recipient_id = new.sender_id
       and e.status = 'new'
       and e.first_reply_at is null
       and e.created_at <= new.created_at;
  exception when others then
    -- A reply is never lost because of the request list.
    raise warning 'enquiry_note_reply skipped for conversation %: %', new.conversation_id, sqlerrm;
  end;
  return null;
end;
$$;

revoke all on function public.enquiry_note_reply() from public, anon, authenticated;

drop trigger if exists enquiry_note_reply on public.messages;
create trigger enquiry_note_reply after insert on public.messages
  for each row execute function public.enquiry_note_reply();

-- ===========================================================================
-- 5. A block closes open requests between the two people
-- ===========================================================================
create or replace function public.enquiry_close_on_block()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.enquiries e
     set status = 'closed',
         closed_at = now(),
         closed_by = new.blocker_id
   where e.status <> 'closed'
     and (
       (e.sender_id = new.blocker_id and e.recipient_id = new.blocked_id)
       or (e.sender_id = new.blocked_id and e.recipient_id = new.blocker_id)
     );
  return null;
end;
$$;

revoke all on function public.enquiry_close_on_block() from public, anon, authenticated;

drop trigger if exists enquiry_close_on_block on public.profile_blocks;
create trigger enquiry_close_on_block after insert on public.profile_blocks
  for each row execute function public.enquiry_close_on_block();

-- ===========================================================================
-- 6. Public reply time
-- ===========================================================================
-- p_kind is 'organisation' or 'profile'. Returns the median seconds to a first
-- reply, or null. Callable without signing in on purpose: it backs the
-- "usually replies within" line on public pages and gives away no counts.
create or replace function public.enquiry_reply_median(p_kind text, p_id uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  with target as (
    select 1
     where (p_kind = 'organisation' and exists (
              select 1 from public.organisations o where o.id = p_id and not coalesce(o.admin_hidden, false)))
        or (p_kind = 'profile' and exists (
              select 1 from public.profiles p where p.id = p_id and not coalesce(p.admin_hidden, false)))
  ),
  firsts as (
    -- One sample per buyer: their first request in the window.
    select distinct on (e.sender_id) e.sender_id, e.created_at, e.first_reply_at, e.closed_by
      from public.enquiries e
     where exists (select 1 from target)
       and ((p_kind = 'organisation' and e.organisation_id = p_id) or (p_kind = 'profile' and e.profile_id = p_id))
       and e.created_at > now() - interval '90 days'
     order by e.sender_id, e.created_at, e.id
  ),
  eligible as (
    select case
             when f.first_reply_at is not null
               then greatest(0, extract(epoch from (f.first_reply_at - f.created_at)))::float8
             else 'infinity'::float8
           end as seconds
      from firsts f
     where not (f.first_reply_at is null and f.closed_by is not distinct from f.sender_id)
       and not (f.first_reply_at is null and f.created_at > now() - interval '7 days')
  ),
  summary as (
    select count(*) as n, percentile_disc(0.5) within group (order by seconds) as median from eligible
  )
  select case when s.n >= 5 and s.median < 'infinity'::float8 then round(s.median)::integer end
    from summary s;
$$;

revoke all on function public.enquiry_reply_median(text, uuid) from public, anon, authenticated;
grant execute on function public.enquiry_reply_median(text, uuid) to anon, authenticated, service_role;
