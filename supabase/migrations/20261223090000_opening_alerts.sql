-- Job and gig alerts.
--
-- A member keeps up to 5 alerts ("Carpenter in Pune"). When a job or gig is
-- published, opening_alerts_fan_out finds the alerts it matches and sends each
-- owner one in-app notification, within these limits:
--   * one delivery per member per opening;
--   * 5 alert notifications per member in 24 hours, then one summary that
--     points to /jobs/alerts, where every later match waits;
--   * 3 alerting openings per organisation in 24 hours, or 20 once the
--     organisation's KYC or GST is checked;
--   * nothing from an unchecked organisation less than a day old;
--   * at most 1000 recipients per opening;
--   * nobody who posted it, created the organisation or is an active member of
--     it, nobody with a block either way with the poster, and nobody who
--     muted them;
--   * nothing for demo openings, closed or hidden openings, full gigs, hidden
--     organisations, or while the operator switch posting-opening-alerts is off.
-- Publishing never fails because of alerts: the fan-out catches its own errors
-- and gives up with a warning.
--
--   1. opening_alerts: a member's saved searches. Owner only, through RLS.
--   2. opening_alert_deliveries: which opening reached which member, so the
--      member sees every match on /jobs/alerts, past the daily cap too.
--   3. opening_alert_text, opening_alert_place, opening_alert_words_match: the
--      word rules, kept in step with src/lib/domain/opening-alerts.ts by a test.
--   4. opening_alerts_guard: pins ownership and refuses a sixth alert.
--   5. opening_alerts_fan_out and opening_alerts_takedown.
--
-- notify_profile is unchanged: a member still cannot send 'opening_alert'.
-- Idempotent, and safe whether or not the project grants new objects to anon /
-- authenticated by default. Regression tests: tests/db/opening-alerts.test.ts.

-- ===========================================================================
-- 1. Saved alerts
-- ===========================================================================
create table if not exists public.opening_alerts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null default 'any',
  -- What the member typed under "What work?", and its trade stems
  -- ("Shuttering carpenter" -> {carpent, shutter}), sorted, without repeats.
  keyword text,
  keyword_stems text[] not null default '{}',
  -- What the member typed under "Where?", and its words as matched
  -- ("Vashi, Navi Mumbai" -> 'vashi navimumbai').
  place text,
  place_norm text,
  employment_type text,
  paused boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint opening_alerts_kind_check check (kind in ('job', 'gig', 'any')),
  constraint opening_alerts_keyword_length check (keyword is null or char_length(keyword) between 2 and 60),
  constraint opening_alerts_stems_shape check (
    cardinality(keyword_stems) <= 4
    and array_position(keyword_stems, null) is null
    and array_position(keyword_stems, '') is null
    and array_to_string(keyword_stems, ' ') ~ '^([a-z0-9]{2,24}( [a-z0-9]{2,24})*)?$'
  ),
  constraint opening_alerts_place_length check (place is null or char_length(place) between 2 and 60),
  constraint opening_alerts_place_norm_shape check (place_norm is null or place_norm ~ '^[a-z0-9]+( [a-z0-9]+){0,5}$'),
  constraint opening_alerts_employment_type_check check (
    employment_type is null or employment_type in ('permanent', 'contract', 'part_time', 'temporary', 'internship')
  ),
  constraint opening_alerts_keyword_has_stems check ((keyword is null) = (cardinality(keyword_stems) = 0)),
  constraint opening_alerts_place_has_norm check ((place is null) = (place_norm is null)),
  constraint opening_alerts_names_something check (keyword is not null or place is not null),
  constraint opening_alerts_type_only_for_jobs check (employment_type is null or kind = 'job')
);

comment on table public.opening_alerts is
  'Job and gig alerts a member saved. opening_alerts_fan_out notifies the owner when a new opening matches.';

-- The same search once per member (the guard keeps the stems sorted, so word order does not matter).
create unique index if not exists opening_alerts_one_per_search
  on public.opening_alerts (profile_id, kind, keyword_stems, coalesce(place_norm, ''), coalesce(employment_type, ''));
create index if not exists opening_alerts_live_idx on public.opening_alerts (kind) where not paused;

alter table public.opening_alerts enable row level security;

drop policy if exists "opening_alerts_own" on public.opening_alerts;
create policy "opening_alerts_own" on public.opening_alerts for all to authenticated
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

