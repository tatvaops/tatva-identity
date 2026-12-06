# Baseline

State of the repository before any sprint change. Every number below was measured, on the machine and at the commit stated. Nothing here is an estimate unless it says so.

| | |
| --- | --- |
| Commit | `fb005a2` ("Add global careers portal and proof-led UI foundation.") |
| Branch at start | `main` (work continues on `sprint/ultimate-hardening`, created from that commit) |
| Uncommitted work found | `README.md` only: a large documentation rewrite (+1216 / −257 lines). Preserved untouched and left unstaged. |
| Measured on | 30 November 2026, Windows 11, Node 24.15.0, npm 11.12.1 |
| Machine constraints | 15.6 GB RAM with roughly 1 GB free during the run (another project's dev server was running), so heavy steps were run one at a time. Timings are therefore pessimistic. |

## Quality gates

| Gate | Command | Result | Time |
| --- | --- | --- | --- |
| Unit tests | `npm test` | **83 passed / 0 failed**, 34 suites, 26 files | 41 s |
| Lint | `npm run lint` | **0 errors, 0 warnings** | 152 s |
| Typecheck | `npx tsc --noEmit` | **0 errors** | 45 s |
| Production build | `npm run build` (Next.js 16.3.4, Turbopack) | **succeeded** | 131 s |

## Size of the codebase

| Area | Files | Lines |
| --- | --- | --- |
| `src/app` (routes) | 120 | 4,277 |
| `src/components` | 36 | 2,356 |
| `src/features` | 71 | 13,534 |
| `src/lib` | 119 | 12,694 |
| **TypeScript total** | **346** | **32,861** |
| `supabase/migrations` | 20 | 4,693 |
| `src/app/globals.css` | 1 | 285 |

## Routes

The production build emits **90 routes: 76 pages and 14 route handlers**, plus the proxy (middleware).

- **Every route is dynamic** (`ƒ`). Nothing is statically rendered or revalidated, including the landing page and public directories.
- `loading.tsx` exists for 22 route segments. Error boundaries: 3 (`app/error.tsx`, `(network)/error.tsx`, `admin/error.tsx`). `not-found.tsx`: 2. There is no `global-error.tsx`.
- There is no `robots.ts`, `sitemap.ts`, web manifest, icon set or `public/` directory.

The route-by-route classification is in [ROUTE-INVENTORY.md](ROUTE-INVENTORY.md).

## Client bundle

Measured from `.next/static` of the baseline build.

| | Files | Raw | Gzip |
| --- | --- | --- | --- |
| JavaScript (all client chunks, all routes) | 74 | 2,201 KB | 654 KB |
| CSS | 2 | 89 KB | 16 KB |
| Fonts (`.woff2`) | 13 | 391 KB | already compressed |

Largest client chunks (raw / gzip): 366 / 83 KB, 224 / 70 KB, 172 / 55 KB, 126 / 34 KB, 110 / 39 KB.

Next.js 16 with Turbopack no longer prints per-route "First Load JS", so per-route numbers are measured in the browser instead (see [PERFORMANCE-REPORT.md](PERFORMANCE-REPORT.md)).

## Dependencies

`npm audit` at baseline: **12 known vulnerabilities (1 critical, 4 high, 7 moderate)**.

| Severity | Package | Direct | Advisory (short) |
| --- | --- | --- | --- |
| Critical | `next` 16.3.4 | yes | Remote code execution in `next/og` `ImageResponse`; draft-mode leak through pending `use cache` fills |
| High | `zod` 4.5.4 | yes | Memory exhaustion while validating oversized constrained collections |
| High | `sharp` | no | Vulnerable bundled `librsvg` |
| High | `source-map-js` | no | Event-loop denial of service |
| High | `brace-expansion` | no | Quadratic-time expansion |

All have fixes inside the declared semver ranges.

## Database

There was no way to build a database from the repository and test it, so the sprint added one: `tests/db/` applies the real migrations to a throwaway local PostgreSQL 17 database (see `tests/db/README.md`). First results:

### The migration chain could not be installed from scratch

`supabase/migrations/20260907180000_identiti_integrity.sql` failed on a fresh database:

```
ERROR:  functions in index expression must be marked IMMUTABLE
```

The statement is the unique index `profile_views_daily_unique … (created_at::date)`. `created_at` is `timestamptz`, and casting it to `date` depends on the session time zone, so PostgreSQL refuses to index it. The statement has been in the file since the file was first committed, which means it has never been able to run on any PostgreSQL database, Supabase included. Depending on how the file was applied to the live project, either only the index is missing there, or (if it ran as one transaction) nothing in that file was applied, including four privacy policies. **The live state is unknown and must be checked** (see [REMAINING-GAPS.md](REMAINING-GAPS.md)).

Two migration files also share the version prefix `20260907180000`. That works when files are applied by name, but the Supabase CLI keys its history table on that prefix.

### Schema after all 20 migrations (with the one statement corrected)

| | |
| --- | --- |
| Tables in `public` | 72, all with row level security enabled |
| Policies (`public` + `storage`) | 156 |
| Functions in `public` | 31, of which 24 are `SECURITY DEFINER` (all pin `search_path`) |
| Views | 1 (`public_profiles`, `security_invoker = true`) |

### Privileged functions reachable with the public anon key

Supabase exposes every function in `public` as an RPC. Postgres grants `EXECUTE` to `PUBLIC` unless it is revoked, and classic Supabase projects additionally grant it to `anon` and `authenticated` explicitly, so `revoke … from public` alone locks nothing down there. Measured on the local database, as the `anon` role:

| Probe | Result at baseline |
| --- | --- |
| `seed_auth_user(uuid, email, name, handle)` creates a login | **Succeeds.** Creates a confirmed `auth.users` row with an attacker-chosen email and the hard-coded password `SeedLogin-demo-only`. Reachable under both grant regimes (no `REVOKE` exists for it at all). |
| `seed_auth_user(<existing user id>, …)` | **Succeeds.** Renames that person and replaces their handle. |
| `seed_demo_data()` | **Callable** (both regimes). |
| `unseed_platform()` | **Callable** under classic default grants. Deletes demo rows and demo logins. |
| `write_audit(…)` | **Succeeds.** Forged rows appear in `audit_logs`. |
| `record_product_event(…)` | **Succeeds** with an arbitrary event name (by design it is open to `anon`, but nothing validates the name). |

The same run also showed that `unseed_platform()` itself is broken once the marketplace seed exists: deleting an organisation that has product-use rows fails with a foreign-key violation, so "delete demo data" cannot complete.

All 12 seeded demo logins carry the same known password.

### Database test suite at baseline

`npm run test:db`: **27 tests, 3 passing, 24 failing.** The failures are the defects above, written as assertions. They are the regression tests for the hardening migration. (The harness itself was added on the sprint branch in `247f0d8`; this run used it against the unmodified baseline migrations, apart from the one-statement correction above.)

## Browser baseline

There were no browser tests in the repository at baseline, and no browser measurement was taken at `fb005a2`. The first browser run (read-only public smoke suite) was made later on the sprint branch, before commit `d1a062f`; its results are in [MOBILE-REPORT.md](MOBILE-REPORT.md), [ACCESSIBILITY-REPORT.md](ACCESSIBILITY-REPORT.md), [VISUAL-REVIEW.md](VISUAL-REVIEW.md) and [TEST-REPORT.md](TEST-REPORT.md).
