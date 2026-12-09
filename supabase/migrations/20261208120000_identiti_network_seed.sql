-- Extra demonstration network. Does not create auth users.
-- Requires the original seed profiles (seed_demo_data / marketplace seed).
-- Idempotent. Removed by unseed_platform() because every row is in seed_manifest
-- and organisations/projects/posts are deleted before profiles (journals cascade).
--
--   select public.seed_identiti_network();
--   select public.seed_quality_report();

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
      'https://example.invalid/' || org_slug,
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

create or replace function public.seed_quality_report()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'manifest', coalesce((
      select jsonb_object_agg(entity_kind, n)
      from (
        select entity_kind, count(*)::int as n
        from public.seed_manifest
        group by entity_kind
      ) counts
    ), '{}'::jsonb),
    'network', jsonb_build_object(
      'organisations', (select count(*) from public.organisations where slug like 'demo-net-%'),
      'services', (
        select count(*) from public.organisation_services s
        join public.organisations o on o.id = s.organisation_id
        where o.slug like 'demo-net-%'
      ),
      'projects', (select count(*) from public.network_projects where slug like 'demo-net-%'),
      'jobs', (select count(*) from public.job_posts where title like 'Demonstration role:%'),
      'gigs', (select count(*) from public.gig_posts where title like 'Demonstration gig:%'),
      'journals', (select count(*) from public.site_journals where slug like 'demo-net-%'),
      'journal_entries', (
        select count(*) from public.site_journal_entries e
        join public.site_journals j on j.id = e.journal_id
        where j.slug like 'demo-net-%'
      ),
      'posts', (select count(*) from public.posts where body like 'Demonstration network post.%')
    ),
    'unlabelled_network_orgs', (
      select count(*) from public.organisations
      where slug like 'demo-net-%'
        and about not like 'Demonstration organisation.%'
    ),
    'verified_network_projects', (
      select count(*) from public.network_projects
      where slug like 'demo-net-%' and verified
    )
  );
$$;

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
      and public.seed_visible('journal', id)
    )
  );

revoke all on function public.seed_identiti_network() from public, anon, authenticated;
revoke all on function public.seed_quality_report() from public, anon, authenticated;
grant execute on function public.seed_identiti_network() to service_role;
grant execute on function public.seed_quality_report() to service_role;
