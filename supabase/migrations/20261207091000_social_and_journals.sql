-- Social integrity, privacy of viewers, the operator-hidden cascade, and site
-- journals end to end.
--
-- Every defect fixed here was reproduced on a local PostgreSQL database built
-- from the previous migrations; regression tests live in
-- tests/db/social-journals.test.ts.
--
--   1. Blocks are enforced by the database, in both directions, for connection
--      requests, follows, comments, reactions, recommendations, recommendation
--      requests, skill endorsements and messages in existing threads. One
--      helper, social_blocked(a, b), answers for the two people involved only.
--      Blocking also removes the connection and follows between the two people.
--   2. Profile owners no longer read who viewed them or who searched for what.
--      profile_views and search_appearances are readable by the service role
--      only; owners get counts through social_profile_view_stats() and
--      social_search_appearance_stats().
--   3. An operator-hidden profile or organisation hides its dependent rows too
--      (skills, certifications, education, services, evidence, portfolio,
--      supervisor reviews, skill facts, experiences, recommendations, comments,
--      reactions, endorsements; organisation services, credentials, products,
--      videos, posts, members and reviews). Owners and staff keep access.
--      Implemented as RESTRICTIVE policies so they hold whatever permissive
--      policy other migrations define.
--   4. Recommendations: one per author per recipient, editable and deletable by
--      the author, hideable and removable by the recipient.
--   5. Site journals: operator-only and AI-labelled columns are pinned, the only
--      owner status change is draft -> pending_review, contributors join by
--      accepting an invitation from the owner, owners edit while draft or in
--      review and delete drafts, entry authors edit and delete their entries
--      while the journal is open, and field notes stay one level deep.
--
-- Idempotent, and safe whether or not the project grants new objects to anon /
-- authenticated by default: every function gets explicit revokes and grants.

-- ===========================================================================
-- 1. Blocks.
-- ===========================================================================

