-- PROPOSAL, NOT A MIGRATION. Deliberately outside supabase/migrations so nothing applies it by accident.
--
-- The demonstration seed (20260905121000_identiti_seed.sql, and both supabase/bundles files)
-- uses https://www.youtube.com/watch?v=dQw4w9WgXcQ as the walkthrough video for the demo
-- projects "Sobha Royal Pavilion" and "Courtyard Villa" and as Aurum Habitat's "Company
-- showreel (demonstration)". That video is Rick Astley's "Never Gonna Give You Up", embedded
-- as the walkthrough of a "Verified project". Found by browser QA on 14 December 2026.
--
-- The same seed, seed_demo_data() and seed_identiti_network() also store
-- https://example.invalid/<slug> as the website of every demonstration organisation. That
-- host cannot resolve; it is a placeholder, not a website.
--
-- This removes both placeholders from the live data. Records keep everything else; their
-- pages simply show no video and no website link. Apply only with the owner's approval:
--   psql "$DATABASE_URL" -f supabase/proposals/remove_placeholder_demo_videos.sql
--
-- Migration 20261215090000_seed_without_placeholder_links.sql (not applied yet) carries the
-- same statements and also redefines the three seed functions so a re-seed or a fresh
-- database no longer writes the placeholders. Applying that migration makes this file
-- unnecessary; applying this file first is also safe (the migration's clean-up then finds
-- nothing). This file alone does not stop a re-seed (the seed functions) writing them back.

begin;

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

commit;
