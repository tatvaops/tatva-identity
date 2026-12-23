-- Demonstration seed: stop seeding placeholder links and stock photographs.
--
-- seed_identiti_marketplace() (20260905121000) stored https://www.youtube.com/watch?v=dQw4w9WgXcQ
-- as the walkthrough video of two demonstration projects and as Aurum Habitat's "Company
-- showreel", and an https://example.invalid/... website on Aurum Habitat and Nandi Surfaces.
-- seed_demo_data() (20260904130000) stored https://example.invalid/<slug> as the website of its
-- six demonstration organisations, and seed_identiti_network() (20261208120000) did the same for
-- every demonstration network organisation. Neither is a real video or a real website. The pages
-- already hide them, but the values were still stored and served to every other reader of the
-- rows (JSON-LD, feeds, the RSC payload).
--
-- seed_identiti_marketplace() also stored stock photographs: as the covers of the same two
-- projects and as three "site work" photos on the demonstration carpenter, two of them marked
-- supervisor verified. A stock photo is not a picture of that work, so a re-seed leaves the
-- covers empty and adds no work photos. Photos already stored are untouched here: removing
-- them is supabase/proposals/remove_stock_demo_media.sql.
--
-- 1 to 3 redefine the three seed functions. Each body is the original, unchanged except that the
--   placeholder values are null (and the organisation_videos and work_portfolio_items inserts
--   are gone), so a re-seed no longer writes them. create or replace keeps the owner and the execute grants set by
--   20261206090000_security_hardening.sql and 20261208120000_identiti_network_seed.sql.
--   seed_demo_data() also writes Ananya Iyer and Priya Sharma as an interior designer and a site
--   documentation lead (with their skills, role and opening) instead of software staff; writes
--   Ananya's post, the two comments under it, her comment on the transit deck post, Kabir Singh's
--   recommendation of her, the Whitefield campus summary and her message to Kabir as site talk
--   instead of talk about this app; and prints "Salary on request" instead of "Public band on
--   request" on its jobs. Their two catalogue skills take the seed-only names "Interior design
--   (demo)" and "Site documentation (demo)", like the "(demo)" certifications: a seeded skill is
--   hidden while demonstration data is hidden, so the plain names stay members' own.
--   seed_identiti_marketplace() names its apartment project "Sarjapur Tower Residence"
--   (sarjapur-tower-residence) instead of "Sobha Royal Pavilion", a real developer's name, and its
--   two project summaries no longer open with "Demonstration" (the closing label stays).
--   seed_identiti_media_connect() is not redefined here and still writes the old name into one
--   product use's location; 20261223110000_clear_mismatched_demo_media.sql rewrites the rows
--   already stored and wraps that function so a re-seed writes the new name and does not bring
--   back the photos that migration clears.
-- 4 removes the values already stored, on demonstration rows only (seed_manifest). It is the
--   same statement set as supabase/proposals/remove_placeholder_demo_videos.sql, is idempotent,
--   and does nothing on a database where that proposal has been applied or no demo data exists.
--
-- Not applied anywhere yet. Applying it to the live database needs the owner's approval.

-- 1. Base demonstration seed without the placeholder websites.
create or replace function public.seed_demo_data()
returns void
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  p1 uuid := 'a0000000-0000-4000-8000-000000000001';
  p2 uuid := 'a0000000-0000-4000-8000-000000000002';
  p3 uuid := 'a0000000-0000-4000-8000-000000000003';
  p4 uuid := 'a0000000-0000-4000-8000-000000000004';
  p5 uuid := 'a0000000-0000-4000-8000-000000000005';
  p6 uuid := 'a0000000-0000-4000-8000-000000000006';
  p7 uuid := 'a0000000-0000-4000-8000-000000000007';
  p8 uuid := 'a0000000-0000-4000-8000-000000000008';
  p9 uuid := 'a0000000-0000-4000-8000-000000000009';
  p10 uuid := 'a0000000-0000-4000-8000-000000000010';
  o1 uuid := 'b0000000-0000-4000-8000-000000000001';
  o2 uuid := 'b0000000-0000-4000-8000-000000000002';
  o3 uuid := 'b0000000-0000-4000-8000-000000000003';
  o4 uuid := 'b0000000-0000-4000-8000-000000000004';
  o5 uuid := 'b0000000-0000-4000-8000-000000000005';
  o6 uuid := 'b0000000-0000-4000-8000-000000000006';
  pr1 uuid := 'c0000000-0000-4000-8000-000000000001';
  pr2 uuid := 'c0000000-0000-4000-8000-000000000002';
  pr3 uuid := 'c0000000-0000-4000-8000-000000000003';
  pr4 uuid := 'c0000000-0000-4000-8000-000000000004';
  s1 uuid := 'd0000000-0000-4000-8000-000000000001';
  s2 uuid := 'd0000000-0000-4000-8000-000000000002';
  s3 uuid := 'd0000000-0000-4000-8000-000000000003';
  s4 uuid := 'd0000000-0000-4000-8000-000000000004';
  s5 uuid := 'd0000000-0000-4000-8000-000000000005';
  s6 uuid := 'd0000000-0000-4000-8000-000000000006';
  s7 uuid := 'd0000000-0000-4000-8000-000000000007';
  s8 uuid := 'd0000000-0000-4000-8000-000000000008';
  s9 uuid := 'd0000000-0000-4000-8000-000000000009';
  s10 uuid := 'd0000000-0000-4000-8000-000000000010';
  s11 uuid := 'd0000000-0000-4000-8000-000000000011';
  s12 uuid := 'd0000000-0000-4000-8000-000000000012';
  post1 uuid := 'e0000000-0000-4000-8000-000000000001';
  post2 uuid := 'e0000000-0000-4000-8000-000000000002';
  post3 uuid := 'e0000000-0000-4000-8000-000000000003';
  post4 uuid := 'e0000000-0000-4000-8000-000000000004';
  post5 uuid := 'e0000000-0000-4000-8000-000000000005';
  post6 uuid := 'e0000000-0000-4000-8000-000000000006';
  post7 uuid := 'e0000000-0000-4000-8000-000000000007';
  post8 uuid := 'e0000000-0000-4000-8000-000000000008';
  job1 uuid := 'f0000000-0000-4000-8000-000000000001';
  job2 uuid := 'f0000000-0000-4000-8000-000000000002';
  job3 uuid := 'f0000000-0000-4000-8000-000000000003';
  job4 uuid := 'f0000000-0000-4000-8000-000000000004';
  job5 uuid := 'f0000000-0000-4000-8000-000000000005';
  gig1 uuid := 'aa000000-0000-4000-8000-000000000001';
  gig2 uuid := 'aa000000-0000-4000-8000-000000000002';
  gig3 uuid := 'aa000000-0000-4000-8000-000000000003';
  gig4 uuid := 'aa000000-0000-4000-8000-000000000004';
  conv1 uuid := 'bb000000-0000-4000-8000-000000000001';
