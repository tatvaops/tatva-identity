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
