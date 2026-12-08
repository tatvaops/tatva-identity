# Engineering audit

Date: 2026-12-08. Branch: `sprint/ultimate-hardening`.

## What already exists

IDENTITI is a Next.js 16 App Router product on Supabase. Public directories, passports, careers, jobs, gigs, journals, feed, messages, search, and `/admin` are implemented. Trust is labelled evidence. Hire and Quote stay disconnected. Vantage is a signed hand-off, not a hosted forum.

Recent shipped work (already on the branch, documented in README "Latest changes"):

- Fail-fast Supabase client and circuit breaker.
- Health check, keep-alive cron, API backups (not `pg_dump`).
- Functions pinned to `hnd1`.
- December RLS/trust migrations, including demo listings that refuse real applications.
- Link-only journals, handle history, recommendation requests.
- Public Playwright smoke and domain unit tests.

## Highest gap found

The public network still depends on a small hand-written demo (about ten people and a handful of brands). The product looks empty without that seed, and the requested scale (150 people, 45 organisations, 60 projects) cannot be reached by inserting profiles alone: `profiles.id` is `auth.users.id`.

## Decision

Extend `seed_manifest` with `seed_identiti_network()` instead of a second seed system and instead of 150 new auth users. Target counts in the prompt are **not** claimed. Actual inserted counts, once the function is run, come only from `seed_quality_report()`.

## Risks

- Applying the migration changes the public `site_journals` select policy. Owner and contributor access is unchanged. Anonymous readers of a **non-seed** journal still pass `seed_visible`.
- The function raises if fewer than two demonstration profiles exist.
- Do not run it against production until the migration is applied on a staging database and the report is checked.