begin
  perform public.unseed_platform();
  update public.platform_settings set seed_data_enabled = true, updated_at = now() where id = 1;

  perform public.seed_auth_user(p1, 'seed-ananya@tatva.example', 'Ananya Iyer', 'seed-ananya');
  perform public.seed_auth_user(p2, 'seed-rohan@tatva.example', 'Rohan Mehta', 'seed-rohan');
  perform public.seed_auth_user(p3, 'seed-fatima@tatva.example', 'Fatima Sheikh', 'seed-fatima');
  perform public.seed_auth_user(p4, 'seed-vikram@tatva.example', 'Vikram Rao', 'seed-vikram');
  perform public.seed_auth_user(p5, 'seed-meera@tatva.example', 'Meera Nair', 'seed-meera');
  perform public.seed_auth_user(p6, 'seed-arjun@tatva.example', 'Arjun Patel', 'seed-arjun');
  perform public.seed_auth_user(p7, 'seed-sana@tatva.example', 'Sana Qureshi', 'seed-sana');
  perform public.seed_auth_user(p8, 'seed-kabir@tatva.example', 'Kabir Singh', 'seed-kabir');
  perform public.seed_auth_user(p9, 'seed-lakshmi@tatva.example', 'Lakshmi Reddy', 'seed-lakshmi');
  perform public.seed_auth_user(p10, 'seed-priya@tatva.example', 'Priya Sharma', 'seed-priya');

  perform public.mark_seed('profile', p1);
  perform public.mark_seed('profile', p2);
  perform public.mark_seed('profile', p3);
  perform public.mark_seed('profile', p4);
  perform public.mark_seed('profile', p5);
  perform public.mark_seed('profile', p6);
  perform public.mark_seed('profile', p7);
  perform public.mark_seed('profile', p8);
  perform public.mark_seed('profile', p9);
  perform public.mark_seed('profile', p10);

  insert into public.organisations (id, slug, name, tagline, about, organisation_type, industry, city, state, locality, founded_year, team_size_label, website, created_by)
  values
    (o1, 'meridian-axis', 'Meridian Axis Infra', 'Campus and transit development', 'Developer for mixed-use campuses and metro-adjacent work. Demonstration organisation.', 'developer', 'Infrastructure', 'Bengaluru', 'Karnataka', 'Whitefield', 2009, '200-500', null, p1),
    (o2, 'coastal-grid', 'Coastal Grid Erectors', 'Structural steel and facade', 'Subcontractor for erection, decking and facade access. Demonstration organisation.', 'subcontractor', 'Construction', 'Mumbai', 'Maharashtra', 'Navi Mumbai', 2014, '50-200', null, p2),
    (o3, 'lumen-atelier', 'Lumen Atelier', 'Architecture and workplace', 'Design studio for interiors and workplace programmes. Demonstration organisation.', 'consultancy', 'Design', 'Pune', 'Maharashtra', 'Kalyani Nagar', 2016, '20-50', null, p4),
    (o4, 'narmada-crew', 'Narmada Crew Staffing', 'Skilled crews for industrial sites', 'Staffing partner for welding, electrical and HSE crews. Demonstration organisation.', 'staffing_agency', 'Staffing', 'Ahmedabad', 'Gujarat', 'Naroda', 2011, '50-200', null, p6),
    (o5, 'dakshin-ops', 'Dakshin Operations', 'Facilities and shift services', 'Operations partner for campuses and plants. Demonstration organisation.', 'service_provider', 'Facilities', 'Chennai', 'Tamil Nadu', 'Guindy', 2013, '200-500', null, p5),
    (o6, 'sahyadri-components', 'Sahyadri Components', 'Prefabricated building systems', 'Manufacturer of modular components for site assembly. Demonstration organisation.', 'manufacturer', 'Manufacturing', 'Pune', 'Maharashtra', 'Chakan', 2007, '200-500', null, p8)
  on conflict (id) do nothing;
  perform public.mark_seed('organisation', o1);
  perform public.mark_seed('organisation', o2);
  perform public.mark_seed('organisation', o3);
  perform public.mark_seed('organisation', o4);
  perform public.mark_seed('organisation', o5);
  perform public.mark_seed('organisation', o6);

  update public.profiles set
    handle = 'seed-ananya', full_name = 'Ananya Iyer',
    headline = 'Interior designer for workplace fit-outs',
    about = 'Plans workplace layouts, finishes and fit-out drawings for campus offices. Demonstration profile — not a real person.',
    occupation_mode = 'white_collar', current_organisation_id = o1, city = 'Bengaluru', state = 'Karnataka', locality = 'Indiranagar',
    languages = array['English','Kannada','Hindi'], preferred_work_locations = array['Bengaluru','Hyderabad'],
    availability_status = 'open_to_opportunities', willing_to_relocate = false, willing_to_travel = true,
    arrangement = 'hybrid', preferred_roles = array['Interior designer','Design lead'],
    identity_verified = true, employment_verified = true
  where id = p1;
  update public.profiles set
    handle = 'seed-rohan', full_name = 'Rohan Mehta',
    headline = 'Civil site engineer — transit and commercial frames',
    about = 'Runs site coordination for steel and RCC packages. Demonstration profile — not a real person.',
    occupation_mode = 'white_collar', classification = 'regular_employee', current_organisation_id = o2,
    city = 'Mumbai', state = 'Maharashtra', locality = 'Vashi',
    languages = array['English','Marathi','Hindi'], preferred_work_locations = array['Mumbai','Pune'],
    availability_status = 'engaged', willing_to_relocate = false, willing_to_travel = true,
    arrangement = 'on_site', preferred_roles = array['Site engineer'],
    identity_verified = true, employment_verified = true
  where id = p2;
  update public.profiles set
    handle = 'seed-fatima', full_name = 'Fatima Sheikh',
    headline = 'Electrical supervisor for industrial and campus work',
    about = 'Leads licensed electrical crews on occupied campuses. Demonstration profile — not a real person.',
    occupation_mode = 'blue_collar', classification = 'regular_employee', current_organisation_id = o5,
    city = 'Hyderabad', state = 'Telangana', locality = 'HITEC City',
    languages = array['English','Hindi','Telugu'], preferred_work_locations = array['Hyderabad','Bengaluru'],
    availability_status = 'open_to_gigs', willing_to_relocate = true, willing_to_travel = true,
    arrangement = 'on_site', preferred_roles = array['Electrical supervisor'],
    identity_verified = true, trade_verified = true, employment_verified = true
  where id = p3;
  update public.profiles set
    handle = 'seed-vikram', full_name = 'Vikram Rao',
    headline = 'Independent architect — interiors and adaptive reuse',
    about = 'Takes scoped architecture and workplace redesign. Demonstration profile — not a real person.',
    occupation_mode = 'freelancer', current_organisation_id = o3, city = 'Pune', state = 'Maharashtra', locality = 'Kothrud',
    languages = array['English','Marathi'], preferred_work_locations = array['Pune','Mumbai'],
    availability_status = 'open_to_jobs', willing_to_relocate = false, willing_to_travel = true,
    arrangement = 'hybrid', preferred_roles = array['Architect'],
    identity_verified = true
  where id = p4;
  update public.profiles set
    handle = 'seed-meera', full_name = 'Meera Nair',
    headline = 'Talent partner for operations and skilled trades',
    about = 'Recruits supervisors and campus operations roles. Demonstration profile — not a real person.',
    occupation_mode = 'white_collar', current_organisation_id = o5, city = 'Chennai', state = 'Tamil Nadu', locality = 'Adyar',
    languages = array['English','Tamil','Malayalam'], preferred_work_locations = array['Chennai'],
    availability_status = 'not_looking', arrangement = 'hybrid', preferred_roles = array['Talent partner'],
    identity_verified = true, employment_verified = true
  where id = p5;
  update public.profiles set
    handle = 'seed-arjun', full_name = 'Arjun Patel',
    headline = 'Structural welder — available for industrial shifts',
    about = 'Certified structural welder for plant and commercial frames. Demonstration profile — not a real person.',
    occupation_mode = 'blue_collar', classification = 'gig_spot_worker', current_organisation_id = o4,
    city = 'Ahmedabad', state = 'Gujarat', locality = 'Naroda',
    languages = array['Gujarati','Hindi','English'], preferred_work_locations = array['Ahmedabad','Surat','Vadodara'],
    availability_status = 'available_immediately', willing_to_relocate = true, willing_to_travel = true,
    arrangement = 'on_site', preferred_roles = array['Welder'], shift_preference = 'rotating',
    identity_verified = true, trade_verified = true
  where id = p6;
  update public.profiles set
    handle = 'seed-sana', full_name = 'Sana Qureshi',
    headline = 'Interior contractor for office fit-outs',
    about = 'Runs small contractor teams for interiors. Demonstration profile — not a real person.',
    occupation_mode = 'contractor', classification = 'vendor_subcontractor_gang', current_organisation_id = o3,
    city = 'Delhi', state = 'Delhi', locality = 'Okhla',
    languages = array['Hindi','English','Urdu'], preferred_work_locations = array['Delhi','Noida','Gurugram'],
    availability_status = 'open_to_opportunities', willing_to_relocate = false, willing_to_travel = true,
    arrangement = 'on_site', preferred_roles = array['Interior contractor'],
    identity_verified = true, employment_verified = true
  where id = p7;
  update public.profiles set
    handle = 'seed-kabir', full_name = 'Kabir Singh',
    headline = 'Project controls lead — schedule and cost',
    about = 'Owns look-ahead planning for multi-contractor sites. Demonstration profile — not a real person.',
    occupation_mode = 'white_collar', current_organisation_id = o1, city = 'Noida', state = 'Uttar Pradesh', locality = 'Sector 62',
    languages = array['English','Hindi','Punjabi'], preferred_work_locations = array['Noida','Delhi'],
    availability_status = 'engaged', arrangement = 'on_site', preferred_roles = array['Project controls'],
    identity_verified = true, employment_verified = true
  where id = p8;
  update public.profiles set
    handle = 'seed-lakshmi', full_name = 'Lakshmi Reddy',
    headline = 'HSE officer for plant and campus work',
    about = 'Safety officer for occupied sites. Demonstration profile — not a real person.',
    occupation_mode = 'blue_collar', classification = 'regular_employee', current_organisation_id = o4,
    city = 'Visakhapatnam', state = 'Andhra Pradesh', locality = 'Gajuwaka',
    languages = array['Telugu','English','Hindi'], preferred_work_locations = array['Visakhapatnam','Hyderabad'],
    availability_status = 'open_to_jobs', willing_to_relocate = true, arrangement = 'on_site',
    preferred_roles = array['HSE officer'], identity_verified = true, trade_verified = true
  where id = p9;
  update public.profiles set
    handle = 'seed-priya', full_name = 'Priya Sharma',
    headline = 'Site documentation and snagging lead',
    about = 'Keeps site photo records, snag lists and handover files for interior and campus work. Demonstration profile — not a real person.',
    occupation_mode = 'freelancer', city = 'Jaipur', state = 'Rajasthan', locality = 'Malviya Nagar',
    languages = array['Hindi','English'], preferred_work_locations = array['Jaipur','Remote'],
    availability_status = 'open_to_opportunities', arrangement = 'remote', preferred_roles = array['Site documentation'],
    identity_verified = true
  where id = p10;

  insert into public.organisation_members (organisation_id, profile_id, role_title, department, member_kind, visibility)
  values
    (o1, p1, 'Design lead', 'Design', 'leadership', 'public'),
    (o1, p8, 'Project controls', 'Delivery', 'employee', 'public'),
    (o2, p2, 'Site engineer', 'Projects', 'employee', 'public'),
    (o3, p4, 'Principal', 'Studio', 'leadership', 'public'),
    (o3, p7, 'Fit-out contractor', 'Delivery', 'contract_professional', 'public'),
    (o4, p6, 'Welder', 'Crew', 'associated_skilled_worker', 'public'),
    (o4, p9, 'HSE officer', 'Safety', 'employee', 'public'),
    (o5, p3, 'Electrical supervisor', 'Operations', 'employee', 'public'),
    (o5, p5, 'Talent partner', 'People', 'leadership', 'public')
  on conflict do nothing;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'org_member', id from public.organisation_members where organisation_id in (o1,o2,o3,o4,o5,o6);

  insert into public.skills (id, name, category) values
    (s1, 'Interior design (demo)', 'design'),
    (s2, 'Site engineering', 'construction'),
    (s3, 'Electrical supervision', 'trades'),
    (s4, 'Architecture', 'design'),
    (s5, 'Talent acquisition', 'people'),
    (s6, 'Structural welding', 'trades'),
    (s7, 'Interior contracting', 'construction'),
    (s8, 'Project controls', 'delivery'),
    (s9, 'HSE', 'safety'),
    (s10, 'Site documentation (demo)', 'construction'),
    (s11, 'Revit', 'software'),
    (s12, 'Bar bending schedule', 'construction')
  on conflict (id) do nothing;
  perform public.mark_seed('skill', s1); perform public.mark_seed('skill', s2); perform public.mark_seed('skill', s3);
  perform public.mark_seed('skill', s4); perform public.mark_seed('skill', s5); perform public.mark_seed('skill', s6);
  perform public.mark_seed('skill', s7); perform public.mark_seed('skill', s8); perform public.mark_seed('skill', s9);
  perform public.mark_seed('skill', s10); perform public.mark_seed('skill', s11); perform public.mark_seed('skill', s12);

  insert into public.profile_skills (profile_id, skill_id, verification_level, rating) values
    (p1, s1, 'employer_verified', 5),
    (p2, s2, 'employer_verified', 5),
    (p3, s3, 'tatva_verified', 5),
    (p4, s4, 'certification_verified', 5),
    (p4, s11, 'self_declared', 4),
    (p5, s5, 'employer_verified', 4),
    (p6, s6, 'tatva_verified', 5),
    (p7, s7, 'community_endorsed', 4),
    (p8, s8, 'employer_verified', 5),
    (p9, s9, 'certification_verified', 5),
    (p10, s10, 'self_declared', 4),
    (p2, s12, 'employer_verified', 4)
  on conflict do nothing;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'profile_skill', id from public.profile_skills where profile_id in (p1,p2,p3,p4,p5,p6,p7,p8,p9,p10);

  insert into public.endorsements (profile_skill_id, endorser_id)
  select ps.id, p8 from public.profile_skills ps where ps.profile_id = p1 and ps.skill_id = s1
  on conflict do nothing;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'endorsement', id from public.endorsements where endorser_id in (p1,p2,p3,p4,p5,p6,p7,p8,p9,p10);

  insert into public.profile_certifications (profile_id, name, issuer, issue_date, category, verification_state, public_visible)
  values
    (p3, 'Supervisory electrical competency', 'State licensing board (demo)', '2022-03-01', 'licence', 'verified', true),
    (p6, 'Structural welding qualification', 'Industrial training institute (demo)', '2021-11-12', 'safety', 'verified', true),
    (p9, 'NEBOSH General Certificate (demo label)', 'Training partner (demo)', '2023-06-20', 'safety', 'verified', true),
    (p4, 'Council of Architecture registration (demo)', 'Professional body (demo)', '2018-01-15', 'professional_qualification', 'verified', true)
  ;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'certification', id from public.profile_certifications where profile_id in (p1,p2,p3,p4,p5,p6,p7,p8,p9,p10);

  insert into public.professional_experiences (profile_id, title, organisation_id, organisation_name_text, location_label, start_date, end_date, source, responsibilities)
  values
    (p1, 'Interior designer', o1, 'Meridian Axis Infra', 'Bengaluru', '2022-02-01', null, 'organisation_verified', array['Workplace layouts','Fit-out drawings']),
    (p2, 'Site engineer', o2, 'Coastal Grid Erectors', 'Mumbai', '2020-08-01', null, 'organisation_verified', array['Look-ahead planning','Contractor coordination']),
    (p3, 'Electrical supervisor', o5, 'Dakshin Operations', 'Hyderabad', '2019-04-01', null, 'organisation_verified', array['Crew briefing','Permit to work']),
    (p4, 'Principal architect', o3, 'Lumen Atelier', 'Pune', '2016-05-01', null, 'self_declared', array['Workplace programmes','Adaptive reuse']),
    (p6, 'Structural welder', o4, 'Narmada Crew Staffing', 'Ahmedabad', '2018-01-01', null, 'organisation_verified', array['Shop and site welding'])
  ;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'experience', id from public.professional_experiences where profile_id in (p1,p2,p3,p4,p5,p6,p7,p8,p9,p10);

  insert into public.network_projects (id, slug, name, summary, project_type, status, city, state, locality, client_organisation_id, main_contractor_id, verified, start_date, end_date)
  values
    (pr1, 'whitefield-campus-expansion', 'Whitefield campus expansion', 'Workplace campus block: structure, campus electrical and the workplace programme. Demonstration project.', 'campus', 'in_progress', 'Bengaluru', 'Karnataka', 'Whitefield', o1, o2, true, '2025-01-15', null),
    (pr2, 'vashi-transit-deck', 'Vashi transit deck', 'Steel deck package beside a transit node. Demonstration project.', 'transit', 'completed', 'Mumbai', 'Maharashtra', 'Vashi', o1, o2, true, '2023-03-01', '2024-11-30'),
    (pr3, 'kalyani-workplace-refresh', 'Kalyani workplace refresh', 'Interior refresh for a design studio. Demonstration project.', 'interior', 'handover', 'Pune', 'Maharashtra', 'Kalyani Nagar', o3, o3, true, '2024-06-01', '2025-02-28'),
    (pr4, 'chakan-component-line', 'Chakan component line', 'Prefabrication line commissioning. Demonstration project.', 'plant', 'in_progress', 'Pune', 'Maharashtra', 'Chakan', o6, o4, true, '2025-09-01', null)
  on conflict (id) do nothing;
  perform public.mark_seed('project', pr1);
  perform public.mark_seed('project', pr2);
  perform public.mark_seed('project', pr3);
  perform public.mark_seed('project', pr4);

  insert into public.project_organisations (project_id, organisation_id, role, scope)
  values
    (pr1, o1, 'client', 'Developer'),
    (pr1, o2, 'main_contractor', 'Structure'),
    (pr1, o5, 'vendor', 'Electrical operations'),
    (pr2, o1, 'client', 'Developer'),
    (pr2, o2, 'main_contractor', 'Steel deck'),
    (pr3, o3, 'consultant', 'Design'),
    (pr4, o6, 'client', 'Manufacturer'),
    (pr4, o4, 'vendor', 'Crew supply')
  on conflict do nothing;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'project_org', id from public.project_organisations where project_id in (pr1,pr2,pr3,pr4);

  insert into public.project_contributors (project_id, profile_id, organisation_id, role_title, contribution, opted_in)
  values
    (pr1, p1, o1, 'Design lead', 'Workplace programme', true),
    (pr1, p8, o1, 'Controls', 'Look-ahead', true),
    (pr1, p3, o5, 'Electrical supervisor', 'Campus electrical', true),
    (pr2, p2, o2, 'Site engineer', 'Deck package', true),
    (pr2, p6, o4, 'Welder', 'Site welding', true),
    (pr3, p4, o3, 'Architect', 'Refresh design', true),
    (pr3, p7, o3, 'Contractor', 'Fit-out', true),
    (pr4, p9, o4, 'HSE officer', 'Line safety', true)
  on conflict do nothing;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'contributor', id from public.project_contributors where project_id in (pr1,pr2,pr3,pr4);

  insert into public.job_posts (id, organisation_id, recruiter_profile_id, title, city, state, locality, employment_type, experience_label, salary_label, skills, description, responsibilities, requirements, easy_apply)
  values
    (job1, o1, p5, 'Senior interior designer — workplace fit-outs', 'Bengaluru', 'Karnataka', 'Whitefield', 'permanent', '5+ years', 'Salary on request', array['Interior design'], 'Lead the interior design of workplace fit-outs on campus blocks, from layouts to handover drawings. Demonstration job.', array['Plan layouts and finishes','Coordinate fit-out drawings with the site team'], array['Portfolio of workplace fit-outs'], true),
    (job2, o2, p2, 'Site engineer — steel', 'Mumbai', 'Maharashtra', 'Vashi', 'contract', '3+ years', 'Contract rate', array['Site engineering'], 'Own a steel package. Demonstration job.', array['Coordinate erection'], array['Site experience'], false),
    (job3, o5, p5, 'Electrical supervisor', 'Hyderabad', 'Telangana', 'HITEC City', 'permanent', '4+ years', 'Salary on request', array['Electrical supervision'], 'Lead campus electrical crews. Demonstration job.', array['Permits and briefing'], array['Supervisory licence'], true),
    (job4, o3, p4, 'Interior architect', 'Pune', 'Maharashtra', 'Kalyani Nagar', 'permanent', '4+ years', 'Salary on request', array['Architecture'], 'Workplace interiors. Demonstration job.', array['Draw and coordinate'], array['Portfolio'], false),
    (job5, o4, p5, 'HSE officer', 'Ahmedabad', 'Gujarat', 'Naroda', 'permanent', '3+ years', 'Salary on request', array['HSE'], 'Crew safety partner. Demonstration job.', array['Briefings and observation'], array['Recognised safety certificate'], true)
  on conflict (id) do nothing;
  perform public.mark_seed('job', job1); perform public.mark_seed('job', job2); perform public.mark_seed('job', job3);
  perform public.mark_seed('job', job4); perform public.mark_seed('job', job5);

  insert into public.gig_posts (id, organisation_id, title, site_name, project_id, trade, shift_label, pay_label, distance_km, start_label, seats, duration, description)
  values
    (gig1, o4, 'Night welding crew', 'Chakan component line', pr4, 'Welding', '20:00–04:00', 'Shift rate on request', 12, 'Next Monday', 6, '1_week', 'Demonstration gig for a prefabrication line.'),
    (gig2, o5, 'Campus electrical shutdown support', 'Whitefield campus', pr1, 'Electrical', 'Day shift', 'Day rate on request', 8, 'This Saturday', 4, '1_day', 'Demonstration gig for an occupied campus.'),
    (gig3, o2, 'Deck bolt-up crew', 'Vashi transit deck', pr2, 'Steel erection', 'Day shift', 'Shift rate on request', 5, 'Completed demo window', 8, '3_days', 'Demonstration gig.'),
    (gig4, o3, 'Joinery installers', 'Kalyani workplace refresh', pr3, 'Interiors', 'Day shift', 'Day rate on request', 3, 'Handover week', 3, '1_week', 'Demonstration gig.')
  on conflict (id) do nothing;
  perform public.mark_seed('gig', gig1); perform public.mark_seed('gig', gig2); perform public.mark_seed('gig', gig3); perform public.mark_seed('gig', gig4);

  insert into public.job_applications (job_id, profile_id, status) values
    (job1, p10, 'submitted'), (job3, p3, 'submitted'), (job5, p9, 'submitted')
  on conflict do nothing;
  insert into public.gig_applications (gig_id, profile_id, status) values
    (gig1, p6, 'submitted'), (gig2, p3, 'submitted')
  on conflict do nothing;

  insert into public.organisation_services (organisation_id, name, description, locations, pricing_model)
  values
    (o2, 'Structural steel erection', 'Erection crews and equipment. Demonstration service.', array['Mumbai','Pune'], 'project'),
    (o3, 'Workplace design', 'Interior and architecture packages. Demonstration service.', array['Pune','Mumbai'], 'retainer'),
    (o4, 'Skilled crew supply', 'Welders, electricians, HSE. Demonstration service.', array['Ahmedabad','Surat'], 'shift'),
    (o5, 'Campus electrical operations', 'Occupied-site electrical. Demonstration service.', array['Chennai','Hyderabad'], 'annual')
  ;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'service', id from public.organisation_services where organisation_id in (o1,o2,o3,o4,o5,o6);

  insert into public.organisation_credentials (organisation_id, name, category, verification_state, public_visible, expiry_label)
  values
    (o2, 'Contractor safety rating (demo)', 'safety', 'verified', true, '2027'),
    (o4, 'Staffing licence (demo)', 'licence', 'verified', true, '2026'),
    (o5, 'Facilities operations certificate (demo)', 'operations', 'pending', true, null)
  ;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'org_credential', id from public.organisation_credentials where organisation_id in (o1,o2,o3,o4,o5,o6);

  insert into public.reviews (organisation_id, project_id, reviewer_profile_id, reviewer_name, reviewer_role, relationship, rating, body)
  values
    (o2, pr2, p8, 'Kabir Singh', 'Project controls', 'verified_client', 4.5, 'Deck package closed on the agreed sequence. Demonstration review.'),
    (o3, pr3, p1, 'Ananya Iyer', 'Design lead', 'verified_client', 5, 'Clear drawings and calm site coordination. Demonstration review.')
  ;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'review', id from public.reviews where organisation_id in (o1,o2,o3,o4,o5,o6);

  insert into public.recommendations (from_profile_id, to_profile_id, relationship, body)
  values
    (p8, p1, 'Worked together on Whitefield campus', 'Ananya kept the fit-out drawings and the site look-ahead in step. Demonstration recommendation.'),
    (p2, p6, 'Same steel package', 'Arjun showed up prepared and left a clean joint. Demonstration recommendation.'),
    (p5, p3, 'Campus operations', 'Fatima ran occupied-site electrical without drama. Demonstration recommendation.')
  ;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'recommendation', id from public.recommendations where from_profile_id in (p1,p2,p3,p4,p5,p6,p7,p8,p9,p10);

  insert into public.connections (requester_id, addressee_id, status)
  values
    (p1, p2, 'accepted'), (p1, p4, 'accepted'), (p1, p8, 'accepted'),
    (p2, p6, 'accepted'), (p3, p5, 'accepted'), (p3, p9, 'accepted'),
    (p4, p7, 'accepted'), (p8, p10, 'pending'), (p6, p9, 'accepted')
  on conflict do nothing;
  insert into public.follows (follower_id, person_id) values
    (p1, p4), (p1, p8), (p10, p1), (p5, p3), (p2, p6)
  on conflict do nothing;
  insert into public.follows (follower_id, organisation_id) values
    (p1, o2), (p4, o1), (p10, o3)
  on conflict do nothing;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'follow', id from public.follows where follower_id in (p1,p2,p3,p4,p5,p6,p7,p8,p9,p10);

  insert into public.posts (id, post_type, author_profile_id, author_organisation_id, body, linked_project_id, created_at)
  values
    (post1, 'update', p1, null, 'Signed off the reception and wayfinding layouts for the Whitefield campus. Demonstration post.', pr1, now() - interval '2 days'),
    (post2, 'site_progress', p2, null, 'Transit deck bolt-up closed on the last grid. Demonstration post.', pr2, now() - interval '5 days'),
    (post3, 'skill_achievement', p3, null, 'Completed occupied-site electrical briefing with the campus team. Demonstration post.', pr1, now() - interval '1 day'),
    (post4, 'case_study', p4, null, 'Workplace refresh handed over with a smaller furniture set. Demonstration post.', pr3, now() - interval '8 days'),
    (post5, 'gig_requirement', null, o4, 'Need a night welding crew next week at Chakan. Demonstration post.', pr4, now() - interval '12 hours'),
    (post6, 'hiring', null, o5, 'Hiring an electrical supervisor for Hyderabad campus operations. Demonstration post.', null, now() - interval '3 days'),
    (post7, 'project_milestone', p8, null, 'Look-ahead locked for Whitefield block B. Demonstration post.', pr1, now() - interval '6 days'),
    (post8, 'certification', p9, null, 'Safety certificate renewed for plant work. Demonstration post.', pr4, now() - interval '10 days')
  on conflict (id) do nothing;
  perform public.mark_seed('post', post1); perform public.mark_seed('post', post2); perform public.mark_seed('post', post3);
  perform public.mark_seed('post', post4); perform public.mark_seed('post', post5); perform public.mark_seed('post', post6);
  perform public.mark_seed('post', post7); perform public.mark_seed('post', post8);

  insert into public.comments (post_id, author_profile_id, body, created_at) values
    (post1, p8, 'The wayfinding drawings match the block B look-ahead. Demonstration comment.', now() - interval '1 day'),
    (post1, p10, 'Reception signage can go in after the paint snags close. Demonstration comment.', now() - interval '20 hours'),
    (post2, p6, 'Grid 12 was clean when we left. Demonstration comment.', now() - interval '4 days'),
    (post2, p1, 'Good to see the last grid closed. Demonstration comment.', now() - interval '4 days'),
    (post3, p5, 'Campus team confirmed the briefing window. Demonstration comment.', now() - interval '10 hours'),
    (post4, p7, 'Joinery set arrived in one load. Demonstration comment.', now() - interval '7 days'),
    (post5, p6, 'I can take the first three nights. Demonstration comment.', now() - interval '8 hours'),
    (post6, p3, 'Sharing with licensed supervisors in Hyderabad. Demonstration comment.', now() - interval '2 days'),
    (post7, p2, 'Steel package can meet that look-ahead. Demonstration comment.', now() - interval '5 days'),
    (post8, p6, 'We will keep the same briefing time. Demonstration comment.', now() - interval '9 days')
  ;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'comment', id from public.comments where post_id in (post1,post2,post3,post4,post5,post6,post7,post8);

  insert into public.post_reactions (post_id, profile_id, kind) values
    (post1, p8, 'like'), (post1, p10, 'like'), (post1, p4, 'like'),
    (post2, p1, 'like'), (post2, p6, 'like'), (post3, p5, 'like'),
    (post5, p6, 'like'), (post6, p3, 'like'), (post7, p2, 'like')
  on conflict do nothing;
  insert into public.seed_manifest (entity_kind, entity_id)
  select 'reaction', id from public.post_reactions where post_id in (post1,post2,post3,post4,post5,post6,post7,post8);

  insert into public.conversations (id, kind, title) values
    (conv1, 'person', 'Whitefield look-ahead')
  on conflict (id) do nothing;
  insert into public.conversation_members (conversation_id, profile_id) values
    (conv1, p1), (conv1, p8)
  on conflict do nothing;
  insert into public.messages (conversation_id, sender_id, body, created_at) values
    (conv1, p8, 'Block B look-ahead is in the shared folder. Demonstration message.', now() - interval '2 days'),
    (conv1, p1, 'I will mark the fit-out drawings that still need site measurements. Demonstration message.', now() - interval '1 day');

  insert into public.notifications (profile_id, kind, title, body, href)
  values
    (p1, 'comment', 'Kabir commented on your update', 'Demonstration notification.', '/feed'),
    (p6, 'gig', 'Night welding crew was posted', 'Demonstration notification.', '/gigs')
  ;
  insert into public.profile_views (viewed_profile_id, viewer_profile_id, created_at) values
    (p1, p10, now() - interval '3 hours'),
    (p3, p5, now() - interval '1 day'),
    (p6, p2, now() - interval '5 hours')
  ;
  insert into public.saved_items (profile_id, entity_kind, entity_id) values
    (p3, 'job', job3),
    (p6, 'gig', gig1)
  on conflict do nothing;
  insert into public.verification_requests (profile_id, kind, status) values
    (p10, 'identity', 'pending')
  ;
