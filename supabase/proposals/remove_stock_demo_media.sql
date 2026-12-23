-- PROPOSAL, NOT A MIGRATION. Deliberately outside supabase/migrations so nothing applies it by accident.
--
-- Every photograph the demonstration records show is an Unsplash stock image. The URLs come from
-- 20260905121000_identiti_seed.sql, 20260905130000_identiti_media_connect.sql and
-- 20260905140000_identiti_ui_media_repair.sql (and both supabase/bundles files). Found by browser
-- QA on 15 December 2026, on the home page, every directory and every detail page:
--
--   * the same photo stands for unrelated records: photo-1618221195710 is Aurum Habitat's cover,
--     the cover of "Kalyani workplace refresh" (delivered by Lumen Atelier) and a welder's
--     "Office fit-out after paint" work photo; photo-1497366216548 is Aurum Habitat's logo, the
--     cover of "Whitefield campus expansion" and every professional's cover;
--   * two organisation logos are photographs (a corridor, a house);
--   * twelve demonstration people carry stock portraits of real strangers, some beside an
--     "Identity Verified" chip;
--   * work photos marked "Supervisor verified" do not show the captioned work ("Wardrobe carcass
--     before laminate" is a living room, "Toolbox talk on line" is source code on a monitor).
--
-- The product rule is real images only. This removes the stock media. Nothing is replaced with
-- other pictures: pages fall back to the shared light fallback, OrgMonogram and InitialsAvatar,
-- which is what an honest record with no photo looks like. Owner-supplied photographs can be
-- added afterwards from /admin (Organisations, People, Projects) and tracked on
-- /admin/media-coverage.
--
-- Rows counted on the live database on 15 December 2026 (anonymous read):
--   organisations.cover_path 8, organisations.logo_path 2, profiles.avatar_path 12,
--   profiles.cover_path 12, brand_products.photo_url 3, network_projects.cover_image_url 6,
--   project_media 3, work_portfolio_items 7. post_media, site_journals.cover_media: none.
--
-- It matches on the host, not on the seed manifest: a stock photo is not a real image on any
-- record. Run the preview first; if it lists a record that is not demonstration data, stop.
--
-- Apply only with the owner's approval:
--   psql "$DATABASE_URL" -f supabase/proposals/remove_stock_demo_media.sql
--
-- Fresh databases built from migrations still seed these URLs. If this is accepted, repeat the
-- statements below in a new migration (do not edit the applied 2026090512/13/14 files), drop
-- the URLs from supabase/bundles/*.sql, and remove the two Unsplash remaps in
-- src/lib/media/public-url.ts, which will then have nothing to remap.
-- If that migration also redefines seed_identiti_media_connect() without the stock photos
-- (20261223110000 renamed the original to seed_identiti_media_connect_legacy() and wraps it),
-- write the location of the prod2 product use as 'Sarjapur Tower Residence 3BHK', not
-- 'Sobha Royal Pavilion 3BHK': 20261223110000 renamed that project.

-- Preview: what will change.
select 'organisations.cover_path' as slot, count(*) from public.organisations where cover_path ilike '%unsplash.com/%'
union all select 'organisations.logo_path', count(*) from public.organisations where logo_path ilike '%unsplash.com/%'
union all select 'profiles.avatar_path', count(*) from public.profiles where avatar_path ilike '%unsplash.com/%'
union all select 'profiles.cover_path', count(*) from public.profiles where cover_path ilike '%unsplash.com/%'
union all select 'brand_products.photo_url', count(*) from public.brand_products where photo_url ilike '%unsplash.com/%'
union all select 'network_projects.cover_image_url', count(*) from public.network_projects where cover_image_url ilike '%unsplash.com/%'
union all select 'project_media (rows)', count(*) from public.project_media where storage_path ilike '%unsplash.com/%'
union all select 'work_portfolio_items (rows)', count(*) from public.work_portfolio_items where image_url ilike '%unsplash.com/%'
union all select 'post_media (rows)', count(*) from public.post_media where storage_path ilike '%unsplash.com/%'
union all select 'site_journals.cover_media', count(*) from public.site_journals where cover_media ilike '%unsplash.com/%';

select 'not in the seed manifest: organisation ' || o.slug as check_before_applying
  from public.organisations o
 where (o.cover_path ilike '%unsplash.com/%' or o.logo_path ilike '%unsplash.com/%')
   and not exists (select 1 from public.seed_manifest m where m.entity_kind = 'organisation' and m.entity_id = o.id)
union all
select 'not in the seed manifest: profile ' || p.handle
  from public.profiles p
 where (p.avatar_path ilike '%unsplash.com/%' or p.cover_path ilike '%unsplash.com/%')
   and not exists (select 1 from public.seed_manifest m where m.entity_kind = 'profile' and m.entity_id = p.id)
union all
select 'not in the seed manifest: project ' || n.slug
  from public.network_projects n
 where n.cover_image_url ilike '%unsplash.com/%'
   and not exists (select 1 from public.seed_manifest m where m.entity_kind = 'project' and m.entity_id = n.id);

begin;

-- Nullable slots: clear them. Monograms, initials and the light fallback take over.
update public.organisations set cover_path = null where cover_path ilike '%unsplash.com/%';
update public.organisations set logo_path = null where logo_path ilike '%unsplash.com/%';
update public.profiles set avatar_path = null where avatar_path ilike '%unsplash.com/%';
update public.profiles set cover_path = null where cover_path ilike '%unsplash.com/%';
update public.brand_products set photo_url = null where photo_url ilike '%unsplash.com/%';
update public.network_projects set cover_image_url = null where cover_image_url ilike '%unsplash.com/%';
update public.site_journals set cover_media = null where cover_media ilike '%unsplash.com/%';

-- Rows that are nothing but the photo (the column is not null): remove the row. For the work
-- photos this also removes the "Supervisor verified" label from pictures that do not show
-- the captioned work.
delete from public.project_media where storage_path ilike '%unsplash.com/%';
delete from public.work_portfolio_items where image_url ilike '%unsplash.com/%';
delete from public.post_media where storage_path ilike '%unsplash.com/%';

commit;