revoke all on public.opening_alerts from public, anon, authenticated;
grant select, insert, delete on public.opening_alerts to authenticated;
grant update (kind, keyword, keyword_stems, place, place_norm, employment_type, paused)
  on public.opening_alerts to authenticated;
grant all on public.opening_alerts to service_role;

-- ===========================================================================
-- 2. Deliveries
-- ===========================================================================
create table if not exists public.opening_alert_deliveries (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  listing_kind text not null,
  listing_id uuid not null,
  alert_id uuid references public.opening_alerts (id) on delete set null,
  organisation_id uuid not null references public.organisations (id) on delete cascade,
  -- False when the member had already had 5 alert notifications that day.
  notified boolean not null default false,
  created_at timestamptz not null default now(),
  constraint opening_alert_deliveries_pkey primary key (profile_id, listing_kind, listing_id),
  constraint opening_alert_deliveries_kind_check check (listing_kind in ('job', 'gig'))
);

comment on table public.opening_alert_deliveries is
  'Which new opening matched which member''s alert. Written only by opening_alerts_fan_out.';

create index if not exists opening_alert_deliveries_recent_idx
  on public.opening_alert_deliveries (profile_id, created_at desc);
create index if not exists opening_alert_deliveries_org_idx
  on public.opening_alert_deliveries (organisation_id, created_at desc);
create index if not exists opening_alert_deliveries_listing_idx
  on public.opening_alert_deliveries (listing_kind, listing_id);

alter table public.opening_alert_deliveries enable row level security;

drop policy if exists "opening_alert_deliveries_own_read" on public.opening_alert_deliveries;
create policy "opening_alert_deliveries_own_read" on public.opening_alert_deliveries for select to authenticated
  using (profile_id = auth.uid());

revoke all on public.opening_alert_deliveries from public, anon, authenticated;
grant select on public.opening_alert_deliveries to authenticated;
grant all on public.opening_alert_deliveries to service_role;

-- ===========================================================================
-- 3. Word rules (src/lib/domain/opening-alerts.ts does the same)
-- ===========================================================================
-- An opening's title, skills or trade as alerts search it: ASCII words in
-- lower case with '&' read as 'and', padded with spaces, plus the trade word a
-- stem cannot reach ('tiling' adds 'tile').
create or replace function public.opening_alert_text(value text)
returns text
language sql
immutable
parallel safe
set search_path = public
as $$
  select ' ' || concat_ws(
      ' ',
      nullif(n.words, ''),
      (
        select string_agg(a.canon, ' ' order by a.ord)
          from (
            values
              (1, 'tiling', 'tile'),
              (2, 'tiler', 'tile'),
              (3, 'piping', 'pipe'),
              (4, 'wiring', 'wire'),
              (5, 'wireman', 'wire'),
              (6, 'wiremen', 'wire'),
              (7, 'glazing', 'glaze'),
              (8, 'glazier', 'glaze'),
              (9, 'framing', 'frame'),
              (10, 'fencing', 'fence'),
              (11, 'paving', 'pave'),
              (12, 'paver', 'pave'),
              (13, 'fixer', 'fix'),
              (14, 'fixing', 'fix')
          ) as a (ord, word, canon)
         where ' ' || n.words || ' ' like '% ' || a.word || ' %'
            or ' ' || n.words || ' ' like '% ' || a.word || 's %'
      )
    ) || ' '
  from (
    select btrim(regexp_replace(
             replace(lower(regexp_replace(coalesce(value, ''), '[^A-Za-z0-9&]+', ' ', 'g')), '&', ' and '),
             ' +', ' ', 'g')) as words
  ) as n;
$$;

