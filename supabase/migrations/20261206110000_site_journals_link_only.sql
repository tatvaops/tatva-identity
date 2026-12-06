-- Site journals: make "unlisted" truly link-only.
--
-- Before this migration the site_journals SELECT policy, and the
-- site_journal_is_readable() helper that gates entries, contributors and field
-- notes, let anyone (anon included) read every published journal whose
-- visibility was public OR unlisted. Unlisted journals and all their entries
-- could therefore be enumerated through the table API with the public anon key.
--
-- After it:
--   * Table reads by people who are not the owner or a contributor return only
--     published + public + not restricted journals (and their entries,
--     contributors and field notes).
--   * Unlisted published journals are reachable only by someone who already
--     holds the slug, through SECURITY DEFINER functions:
--       public.journal_get_by_slug(text)
--       public.journal_entries_for(uuid)
--       public.journal_field_notes_for(uuid[])
--   * Private journals stay readable only by their owner and contributors.
--   * Restricted journals and restricted entries are never returned to outsiders.
--   * Owner and contributor access is unchanged.
--
-- Idempotent: safe to apply more than once.

-- Table-level rule: published, public, not restricted (or yours).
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
        )
      )
  );
$$;

-- Link-holder rule: published, public or unlisted, not restricted (or yours).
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
        )
      )
  );
$$;

-- Field notes may be posted on any entry a link holder can read. The entries
-- table itself is no longer readable for unlisted journals, so the check runs
-- with definer rights instead of through the entries policy.
create or replace function public.site_journal_entry_accepts_notes(eid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.site_journal_entries e
    where e.id = eid
      and e.moderation_status <> 'restricted'
      and public.site_journal_is_link_readable(e.journal_id)
  );
$$;

drop policy if exists "site_journals_select" on public.site_journals;
create policy "site_journals_select"
  on public.site_journals for select
  using (
    owner_id = auth.uid()
    or exists (
      select 1 from public.site_journal_contributors c
      where c.journal_id = site_journals.id and c.profile_id = auth.uid()
    )
    or (
      status = 'published'
      and visibility = 'public'
      and moderation_status <> 'restricted'
    )
  );

drop policy if exists "site_journal_notes_insert" on public.site_journal_field_notes;
create policy "site_journal_notes_insert"
  on public.site_journal_field_notes for insert
  with check (
    author_id = auth.uid()
    and public.site_journal_entry_accepts_notes(entry_id)
  );

-- Slug-holder reads.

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
      )
    )
  limit 1;
$$;

create or replace function public.journal_entries_for(p_journal_id uuid)
returns setof public.site_journal_entries
language sql
stable
security definer
set search_path = ''
as $$
  select e.*
  from public.site_journal_entries e
  where e.journal_id = p_journal_id
    and e.moderation_status <> 'restricted'
    and public.site_journal_is_link_readable(p_journal_id)
  order by e.week_number desc, e.created_at desc
  limit 500;
$$;

create or replace function public.journal_field_notes_for(p_entry_ids uuid[])
returns setof public.site_journal_field_notes
language sql
stable
security definer
set search_path = ''
as $$
  select n.*
  from public.site_journal_field_notes n
  join public.site_journal_entries e on e.id = n.entry_id
  where n.entry_id = any (coalesce(p_entry_ids, '{}'::uuid[]))
    and e.moderation_status <> 'restricted'
    and public.site_journal_is_link_readable(e.journal_id)
  order by n.created_at
  limit 2000;
$$;

revoke all on function public.site_journal_is_readable(uuid) from public, anon, authenticated;
revoke all on function public.site_journal_is_link_readable(uuid) from public, anon, authenticated;
revoke all on function public.site_journal_entry_accepts_notes(uuid) from public, anon, authenticated;
revoke all on function public.journal_get_by_slug(text) from public, anon, authenticated;
revoke all on function public.journal_entries_for(uuid) from public, anon, authenticated;
revoke all on function public.journal_field_notes_for(uuid[]) from public, anon, authenticated;

-- Row level security policies call the helpers as the requesting role, so the
-- API roles need EXECUTE on them.
grant execute on function public.site_journal_is_readable(uuid) to anon, authenticated, service_role;
grant execute on function public.site_journal_is_link_readable(uuid) to anon, authenticated, service_role;
grant execute on function public.site_journal_entry_accepts_notes(uuid) to anon, authenticated, service_role;
grant execute on function public.journal_get_by_slug(text) to anon, authenticated, service_role;
grant execute on function public.journal_entries_for(uuid) to anon, authenticated, service_role;
grant execute on function public.journal_field_notes_for(uuid[]) to anon, authenticated, service_role;
