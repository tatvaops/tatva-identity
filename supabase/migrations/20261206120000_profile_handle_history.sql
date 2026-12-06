-- Profile handle history.
--
-- Changing a handle used to break every shared profile and passport link and
-- every printed QR code, and the old handle became free for anyone to claim
-- (including a handle listed for operator bootstrap). Now:
--   * every handle a profile gives up is kept in profile_handle_history;
--   * a retired handle stays reserved for the profile that used it (that
--     person may take it back; nobody else can claim it);
--   * identity_resolve_handle(text) maps a current or retired handle to the
--     profile id, case-insensitively, so pages can redirect old links.
-- Idempotent.

create table if not exists public.profile_handle_history (
  handle text primary key,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  retired_at timestamptz not null default now()
);
create index if not exists profile_handle_history_profile_idx on public.profile_handle_history (profile_id);

alter table public.profile_handle_history enable row level security;
revoke all on public.profile_handle_history from public, anon, authenticated;
grant all on public.profile_handle_history to service_role;

-- Record the old handle, and refuse a handle someone else retired.
create or replace function public.identity_handle_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.handle is null then
    return new;
  end if;
  if exists (
    select 1 from public.profile_handle_history h
    where lower(h.handle) = lower(new.handle) and h.profile_id <> new.id
  ) then
    raise exception 'That handle is not available.' using errcode = '23505';
  end if;
  if tg_op = 'UPDATE' and old.handle is not null and lower(old.handle) is distinct from lower(new.handle) then
    insert into public.profile_handle_history (handle, profile_id)
    values (lower(old.handle), old.id)
    on conflict (handle) do update set profile_id = excluded.profile_id, retired_at = now()
    where public.profile_handle_history.profile_id = excluded.profile_id;
  end if;
  -- Taking your own old handle back: it is current again, not retired.
  delete from public.profile_handle_history h where lower(h.handle) = lower(new.handle) and h.profile_id = new.id;
  return new;
end;
$$;

revoke all on function public.identity_handle_guard() from public, anon, authenticated;

drop trigger if exists identity_handle_guard on public.profiles;
create trigger identity_handle_guard before insert or update of handle on public.profiles
  for each row execute function public.identity_handle_guard();

-- Current or retired handle -> profile id (only for profiles the public may see).
create or replace function public.identity_resolve_handle(p_handle text)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select p.id from public.profiles p where lower(p.handle) = lower(p_handle) limit 1),
    (select h.profile_id from public.profile_handle_history h where h.handle = lower(p_handle) limit 1)
  ) as id
  where exists (
    select 1 from public.profiles p
    where p.id = coalesce(
      (select p2.id from public.profiles p2 where lower(p2.handle) = lower(p_handle) limit 1),
      (select h.profile_id from public.profile_handle_history h where h.handle = lower(p_handle) limit 1)
    )
      and not p.admin_hidden
      and public.seed_visible('profile', p.id)
  );
$$;

revoke all on function public.identity_resolve_handle(text) from public, anon, authenticated;
grant execute on function public.identity_resolve_handle(text) to anon, authenticated, service_role;