end;
$$;

-- 2. Marketplace seed without the placeholder video and websites.
create or replace function public.seed_identiti_marketplace()
returns void
language plpgsql
security definer
set search_path = public, auth, extensions
as $$
declare
  exec_id uuid := 'a0000000-0000-4000-8000-000000000011';
  carpenter_id uuid := 'a0000000-0000-4000-8000-000000000012';
  aurum_id uuid := 'b0000000-0000-4000-8000-000000000007';
  stone_id uuid := 'b0000000-0000-4000-8000-000000000008';
  sobha_id uuid := 'c0000000-0000-4000-8000-000000000005';
  villa_id uuid := 'c0000000-0000-4000-8000-000000000006';
  prod1 uuid := 'd1000000-0000-4000-8000-000000000001';
  prod2 uuid := 'd1000000-0000-4000-8000-000000000002';
  prod3 uuid := 'd1000000-0000-4000-8000-000000000003';
begin
  perform public.seed_auth_user(exec_id, 'seed-aditi@tatva.example', 'Aditi Menon', 'seed-aditi');
  perform public.seed_auth_user(carpenter_id, 'seed-ramesh@tatva.example', 'Ramesh Kulkarni', 'seed-ramesh');
  perform public.mark_seed('profile', exec_id);
  perform public.mark_seed('profile', carpenter_id);

  insert into public.organisations (
    id, slug, name, tagline, about, organisation_type, passport_kind, industry, city, state, locality,
    founded_year, team_size_label, website, created_by, legal_entity_name, gstin, gst_verified, kyc_verified,
    typical_value_min_inr, typical_value_max_inr, delivery_slots, design_lead_weeks, active_cities,
    design_capability, execution_capability, capability_chips, category_label, serving_regions,
    average_rating, verified_review_count
  ) values
    (
      aurum_id, 'aurum-habitat', 'Aurum Habitat', 'Turnkey interiors for homes that must last',
      'Demonstration service brand. Interior design and execution for apartments and villas. Not a live contractor listing.',
      'service_provider', 'service_brand', 'Interiors', 'Bengaluru', 'Karnataka', 'Indiranagar',
      2016, '50-200', null, exec_id, 'Aurum Habitat Private Limited (demo)',
      '29AAAAA0000A1Z5', true, true, 1500000, 18000000, 3, 4, 4, true, true,
      array['Turnkey interiors','Villa interiors','Material specification','Site QC'],
      'Interior contractor', 'Bengaluru, Mysuru, Hyderabad', 4.6, 18
    ),
    (
      stone_id, 'nandi-surfaces', 'Nandi Surfaces', 'Stone and tile for wet areas and facades',
      'Demonstration product brand. Natural stone and porcelain for residential interiors. Not a live catalogue.',
      'manufacturer', 'product_brand', 'Materials', 'Bengaluru', 'Karnataka', 'Peenya',
      2004, '200-500', null, exec_id, 'Nandi Surfaces Private Limited (demo)',
      '29BBBBB0000B1Z5', true, true, null, null, null, null, 6, false, false,
      array['Porcelain','Natural stone','Wet-area systems'],
      'Material brand', 'South India', 4.4, 9
    )
  on conflict (id) do nothing;
  perform public.mark_seed('organisation', aurum_id);
  perform public.mark_seed('organisation', stone_id);

  update public.profiles set
    handle = 'seed-aditi', full_name = 'Aditi Menon',
    headline = 'Interiors director — villas and premium apartments',
    about = 'Leads design and delivery for turnkey homes. Demonstration profile — not a real person.',
    occupation_mode = 'white_collar', professional_title = 'designer',
    current_organisation_id = aurum_id, city = 'Bengaluru', state = 'Karnataka', locality = 'Indiranagar',
    languages = array['English','Kannada','Hindi'], preferred_work_locations = array['Bengaluru','Hyderabad'],
    availability_status = 'open_to_opportunities', arrangement = 'hybrid',
    preferred_roles = array['Interiors director'],
    identity_verified = true, employment_verified = true
  where id = exec_id;

  update public.profiles set
    handle = 'seed-ramesh', full_name = 'Ramesh Kulkarni',
    headline = 'Carpenter — joinery and site finishing',
    about = 'Site carpenter for wardrobes, panelling and door frames. Demonstration profile — not a real person.',
    occupation_mode = 'blue_collar', professional_title = 'skilled_trade', classification = 'gig_spot_worker',
    current_organisation_id = aurum_id, city = 'Bengaluru', state = 'Karnataka', locality = 'Mahadevapura',
    languages = array['Kannada','Hindi','English'], preferred_work_locations = array['Bengaluru'],
    availability_status = 'open_to_gigs', arrangement = 'on_site',
    preferred_roles = array['Carpenter'],
    identity_verified = true, trade_verified = true
  where id = carpenter_id;

  insert into public.network_projects (
    id, slug, name, summary, project_type, status, city, state, locality,
    client_organisation_id, main_contractor_id, verified, start_date, end_date,
    size_label, value_label, duration_label, youtube_url, youtube_duration, qc_notes, testimonial,
    customer_verified, cover_image_url
  ) values
    (
      sobha_id, 'sarjapur-tower-residence', 'Sarjapur Tower Residence',
      'Apartment interiors for a Bengaluru tower. Labelled sample data.',
      'interior', 'completed', 'Bengaluru', 'Karnataka', 'Sarjapur',
      aurum_id, aurum_id, true, '2024-01-10', '2024-11-20',
      '3 BHK · 1,860 sq ft', '₹42L interiors', '10 months',
      null, null,
      'Wet-area waterproofing photographed before tile. Demonstration QC note.',
      'Handover was on the agreed week. Demonstration testimonial.',
      true, null
    ),
    (
      villa_id, 'courtyard-villa', 'Courtyard Villa',
      'Villa interiors with courtyard joinery. Labelled sample data.',
      'villa', 'completed', 'Bengaluru', 'Karnataka', 'Whitefield',
      aurum_id, aurum_id, true, '2023-02-01', '2024-03-15',
      'Villa · 4,200 sq ft', '₹1.1Cr interiors', '13 months',
      null, null,
      'Teak moisture checks logged before polish. Demonstration QC note.',
      'The courtyard joinery is what we hired them for. Demonstration testimonial.',
      true, null
    )
  on conflict (id) do nothing;
  perform public.mark_seed('project', sobha_id);
  perform public.mark_seed('project', villa_id);

  insert into public.project_contributors (project_id, profile_id, organisation_id, role_title, contribution, opted_in)
  values
    (sobha_id, exec_id, aurum_id, 'Interiors director', 'Design and handover', true),
    (villa_id, exec_id, aurum_id, 'Interiors director', 'Villa programme', true),
    (villa_id, carpenter_id, aurum_id, 'Carpenter', 'Joinery and panelling', true)
  on conflict do nothing;

  insert into public.organisation_performance (organisation_id, on_time_pct, quality_rating, completed_projects, ongoing_projects, verification_state)
  values (aurum_id, 92, 4.6, 28, 4, 'self_declared')
  on conflict (organisation_id) do nothing;

  insert into public.organisation_strengths (organisation_id, title, metric_label, body)
  values
    (aurum_id, 'Material specification', '18 verified reviews mention this', 'Demonstration strength copied from labelled reviews.'),
    (aurum_id, 'Site finishing', 'QC notes on both featured projects', 'Demonstration strength. Not a live rating feed.')
  on conflict do nothing;

  -- No organisation_videos row: the demonstration has no real showreel to point at.

  insert into public.organisation_ai_review_settings (organisation_id, ai_review_source, ai_review_enabled, minimum_source_count)
  values
    (aurum_id, 'vantage_forum', true, 5),
    (stone_id, 'google_reviews', true, 5)
  on conflict (organisation_id) do nothing;

  insert into public.organisation_ai_reviews (
    organisation_id, source_label, source_kind, overall_sentiment_pct, strengths, concerns, themes,
    brand_response_rate, source_count, date_range_label, confidence_label, summary, source_href
  ) values
    (
      aurum_id, 'Source: Vantage Forum discussions', 'vantage_forum', 81,
      array['Material honesty','Site presence'], array['Lead time on imported stone'],
      array['Handover','Joinery'], 0.7, 12, 'Jan–Aug 2026', 'medium',
      'Demonstration AI pulse from labelled forum excerpts. Buyers praise site presence and material honesty. Lead times on imported stone come up often. This is not a live scrape.',
      '/forums'
    ),
    (
      stone_id, 'Source: Google Reviews', 'google_reviews', 74,
      array['Shade matching'], array['Crate damage'],
      array['Delivery'], 0.4, 2, '2026', 'low',
      'Stored demonstration summary. Public profile will hide this until the evidence threshold is met.',
      null
    )
  on conflict (organisation_id) do nothing;

  insert into public.brand_products (
    id, organisation_id, slug, name, application_family, category, description, indicative_price_label, warranty_label, unit_label
  ) values
    (prod1, stone_id, 'kota-honed-slab', 'Kota honed slab', 'Flooring', 'Natural stone', 'Demonstration Kota slab for wet-area floors.', 'Indicative ₹180 / sq ft', '1 year shade', 'sq ft'),
    (prod2, stone_id, 'matte-porcelain-600', 'Matte porcelain 600', 'Flooring', 'Porcelain', 'Demonstration porcelain for apartments.', 'Indicative ₹95 / sq ft', '5 year wear', 'sq ft'),
    (prod3, stone_id, 'fluted-cladding', 'Fluted cladding', 'Walls', 'Porcelain', 'Demonstration cladding for courtyards and feature walls.', 'Indicative ₹240 / sq ft', '5 year wear', 'sq ft')
  on conflict (id) do nothing;

  insert into public.supervisor_reviews (profile_id, reviewer_name, reviewer_designation, company_name, verified_relationship, quality_rating, body)
  values (carpenter_id, 'Aditi Menon', 'Interiors director', 'Aurum Habitat (demo)', true, 4.7, 'Demonstration supervisor review. Site finishing was consistent on the villa package.')
  on conflict do nothing;

  insert into public.skill_passport_facts (profile_id, skill_name, proficiency, years_experience, verified_projects, tools_owned)
  values (carpenter_id, 'Site carpentry', 'advanced', 11, 2, array['Circular saw','Router','Domino'])
  on conflict do nothing;

  insert into public.forum_entity_links (entity_type, entity_id, brand_id, status)
  values
    ('service_brand', aurum_id, aurum_id, 'pending'),
    ('product_brand', stone_id, stone_id, 'pending')
  on conflict do nothing;