-- An opening's place as alerts search it: the same words, renamed cities read
-- as their current name, and 'navi mumbai' joined into 'navimumbai' so it
-- never matches 'mumbai'.
create or replace function public.opening_alert_place(value text)
returns text
language sql
immutable
parallel safe
set search_path = public
as $$
  select regexp_replace(
    ' ' || coalesce((
      select string_agg(coalesce(c.current_name, w.word), ' ' order by w.ord)
        from regexp_split_to_table(
               btrim(regexp_replace(
                 replace(lower(regexp_replace(coalesce(value, ''), '[^A-Za-z0-9&]+', ' ', 'g')), '&', ' and '),
                 ' +', ' ', 'g')),
               ' '
             ) with ordinality as w (word, ord)
        left join (
          values
            ('bangalore', 'bengaluru'),
            ('bombay', 'mumbai'),
            ('madras', 'chennai'),
            ('calcutta', 'kolkata'),
            ('gurgaon', 'gurugram'),
            ('poona', 'pune'),
            ('baroda', 'vadodara'),
            ('mysore', 'mysuru'),
            ('mangalore', 'mangaluru'),
            ('trivandrum', 'thiruvananthapuram'),
            ('cochin', 'kochi'),
            ('pondicherry', 'puducherry'),
            ('vizag', 'visakhapatnam'),
            ('belgaum', 'belagavi'),
            ('hubli', 'hubballi'),
            ('calicut', 'kozhikode'),
            ('benares', 'varanasi'),
            ('banaras', 'varanasi'),
            ('allahabad', 'prayagraj'),
            ('gauhati', 'guwahati'),
            ('simla', 'shimla')
        ) as c (old_name, current_name) on c.old_name = w.word
       where w.word <> ''
    ), '') || ' ',
    ' (navi|greater) ([a-z0-9]+)', ' \1\2', 'g'
  );
$$;

-- Every stem is in the opening's text (a stem under 4 letters as a whole word,
-- a longer one at the start of a word), and the place, if any, appears as
-- whole words in the opening's place.
create or replace function public.opening_alert_words_match(
  stems text[],
  place_norm text,
  keyword_text text,
  place_text text
)
returns boolean
language sql
immutable
parallel safe
set search_path = public
as $$
  select coalesce((
      select bool_and(
               case when char_length(s) < 4 then keyword_text like '% ' || s || ' %'
                    else keyword_text like '% ' || s || '%' end
             )
        from unnest(coalesce(stems, '{}'::text[])) as s
    ), true)
    and (place_norm is null or place_text like '% ' || place_norm || ' %');
$$;

revoke all on function public.opening_alert_text(text) from public, anon, authenticated;
revoke all on function public.opening_alert_place(text) from public, anon, authenticated;
revoke all on function public.opening_alert_words_match(text[], text, text, text) from public, anon, authenticated;

-- ===========================================================================
-- 4. Guard: what a member may write
-- ===========================================================================
create or replace function public.opening_alerts_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_count integer;
begin
  -- Word order never makes a second alert for the same search.
  new.keyword_stems := coalesce(
    array(select distinct u.s collate "C" from unnest(new.keyword_stems) as u (s) order by 1),
    '{}'::text[]
  );
  new.updated_at := now();

  if tg_op = 'UPDATE' then
    new.id := old.id;
    new.profile_id := old.profile_id;
    new.created_at := old.created_at;
    return new;
  end if;

  if public.security_is_privileged() then
    return new;
  end if;
  if v_uid is null or new.profile_id is distinct from v_uid then
    raise exception 'opening_alerts_not_owner' using errcode = '42501';
  end if;
  new.id := gen_random_uuid();
  new.created_at := now();

  -- One member's alerts are counted one at a time, so two tabs cannot both take the last place.
  perform pg_advisory_xact_lock(hashtextextended('opening_alerts:' || v_uid::text, 0));
  select count(*) into v_count from public.opening_alerts a where a.profile_id = v_uid;
  if v_count >= 5 then
    raise exception 'opening_alerts_limit' using errcode = 'P0001', hint = 'opening_alerts_limit';
  end if;
  return new;
end;
$$;

revoke all on function public.opening_alerts_guard() from public, anon, authenticated;

drop trigger if exists opening_alerts_guard on public.opening_alerts;
create trigger opening_alerts_guard before insert or update on public.opening_alerts
  for each row execute function public.opening_alerts_guard();

-- ===========================================================================
-- 5. Fan-out when an opening is published, and takedown
-- ===========================================================================
create or replace function public.opening_alerts_fan_out()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_kind text := case when tg_table_name = 'job_posts' then 'job' else 'gig' end;
  v_row jsonb := to_jsonb(new);
  v_id uuid := new.id;
  v_org_id uuid;
  v_title text;
  v_recruiter uuid;
  v_poster uuid;
  v_flag boolean;
  v_org record;
  v_recent integer;
  v_cap integer;
  v_keyword_text text;
  v_place_text text;
  v_place_label text;
  v_lead text;
  v_href text;
  v_notice_title text;
  v_alert_label text;
  v_recipient record;
  v_notified boolean;
