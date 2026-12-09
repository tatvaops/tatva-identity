-- Seed demonstration UUIDs share a long prefix; the old 12-hex handle suffix
-- collided before seed_auth_user could rename handles. Use the full id hex.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  generated_handle text;
begin
  if not (
    coalesce(new.email, '') like 'phone\_91%@tatvaops.local'
    or coalesce(new.raw_user_meta_data ->> 'auth_provider', '') in ('whatsapp-otp', 'seed')
  ) then
    return new;
  end if;
  generated_handle := 'u-' || replace(new.id::text, '-', '');
  insert into public.profiles (id, handle, full_name)
  values (
    new.id,
    generated_handle,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), 'New professional')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;