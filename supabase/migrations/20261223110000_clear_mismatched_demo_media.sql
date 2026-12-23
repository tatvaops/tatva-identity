-- Demonstration records: clear photographs that do not show their record, rewrite two
-- demonstration people as trade professionals along with what they posted and what was said of
-- them, rename a project that carried a real developer's name, drop the word "Demonstration" that
-- opens two project summaries, and word the jobs' pay plainly. A re-seed writes the corrected
-- records too.
--
-- Found on the public people pages, directories, the feed and the project pages (the message, in
-- the seed data):
--   * Lakshmi Reddy (HSE officer, a0000000-…-009) shows a stock portrait of a stranger, and her
--     "Toolbox talk on line (demo)" work photo, marked supervisor verified, is source code on a
--     monitor.
--   * Dakshin Operations (b0000000-…-005) uses that same photograph as its cover.
--   * The logos of Aurum Habitat and Nandi Surfaces (b0000000-…-007 and -008) are photographs
--     of a corridor and a house.
--   * The apartment project (c0000000-…-005) uses that same house, a detached two-storey home
--     with a lawn, as its cover and as its one photo ("Living room after handover (demo)"),
--     above its Interior chip and a summary of apartment interiors for a tower.
--   * Ananya Iyer (a0000000-…-001) and Priya Sharma (a0000000-…-010) read as a software product
--     designer and a workplace researcher (headline, about, preferred roles, skill, role and a
--     "Senior product designer" opening) on a network for construction, interiors and
--     manufacturing trades.
--   * Ananya's post ("Shipped a quieter hiring flow for campus roles"), the two comments under it,
--     her comment on the transit deck post, Kabir Singh's recommendation of her, the Whitefield
--     campus summary ("opted-in professional identities") and her message in her demonstration
--     thread with Kabir talk about hiring flows and screens, empty states, onboarding copy and the
--     passport page, as if these people built this app.
--   * The apartment project "Sobha Royal Pavilion" (c0000000-…-005) puts the name of a real, listed
--     developer on a fictional record, in its name and in its web address.
--   * The summaries of that project and of Courtyard Villa (c0000000-…-006) open with the fixture
--     word ("Demonstration apartment interiors …", "Demonstration villa interiors …") beside the
--     Demo chip, where the other project summaries read as site copy.
--   * Four demonstration jobs give their pay as "Public band on request", an HR phrase.
--
-- 1 clears those photos. Each statement matches its row by id (the project's photo: by project),
--   and only while the row still holds the photo named here, so a photo added since is kept.
--   Nothing replaces them: pages fall back to initials, the monogram and the light cover, as for
--   any record without a photo.
-- 2 rewrites the two people, their skills, Ananya's role and her team's opening. The two skills
--   take the seed-only names "Interior design (demo)" and "Site documentation (demo)", like the
--   seed's "(demo)" certifications. A skill listed in seed_manifest is hidden from members while
--   demonstration data is hidden, and members find a skill by its name, so a seeded skill must not
--   hold a name members type: the plain names stay members' own. A skill is renamed only while no
--   member outside the demonstration data lists it, and only when no skill has the new name yet
--   (skills.name is unique).
-- 3 rewrites the post, the three comments, the recommendation, the Whitefield summary and the
--   message as site talk, and drops the opening "Demonstration" from the two project summaries.
--   Each keeps its closing label sentence ("Demonstration post.", "Labelled sample data." and the
--   like): pages hide it only where the Demo chip shows, and surfaces without a chip still need it.
-- 4 renames the project to "Sarjapur Tower Residence" (slug sobha-royal-pavilion becomes
--   sarjapur-tower-residence), with the product use whose location quotes the old name. The rest
--   of the data refers to the project by id (product uses, media, contributors, posts, saved
--   items), and nothing in src, e2e or tests uses the old slug; a notification that links to the
--   old address is pointed at the new one. The name and the slug each change only while they hold
--   the old value, and the rename is skipped if another project already uses the new slug. The
--   product use and the links change only once the project carries the new name and address, so
--   neither can point at another project.
-- 5 says "Salary on request" on the four demonstration jobs.
-- 6 keeps a re-seed (supabase/seed.sql, scripts/seed-live.mjs) from undoing 1 and 4.
--   seed_identiti_media_connect() (20260905130000) sets the photos in 1 again (all but the
--   project's cover, which seed_identiti_marketplace() as redefined in 20261215090000 leaves
--   empty) and writes the product use's location as "Sobha Royal Pavilion 3BHK". Its body
--   carries stock-photo URLs, which no newer migration may contain
--   (src/lib/admin/seed-media-lint.test.ts), so it is not copied here: it is renamed
--   seed_identiti_media_connect_legacy(), which keeps its owner and execute grants, and a new
--   seed_identiti_media_connect() with the same owner and grants runs it, then repeats 1 and the
--   product use statement in 4.
--
-- The project's two statements in 1 and every statement from 2 on change demonstration rows only
-- (seed_manifest), matched by id (comments: by post and author; the project's photo: by project)
-- and by the value it replaces. Messages are not listed in seed_manifest, so the message must be
-- in the demonstration thread (bb000000-…-001) and sent by a listed demonstration profile. The
-- product use must belong to the demonstration project and to a demonstration brand's product.
-- Notification links are the one exception: they may belong to any member, and only the address
-- of the renamed project changes.
--
-- Recency: set_updated_at() stamps updated_at = now() on every update of profiles, organisations
-- and network_projects, which would lift the corrected demonstration records above real members
-- in every "recent" list. Those three updated_at triggers (profiles_updated_at,
-- organisations_updated_at, network_projects_updated_at) are disabled for 1 to 5 and enabled
-- again after them; no trigger stamps an update time on the other tables changed here. No other
-- trigger is touched, so the security guards (security_pin_profiles,
-- security_org_creator_guard and the rest) keep running. The file runs as one transaction: the
-- Supabase CLI, the SQL editor and the Management API (scripts/apply-sql-file.mjs) each run a
-- file atomically; with psql, use --single-transaction. A failure therefore also rolls back the
-- trigger change. Disabling a trigger locks its table against writes until the transaction ends,
-- which is a moment.
--
-- Idempotent: a second run changes no record (each update skips a row that already holds its
-- new values) and renames no function again. On a re-seed, seed_demo_data() and
-- seed_identiti_marketplace() as redefined in 20261215090000_seed_without_placeholder_links.sql
-- write the same copy, and seed_identiti_media_connect() as redefined in 6 clears the same photos
-- and writes the new location. supabase/proposals/remove_stock_demo_media.sql proposes removing
-- every demonstration photo.
--
-- Not applied anywhere yet. Applying it to the live database needs the owner's approval.

-- Corrections keep each record's updated_at: off for 1 to 5 only, on again after them.
alter table public.profiles disable trigger profiles_updated_at;
alter table public.organisations disable trigger organisations_updated_at;
alter table public.network_projects disable trigger network_projects_updated_at;

-- 1. Photographs that do not show their record.
update public.profiles
   set avatar_path = null
 where id = 'a0000000-0000-4000-8000-000000000009'
   and avatar_path like '%photo-1544723795-%';

delete from public.work_portfolio_items
 where profile_id = 'a0000000-0000-4000-8000-000000000009'
   and caption = 'Toolbox talk on line (demo)'
   and image_url like '%photo-1581094794329-%';

update public.organisations
   set cover_path = null
 where id = 'b0000000-0000-4000-8000-000000000005'
   and cover_path like '%photo-1581094794329-%';

update public.organisations
   set logo_path = null
 where (id = 'b0000000-0000-4000-8000-000000000007' and logo_path like '%photo-1497366216548-%')
    or (id = 'b0000000-0000-4000-8000-000000000008' and logo_path like '%photo-1600585154340-%');

-- The apartment project: the same house, as its cover and as its one photo.
update public.network_projects
   set cover_image_url = null
 where id = 'c0000000-0000-4000-8000-000000000005'
   and cover_image_url like '%photo-1600585154340-%'
   and exists (select 1 from public.seed_manifest m where m.entity_kind = 'project' and m.entity_id = network_projects.id);

delete from public.project_media
 where project_id = 'c0000000-0000-4000-8000-000000000005'
   and storage_path like '%photo-1600585154340-%'
   and exists (select 1 from public.seed_manifest m where m.entity_kind = 'project' and m.entity_id = project_media.project_id);

-- 2. Trade personas for Ananya Iyer and Priya Sharma.
update public.profiles
   set headline = 'Interior designer for workplace fit-outs',
       about = 'Plans workplace layouts, finishes and fit-out drawings for campus offices. Demonstration profile — not a real person.',
       preferred_roles = array['Interior designer','Design lead']
 where id = 'a0000000-0000-4000-8000-000000000001'
   and (headline, about, preferred_roles) is distinct from (
         'Interior designer for workplace fit-outs',
         'Plans workplace layouts, finishes and fit-out drawings for campus offices. Demonstration profile — not a real person.',
         array['Interior designer','Design lead']::text[])
   and exists (select 1 from public.seed_manifest m where m.entity_kind = 'profile' and m.entity_id = profiles.id);

update public.profiles
   set headline = 'Site documentation and snagging lead',
       about = 'Keeps site photo records, snag lists and handover files for interior and campus work. Demonstration profile — not a real person.',
       preferred_roles = array['Site documentation']
 where id = 'a0000000-0000-4000-8000-000000000010'
   and (headline, about, preferred_roles) is distinct from (
         'Site documentation and snagging lead',
         'Keeps site photo records, snag lists and handover files for interior and campus work. Demonstration profile — not a real person.',
         array['Site documentation']::text[])
   and exists (select 1 from public.seed_manifest m where m.entity_kind = 'profile' and m.entity_id = profiles.id);

-- Seed-only names: a seeded skill is hidden while demonstration data is hidden, so it must not
-- take a name members type.
update public.skills
   set name = 'Interior design (demo)',
       category = 'design'
 where id = 'd0000000-0000-4000-8000-000000000001'
   and exists (select 1 from public.seed_manifest m where m.entity_kind = 'skill' and m.entity_id = skills.id)
   and not exists (select 1 from public.skills existing where existing.name = 'Interior design (demo)')
   and not exists (
     select 1 from public.profile_skills ps
      where ps.skill_id = skills.id
        and ps.profile_id not in (select entity_id from public.seed_manifest where entity_kind = 'profile')
   );

update public.skills
   set name = 'Site documentation (demo)',
       category = 'construction'
 where id = 'd0000000-0000-4000-8000-000000000010'
   and exists (select 1 from public.seed_manifest m where m.entity_kind = 'skill' and m.entity_id = skills.id)
   and not exists (select 1 from public.skills existing where existing.name = 'Site documentation (demo)')
   and not exists (
     select 1 from public.profile_skills ps
      where ps.skill_id = skills.id
        and ps.profile_id not in (select entity_id from public.seed_manifest where entity_kind = 'profile')
   );

update public.professional_experiences
   set title = 'Interior designer',
       responsibilities = array['Workplace layouts','Fit-out drawings']
 where profile_id = 'a0000000-0000-4000-8000-000000000001'
   and title = 'Product designer'
   and id in (select entity_id from public.seed_manifest where entity_kind = 'experience');

update public.organisation_members
   set department = 'Design'
 where organisation_id = 'b0000000-0000-4000-8000-000000000001'
   and profile_id = 'a0000000-0000-4000-8000-000000000001'
   and department = 'Product'
   and id in (select entity_id from public.seed_manifest where entity_kind = 'org_member');

update public.job_posts
   set title = 'Senior interior designer — workplace fit-outs',
       skills = array['Interior design'],
       description = 'Lead the interior design of workplace fit-outs on campus blocks, from layouts to handover drawings. Demonstration job.',
       responsibilities = array['Plan layouts and finishes','Coordinate fit-out drawings with the site team'],
       requirements = array['Portfolio of workplace fit-outs']
 where id = 'f0000000-0000-4000-8000-000000000001'
   and (title, skills, description, responsibilities, requirements) is distinct from (
         'Senior interior designer — workplace fit-outs',
         array['Interior design']::text[],
         'Lead the interior design of workplace fit-outs on campus blocks, from layouts to handover drawings. Demonstration job.',
         array['Plan layouts and finishes','Coordinate fit-out drawings with the site team']::text[],
         array['Portfolio of workplace fit-outs']::text[])
   and exists (select 1 from public.seed_manifest m where m.entity_kind = 'job' and m.entity_id = job_posts.id);

-- 3. Site talk for Ananya's post, the comments, Kabir Singh's recommendation, the Whitefield summary
--    and Ananya's message, and two project summaries without their opening "Demonstration".
update public.posts
   set body = 'Signed off the reception and wayfinding layouts for the Whitefield campus. Demonstration post.'
 where id = 'e0000000-0000-4000-8000-000000000001'
   and body like 'Shipped a quieter hiring flow%'
   and exists (select 1 from public.seed_manifest m where m.entity_kind = 'post' and m.entity_id = posts.id);

update public.comments
   set body = 'The wayfinding drawings match the block B look-ahead. Demonstration comment.'
 where post_id = 'e0000000-0000-4000-8000-000000000001'
   and author_profile_id = 'a0000000-0000-4000-8000-000000000008'
   and body like 'The empty states on hiring were the right call.%'
   and exists (select 1 from public.seed_manifest m where m.entity_kind = 'comment' and m.entity_id = comments.id);

update public.comments
   set body = 'Reception signage can go in after the paint snags close. Demonstration comment.'
 where post_id = 'e0000000-0000-4000-8000-000000000001'
   and author_profile_id = 'a0000000-0000-4000-8000-000000000010'
   and body like 'Would use this copy in onboarding.%'
   and exists (select 1 from public.seed_manifest m where m.entity_kind = 'comment' and m.entity_id = comments.id);

update public.comments
   set body = 'Good to see the last grid closed. Demonstration comment.'
 where post_id = 'e0000000-0000-4000-8000-000000000002'
   and author_profile_id = 'a0000000-0000-4000-8000-000000000001'
   and body like 'Photos of the deck would help the passport page.%'
   and exists (select 1 from public.seed_manifest m where m.entity_kind = 'comment' and m.entity_id = comments.id);

update public.recommendations
   set body = 'Ananya kept the fit-out drawings and the site look-ahead in step. Demonstration recommendation.'
 where from_profile_id = 'a0000000-0000-4000-8000-000000000008'
   and to_profile_id = 'a0000000-0000-4000-8000-000000000001'
   and body like 'Ananya kept identity and hiring screens honest.%'
   and exists (select 1 from public.seed_manifest m where m.entity_kind = 'recommendation' and m.entity_id = recommendations.id);

update public.network_projects
   set summary = 'Workplace campus block: structure, campus electrical and the workplace programme. Demonstration project.'
 where id = 'c0000000-0000-4000-8000-000000000001'
   and summary like 'Workplace campus block with opted-in professional identities.%'
   and exists (select 1 from public.seed_manifest m where m.entity_kind = 'project' and m.entity_id = network_projects.id);

update public.messages
   set body = 'I will mark the fit-out drawings that still need site measurements. Demonstration message.'
 where conversation_id = 'bb000000-0000-4000-8000-000000000001'
   and sender_id = 'a0000000-0000-4000-8000-000000000001'
   and body like 'I will mark the hiring screens that still look empty.%'
   and exists (select 1 from public.seed_manifest m where m.entity_kind = 'profile' and m.entity_id = messages.sender_id);

-- The closing "Labelled sample data." stays for surfaces without the Demo chip.
update public.network_projects
   set summary = 'Apartment interiors for a Bengaluru tower. Labelled sample data.'
 where id = 'c0000000-0000-4000-8000-000000000005'
   and summary like 'Demonstration apartment interiors for a Bengaluru tower.%'
   and exists (select 1 from public.seed_manifest m where m.entity_kind = 'project' and m.entity_id = network_projects.id);

update public.network_projects
   set summary = 'Villa interiors with courtyard joinery. Labelled sample data.'
 where id = 'c0000000-0000-4000-8000-000000000006'
   and summary like 'Demonstration villa interiors with courtyard joinery.%'
   and exists (select 1 from public.seed_manifest m where m.entity_kind = 'project' and m.entity_id = network_projects.id);

-- 4. "Sobha Royal Pavilion" becomes "Sarjapur Tower Residence".
update public.network_projects
   set name = case when name = 'Sobha Royal Pavilion' then 'Sarjapur Tower Residence' else name end,
       slug = case when slug = 'sobha-royal-pavilion' then 'sarjapur-tower-residence' else slug end
 where id = 'c0000000-0000-4000-8000-000000000005'
   and (name = 'Sobha Royal Pavilion' or slug = 'sobha-royal-pavilion')
   and not exists (
     select 1 from public.network_projects other
      where other.slug = 'sarjapur-tower-residence'
        and other.id <> network_projects.id
   )
   and exists (select 1 from public.seed_manifest m where m.entity_kind = 'project' and m.entity_id = network_projects.id);

-- Only once the project has the new name, so the location never names another project.
update public.product_project_uses
   set location = replace(location, 'Sobha Royal Pavilion', 'Sarjapur Tower Residence')
 where project_id = 'c0000000-0000-4000-8000-000000000005'
   and location like '%Sobha Royal Pavilion%'
   and exists (select 1 from public.seed_manifest m where m.entity_kind = 'project' and m.entity_id = product_project_uses.project_id)
   and exists (
     select 1 from public.brand_products b
       join public.seed_manifest m on m.entity_kind = 'organisation' and m.entity_id = b.organisation_id
      where b.id = product_project_uses.product_id
   )
   and exists (
     select 1 from public.network_projects p
      where p.id = 'c0000000-0000-4000-8000-000000000005'
        and p.name = 'Sarjapur Tower Residence'
   );

-- Only once the project has the new address, so a link never points at another project.
update public.notifications
   set href = '/projects/sarjapur-tower-residence' || substr(href, length('/projects/sobha-royal-pavilion') + 1)
 where href ~ '^/projects/sobha-royal-pavilion([/?#]|$)'
   and exists (
     select 1 from public.network_projects p
      where p.id = 'c0000000-0000-4000-8000-000000000005'
        and p.slug = 'sarjapur-tower-residence'
   );

-- 5. Plain words for the pay line of the demonstration jobs.
update public.job_posts
   set salary_label = 'Salary on request'
 where id in (
         'f0000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000003',
         'f0000000-0000-4000-8000-000000000004', 'f0000000-0000-4000-8000-000000000005')
   and salary_label = 'Public band on request'
   and exists (select 1 from public.seed_manifest m where m.entity_kind = 'job' and m.entity_id = job_posts.id);

-- updated_at triggers back on.
alter table public.profiles enable trigger profiles_updated_at;
alter table public.organisations enable trigger organisations_updated_at;
alter table public.network_projects enable trigger network_projects_updated_at;

-- 6. The same corrections on a re-seed. The old seed_identiti_media_connect() is renamed once
--    only, so a second run leaves both functions as they are. The new one runs it, then 1 and
--    the product use statement in 4 again.
do $$
begin
  if to_regprocedure('public.seed_identiti_media_connect_legacy()') is null then
    alter function public.seed_identiti_media_connect() rename to seed_identiti_media_connect_legacy;
  end if;
end
$$;

create or replace function public.seed_identiti_media_connect()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.seed_identiti_media_connect_legacy();

  update public.profiles
     set avatar_path = null
   where id = 'a0000000-0000-4000-8000-000000000009'
     and avatar_path like '%photo-1544723795-%';

  delete from public.work_portfolio_items
   where profile_id = 'a0000000-0000-4000-8000-000000000009'
     and caption = 'Toolbox talk on line (demo)'
     and image_url like '%photo-1581094794329-%';

  update public.organisations
     set cover_path = null
   where id = 'b0000000-0000-4000-8000-000000000005'
     and cover_path like '%photo-1581094794329-%';

  update public.organisations
     set logo_path = null
   where (id = 'b0000000-0000-4000-8000-000000000007' and logo_path like '%photo-1497366216548-%')
      or (id = 'b0000000-0000-4000-8000-000000000008' and logo_path like '%photo-1600585154340-%');

  update public.network_projects
     set cover_image_url = null
   where id = 'c0000000-0000-4000-8000-000000000005'
     and cover_image_url like '%photo-1600585154340-%'
     and exists (select 1 from public.seed_manifest m where m.entity_kind = 'project' and m.entity_id = network_projects.id);

  -- The legacy function adds this photo again whenever the project has none.
  delete from public.project_media
   where project_id = 'c0000000-0000-4000-8000-000000000005'
     and storage_path like '%photo-1600585154340-%'
     and exists (select 1 from public.seed_manifest m where m.entity_kind = 'project' and m.entity_id = project_media.project_id);

  update public.product_project_uses
     set location = replace(location, 'Sobha Royal Pavilion', 'Sarjapur Tower Residence')
   where project_id = 'c0000000-0000-4000-8000-000000000005'
     and location like '%Sobha Royal Pavilion%'
     and exists (select 1 from public.seed_manifest m where m.entity_kind = 'project' and m.entity_id = product_project_uses.project_id)
     and exists (
       select 1 from public.brand_products b
         join public.seed_manifest m on m.entity_kind = 'organisation' and m.entity_id = b.organisation_id
        where b.id = product_project_uses.product_id
     )
     and exists (
       select 1 from public.network_projects p
        where p.id = 'c0000000-0000-4000-8000-000000000005'
          and p.name = 'Sarjapur Tower Residence'
     );
end;
$$;

-- The original's owner and execute grants (20260905130000, 20261206090000).
do $$
begin
  execute format(
    'alter function public.seed_identiti_media_connect() owner to %I',
    (select pg_get_userbyid(p.proowner) from pg_proc p
      where p.oid = 'public.seed_identiti_media_connect_legacy()'::regprocedure));
end
$$;
revoke all on function public.seed_identiti_media_connect() from public, anon, authenticated;
grant execute on function public.seed_identiti_media_connect() to postgres, service_role;
