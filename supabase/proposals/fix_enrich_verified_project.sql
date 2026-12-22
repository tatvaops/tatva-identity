-- PROPOSAL, NOT A MIGRATION. Deliberately outside supabase/migrations so nothing applies it by accident.
--
-- Bug: public.enrich_verified_project() (20260904160000_identity_gap_fill.sql) compares
-- tg_op = 'update', but PL/pgSQL sets TG_OP to upper case ('UPDATE'), so the body has never run.
--
-- Effect of applying this fix: whenever an operator marks a project verified
-- (src/lib/admin/actions.ts, network_projects.verified = true), every opted-in contributor's
-- skill that is linked to that project gets a 'project' skill_verification row and is raised
-- from self_declared / community_endorsed to 'employer_verified' ("Employer verified").
--
-- PRODUCT DECISION NEEDED: that is a strong public trust label granted from project
-- verification alone. If you want it, move this file into supabase/migrations with a new
-- timestamp, update the 'employer_verified' copy in src/lib/trust/content.ts (the trust page
-- currently and truthfully says no route reaches that level), and add a tests/db case.
-- It does not backfill projects that were verified before the fix.

create or replace function public.enrich_verified_project()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  contributor record;
  skill_row record;
begin
  if tg_op = 'UPDATE' and new.verified is true and (old.verified is distinct from true) then
    for contributor in
      select profile_id from public.project_contributors
      where project_id = new.id and opted_in = true
    loop
      for skill_row in
        select ps.id
        from public.profile_skills ps
        join public.project_skills psk on psk.skill_id = ps.skill_id
        where ps.profile_id = contributor.profile_id
          and psk.project_id = new.id
      loop
        if not exists (
          select 1 from public.skill_verifications v
          where v.profile_skill_id = skill_row.id and v.kind = 'project'
        ) then
          insert into public.skill_verifications (profile_skill_id, kind, explanation)
          values (skill_row.id, 'project', 'Opted-in contributor on a verified project.');
        end if;
        update public.profile_skills
        set verification_level = case
          when verification_level in ('tatva_verified', 'employer_verified', 'certification_verified') then verification_level
          else 'employer_verified'
        end
        where id = skill_row.id
          and verification_level in ('self_declared', 'community_endorsed');
      end loop;
    end loop;
  end if;
  return new;
end;
$$;
