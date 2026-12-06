# Test report

## Results

| Suite | Command | Baseline (`fb005a2`) | Now | Notes |
| --- | --- | --- | --- | --- |
| Unit | `npm test` | 83 passed, 26 files | **124 / 124 passed**, 33 files | Node test runner via `tsx`, glob `src/**/*.test.ts` |
| Database | `npm run test:db` | 27 tests: 3 passed, 24 failed (did not exist in the repository; first run on the new harness against the unmodified migrations) | **59 / 59 passed** under the classic Supabase default-grant regime **and** under a no-default-grants regime | Local PostgreSQL 17 built from the migrations |
| Browser (public, read-only) | `npx playwright test` | none | **8 passed, 30 failed** of 38 on the only run, made before `d1a062f`; both failure causes were addressed afterwards; **not re-run** | Desktop 1440x900 and Pixel 7 |
| Typecheck | `npm run typecheck` | 0 errors | Pass | |
| Lint | `npm run lint` | 0 errors, 0 warnings | Pass | |
| Production build | `npm run build` | Succeeded (Next.js 16.3.4) | Pass (Next.js 16.4.6) | |
| Dependency audit | `npm audit` | 12 (1 critical, 4 high, 7 moderate) | 0 | Patch upgrades only |

The "now" results were run by the lead after the last commit. This document's author did not run them.

## Unit tests (`src/**/*.test.ts`)

New in the sprint:

| File | Covers | Commit |
| --- | --- | --- |
| `src/lib/auth/route-gate.test.ts` | Which paths need sign-in; public slugs that start like a protected word stay public; onboarding exemptions | b11b2a7 |
| `src/lib/auth/tatva-vision.test.ts` | OTP replies: non-2xx and 2xx-with-failure-body rejected | b11b2a7 |
| `src/lib/domain/forum.test.ts` | `/forum/go` follows canonical URLs on the Vantage origin only, falls back to a validated slug | b11b2a7 |
| `src/lib/media/upload-rules.test.ts` | Kinds, MIME types, size limits, own-folder paths, traversal, stored object must match what was declared | 1898fa7 |
| `src/lib/domain/demo.test.ts` | Demo id recognition | 24718bc |
| `src/lib/domain/post-types.test.ts` | Post type allow-list incl. `__proto__` / `constructor` | df0fe7c |
| `src/lib/observability/log.test.ts` | Redaction of keys, phones, e-mails, JWTs; truncation | 247f0d8 |

Extended: `src/lib/admin/bootstrap.test.ts` (fail-closed gate, handle only while no operator, production ignores open mode), `src/lib/auth/next-path.test.ts` (open redirects rejected, harmless dot segments normalised, query strings kept), `src/lib/domain/site-journal.test.ts` (members cannot create AI observations).

## Database tests (`tests/db/*.test.ts`)

| File | Covers |
| --- | --- |
| `function-privileges.test.ts` | RLS on every public table; every SECURITY DEFINER function pins `search_path`; only `public_profiles` has owner rights; maintenance and trigger functions not callable by `anon` / `authenticated`; seed helpers cannot mint logins, rename profiles or delete demo data; no seeded account keeps the demo password |
| `hardening.test.ts` | Public job / gig reads; hidden organisations; profile privacy and audiences; operator-set verification (profiles, skills, certifications, evidence, credentials, organisations, projects); organisation membership; connections; applications and gig seats (including a real two-connection race); messaging membership; notifications; demo data maintenance |
| `smoke-read.test.ts` | Every granted table and view can actually be read as `anon` and as a member (catches policies that error) |
| `demo-ids.test.ts` | Every seeded record matches the demo id pattern; no live record does |

How to run (needs PostgreSQL 15+ binaries on `PATH` or `PG_BIN`; see `tests/db/README.md`):

```bash
npm run db:serve                 # terminal 1: private cluster on 127.0.0.1:54329
npm run db:reset                 # terminal 2: rebuild from supabase/migrations (classic grants)
npm run test:db
npm run db:reset -- --grants=none --db=identiti_nogrants
STACK_DATABASE_URL=postgres://postgres@127.0.0.1:54329/identiti_nogrants npm run test:db
```

Without a running database every DB test skips itself, so `npm test` stays green on machines without PostgreSQL. `npm run test:db` is the explicit gate.

## Browser tests (`e2e/`)

`e2e/public/public-routes.spec.ts`: 16 public routes x 2 viewports (status < 500, one `h1`, no sideways scroll, no critical axe violation, screenshot, no console errors) plus 3 tests x 2 viewports: protected pages redirect to sign-in keeping `next` with its query; a company slug starting with `new` is not gated; the sign-in page survives a hostile `next`. Total 38.

```bash
npm run build && npx playwright test                       # local production build, analytics off
E2E_BASE_URL=https://staging.example npx playwright test   # any deployment (read-only)
```

Run 1 failures: 26 tests on `ERR_SSL_PROTOCOL_ERROR` console errors (CSP `upgrade-insecure-requests` on plain http; now ignored for http runs) and 4 on critical axe `aria-allowed-attr` (`/`, `/search?q=site`; fixed with `role="combobox"`). Passed: `/auth/sign-in` and the 3 gate / redirect tests, on both viewports.

The `signed-in` project in `playwright.config.ts` runs only with `E2E_WRITABLE_BACKEND=1` and must point at a disposable Supabase project. **No signed-in spec exists yet**, and `e2e/README.md`, referenced by the config, does not exist.

## Gaps

| Gap | Why it matters |
| --- | --- |
| No signed-in browser tests | Messaging, applications, uploads, organisation editing, onboarding and the operator console are unverified end-to-end against the new triggers. Needs a disposable Supabase project (never the live one) |
| Database tests emulate Supabase | `tests/db/shim.sql` emulates roles, `auth`, `storage` and default privileges. GoTrue, the Storage HTTP API and PostgREST parsing are not covered |
| No tests for UI components | The eight form fixes and the Message button fix (b11b2a7) have no automated test |
| No test that a real upload above 1 MB succeeds | Upload rules are unit tested; the signed-URL round trip is not |
| Operator actions | Per-operator rate limit and the admin credential state have no test |
| Posts pinning, `connections_read` AND rule, verification request policy | Implemented in the migration without a dedicated test |
| Browser suite not re-run | Current pass rate unknown |
| Live catalog | Not compared with the local build (`catalog-snapshot.mjs` / `catalog-diff.mjs` exist) |
