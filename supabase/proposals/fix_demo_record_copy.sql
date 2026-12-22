-- PROPOSAL, NOT A MIGRATION. Deliberately outside supabase/migrations so nothing applies it by accident.
--
-- Demonstration records carry placeholder sentences, internal notes and self-contradictory
-- facts that read as broken data on public pages. Found by browser QA on 15 December 2026.
-- Every statement below touches demonstration rows only (seed manifest or fixed seed ids) and
-- invents nothing: it removes placeholder text, or makes a fictional row agree with itself.
--
-- Apply only with the owner's approval:
--   psql "$DATABASE_URL" -f supabase/proposals/fix_demo_record_copy.sql
--
-- Fresh databases built from migrations still seed the old values. If this is accepted, repeat
-- it in a new migration and fix the generator in 20261208120000_identiti_network_seed.sql's
-- successor (employment type and experience band are picked independently; a gig's title city
-- comes from the loop index while its organisation comes from (i * 3) % n_orgs).

begin;

-- 1. Operator notes that are seed placeholders. Shown publicly as "Operator note":
--      Nandi Surfaces: "Stored demonstration summary. Public profile will hide this until the
--                       evidence threshold is met."  (an internal note, shown)
--      Aurum Habitat:  "Demonstration AI pulse from labelled forum excerpts ... This is not a
--                       live scrape."  (claims to be AI under a "not AI-generated" label)
--    20261206160000_operator_console_trust.sql already deletes exactly these rows; both are
--    still on the live database (origin 'operator', source_count 0), so either that statement
--    ran before the rows were re-seeded or it has not been applied. With the rows gone the
--    section hides.
delete from public.organisation_ai_reviews r
 where (r.summary like 'Demonstration AI pulse%' or r.summary like 'Stored demonstration summary%')
   and exists (select 1 from public.seed_manifest m where m.entity_kind = 'organisation' and m.entity_id = r.organisation_id);

-- 2. Aurum Habitat strength "Material specification / 18 verified reviews mention this /
--    Demonstration strength copied from labelled reviews." The page says "No verified reviews"
--    beside it: the count is invented. Remove the row. ("Site finishing" stays: its line
--    points at the QC notes on the two featured projects, which exist.)
delete from public.organisation_strengths s
 where s.metric_label like '%verified reviews mention this%'
   and exists (select 1 from public.seed_manifest m where m.entity_kind = 'organisation' and m.entity_id = s.organisation_id);

-- 3. The demonstration project "Sobha Royal Pavilion" uses a real developer's name on a
--    fictional record. Rename it (and the product use that quotes it). The slug changes with
--    it; nothing in src, e2e or tests refers to the old slug.
update public.network_projects
   set name = 'Sarjapur Tower Residence', slug = 'sarjapur-tower-residence'
 where slug = 'sobha-royal-pavilion'
   and exists (select 1 from public.seed_manifest m where m.entity_kind = 'project' and m.entity_id = network_projects.id);
update public.product_project_uses
   set location = replace(location, 'Sobha Royal Pavilion', 'Sarjapur Tower Residence')
 where location like '%Sobha Royal Pavilion%';

-- 4. Generated demonstration jobs (ids f2100000-…): an "Internship" asking for "6–8 years",
--    a skills list that repeats the job title, and a title city that can differ from the
--    employer's city.
update public.job_posts j
   set title = split_part(j.title, ' — ', 1) || ' — ' || o.city,
       city = o.city,
       state = o.state,
       requirements = array['Relevant trade experience', 'Willingness to work in ' || o.city],
       skills = j.skills[1:1],
       experience_label = case when j.employment_type = 'internship' then '0–1 years' else j.experience_label end
  from public.organisations o
 where o.id = j.organisation_id
   and o.city is not null
   and j.id::text like 'f2100000-0000-4000-8000-%'
   and j.title like 'Demonstration role: %'
   and exists (select 1 from public.seed_manifest m where m.entity_kind = 'job' and m.entity_id = j.id);

-- 5. Generated demonstration gigs (ids a2100000-…): "Civil works crew — Bengaluru" posted by
--    "Demonstration studio 4 — Mumbai". Use the organisation's city in the title.
update public.gig_posts g
   set title = split_part(g.title, ' — ', 1) || ' — ' || o.city
  from public.organisations o
 where o.id = g.organisation_id
   and o.city is not null
   and g.id::text like 'a2100000-0000-4000-8000-%'
   and g.title like 'Demonstration gig: %'
   and exists (select 1 from public.seed_manifest m where m.entity_kind = 'gig' and m.entity_id = g.id);

-- 6. The gig "Deck bolt-up crew" shows the start chip "Completed demo window", an internal
--    phrase. Say the same thing in the words the other demonstration gigs use.
update public.gig_posts
   set start_label = 'Demonstration window closed'
 where start_label = 'Completed demo window'
   and exists (select 1 from public.seed_manifest m where m.entity_kind = 'gig' and m.entity_id = gig_posts.id);

commit;

-- Not data, so not here (owners of the public views):
--   * the employer line repeats the city ("Demonstration studio 1 — Bengaluru · Bengaluru");
--   * the organisation passport prints a service's raw pricing_model ("project · Mumbai · Pune").
-- "Posted 6 days ago" on every demonstration opening is true: they were all seeded on one day.