begin
  begin
    v_org_id := (v_row ->> 'organisation_id')::uuid;
    v_title := btrim(coalesce(v_row ->> 'title', ''));
    v_recruiter := case when v_kind = 'job' then (v_row ->> 'recruiter_profile_id')::uuid end;

    -- The operator switch. Off: nobody is notified, and saved alerts are kept.
    if to_regclass('public.platform_feature_flags') is not null then
      select f.enabled into v_flag from public.platform_feature_flags f where f.key = 'posting-opening-alerts';
      if v_flag is false then
        return null;
      end if;
    end if;

    if v_org_id is null or v_title = '' then
      return null;
    end if;
    if coalesce((v_row ->> 'admin_hidden')::boolean, false) or v_row ->> 'closed_at' is not null then
      return null;
    end if;
    if v_kind = 'gig' and v_row ->> 'seats' is not null and (v_row ->> 'seats')::numeric <= 0 then
      return null;
    end if;
    -- Demo openings and demo organisations never reach anyone.
    if v_id::text like '%-0000-4000-8000-%' or v_org_id::text like '%-0000-4000-8000-%' then
      return null;
    end if;
    if exists (
      select 1 from public.seed_manifest m
       where (m.entity_kind = v_kind and m.entity_id = v_id)
          or (m.entity_kind = 'organisation' and m.entity_id = v_org_id)
    ) then
      return null;
    end if;

    select o.name,
           o.created_by,
           o.created_at,
           coalesce(o.admin_hidden, false) as hidden,
           coalesce(o.kyc_verified, false) or coalesce(o.gst_verified, false) as checked
      into v_org
      from public.organisations o
     where o.id = v_org_id;
    if not found or v_org.hidden then
      return null;
    end if;
    -- An organisation nobody has checked reaches no one on its first day.
    if not v_org.checked and v_org.created_at > now() - interval '1 day' then
      return null;
    end if;

    -- One organisation's openings are counted one at a time.
    perform pg_advisory_xact_lock(hashtextextended('opening_alerts_org:' || v_org_id::text, 0));
    select count(*) into v_recent
      from (
        select distinct d.listing_kind, d.listing_id
          from public.opening_alert_deliveries d
         where d.organisation_id = v_org_id and d.created_at > now() - interval '1 day'
      ) as recent;
    v_cap := case when v_org.checked then 20 else 3 end;
    if v_recent >= v_cap then
      return null;
    end if;

    if v_kind = 'job' then
      v_keyword_text := public.opening_alert_text(concat_ws(
        ' ',
        v_title,
        (select string_agg(x, ' ') from jsonb_array_elements_text(coalesce(v_row -> 'skills', '[]'::jsonb)) as x)
      ));
      v_place_text := public.opening_alert_place(concat_ws(' ', v_row ->> 'locality', v_row ->> 'city'));
      v_place_label := coalesce(nullif(btrim(v_row ->> 'city'), ''), nullif(btrim(v_row ->> 'locality'), ''));
      v_href := '/jobs/' || v_id::text;
      v_notice_title := 'New job: ' || v_title;
    else
      v_keyword_text := public.opening_alert_text(concat_ws(' ', v_row ->> 'trade', v_title));
      v_place_text := public.opening_alert_place(v_row ->> 'site_name');
      v_place_label := nullif(btrim(v_row ->> 'site_name'), '');
      v_href := '/gigs/' || v_id::text;
      v_notice_title := 'New gig: ' || v_title;
    end if;
    v_lead := concat_ws(' · ', nullif(btrim(coalesce(v_org.name, '')), ''), v_place_label);
    v_poster := coalesce(auth.uid(), v_recruiter);

    for v_recipient in
      select distinct on (a.profile_id) a.profile_id, a.id as alert_id, a.kind, a.keyword, a.place
        from public.opening_alerts a
        join public.profiles p on p.id = a.profile_id
       where not a.paused
         and a.kind in (v_kind, 'any')
         and (a.employment_type is null or (v_kind = 'job' and a.employment_type = v_row ->> 'employment_type'))
         and public.opening_alert_words_match(a.keyword_stems, a.place_norm, v_keyword_text, v_place_text)
         and not coalesce(p.admin_hidden, false)
         and a.profile_id is distinct from auth.uid()
         and a.profile_id is distinct from v_recruiter
         and a.profile_id is distinct from v_org.created_by
         and not exists (
           select 1 from public.organisation_members m
            where m.organisation_id = v_org_id and m.profile_id = a.profile_id and m.invite_status = 'active'
         )
         and (v_poster is null or not exists (
           select 1 from public.profile_blocks b
            where (b.blocker_id = a.profile_id and b.blocked_id = v_poster)
               or (b.blocker_id = v_poster and b.blocked_id = a.profile_id)
         ))
         and (v_poster is null or not exists (
           select 1 from public.profile_mutes mu where mu.muter_id = a.profile_id and mu.muted_id = v_poster
         ))
       -- The most specific of a member's matching alerts names the notification.
       order by a.profile_id, (a.place_norm is null), cardinality(a.keyword_stems) desc, a.created_at, a.id
       limit 1000
    loop
      select count(*) < 5 into v_notified
        from public.opening_alert_deliveries d
       where d.profile_id = v_recipient.profile_id and d.notified and d.created_at > now() - interval '1 day';

      insert into public.opening_alert_deliveries (profile_id, listing_kind, listing_id, alert_id, organisation_id, notified)
      values (v_recipient.profile_id, v_kind, v_id, v_recipient.alert_id, v_org_id, v_notified)
      on conflict do nothing;
      if not found then
        continue;
      end if;

      if v_notified then
        v_alert_label := case
          when v_recipient.keyword is not null and v_recipient.place is not null
            then v_recipient.keyword || ' in ' || v_recipient.place
          when v_recipient.keyword is not null then v_recipient.keyword
          else (case v_recipient.kind when 'job' then 'Jobs' when 'gig' then 'Gigs' else 'Openings' end)
               || ' in ' || v_recipient.place
        end;
        insert into public.notifications (profile_id, kind, title, body, href)
        values (
          v_recipient.profile_id,
          'opening_alert',
          left(v_notice_title, 140),
          left(
            case when v_lead = '' then '' else v_lead || '. ' end
              || 'Matches your alert “' || v_alert_label || '”.',
            600
          ),
          v_href
        );
      elsif not exists (
        select 1 from public.notifications n
         where n.profile_id = v_recipient.profile_id
           and n.kind = 'opening_alert'
           and n.href = '/jobs/alerts'
           and n.created_at > now() - interval '1 day'
      ) then
        insert into public.notifications (profile_id, kind, title, body, href)
        values (
          v_recipient.profile_id,
          'opening_alert',
          'More new openings match your alerts',
          'You had 5 alert notifications today. The rest are waiting on your Job alerts page.',
          '/jobs/alerts'
        );
      end if;
    end loop;
  exception when others then
    -- Alerts are a courtesy: a failure here must never stop an opening from being published.
    raise warning 'opening_alerts_fan_out skipped % %: %', v_kind, v_id, sqlerrm;
  end;
  return null;
