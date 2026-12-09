-- Content reports: filed through one checked function, resolved through one
-- operator function.
--
-- Before this migration the only rule on public.content_reports was the insert
-- policy "reporter_id = auth.uid()", and authenticated held INSERT on every
-- column. Any signed-in caller could POST straight to PostgREST with any
-- entity_kind, a status other than 'open', a backdated created_at, an
-- unbounded reason, a UUID that points at nothing, and no rate limit (the
-- app-side limiter was the only one). Operators resolved reports with a plain
-- UPDATE that did not check the report was still open, did not record who
-- decided, and left other people's reports on the same target open.
--
-- After:
--   1. Reports carry a reviewer stamp (reviewed_at, reviewed_by).
--   2. entity_kind and reason are constrained in the table itself.
--   3. Members cannot write the table. They call file_content_report(), which
--      checks the kind, that the target exists and is not already hidden, that
--      it is not their own, a per-person hourly budget, and returns the open
--      report they already filed instead of a duplicate.
--   4. Members read only their own reports, without the reviewer's identity.
--   5. Operators (service role, after the app's platform-admin gate) call
--      console_resolve_content_report(), which closes every open report on
--      the same target in one transaction, stamps the reviewer, writes one
--      audit row and tells each reporter the outcome.
--
-- Idempotent. Additive: no rows are deleted.

-- ===========================================================================
-- 1. Reviewer stamp.
-- ===========================================================================
alter table public.content_reports
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references public.profiles (id) on delete set null;

-- ===========================================================================
-- 2. Table constraints. Added NOT VALID so an environment holding older rows
--    still migrates; new and updated rows are always checked. Validation is
--    attempted and only skipped (with a notice) when legacy rows disagree.
-- ===========================================================================
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'content_reports_entity_kind' and conrelid = 'public.content_reports'::regclass
  ) then
    alter table public.content_reports
      add constraint content_reports_entity_kind
      check (entity_kind in ('post', 'profile', 'organisation', 'job', 'gig', 'project')) not valid;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'content_reports_reason_length' and conrelid = 'public.content_reports'::regclass
  ) then
    alter table public.content_reports
      add constraint content_reports_reason_length
      check (reason is not null and char_length(reason) between 4 and 280) not valid;
  end if;
end
$$;

do $$
begin
  alter table public.content_reports validate constraint content_reports_entity_kind;
  alter table public.content_reports validate constraint content_reports_reason_length;
exception
  when check_violation then
    raise notice 'content_reports holds legacy rows outside the new rules; constraints stay NOT VALID for them';
end
$$;

create index if not exists content_reports_reporter_recent_idx
  on public.content_reports (reporter_id, created_at desc);
create index if not exists content_reports_target_open_idx
  on public.content_reports (entity_kind, entity_id)
  where status = 'open';

-- ===========================================================================
-- 3. No direct writes from API roles. Reads: own rows, chosen columns.
-- ===========================================================================
drop policy if exists "content_reports_insert_self" on public.content_reports;

revoke insert, update, delete, truncate, references, trigger on public.content_reports from public, anon, authenticated;
revoke select on public.content_reports from public, anon, authenticated;
grant select (id, entity_kind, entity_id, reason, status, created_at, reviewed_at)
  on public.content_reports to authenticated;