end;
$$;

-- 3. Network seed without the placeholder websites.
create or replace function public.seed_identiti_network()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  people uuid[];
  cities text[] := array['Bengaluru','Chennai','Hyderabad','Mumbai','Pune','Delhi','Kochi','Ahmedabad','Jaipur','Lucknow'];
  states text[] := array['Karnataka','Tamil Nadu','Telangana','Maharashtra','Maharashtra','Delhi','Kerala','Gujarat','Rajasthan','Uttar Pradesh'];
  trades text[] := array['Civil works','Interiors','MEP','Stone and tile','Lighting','Furniture','Electrical','Plumbing','HVAC','Facade'];
  roles text[] := array['Site engineer','Interior designer','Project manager','Quantity surveyor','MEP coordinator','Procurement lead','Architect','Supervisor'];
  entry_types text[] := array['Execution Update','Procurement Insight','Labor Update','Milestone'];
  n_orgs int := 45;
  n_projects int := 40;
  n_jobs int := 30;
  n_gigs int := 30;
  n_journals int := 12;
  n_posts int := 48;
  i int;
  org_id uuid;
  project_id uuid;
  journal_id uuid;
  entry_id uuid;
  owner_id uuid;
  client_id uuid;
  contractor_id uuid;
  kind text;
  org_type text;
  city text;
  region text;
  org_slug text;
  service_id uuid;
  w int;
