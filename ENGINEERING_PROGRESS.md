# Engineering progress

Branch: `sprint/ultimate-hardening`.

## Done this session (autonomous hardening)

### Batch: operator UX + discovery (commits through `b68740c`)
- **Discovery:** Public brand directories reuse `PassportDirectoryHero`; trust chips labelled on brand passports; job/gig list loaders select full mapper columns (fixes `next build` typecheck).
- **Security:** `handleBlocksPublicClaim` rejects `PLATFORM_ADMIN_HANDLES` bootstrap handles on onboarding/settings claims.
- **Loading UX:** Company/people directories use `DirectoryPageSkeleton` (filter sidebar + grid) instead of a bare card grid.
- **Admin:** Verification queue searchable (`d12a105`); overview “Add person/org/project/job” links use `?create=` so create panels open on full directories (`b68740c`); brand cache invalidation on operator publish (`00432ad`).
- **Quality:** `npm test` → 397/397; local `npm run build` green after `.next` clean.
- **Deploy:** Production was advanced to `2a17e38` this session; `b68740c` pushed — redeploy when prod deploy is approved.
- **Live smoke (post-deploy `2a17e38`):** `/api/health` ok, send-otp ok, public directories 200.

### Production auth (WhatsApp OTP)
- Committed Vision Users API routes (`/users/api/auth/send-otp`, `verify-otp`) and Supabase project remapping for the retired host (`3c92e78`).
- **Live checks:** `GET /api/health` → ok (`ridivwybxpmryutaublg`). `POST /api/auth/whatsapp/send-otp` → 200 (`tatva-vision`). Invalid verify → 401 (not 500), so session bootstrap is configured.
- **Deploy:** `npx vercel deploy --prod --yes` completed; `/api/health` reports commit `ff3d0b2`.

### Live demonstration seed
- Applied on project `ridivwybxpmryutaublg`:
  - `20261209130000_unseed_safe_delete.sql` (`delete … where true` for manifest).
  - `20261209140000_signup_handle_entropy.sql` (full-UUID signup handles so seed UUIDs no longer collide).
  - `20261208120000_identiti_network_seed.sql` (fixed `org_slug` ambiguity).
- Ran `seed_demo_data`, `seed_identiti_marketplace`, `seed_identiti_media_connect`, `seed_identiti_network`.
- `platform_settings.seed_data_enabled = true`.
- Helpers: `scripts/seed-live.mjs`, `scripts/apply-sql-file.mjs`, `scripts/db-query.mjs`, `scripts/reload-postgrest.mjs`.

### Quality
- `npm test` → 397/397 pass (session end).
- `npm run build` → green.
- `npm run lint` → green.

### Operator console
- `platform_admins` bootstrapped for live profile `81090bab-89ad-4918-835a-dd1e89286fc9` (Tejas Melkote). `/admin` works for that account.
- Add `PLATFORM_ADMIN_USER_IDS=81090bab-89ad-4918-835a-dd1e89286fc9` on Vercel when convenient (DB row already grants access). `PLATFORM_ADMIN_HANDLES` on Vercel does not match handle `u-81090bab89ad`.

### Live seed counts (`seed_quality_report`)
- Manifest: organisations 53, projects 46, jobs 35, gigs 34, services 49, journals 12, profiles 12.
- Network: organisations 45, jobs/gigs 30/30, services 45, journals 12, entries 48.
- `unlabelled_network_orgs = 0`, `verified_network_projects = 0`.

## Remaining blockers (honest)

| Item | Notes |
| --- | --- |
| End-to-end WhatsApp verify | Requires a real OTP from Tatva Vision; send + rejected-verify paths verified. |
| `PLATFORM_ADMIN_USER_IDS` on Vercel | Optional redundancy; operator row already in `platform_admins`. |
| Vantage forum signing | `VANTAGE_*` must be set for live Discuss handoff; otherwise honest “not configured”. |
| Playwright / staging RLS | Not run EOD. |
| Snyk | MCP auth not completed this session. |
| Prod deploy `b68740c` | Pushed; `--prod` deploy blocked pending explicit approval in this agent turn. |

## Not done (product rules)

- No Vertex ops tables, fake Hire/Quote, or hidden scores.
- Network seed does not mint auth users; uses existing demonstration profiles only.