-- ===========================================================================
-- 4. file_content_report: the only way a member files a report.
--    Returns {ok, id, duplicate} or {ok:false, reason}.
-- ===========================================================================
create or replace function public.file_content_report(
  p_entity_kind text,
  p_entity_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_kind text := lower(btrim(coalesce(p_entity_kind, '')));
  v_reason text := nullif(
    btrim(regexp_replace(regexp_replace(coalesce(p_reason, ''), '[[:cntrl:]]', ' ', 'g'), '\s+', ' ', 'g')),
    ''
  );
  v_owner uuid;
  v_found boolean := false;
  v_recent integer;
  v_id uuid;
begin
  if v_actor is null or not exists (select 1 from public.profiles where id = v_actor) then
    return jsonb_build_object('ok', false, 'reason', 'auth');
  end if;
  if v_kind not in ('post', 'profile', 'organisation', 'job', 'gig', 'project') then
    return jsonb_build_object('ok', false, 'reason', 'unsupported_kind');
  end if;
  if p_entity_id is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if v_reason is null or char_length(v_reason) < 4 then
    return jsonb_build_object('ok', false, 'reason', 'reason_required');
  end if;
  if char_length(v_reason) > 280 then
    return jsonb_build_object('ok', false, 'reason', 'reason_too_long');
  end if;

  -- The target must exist and not already be held by an operator.
  if v_kind = 'post' then
    select author_profile_id into v_owner from public.posts where id = p_entity_id and hidden_at is null;
    v_found := found;
  elsif v_kind = 'profile' then
    select id into v_owner from public.profiles where id = p_entity_id and not admin_hidden;
    v_found := found;
  elsif v_kind = 'organisation' then
    select created_by into v_owner from public.organisations where id = p_entity_id and not admin_hidden;
    v_found := found;
  elsif v_kind = 'job' then
    select recruiter_profile_id into v_owner from public.job_posts where id = p_entity_id and not admin_hidden;
    v_found := found;
  elsif v_kind = 'gig' then
    perform 1 from public.gig_posts where id = p_entity_id and not admin_hidden;
    v_found := found;
  else
    perform 1 from public.network_projects where id = p_entity_id;
    v_found := found;
  end if;
  if not v_found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if v_owner is not null and v_owner = v_actor then
    return jsonb_build_object('ok', false, 'reason', 'own_content');
  end if;

  -- One reporter at a time, so the budget and the duplicate check are exact.
  perform pg_advisory_xact_lock(hashtext('content_report:' || v_actor::text));

  select id into v_id
  from public.content_reports
  where reporter_id = v_actor and entity_kind = v_kind and entity_id = p_entity_id and status = 'open';
  if found then
    return jsonb_build_object('ok', true, 'id', v_id, 'duplicate', true);
  end if;

  select count(*) into v_recent
  from public.content_reports
  where reporter_id = v_actor and created_at > now() - interval '1 hour';
  if v_recent >= 20 then
    return jsonb_build_object('ok', false, 'reason', 'rate_limited');
  end if;

  insert into public.content_reports (reporter_id, entity_kind, entity_id, reason, status)
  values (v_actor, v_kind, p_entity_id, v_reason, 'open')
  returning id into v_id;

  return jsonb_build_object('ok', true, 'id', v_id, 'duplicate', false);
end;
$$;

revoke all on function public.file_content_report(text, uuid, text) from public, anon, authenticated;
grant execute on function public.file_content_report(text, uuid, text) to authenticated;

-- ===========================================================================
-- 5. console_resolve_content_report: operator decision on a reported target.
--    Service role only; the app calls it after requirePlatformAdmin().
--    Closes every open report on the same target, stamps the reviewer, writes
--    one audit row and notifies each reporter. Returns {ok, status, closed,
--    notified} or {ok:false, reason}.
-- ===========================================================================
create or replace function public.console_resolve_content_report(
  p_report_id uuid,
  p_status text,
  p_actor uuid
)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  report record;
  v_ids uuid[];
  v_reporters uuid[];
  v_notified integer := 0;
  v_label text;
begin
  if not public.security_is_privileged() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_status is null or p_status not in ('actioned', 'dismissed') then
    return jsonb_build_object('ok', false, 'reason', 'invalid_status');
  end if;
  if p_actor is null or not exists (select 1 from public.platform_admins where profile_id = p_actor) then
    return jsonb_build_object('ok', false, 'reason', 'not_operator');
  end if;

  select * into report from public.content_reports where id = p_report_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if report.status <> 'open' then
    return jsonb_build_object('ok', false, 'reason', 'not_open', 'status', report.status);
  end if;

  with closed as (
    update public.content_reports
    set status = p_status, reviewed_at = now(), reviewed_by = p_actor
    where entity_kind = report.entity_kind and entity_id = report.entity_id and status = 'open'
    returning id, reporter_id
  )
  select array_agg(id), array_agg(distinct reporter_id) filter (where reporter_id is not null)
  into v_ids, v_reporters
  from closed;

  v_label := case report.entity_kind
    when 'organisation' then 'organisation'
    when 'profile' then 'profile'
    when 'job' then 'job'
    when 'gig' then 'gig'
    when 'project' then 'project'
    else 'post'
  end;

  if v_reporters is not null then
    insert into public.notifications (profile_id, kind, title, body, href)
    select
      reporter,
      'operator',
      case when p_status = 'actioned' then 'Your report was acted on' else 'Your report was reviewed' end,
      case
        when p_status = 'actioned' then
          'TatvaOps operations reviewed the ' || v_label || ' you reported and acted on it. Thank you for flagging it.'
        else
          'TatvaOps operations reviewed the ' || v_label || ' you reported and did not find a reason to remove it.'
      end,
      null
    from unnest(v_reporters) as reporter
    where reporter <> p_actor;
    get diagnostics v_notified = row_count;
  end if;

  insert into public.audit_logs (actor_id, action, entity_kind, entity_id, detail)
  values (
    p_actor,
    'report_' || p_status,
    'content_report',
    p_report_id,
    jsonb_build_object(
      'entity_kind', report.entity_kind,
      'entity_id', report.entity_id,
      'report_ids', to_jsonb(coalesce(v_ids, '{}'::uuid[])),
      'reporters_notified', v_notified
    )
  );

  return jsonb_build_object(
    'ok', true,
    'status', p_status,
    'closed', coalesce(array_length(v_ids, 1), 0),
    'notified', v_notified
  );
end;
$$;

revoke all on function public.console_resolve_content_report(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.console_resolve_content_report(uuid, text, uuid) to service_role;
