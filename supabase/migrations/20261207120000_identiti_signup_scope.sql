-- Create IDENTITI profiles only for IDENTITI accounts.
--
-- handle_new_user used to create a profile for every row in auth.users. When
-- the Supabase project also serves another application (for example one that
-- signs people in with Google), each of its users became an empty IDENTITI
-- profile named "New professional". IDENTITI accounts are always created by
-- the app with a synthetic phone_91<digits>@tatvaops.local email and an
-- auth_provider of whatsapp-otp (sign-in and the operator console) or seed
-- (demonstration data). Anyone else is left alone. If an IDENTITI account
-- ever reaches the app without a profile, ensure_own_profile() still repairs
-- it on first use. Idempotent.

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
  generated_handle := 'u-' || substr(replace(new.id::text, '-', ''), 1, 12);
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

revoke all on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.handle_new_user() to service_role;