-- Is there a block, in either direction, between a and b? Answers only for a
-- caller who is one of the two people (or the service role), so nobody can probe
-- who blocked whom.
create or replace function public.social_blocked(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select a is not null
    and b is not null
    and a <> b
    and (coalesce(auth.uid() in (a, b), false) or coalesce(auth.role(), '') = 'service_role')
    and exists (
      select 1 from public.profile_blocks pb
      where (pb.blocker_id = a and pb.blocked_id = b)
         or (pb.blocker_id = b and pb.blocked_id = a)
    );
$$;

-- Is the caller blocked with the author of this post? (Posts may be hidden from
-- the caller by audience rules, so the author is resolved with definer rights.)
create or replace function public.social_post_blocked(post uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.posts p
    where p.id = post
      and p.author_profile_id is not null
      and public.social_blocked(auth.uid(), p.author_profile_id)
  );
$$;

-- Is the caller blocked with the owner of this profile skill?
create or replace function public.social_skill_blocked(skill uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profile_skills ps
    where ps.id = skill
      and public.social_blocked(auth.uid(), ps.profile_id)
  );
$$;

-- Is the caller blocked with anyone else in this conversation?
create or replace function public.social_conversation_blocked(conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.security_is_conversation_member(conversation)
    and exists (
      select 1 from public.conversation_members m
      where m.conversation_id = conversation
        and m.profile_id <> auth.uid()
        and public.social_blocked(auth.uid(), m.profile_id)
    );
$$;

revoke all on function public.social_blocked(uuid, uuid) from public, anon, authenticated;
revoke all on function public.social_post_blocked(uuid) from public, anon, authenticated;
revoke all on function public.social_skill_blocked(uuid) from public, anon, authenticated;
revoke all on function public.social_conversation_blocked(uuid) from public, anon, authenticated;
-- Policies run these as the requesting role.
grant execute on function public.social_blocked(uuid, uuid) to anon, authenticated, service_role;
grant execute on function public.social_post_blocked(uuid) to anon, authenticated, service_role;
grant execute on function public.social_skill_blocked(uuid) to anon, authenticated, service_role;
grant execute on function public.social_conversation_blocked(uuid) to anon, authenticated, service_role;

-- RESTRICTIVE write policies: AND-ed with whatever permissive policy exists.
drop policy if exists "social_block_connections_insert" on public.connections;
create policy "social_block_connections_insert" on public.connections
  as restrictive for insert to anon, authenticated
  with check (not public.social_blocked(requester_id, addressee_id));

-- Re-opening a declined request or accepting one is refused across a block.
drop policy if exists "social_block_connections_update" on public.connections;
create policy "social_block_connections_update" on public.connections
  as restrictive for update to anon, authenticated
  using (true)
  with check (status not in ('pending', 'accepted') or not public.social_blocked(requester_id, addressee_id));

drop policy if exists "social_block_follows_insert" on public.follows;
create policy "social_block_follows_insert" on public.follows
  as restrictive for insert to anon, authenticated
  with check (person_id is null or not public.social_blocked(follower_id, person_id));

drop policy if exists "social_block_comments_insert" on public.comments;
create policy "social_block_comments_insert" on public.comments
  as restrictive for insert to anon, authenticated
  with check (not public.social_post_blocked(post_id));

drop policy if exists "social_block_reactions_insert" on public.post_reactions;
create policy "social_block_reactions_insert" on public.post_reactions
  as restrictive for insert to anon, authenticated
  with check (not public.social_post_blocked(post_id));

drop policy if exists "social_block_recommendations_insert" on public.recommendations;
create policy "social_block_recommendations_insert" on public.recommendations
  as restrictive for insert to anon, authenticated
  with check (not public.social_blocked(from_profile_id, to_profile_id));

-- An author cannot keep rewriting a recommendation about someone who blocked them.
drop policy if exists "social_block_recommendations_update" on public.recommendations;
create policy "social_block_recommendations_update" on public.recommendations
  as restrictive for update to anon, authenticated
  using (true)
  with check (from_profile_id <> auth.uid() or not public.social_blocked(from_profile_id, to_profile_id));

drop policy if exists "social_block_rec_requests_insert" on public.recommendation_requests;
create policy "social_block_rec_requests_insert" on public.recommendation_requests
  as restrictive for insert to anon, authenticated
  with check (not public.social_blocked(from_profile_id, to_profile_id));

drop policy if exists "social_block_endorsements_insert" on public.endorsements;
create policy "social_block_endorsements_insert" on public.endorsements
  as restrictive for insert to anon, authenticated
  with check (not public.social_skill_blocked(profile_skill_id));

drop policy if exists "social_block_skill_verifications_insert" on public.skill_verifications;
create policy "social_block_skill_verifications_insert" on public.skill_verifications
  as restrictive for insert to anon, authenticated
  with check (not public.social_skill_blocked(profile_skill_id));

-- Existing threads: nobody writes into a conversation with someone they blocked
-- or who blocked them. (Adding a blocked peer was already refused.)
drop policy if exists "social_block_messages_insert" on public.messages;
create policy "social_block_messages_insert" on public.messages
  as restrictive for insert to anon, authenticated
  with check (not public.social_conversation_blocked(conversation_id));

-- Blocking someone ends the connection and the follows between the two people,
-- and closes open recommendation requests between them.
create or replace function public.social_block_cascade()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.connections c
  where (c.requester_id = new.blocker_id and c.addressee_id = new.blocked_id)
     or (c.requester_id = new.blocked_id and c.addressee_id = new.blocker_id);
  delete from public.follows f
  where (f.follower_id = new.blocker_id and f.person_id = new.blocked_id)
     or (f.follower_id = new.blocked_id and f.person_id = new.blocker_id);
  update public.recommendation_requests r
  set status = 'declined'
  where r.status = 'pending'
    and ((r.from_profile_id = new.blocker_id and r.to_profile_id = new.blocked_id)
      or (r.from_profile_id = new.blocked_id and r.to_profile_id = new.blocker_id));
  return null;
end;
$$;

revoke all on function public.social_block_cascade() from public, anon, authenticated;
drop trigger if exists social_block_cascade on public.profile_blocks;
create trigger social_block_cascade after insert on public.profile_blocks
  for each row execute function public.social_block_cascade();

-- Blocks that already exist: apply the same clean-up once.
delete from public.connections c
using public.profile_blocks b
where (c.requester_id = b.blocker_id and c.addressee_id = b.blocked_id)
   or (c.requester_id = b.blocked_id and c.addressee_id = b.blocker_id);
delete from public.follows f
using public.profile_blocks b
where (f.follower_id = b.blocker_id and f.person_id = b.blocked_id)
   or (f.follower_id = b.blocked_id and f.person_id = b.blocker_id);

-- ===========================================================================
-- 2. Who viewed me / who searched: counts only.
-- ===========================================================================
revoke select, update, delete, truncate, references, trigger on public.profile_views from anon, authenticated;
drop policy if exists "profile_views_own" on public.profile_views;

revoke all on public.search_appearances from anon, authenticated;
drop policy if exists "search_appearances_own" on public.search_appearances;
drop policy if exists "search_appearances_insert" on public.search_appearances;

grant all on public.profile_views, public.search_appearances to service_role;

create or replace function public.social_profile_view_stats()
returns table (total_views integer, unique_viewers integer, views_last_30_days integer)
language sql
stable
security definer
set search_path = public
as $$
  select
    count(*)::integer,
    count(distinct v.viewer_profile_id)::integer,
    (count(*) filter (where v.created_at > now() - interval '30 days'))::integer
  from public.profile_views v
  where auth.uid() is not null
    and v.viewed_profile_id = auth.uid();
$$;

create or replace function public.social_search_appearance_stats()
returns table (total_appearances integer, appearances_last_7_days integer, appearances_last_30_days integer)
language sql
stable
security definer
set search_path = public
as $$
  select
    count(*)::integer,
    (count(*) filter (where s.created_at > now() - interval '7 days'))::integer,
    (count(*) filter (where s.created_at > now() - interval '30 days'))::integer
  from public.search_appearances s
  where auth.uid() is not null
    and s.profile_id = auth.uid();
$$;

revoke all on function public.social_profile_view_stats() from public, anon, authenticated;
revoke all on function public.social_search_appearance_stats() from public, anon, authenticated;
grant execute on function public.social_profile_view_stats() to authenticated, service_role;
grant execute on function public.social_search_appearance_stats() to authenticated, service_role;

-- ===========================================================================
-- 3. Operator-hidden profiles and organisations hide their dependent rows.
-- ===========================================================================

-- Is this profile publicly listed? (exists, not hidden by an operator, and not
-- demo data that is switched off). Always true for the profile's own owner.
create or replace function public.social_profile_listed(pid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select pid is not null and (
    pid = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = pid
        and not coalesce(p.admin_hidden, false)
        and public.seed_visible('profile', p.id)
    )
  );
$$;

revoke all on function public.social_profile_listed(uuid) from public, anon, authenticated;
grant execute on function public.social_profile_listed(uuid) to anon, authenticated, service_role;

do $$
declare
  spec text[];
begin
  foreach spec slice 1 in array array[
    -- Profiles: the owner keeps access (social_profile_listed is true for them).
    ['profile_skills', 'social_hidden_profile_skills', 'public.social_profile_listed(profile_id)'],
    ['profile_certifications', 'social_hidden_profile_certifications', 'public.social_profile_listed(profile_id)'],
    ['profile_education', 'social_hidden_profile_education', 'public.social_profile_listed(profile_id)'],
    ['profile_services', 'social_hidden_profile_services', 'public.social_profile_listed(profile_id)'],
    ['evidence_items', 'social_hidden_profile_evidence', 'public.social_profile_listed(profile_id)'],
    ['work_portfolio_items', 'social_hidden_profile_portfolio', 'public.social_profile_listed(profile_id)'],
    ['supervisor_reviews', 'social_hidden_profile_supervisor_reviews', 'public.social_profile_listed(profile_id)'],
    ['skill_passport_facts', 'social_hidden_profile_skill_facts', 'public.social_profile_listed(profile_id)'],
    ['professional_experiences', 'social_hidden_profile_experiences', 'public.social_profile_listed(profile_id)'],
    ['recommendations', 'social_hidden_profile_recommendations',
      'public.social_profile_listed(from_profile_id) and public.social_profile_listed(to_profile_id)'],
    ['comments', 'social_hidden_profile_comments', 'public.social_profile_listed(author_profile_id)'],
    ['post_reactions', 'social_hidden_profile_reactions', 'public.social_profile_listed(profile_id)'],
    ['endorsements', 'social_hidden_profile_endorsements', 'public.social_profile_listed(endorser_id)'],
    -- Organisations: staff keep access (security_org_listed is true for them).
    ['organisation_services', 'social_hidden_org_services', 'public.security_org_listed(organisation_id)'],
    ['organisation_credentials', 'social_hidden_org_credentials', 'public.security_org_listed(organisation_id)'],
    ['brand_products', 'social_hidden_org_products', 'public.security_org_listed(organisation_id)'],
    ['organisation_videos', 'social_hidden_org_videos', 'public.security_org_listed(organisation_id)'],
    ['posts', 'social_hidden_org_posts', 'author_organisation_id is null or public.security_org_listed(author_organisation_id)'],
    ['organisation_members', 'social_hidden_org_members', 'profile_id = auth.uid() or public.security_org_listed(organisation_id)'],
    ['reviews', 'social_hidden_org_reviews',
      'public.security_org_listed(organisation_id) and (reviewer_profile_id is null or public.social_profile_listed(reviewer_profile_id))']
  ] loop
    if to_regclass('public.' || spec[1]) is not null then
      execute format('drop policy if exists %I on public.%I', spec[2], spec[1]);
      execute format(
        'create policy %I on public.%I as restrictive for select to anon, authenticated using (%s)',
        spec[2], spec[1], spec[3]
      );
    end if;
  end loop;
end
$$;

-- ===========================================================================
-- 4. Recommendations: one per author per recipient; the author edits or
--    deletes, the recipient hides or removes.
-- ===========================================================================
alter table public.recommendations add column if not exists status text not null default 'published';
alter table public.recommendations add column if not exists updated_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.recommendations'::regclass and conname = 'social_recommendations_status_check'
  ) then
    alter table public.recommendations
      add constraint social_recommendations_status_check check (status in ('published', 'hidden'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.recommendations'::regclass and conname = 'social_recommendations_size_check'
  ) then
    alter table public.recommendations
      add constraint social_recommendations_size_check
      check (char_length(body) between 1 and 2000 and (relationship is null or char_length(relationship) <= 120)) not valid;
  end if;
end
$$;

-- Keep the newest recommendation of each author for each recipient.
delete from public.recommendations r
using public.recommendations newer
where newer.from_profile_id = r.from_profile_id
  and newer.to_profile_id = r.to_profile_id
  and (newer.created_at, newer.id) > (r.created_at, r.id);
create unique index if not exists social_recommendations_pair_unique
  on public.recommendations (from_profile_id, to_profile_id);
create index if not exists social_recommendations_to_idx
  on public.recommendations (to_profile_id, created_at desc);

create or replace function public.social_recommendation_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.security_is_privileged() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'published';
    new.created_at := now();
    new.updated_at := null;
    return new;
  end if;

  new.id := old.id;
  new.from_profile_id := old.from_profile_id;
  new.to_profile_id := old.to_profile_id;
  new.created_at := old.created_at;

  if old.to_profile_id = auth.uid() then
    -- The recipient decides whether it shows; the words stay the author's.
    new.relationship := old.relationship;
    new.body := old.body;
    new.updated_at := old.updated_at;
    return new;
  end if;
  if old.from_profile_id = auth.uid() then
    -- The author may correct the words, never the recipient's decision.
    new.status := old.status;
    if new.body is distinct from old.body or new.relationship is distinct from old.relationship then
      new.updated_at := now();
    else
      new.updated_at := old.updated_at;
    end if;
    return new;
  end if;
  raise exception 'Not allowed' using errcode = '42501';
end;
$$;

revoke all on function public.social_recommendation_guard() from public, anon, authenticated;
drop trigger if exists social_recommendation_guard on public.recommendations;
create trigger social_recommendation_guard before insert or update on public.recommendations
  for each row execute function public.social_recommendation_guard();

drop policy if exists "social_recommendations_update_author" on public.recommendations;
create policy "social_recommendations_update_author" on public.recommendations for update to authenticated
  using (from_profile_id = auth.uid())
  with check (from_profile_id = auth.uid());

drop policy if exists "social_recommendations_update_recipient" on public.recommendations;
create policy "social_recommendations_update_recipient" on public.recommendations for update to authenticated
  using (to_profile_id = auth.uid())
  with check (to_profile_id = auth.uid());

drop policy if exists "social_recommendations_delete" on public.recommendations;
create policy "social_recommendations_delete" on public.recommendations for delete to authenticated
  using (from_profile_id = auth.uid() or to_profile_id = auth.uid());

-- Hidden recommendations are seen only by the two people involved.
drop policy if exists "social_recommendations_published" on public.recommendations;
create policy "social_recommendations_published" on public.recommendations
  as restrictive for select to anon, authenticated
  using (status = 'published' or from_profile_id = auth.uid() or to_profile_id = auth.uid());

revoke all on public.recommendations from anon, authenticated;
grant select on public.recommendations to anon, authenticated;
grant insert (from_profile_id, to_profile_id, relationship, body) on public.recommendations to authenticated;
grant update (relationship, body, status) on public.recommendations to authenticated;
grant delete on public.recommendations to authenticated;

-- ===========================================================================
-- 5. Site journals.
-- ===========================================================================

-- 5a. Contributors join by invitation. Existing rows: the owner's row and rows of
--     people who already wrote an entry stay accepted; anyone else was added
--     without consent (any contributor could add anyone) and becomes invited.
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'site_journal_contributors' and column_name = 'status'
  ) then
    alter table public.site_journal_contributors add column status text not null default 'accepted';
    update public.site_journal_contributors c
    set status = 'invited'
    where not exists (select 1 from public.site_journals j where j.id = c.journal_id and j.owner_id = c.profile_id)
      and not exists (
        select 1 from public.site_journal_entries e
        where e.journal_id = c.journal_id and e.created_by = c.profile_id
      );
  end if;
end
$$;

alter table public.site_journal_contributors add column if not exists invited_by uuid references public.profiles (id) on delete set null;
alter table public.site_journal_contributors add column if not exists accepted_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.site_journal_contributors'::regclass and conname = 'journal_contributors_status_check'
  ) then
    alter table public.site_journal_contributors
      add constraint journal_contributors_status_check check (status in ('invited', 'accepted'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.site_journal_contributors'::regclass and conname = 'journal_contributors_label_check'
  ) then
    alter table public.site_journal_contributors
      add constraint journal_contributors_label_check
      check ((badge is null or badge in ('Owner', 'Contributor')) and (role is null or char_length(role) <= 80)) not valid;
  end if;
end
$$;

create index if not exists journal_contributors_profile_idx on public.site_journal_contributors (profile_id, status);

-- Every journal has its owner's row.
update public.site_journal_contributors c
set status = 'accepted'
from public.site_journals j
where j.id = c.journal_id and j.owner_id = c.profile_id and c.status <> 'accepted';
insert into public.site_journal_contributors (journal_id, profile_id, role, badge, status, accepted_at)
select j.id, j.owner_id, 'owner', 'Owner', 'accepted', now()
from public.site_journals j
on conflict (journal_id, profile_id) do nothing;

-- 5b. Helpers.

-- Owner or accepted contributor (invitations do not count).
create or replace function public.is_site_journal_contributor(jid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and (
    exists (select 1 from public.site_journals j where j.id = jid and j.owner_id = auth.uid())
    or exists (
      select 1 from public.site_journal_contributors c
      where c.journal_id = jid and c.profile_id = auth.uid() and c.status = 'accepted'
    )
  );
$$;

create or replace function public.journal_is_owner(jid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
    and exists (select 1 from public.site_journals j where j.id = jid and j.owner_id = auth.uid());
$$;

-- Not archived: entries may still be corrected or removed.
create or replace function public.journal_is_open(jid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.site_journals j where j.id = jid and j.status <> 'archived');
$$;

-- Not archived and not restricted by an operator: new entries and invitations allowed.
create or replace function public.journal_accepts_entries(jid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.site_journals j
    where j.id = jid and j.status <> 'archived' and j.moderation_status <> 'restricted'
  );
$$;

-- A reply's parent must be a live top-level note on the same entry.
create or replace function public.journal_note_parent_ok(parent uuid, entry uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.site_journal_field_notes n
    where n.id = parent and n.entry_id = entry and n.parent_id is null and n.deleted_at is null
  );
$$;

-- Table-level read rule (unchanged meaning, plus: a hidden owner's journal is not public).
create or replace function public.site_journal_is_readable(jid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.site_journals j
    where j.id = jid
      and (
        public.is_site_journal_contributor(j.id)
        or (
          j.status = 'published'
          and j.visibility = 'public'
          and j.moderation_status <> 'restricted'
          and public.social_profile_listed(j.owner_id)
        )
      )
  );
$$;

create or replace function public.site_journal_is_link_readable(jid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.site_journals j
    where j.id = jid
      and (
        public.is_site_journal_contributor(j.id)
        or (
          j.status = 'published'
          and j.visibility in ('public', 'unlisted')
          and j.moderation_status <> 'restricted'
          and public.social_profile_listed(j.owner_id)
        )
      )
  );
$$;

create or replace function public.journal_get_by_slug(p_slug text)
returns setof public.site_journals
language sql
stable
security definer
set search_path = ''
as $$
  select j.*
  from public.site_journals j
  where j.slug = p_slug
    and (
      public.is_site_journal_contributor(j.id)
      or (
        j.status = 'published'
        and j.visibility in ('public', 'unlisted')
        and j.moderation_status <> 'restricted'
        and public.social_profile_listed(j.owner_id)
      )
    )
  limit 1;
$$;

-- Pending invitations of the caller (the journal itself stays closed until accepted).
create or replace function public.journal_my_invitations()
returns table (
  journal_id uuid,
  slug text,
  title text,
  status text,
  owner_name text,
  role text,
  invited_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select j.id, j.slug, j.title, j.status, p.full_name, c.role, c.created_at
  from public.site_journal_contributors c
  join public.site_journals j on j.id = c.journal_id
  join public.profiles p on p.id = j.owner_id
  where auth.uid() is not null
    and c.profile_id = auth.uid()
    and c.status = 'invited'
    and j.status <> 'archived'
    and public.social_profile_listed(j.owner_id)
  order by c.created_at desc
  limit 50;
$$;

revoke all on function public.is_site_journal_contributor(uuid) from public, anon, authenticated;
revoke all on function public.journal_is_owner(uuid) from public, anon, authenticated;
revoke all on function public.journal_is_open(uuid) from public, anon, authenticated;
revoke all on function public.journal_accepts_entries(uuid) from public, anon, authenticated;
revoke all on function public.journal_note_parent_ok(uuid, uuid) from public, anon, authenticated;
revoke all on function public.site_journal_is_readable(uuid) from public, anon, authenticated;
revoke all on function public.site_journal_is_link_readable(uuid) from public, anon, authenticated;
revoke all on function public.journal_get_by_slug(text) from public, anon, authenticated;
revoke all on function public.journal_my_invitations() from public, anon, authenticated;
grant execute on function public.is_site_journal_contributor(uuid) to anon, authenticated, service_role;
grant execute on function public.journal_is_owner(uuid) to anon, authenticated, service_role;
grant execute on function public.journal_is_open(uuid) to anon, authenticated, service_role;
grant execute on function public.journal_accepts_entries(uuid) to anon, authenticated, service_role;
grant execute on function public.journal_note_parent_ok(uuid, uuid) to authenticated, service_role;
grant execute on function public.site_journal_is_readable(uuid) to anon, authenticated, service_role;
grant execute on function public.site_journal_is_link_readable(uuid) to anon, authenticated, service_role;
grant execute on function public.journal_get_by_slug(text) to anon, authenticated, service_role;
grant execute on function public.journal_my_invitations() to authenticated, service_role;

-- 5c. site_journals: owner-writable descriptive columns only.
create or replace function public.journal_site_journal_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.security_is_privileged() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'draft';
    new.featured := false;
    new.moderation_status := 'clean';
    new.health_status := 'stable';
    new.ai_summary := null;
    new.created_at := now();
    new.updated_at := now();
    return new;
  end if;

  new.id := old.id;
  new.slug := old.slug;
  new.owner_id := old.owner_id;
  new.featured := old.featured;
  new.moderation_status := old.moderation_status;
  new.health_status := old.health_status;
  new.ai_summary := old.ai_summary;
  new.created_at := old.created_at;
  if new.status is distinct from old.status
     and not (old.status = 'draft' and new.status = 'pending_review') then
    raise exception 'Only operators can change the status of this journal.' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function public.journal_site_journal_guard() from public, anon, authenticated;
drop trigger if exists journal_site_journal_guard on public.site_journals;
create trigger journal_site_journal_guard before insert or update on public.site_journals
  for each row execute function public.journal_site_journal_guard();

-- A member creating a journal gets their owner row in the same statement.
create or replace function public.journal_owner_row()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and auth.uid() = new.owner_id then
    insert into public.site_journal_contributors (journal_id, profile_id, role, badge, status, accepted_at)
    values (new.id, new.owner_id, 'owner', 'Owner', 'accepted', now())
    on conflict (journal_id, profile_id) do nothing;
  end if;
  return null;
end;
$$;

revoke all on function public.journal_owner_row() from public, anon, authenticated;
drop trigger if exists journal_owner_row on public.site_journals;
create trigger journal_owner_row after insert on public.site_journals
  for each row execute function public.journal_owner_row();

drop policy if exists "site_journals_select" on public.site_journals;
create policy "site_journals_select" on public.site_journals for select
  using (
    owner_id = auth.uid()
    or public.is_site_journal_contributor(id)
    or (
      status = 'published'
      and visibility = 'public'
      and moderation_status <> 'restricted'
      and public.social_profile_listed(owner_id)
    )
  );

drop policy if exists "site_journals_insert" on public.site_journals;
create policy "site_journals_insert" on public.site_journals for insert to authenticated
  with check (owner_id = auth.uid() and status = 'draft');

-- Descriptive edits while draft or in review; published and archived journals
-- change only through operators.
drop policy if exists "site_journals_update_owner" on public.site_journals;
create policy "site_journals_update_owner" on public.site_journals for update to authenticated
  using (owner_id = auth.uid() and status in ('draft', 'pending_review'))
  with check (owner_id = auth.uid() and status in ('draft', 'pending_review'));

drop policy if exists "journal_site_journals_delete_draft" on public.site_journals;
create policy "journal_site_journals_delete_draft" on public.site_journals for delete to authenticated
  using (owner_id = auth.uid() and status = 'draft');

revoke all on public.site_journals from anon, authenticated;
grant select on public.site_journals to anon, authenticated;
grant insert (
  slug, title, description, cover_media, project_type, city, region, budget_range,
  timeline_start_date, tags, visibility, owner_id, status
) on public.site_journals to authenticated;
grant update (
  title, description, cover_media, project_type, city, region, budget_range,
  timeline_start_date, tags, visibility, status
) on public.site_journals to authenticated;
grant delete on public.site_journals to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.site_journals'::regclass and conname = 'journal_site_journals_size_check'
  ) then
    alter table public.site_journals
      add constraint journal_site_journals_size_check check (
        (cover_media is null or char_length(cover_media) <= 2000)
        and (project_type is null or char_length(project_type) <= 120)
        and (city is null or char_length(city) <= 80)
        and (region is null or char_length(region) <= 80)
        and (budget_range is null or char_length(budget_range) <= 80)
        and cardinality(tags) <= 20
        and (ai_summary is null or char_length(ai_summary) <= 4000)
      ) not valid;
  end if;
end
$$;

-- 5d. Contributors.
create or replace function public.journal_contributor_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.security_is_privileged() then
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  if tg_op = 'DELETE' then
    if old.profile_id = auth.uid() and public.journal_is_owner(old.journal_id) then
      raise exception 'The journal owner cannot be removed.' using errcode = '42501';
    end if;
    return old;
  end if;

  if tg_op = 'INSERT' then
    new.created_at := now();
    new.invited_by := auth.uid();
    if new.profile_id = auth.uid() and public.journal_is_owner(new.journal_id) then
      new.status := 'accepted';
      new.role := 'owner';
      new.badge := 'Owner';
      new.accepted_at := now();
    else
      new.status := 'invited';
      new.badge := 'Contributor';
      new.accepted_at := null;
      new.role := nullif(left(btrim(coalesce(new.role, '')), 80), '');
    end if;
    return new;
  end if;

  new.journal_id := old.journal_id;
  new.profile_id := old.profile_id;
  new.created_at := old.created_at;
  new.invited_by := old.invited_by;
  new.role := old.role;
  new.badge := old.badge;
  if new.status is distinct from old.status then
    if not (old.status = 'invited' and new.status = 'accepted' and old.profile_id = auth.uid()) then
      raise exception 'Only the invited person can accept an invitation.' using errcode = '42501';
    end if;
    new.accepted_at := now();
  else
    new.accepted_at := old.accepted_at;
  end if;
  return new;
end;
$$;

revoke all on function public.journal_contributor_guard() from public, anon, authenticated;
drop trigger if exists journal_contributor_guard on public.site_journal_contributors;
create trigger journal_contributor_guard before insert or update or delete on public.site_journal_contributors
  for each row execute function public.journal_contributor_guard();

drop policy if exists "site_journal_contributors_select" on public.site_journal_contributors;
create policy "site_journal_contributors_select" on public.site_journal_contributors for select
  using (
    profile_id = auth.uid()
    or public.journal_is_owner(journal_id)
    or (status = 'accepted' and public.site_journal_is_readable(journal_id))
  );

-- Only the owner invites, never someone they are blocked with or a hidden profile.
drop policy if exists "site_journal_contributors_insert" on public.site_journal_contributors;
drop policy if exists "journal_contributors_insert_owner" on public.site_journal_contributors;
create policy "journal_contributors_insert_owner" on public.site_journal_contributors for insert to authenticated
  with check (
    public.journal_is_owner(journal_id)
    and public.journal_accepts_entries(journal_id)
    and public.social_profile_listed(profile_id)
    and not public.social_blocked(auth.uid(), profile_id)
  );

-- The invited person accepts (the guard allows nothing else).
drop policy if exists "journal_contributors_accept" on public.site_journal_contributors;
create policy "journal_contributors_accept" on public.site_journal_contributors for update to authenticated
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

-- Decline / leave (yourself) or remove (owner). The owner row stays (guard).
drop policy if exists "journal_contributors_delete" on public.site_journal_contributors;
create policy "journal_contributors_delete" on public.site_journal_contributors for delete to authenticated
  using (profile_id = auth.uid() or public.journal_is_owner(journal_id));

revoke all on public.site_journal_contributors from anon, authenticated;
grant select on public.site_journal_contributors to anon, authenticated;
grant insert (journal_id, profile_id, role) on public.site_journal_contributors to authenticated;
grant update (status) on public.site_journal_contributors to authenticated;
grant delete on public.site_journal_contributors to authenticated;

-- 5e. Entries.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.site_journal_entries'::regclass and conname = 'journal_entries_shape_check'
  ) then
    alter table public.site_journal_entries
      add constraint journal_entries_shape_check check (
        jsonb_typeof(media) = 'array'
        and jsonb_array_length(media) <= 12
        and cardinality(tags) <= 20
        and (location_city is null or char_length(location_city) <= 80)
        and (location_region is null or char_length(location_region) <= 80)
        and (location_area is null or char_length(location_area) <= 80)
        and (ai_insight is null or char_length(ai_insight) <= 4000)
      ) not valid;
  end if;
end
$$;

-- Entry types a member may choose (src/lib/domain/site-journal.ts
-- MEMBER_ENTRY_TYPES). "AI Observation" is operator-published, labelled AI text.
create or replace function public.journal_entry_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  member_types text[] := array[
    'Execution Update', 'Procurement Insight', 'Labor Update', 'Vendor Change', 'Risk Alert',
    'Milestone', 'Cost Change', 'Material Delivery', 'Field Note'
  ];
begin
  if public.security_is_privileged() then
    return new;
  end if;
  if (tg_op = 'INSERT' or new.entry_type is distinct from old.entry_type)
     and not (new.entry_type = any (member_types)) then
    raise exception 'Choose one of the listed entry types. AI observations are published by operators only.'
      using errcode = '42501';
  end if;
  if tg_op = 'INSERT' then
    new.ai_insight := null;
    new.related_discussion_ids := '{}';
    new.moderation_status := 'clean';
    new.created_at := now();
    new.updated_at := now();
    return new;
  end if;

  new.id := old.id;
  new.journal_id := old.journal_id;
  new.created_by := old.created_by;
  new.moderation_status := old.moderation_status;
  new.related_discussion_ids := old.related_discussion_ids;
  new.created_at := old.created_at;
  -- An AI note describes the entry as it was; once the author changes what it
  -- says, the note is no longer grounded in the entry and is withdrawn.
  if new.title is distinct from old.title
     or new.content is distinct from old.content
     or new.entry_type is distinct from old.entry_type
     or new.risk_level is distinct from old.risk_level
     or new.media is distinct from old.media then
    new.ai_insight := null;
  else
    new.ai_insight := old.ai_insight;
  end if;
  return new;
end;
$$;

revoke all on function public.journal_entry_guard() from public, anon, authenticated;
drop trigger if exists journal_entry_guard on public.site_journal_entries;
create trigger journal_entry_guard before insert or update on public.site_journal_entries
  for each row execute function public.journal_entry_guard();

drop policy if exists "site_journal_entries_insert" on public.site_journal_entries;
create policy "site_journal_entries_insert" on public.site_journal_entries for insert to authenticated
  with check (
    created_by = auth.uid()
    and public.is_site_journal_contributor(journal_id)
    and public.journal_accepts_entries(journal_id)
  );

drop policy if exists "journal_entries_update_author" on public.site_journal_entries;
create policy "journal_entries_update_author" on public.site_journal_entries for update to authenticated
  using (created_by = auth.uid() and public.journal_is_open(journal_id))
  with check (created_by = auth.uid() and public.journal_is_open(journal_id));

drop policy if exists "journal_entries_delete" on public.site_journal_entries;
create policy "journal_entries_delete" on public.site_journal_entries for delete to authenticated
  using ((created_by = auth.uid() or public.journal_is_owner(journal_id)) and public.journal_is_open(journal_id));

revoke all on public.site_journal_entries from anon, authenticated;
grant select on public.site_journal_entries to anon, authenticated;
grant insert (
  journal_id, week_number, entry_type, title, content, media, location_city, location_region,
  location_area, risk_level, tags, created_by
) on public.site_journal_entries to authenticated;
grant update (
  week_number, entry_type, title, content, media, location_city, location_region, location_area,
  risk_level, tags
) on public.site_journal_entries to authenticated;
grant delete on public.site_journal_entries to authenticated;

-- 5f. Field notes: one level of replies, and the only edit is removal.
create or replace function public.journal_field_note_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if public.security_is_privileged() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.parent_id is not null and not public.journal_note_parent_ok(new.parent_id, new.entry_id) then
      raise exception 'Replies are one level only, on a note of the same entry.' using errcode = '42501';
    end if;
    new.deleted_at := null;
    new.created_at := now();
    return new;
  end if;

  new.id := old.id;
  new.entry_id := old.entry_id;
  new.parent_id := old.parent_id;
  new.author_id := old.author_id;
  new.created_at := old.created_at;
  if old.deleted_at is not null then
    raise exception 'This field note was already removed.' using errcode = '42501';
  end if;
  if new.deleted_at is null then
    raise exception 'Field notes cannot be edited. Remove the note instead.' using errcode = '42501';
  end if;
  new.deleted_at := now();
  new.content := 'Removed';
  return new;
end;
$$;

-- Authors always see their own notes, so a reader of an unlisted (link-only)
-- journal can still remove a note they wrote (an UPDATE must see the row).
drop policy if exists "site_journal_notes_select" on public.site_journal_field_notes;
create policy "site_journal_notes_select" on public.site_journal_field_notes for select
  using (
    (author_id = auth.uid() and public.site_journal_entry_accepts_notes(entry_id))
    or exists (
      select 1 from public.site_journal_entries e
      where e.id = entry_id and public.site_journal_is_readable(e.journal_id)
    )
  );

revoke all on function public.journal_field_note_guard() from public, anon, authenticated;
drop trigger if exists journal_field_note_guard on public.site_journal_field_notes;
create trigger journal_field_note_guard before insert or update on public.site_journal_field_notes
  for each row execute function public.journal_field_note_guard();

revoke all on public.site_journal_field_notes from anon, authenticated;
grant select on public.site_journal_field_notes to anon, authenticated;
grant insert (entry_id, parent_id, author_id, content) on public.site_journal_field_notes to authenticated;
grant update (content, deleted_at) on public.site_journal_field_notes to authenticated;

-- ===========================================================================
-- 6. service_role keeps full access whatever the project's default privileges.
-- ===========================================================================
grant all on public.recommendations, public.profile_views, public.search_appearances,
  public.site_journals, public.site_journal_contributors, public.site_journal_entries,
  public.site_journal_field_notes
  to service_role;
grant execute on function public.social_block_cascade() to service_role;
grant execute on function public.social_recommendation_guard() to service_role;
grant execute on function public.journal_site_journal_guard() to service_role;
grant execute on function public.journal_owner_row() to service_role;
grant execute on function public.journal_contributor_guard() to service_role;
grant execute on function public.journal_entry_guard() to service_role;
grant execute on function public.journal_field_note_guard() to service_role;
