# Progress log

Chronological, one entry per commit on `sprint/ultimate-hardening` after baseline `fb005a2`. All commits are dated 6 December 2026 (local time). Counts are from `git show --stat`.

## 247f0d8 (20:53) Fail closed on operator access and add local database test harness

28 files, +3,179 / -518.

- Operator console fails closed: `platform_admins` rows, `PLATFORM_ADMIN_USER_IDS`, or a listed handle only while no operator exists; `PLATFORM_ADMIN_OPEN=true` ignored by production builds (`src/lib/admin/bootstrap.ts`, `access.ts`; `bootstrap.test.ts` +116 lines). Denied page shows the visitor's profile id; settings copy updated.
- `getAuthContext` memoised per render with React `cache()` and its three lookups run in parallel (`src/lib/data/query.ts`).
- `FIRST_PARTY_ANALYTICS=off` switch (`src/lib/config.ts`), honoured by view counters, events and search appearances.
- `src/lib/observability/log.ts` structured, redacting logger + test.
- `tests/db/`: harness, `local-db.mjs`, `shim.sql`, `catalog-snapshot.mjs`, `catalog-diff.mjs`, first tests (`function-privileges`, `smoke-read`).
- `20260907180000_identiti_integrity.sql`: index expression corrected in place (could not be created on any PostgreSQL).
- `next` 16.3.4 → 16.4.6, `zod` → 4.6.7; `npm audit` 12 → 0. Test script uses a glob; Playwright, axe, `pg`, `tsx` dev dependencies; `playwright.config.ts`.
- `docs/ultimate-sprint/BASELINE.md`.

## 500c238 (21:02) Harden database privileges, privacy and integrity

3 files, +1,760 / -4.

- New migration `supabase/migrations/20261206090000_security_hardening.sql` (+1,117 lines): seed / maintenance RPCs and `write_audit` closed, demo passwords removed, jobs / gigs / messaging readable again, membership and connection guards, pinning triggers for verification and moderation columns, application lifecycle and gig seats, constrained `notify_profile`, profile privacy, handle changes, `unseed_platform` fixed.
- `tests/db/hardening.test.ts` (+634 lines). Commit message: 57 tests under both default-grant regimes.

## b11b2a7 (21:09) Fix auth redirects, route gate, OTP verification, forum redirects and broken forms

21 files, +500 / -88.

- `safeNextPath` hardened; redirects keep query string and refreshed cookies (`next-path.ts` + test).
- `src/lib/auth/route-gate.ts` + test (whole-segment matching; `/network`, `/connections`, `/followers`, `/journals/new`, `/forum/new` gated).
- `visionVerificationAccepted` (`tatva-vision.ts` + test).
- Vantage URL / slug validation in `/forum/go`, the webhook and the console (`forum.ts` + test).
- Per-operator write limit after the operator check.
- Messages page no longer crashes from a Message button; eight forms no longer throw after save; admin "Add credential" uses an allowed state.
- Migration: pins use the real allowed values; evidence guard. `hardening.test.ts` +58 lines.

## 1898fa7 (21:13) Upload media and documents directly to storage

13 files, +455 / -134.

- Signed upload URL flow (`src/lib/actions/media.ts`, `src/lib/media/client-upload.ts`), shared rules `src/lib/media/upload-rules.ts` + test (81 lines). All upload forms and the admin media field switched. Operator paths reject `.` / `..`.

## 24718bc (21:16) Label demonstration records everywhere they appear

17 files, +170 / -7.

- `isDemoRecordId()` (`src/lib/domain/demo.ts` + test), `DemoBadge`, added to 13 component files (cards, directories, brand / person / passport / project / job-gig views, feed, landing); `tests/db/demo-ids.test.ts`.

## 0aafa85 (21:17) Keep site-journal AI labels honest

6 files, +32 / -10.

- AI summary only from operator-published text; owner description shown plainly; risk card factual; progress percentage removed; "Execution diary · not a verified project"; members cannot create "AI Observation" entries or store `ai_insight`. Test added to `site-journal.test.ts`.

## df0fe7c (21:20) Validate ids and content in social actions; escape directory search

5 files, +68 / -19.

- UUID checks on every network action id; post type allow-list (`post-types.ts` + test), 3,000 / 2,000-character limits, own-media check, limits on posts, comments and connection requests; organisation directory `?q=` escaped.

## 5524240 (21:20) Stop exposing private journals and messages to the wrong people

2 files, +13 / -4.

- `/api/site-journals` no longer lists someone else's unlisted journals by `ownerId`; Admin Contacts shows only vendor-note messages.

## d1a062f (21:31) Add read-only public browser smoke tests; fix search combobox role

2 files, +99.

- `e2e/public/public-routes.spec.ts` (16 public routes x 2 viewports + 3 gate / redirect tests = 38 tests); header search input gets `role="combobox"`; `ERR_SSL_PROTOCOL_ERROR` ignored for plain-http runs.
- The first browser run (test-results/ timestamps 21:27) predates this commit: 8 passed, 30 failed. It has not been re-run since.

## Measured after the last commit (reported by the lead)

| Gate | Result |
| --- | --- |
| `npm test` | 124 / 124 |
| `npm run test:db` | 59 / 59, classic default grants and no default grants |
| Typecheck, lint, production build | Pass |
| `npm audit` | 0 known vulnerabilities |
| Playwright public suite | 8 / 38 on the run before d1a062f; not re-run |

## Uncommitted work in the tree (other workstreams, not part of this log)

`README.md` (pre-existing documentation rewrite, preserved), `src/lib/auth/kv.ts`, `src/features/admin/admin-list.ts` (+ test), `src/lib/i18n/dictionaries/`, `supabase/migrations/20261206110000_site_journals_link_only.sql`.

## Final integration (6 December 2026)

| Commit | What |
| --- | --- |
| `4c145d6` | Migrations: link-only site journals, profile handle history, recommendation-request inbox (82 database tests, both grant regimes) |
| `5975bfc` | Ten parallel workstreams integrated: visual redesign (landing, cards, directories, passports, jobs, journals, feed, messaging, onboarding), accessibility and mobile chrome, SEO (robots, sitemap, manifest, noindex, JSON-LD), i18n (7 languages, review pending), reliability and logging, admin console UX; features: remove connection, mute, recommendation inbox, renamed-handle redirects, report takedown |
| `8aff555` | This documentation set |
| `82d9cfa` | Full gigs show "Full" on cards |

Final gate on the integrated tree: typecheck clean, lint clean, `npm test` 260/260, `npm run test:db` 82/82 (classic and no-default-grants), `npm run build` succeeds, `npx playwright test` 38/38 with no axe violations.