begin
  people := array(
    select m.entity_id
    from public.seed_manifest m
    where m.entity_kind = 'profile'
    order by m.entity_id
  );
  if coalesce(array_length(people, 1), 0) < 2 then
    raise exception 'seed_identiti_network requires the existing demonstration profiles. Run seed_demo_data() first. This function does not create auth users.';
  end if;

  delete from public.seed_manifest where entity_id in (select id from public.site_journals where slug like 'demo-net-%');
  delete from public.site_journals where slug like 'demo-net-%';
  delete from public.seed_manifest where entity_id in (select id from public.posts where body like 'Demonstration network post.%');
  delete from public.posts where body like 'Demonstration network post.%';
  delete from public.seed_manifest where entity_id in (select id from public.job_posts where title like 'Demonstration role:%');
  delete from public.job_posts where title like 'Demonstration role:%';
  delete from public.seed_manifest where entity_id in (select id from public.gig_posts where title like 'Demonstration gig:%');
  delete from public.gig_posts where title like 'Demonstration gig:%';
  delete from public.seed_manifest where entity_id in (select id from public.network_projects where slug like 'demo-net-%');
  delete from public.network_projects where slug like 'demo-net-%';
  delete from public.seed_manifest where entity_id in (
    select s.id from public.organisation_services s
    join public.organisations o on o.id = s.organisation_id
    where o.slug like 'demo-net-%'
  );
  delete from public.seed_manifest where entity_id in (select id from public.organisations where slug like 'demo-net-%');
  delete from public.organisations where slug like 'demo-net-%';

  for i in 1..n_orgs loop
    org_id := ('b2100000-0000-4000-8000-' || lpad(to_hex(i), 12, '0'))::uuid;
    owner_id := people[1 + ((i - 1) % array_length(people, 1))];
    city := cities[1 + ((i - 1) % array_length(cities, 1))];
    region := states[1 + ((i - 1) % array_length(states, 1))];
    if i <= 15 then
      kind := 'service_brand';
      org_type := 'service_provider';
      org_slug := 'demo-net-service-' || i;
    elsif i <= 30 then
      kind := 'product_brand';
      org_type := 'manufacturer';
      org_slug := 'demo-net-product-' || i;
    else
      kind := 'other';
      org_type := 'general_contractor';
      org_slug := 'demo-net-company-' || i;
    end if;

    insert into public.organisations (
      id, slug, name, tagline, about, organisation_type, passport_kind, industry, city, state,
      founded_year, team_size_label, website, created_by, category_label, serving_regions
    ) values (
      org_id,
      org_slug,
      case kind
        when 'service_brand' then 'Demonstration studio ' || i || ' — ' || city
        when 'product_brand' then 'Demonstration materials ' || i || ' — ' || trades[1 + ((i - 1) % 10)]
        else 'Demonstration contractor ' || i || ' — ' || city
      end,
      'Fictional ' || replace(kind, '_', ' ') || ' for the IDENTITI demonstration network.',
      'Demonstration organisation. Fictional record for the public network. Not a live company, not verified, and not a customer.',
      org_type,
      kind,
      trades[1 + ((i - 1) % 10)],
      city,
      region,
      2008 + (i % 12),
      case when i % 3 = 0 then '50-200' when i % 3 = 1 then '10-50' else '200-500' end,
      null,
      owner_id,
      trades[1 + ((i - 1) % 10)],
      city || ', ' || region
    );

    perform public.mark_seed('organisation', org_id);

    service_id := ('b2200000-0000-4000-8000-' || lpad(to_hex(i), 12, '0'))::uuid;
    insert into public.organisation_services (id, organisation_id, name, description, locations, pricing_model)
    values (
      service_id,
      org_id,
      trades[1 + ((i - 1) % 10)] || ' — demonstration offering',
      'Demonstration service. Describes a fictional offering in ' || city || '. Not a quote and not a Vertex package.',
      array[city],
      'Quoted per project (demonstration)'
    );
    perform public.mark_seed('service', service_id);

    insert into public.organisation_members (organisation_id, profile_id, role_title, member_kind, visibility)
    values (org_id, owner_id, 'Demonstration member', 'leadership', 'public')
    on conflict (organisation_id, profile_id) do nothing;
  end loop;

  for i in 1..n_projects loop
    project_id := ('c2100000-0000-4000-8000-' || lpad(to_hex(i), 12, '0'))::uuid;
    client_id := ('b2100000-0000-4000-8000-' || lpad(to_hex(1 + ((i - 1) % n_orgs)), 12, '0'))::uuid;
    contractor_id := ('b2100000-0000-4000-8000-' || lpad(to_hex(1 + (i % n_orgs)), 12, '0'))::uuid;
    city := cities[1 + ((i - 1) % array_length(cities, 1))];
    insert into public.network_projects (
      id, slug, name, summary, project_type, status, city, state,
      client_organisation_id, main_contractor_id, verified
    ) values (
      project_id,
      'demo-net-project-' || i,
      'Demonstration project ' || i || ' — ' || city || ' ' || trades[1 + ((i - 1) % 10)],
      'Demonstration project. Fictional delivered-work record in ' || city || '. Not a Vertex site and not a verified credential.',
      trades[1 + ((i - 1) % 10)],
      case when i % 3 = 0 then 'completed' when i % 3 = 1 then 'in_progress' else 'handover' end,
      city,
      states[1 + ((i - 1) % 10)],
      client_id,
      contractor_id,
      false
    );
    perform public.mark_seed('project', project_id);
  end loop;

  for i in 1..n_jobs loop
    org_id := ('b2100000-0000-4000-8000-' || lpad(to_hex(1 + ((i - 1) % n_orgs)), 12, '0'))::uuid;
    owner_id := people[1 + ((i - 1) % array_length(people, 1))];
    insert into public.job_posts (
      id, organisation_id, recruiter_profile_id, title, city, state, employment_type,
      experience_label, salary_label, skills, description, responsibilities, requirements, easy_apply
    ) values (
      ('f2100000-0000-4000-8000-' || lpad(to_hex(i), 12, '0'))::uuid,
      org_id,
      owner_id,
      'Demonstration role: ' || roles[1 + ((i - 1) % array_length(roles, 1))] || ' — ' || cities[1 + ((i - 1) % 10)],
      cities[1 + ((i - 1) % 10)],
      states[1 + ((i - 1) % 10)],
      (array['permanent','contract','part_time','temporary','internship'])[1 + ((i - 1) % 5)],
      (1 + (i % 8)) || '–' || (3 + (i % 8)) || ' years',
      'Demonstration band',
      array[trades[1 + ((i - 1) % 10)], roles[1 + ((i - 1) % 8)]],
      'Demonstration job. Fictional listing. Real applications are refused because the organisation is demonstration data.',
      array['Read the demonstration brief', 'Walk the fictional site with the team'],
      array['Relevant trade experience', 'Willingness to work in ' || cities[1 + ((i - 1) % 10)]],
      true
    );
    perform public.mark_seed('job', ('f2100000-0000-4000-8000-' || lpad(to_hex(i), 12, '0'))::uuid);
  end loop;

  for i in 1..n_gigs loop
    org_id := ('b2100000-0000-4000-8000-' || lpad(to_hex(1 + ((i * 3) % n_orgs)), 12, '0'))::uuid;
    project_id := ('c2100000-0000-4000-8000-' || lpad(to_hex(1 + ((i - 1) % n_projects)), 12, '0'))::uuid;
    insert into public.gig_posts (
      id, organisation_id, title, site_name, project_id, trade, shift_label, pay_label,
      start_label, seats, duration, description
    ) values (
      ('a2100000-0000-4000-8000-' || lpad(to_hex(i), 12, '0'))::uuid,
      org_id,
      'Demonstration gig: ' || trades[1 + ((i - 1) % 10)] || ' crew — ' || cities[1 + ((i - 1) % 10)],
      'Demonstration site ' || i,
      project_id,
      trades[1 + ((i - 1) % 10)],
      case when i % 2 = 0 then 'Day shift' else 'General shift' end,
      'Demonstration pay label',
      'Next demonstration window',
      2 + (i % 5),
      (array['1_day','3_days','1_week','project'])[1 + ((i - 1) % 4)],
      'Demonstration gig. Fictional short-term work. Not staffing and not a Vertex hire.'
    );
    perform public.mark_seed('gig', ('a2100000-0000-4000-8000-' || lpad(to_hex(i), 12, '0'))::uuid);
  end loop;

  for i in 1..n_journals loop
    journal_id := ('d2100000-0000-4000-8000-' || lpad(to_hex(i), 12, '0'))::uuid;
    owner_id := people[1 + ((i - 1) % array_length(people, 1))];
    city := cities[1 + ((i - 1) % 10)];
    insert into public.site_journals (
      id, slug, title, description, project_type, city, region, budget_range,
      timeline_start_date, status, health_status, owner_id, tags, visibility, moderation_status
    ) values (
      journal_id,
      'demo-net-journal-' || i,
      'Demonstration journal ' || i || ' — ' || city,
      'Demonstration site journal. Fictional weekly diary. Not a verified project and not a Vertex site record.',
      trades[1 + ((i - 1) % 10)],
      city,
      states[1 + ((i - 1) % 10)],
      'Demonstration range',
      date '2026-01-06' + ((i - 1) * 7),
      'published',
      (array['stable','watch_procurement','delay_risk','stabilized'])[1 + ((i - 1) % 4)],
      owner_id,
      array['demonstration', trades[1 + ((i - 1) % 10)]],
      'public',
      'clean'
    );
    perform public.mark_seed('journal', journal_id);
    insert into public.site_journal_contributors (journal_id, profile_id, role)
    values (journal_id, owner_id, 'Demonstration owner')
    on conflict do nothing;

    for w in 1..4 loop
      insert into public.site_journal_entries (
        id, journal_id, week_number, entry_type, title, content,
        location_city, location_region, risk_level, created_by
      ) values (
        ('d2200000-0000-4000-8000-' || lpad(to_hex((i - 1) * 4 + w), 12, '0'))::uuid,
        journal_id,
        w,
        entry_types[w],
        'Demonstration week ' || w,
        'Demonstration field update for ' || city || ', week ' || w || '. Written only from this fictional diary. No costs, people or outcomes beyond this sentence.',
        city,
        states[1 + ((i - 1) % 10)],
        (array['low','medium','low','medium'])[w],
        owner_id
      );
    end loop;
  end loop;

  for i in 1..n_posts loop
    owner_id := people[1 + ((i - 1) % array_length(people, 1))];
    project_id := ('c2100000-0000-4000-8000-' || lpad(to_hex(1 + ((i - 1) % n_projects)), 12, '0'))::uuid;
    insert into public.posts (id, post_type, author_profile_id, body, linked_project_id)
    values (
      ('e2100000-0000-4000-8000-' || lpad(to_hex(i), 12, '0'))::uuid,
      (array['update','project_update','hiring','announcement'])[1 + ((i - 1) % 4)],
      owner_id,
      'Demonstration network post. Fictional update ' || i || ' about demonstration project ' || (1 + ((i - 1) % n_projects)) || ' in ' || cities[1 + ((i - 1) % 10)] || '.',
      project_id
    );
    perform public.mark_seed('post', ('e2100000-0000-4000-8000-' || lpad(to_hex(i), 12, '0'))::uuid);
  end loop;

  return public.seed_quality_report();
end;
$$;

-- 4. Remove the placeholders already stored on demonstration rows.
update public.network_projects
   set youtube_url = null,
       youtube_duration = null
 where youtube_url like '%dQw4w9WgXcQ%'
   and id in (select entity_id from public.seed_manifest where entity_kind = 'project');

delete from public.organisation_videos
 where youtube_url like '%dQw4w9WgXcQ%'
   and organisation_id in (select entity_id from public.seed_manifest where entity_kind = 'organisation');

update public.organisations
   set website = null
 where website ~* '^(https?://)?([a-z0-9-]+\.)*example\.invalid(/|$)'
   and id in (select entity_id from public.seed_manifest where entity_kind = 'organisation');
