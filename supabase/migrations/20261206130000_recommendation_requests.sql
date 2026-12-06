-- Recommendation requests become a real inbox.
--
-- Requests were written but never shown, the update policy had no WITH CHECK
-- (the requester could rewrite a request, including its target), duplicates
-- piled up, and without Supabase's default grants signed-in users could not
-- read the table at all. Idempotent.

grant select, insert, update on public.recommendation_requests to authenticated;
revoke delete, truncate, references, trigger on public.recommendation_requests from authenticated;
revoke all on public.recommendation_requests from anon;
grant all on public.recommendation_requests to service_role;

-- Only the person asked may answer, and only by fulfilling or declining.
drop policy if exists "rec_requests_update" on public.recommendation_requests;
create policy "rec_requests_update" on public.recommendation_requests for update to authenticated
  using (to_profile_id = auth.uid())
  with check (to_profile_id = auth.uid());

create or replace function public.identity_rec_request_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.security_is_privileged() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'pending';
    new.created_at := now();
    return new;
  end if;
  new.id := old.id;
  new.from_profile_id := old.from_profile_id;
  new.to_profile_id := old.to_profile_id;
  new.created_at := old.created_at;
  if new.status is distinct from old.status
     and not (old.status = 'pending' and new.status in ('fulfilled', 'declined')) then
    raise exception 'This request has already been answered.' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.identity_rec_request_guard() from public, anon, authenticated;
drop trigger if exists identity_rec_request_guard on public.recommendation_requests;
create trigger identity_rec_request_guard before insert or update on public.recommendation_requests
  for each row execute function public.identity_rec_request_guard();

-- One open request per pair: close older duplicates (kept, marked declined), then enforce.
update public.recommendation_requests r
set status = 'declined'
where r.status = 'pending'
  and exists (
    select 1 from public.recommendation_requests newer
    where newer.from_profile_id = r.from_profile_id
      and newer.to_profile_id = r.to_profile_id
      and newer.status = 'pending'
      and (newer.created_at, newer.id) > (r.created_at, r.id)
  );
create unique index if not exists recommendation_requests_one_pending
  on public.recommendation_requests (from_profile_id, to_profile_id)
  where status = 'pending';
create index if not exists recommendation_requests_to_idx on public.recommendation_requests (to_profile_id, status, created_at desc);