end;
$$;

-- An opening the operators take down leaves no unread alert behind.
create or replace function public.opening_alerts_takedown()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_kind text := case when tg_table_name = 'job_posts' then 'job' else 'gig' end;
begin
  if coalesce(new.admin_hidden, false) and not coalesce(old.admin_hidden, false) then
    delete from public.notifications n
     using public.opening_alert_deliveries d
     where d.listing_kind = v_kind
       and d.listing_id = new.id
       and n.profile_id = d.profile_id
       and n.kind = 'opening_alert'
       and n.href = case v_kind when 'job' then '/jobs/' else '/gigs/' end || new.id::text
       and n.read_at is null;
  end if;
  return null;
end;
$$;

revoke all on function public.opening_alerts_fan_out() from public, anon, authenticated;
revoke all on function public.opening_alerts_takedown() from public, anon, authenticated;

drop trigger if exists opening_alerts_fan_out on public.job_posts;
create trigger opening_alerts_fan_out after insert on public.job_posts
  for each row execute function public.opening_alerts_fan_out();
drop trigger if exists opening_alerts_fan_out on public.gig_posts;
create trigger opening_alerts_fan_out after insert on public.gig_posts
  for each row execute function public.opening_alerts_fan_out();

drop trigger if exists opening_alerts_takedown on public.job_posts;
create trigger opening_alerts_takedown after update of admin_hidden on public.job_posts
  for each row execute function public.opening_alerts_takedown();
drop trigger if exists opening_alerts_takedown on public.gig_posts;
create trigger opening_alerts_takedown after update of admin_hidden on public.gig_posts
  for each row execute function public.opening_alerts_takedown();
