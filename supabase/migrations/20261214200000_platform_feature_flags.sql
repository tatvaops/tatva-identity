-- Operator feature switches for /admin/features.
-- A feature with no row uses its registry default (src/lib/features/registry). Only the
-- service role (the operator console) writes; everyone may read whether a switch is on,
-- because the switches decide what public pages render. Who changed a switch and when
-- stays with the service role and the audit log.

create table if not exists public.platform_feature_flags (
  key text primary key check (key ~ '^[a-z][a-z0-9-]{2,63}$'),
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

alter table public.platform_feature_flags enable row level security;

revoke all on public.platform_feature_flags from public, anon, authenticated;
-- Column grants: the public API exposes the switch state only, not operator ids or timestamps.
grant select (key, enabled) on public.platform_feature_flags to anon, authenticated;
grant select, insert, update, delete on public.platform_feature_flags to service_role;

drop policy if exists "platform_feature_flags_read" on public.platform_feature_flags;
create policy "platform_feature_flags_read"
  on public.platform_feature_flags for select
  using (true);

-- One transaction for the switch and its audit row, so a change is never live
-- without its audit entry (or audited without being made). The audit detail keeps
-- the stored values from before the change; a key with no previous row was on its
-- registry default, which the console passes in p_context.
create or replace function public.console_set_feature_flags(
  p_keys text[],
  p_enabled boolean,
  p_actor uuid,
  p_context jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_keys text[];
  v_previous jsonb;
begin
  select coalesce(array_agg(distinct k order by k), '{}') into v_keys
    from unnest(coalesce(p_keys, '{}')) as k
   where k is not null;
  if cardinality(v_keys) = 0 then
    raise exception 'no feature keys given';
  end if;
  if p_enabled is null then
    raise exception 'enabled must be true or false';
  end if;

  select coalesce(jsonb_object_agg(f.key, f.enabled), '{}'::jsonb) into v_previous
    from public.platform_feature_flags f
   where f.key = any (v_keys);

  insert into public.platform_feature_flags (key, enabled, updated_at, updated_by)
  select k, p_enabled, now(), p_actor from unnest(v_keys) as k
  on conflict (key) do update
    set enabled = excluded.enabled,
        updated_at = excluded.updated_at,
        updated_by = excluded.updated_by;

  insert into public.audit_logs (actor_id, action, entity_kind, entity_id, detail)
  values (
    p_actor,
    case when p_enabled then 'enable_feature' else 'disable_feature' end,
    'feature_flag',
    null,
    coalesce(p_context, '{}'::jsonb)
      || jsonb_build_object('keys', to_jsonb(v_keys), 'enabled', p_enabled, 'previous_stored', v_previous)
  );

  return jsonb_build_object('ok', true, 'keys', to_jsonb(v_keys), 'enabled', p_enabled);
end;
$$;

revoke all on function public.console_set_feature_flags(text[], boolean, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.console_set_feature_flags(text[], boolean, uuid, jsonb)
  to service_role;
