# Release checklist

Do these in order. **Never deploy or apply a migration to production without explicit approval.** Nothing in this sprint has been applied or deployed.

## A. Before touching any database

1. **Back up / snapshot the database** of each project you will change (staging, dev, production): Supabase dashboard backup or point-in-time restore point, plus `pg_dump` of `public` if available. Record the backup id.
2. **Check the live state** read-only, for staging first and then production:
   ```bash
   node tests/db/catalog-snapshot.mjs --out=local.json                      # local DB built from this repo (npm run db:serve + db:reset)
   CATALOG_DATABASE_URL="postgres://…staging…" node tests/db/catalog-snapshot.mjs --out=staging.json
   node tests/db/catalog-diff.mjs local.json staging.json
   ```
   The snapshot runs inside a read-only transaction and reads only catalog metadata and a few aggregates; it never prints the connection string. Look specifically at:
   - `20260907180000_identiti_integrity.sql`: does `supabase_migrations.schema_migrations` list version `20260907180000` (two files share it)? Do `profile_views_daily_unique`, `experience_read`, `posts_read`, `contributors_read_opted` and `connections_read` exist? If not, the file never applied and those privacy policies never existed live. The hardening migration installs them either way.
   - Whether `20260907200000_identiti_security_repair.sql` is applied (if so, job and gig reads are failing live today).
   - GSTIN column grants (`rls-organisations-08`), function EXECUTE grants for `anon` / `authenticated`, default privileges, storage bucket limits, the count of accounts that can sign in with a password, the operator count.
   Expect version-related expression differences; read each before treating it as drift.

## B. Apply the hardening migration

3. Apply `supabase/migrations/20261206090000_security_hardening.sql` to **staging**. It is idempotent and does not assume the integrity migration applied.
4. Re-snapshot staging and diff against `local.json`: expect no differences from this repository's build.
5. On staging, verify by hand: anonymous visitor can list jobs and gigs; a member can open `/messages`; seed RPCs return permission denied for `anon`; no seeded account has a password (snapshot aggregate).
6. Apply to **dev**, re-snapshot, diff.
7. With approval, apply to **production**, re-snapshot, diff. Keep the backup from step 1 until the release is confirmed.

Do not apply the uncommitted `20261206110000_site_journals_link_only.sql` (parallel workstream) unless it has been reviewed, committed and tested the same way.

## C. Environment (Vercel production and preview)

8. `PLATFORM_ADMIN_USER_IDS`: the profile id of the first operator (shown on the "operators only" page at `/admin`). Prefer ids over handles.
9. **Remove `PLATFORM_ADMIN_OPEN`.** Production builds ignore it, but leaving it set is confusing (the settings page warns about it).
10. Review `platform_admins`: rows created while the console was open to every account are not revoked automatically (`rls-platform-02`). Remove anyone who should not be an operator.
11. `REDIS_URL`: required, so OTP state and rate limits are shared across instances.
12. `OTP_HMAC_SECRET`: set it if local OTP mode is ever enabled; otherwise the service-role key doubles as the HMAC secret (`auth-session-19`).
13. `FIRST_PARTY_ANALYTICS`: **unset** in production (it is only for dev and tests).

## D. Supabase settings

14. **Supabase Auth: confirm email/password sign-in is disabled**, so seeded demo accounts cannot sign in even if a password is ever set again. The migration removes their passwords, but the Auth setting is not pinned in this repository.
15. Production origin on the Auth redirect allow-list for `/auth/callback`.
16. Storage bucket limits: `identity-public` 50 MB with JPEG / PNG / WebP / GIF / MP4 / WebM; `identity-private` 10 MB with JPEG / PNG / WebP / PDF (README section 19). Images are limited to 5 MB in application code only.

## E. Gates (on the exact commit to release)

17. `npm run check` (typecheck, lint, unit tests).
18. `npm run test:db` against a local database rebuilt from the migrations, under both regimes (`tests/db/README.md`).
19. `npm run build`.
20. `npx playwright test` against the local production build, then `E2E_BASE_URL=https://<staging> npx playwright test` (read-only). Expect all 38 to pass; the last recorded run (before `d1a062f`) was 8 / 38.
21. If a disposable staging Supabase project exists: signed-in suite with `E2E_WRITABLE_BACKEND=1` (no spec exists yet; never point it at production).

## F. Push and deploy

22. **Push the branch only after the migration is live in production.** The repository is public and the commit messages describe the vulnerabilities that the migration fixes.
23. Open the pull request, get review, merge, and deploy with approval. Never deploy without approval.
24. After deploy: sign in with WhatsApp OTP, open `/admin` as the first operator, open `/messages`, `/jobs`, a public passport signed out, and confirm demo badges show.

## Rollback

Application: redeploy the previous Vercel deployment. Database: there is no down migration. Besides functions, triggers, policies and grants, the migration changes data: it clears the password of seeded (`auth_provider = 'seed'`) accounts, deletes duplicate same-UTC-day `profile_views` rows, adds `notifications.actor_profile_id` and replaces `public_profiles`. Restore from the step 1 backup only if a write path is blocked and cannot be fixed forward.
