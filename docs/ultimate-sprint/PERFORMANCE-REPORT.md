# Performance report

**Lighthouse and Core Web Vitals (LCP, INP, CLS, TTFB) have not been run in this sprint.** There are no field or lab page-speed numbers for any route, before or after. Nothing below should be read as a page-speed result.

## What was measured

### Client bundle at baseline (`fb005a2`, from `.next/static`)

| | Files | Raw | Gzip |
| --- | --- | --- | --- |
| JavaScript (all client chunks, all routes) | 74 | 2,201 KB | 654 KB |
| CSS | 2 | 89 KB | 16 KB |
| Fonts (`.woff2`) | 13 | 391 KB | already compressed |

Largest client chunks (raw / gzip): 366 / 83 KB, 224 / 70 KB, 172 / 55 KB, 126 / 34 KB, 110 / 39 KB.

Next.js 16 with Turbopack no longer prints per-route First Load JS, and no per-route measurement was taken in a browser. **The bundle was not re-measured after the sprint** (the production build passes; its output size was not recorded).

### Build and gate timings at baseline

Production build 131 s, typecheck 45 s, lint 152 s, unit tests 41 s, on a machine with about 1 GB free RAM. Timings are pessimistic and are not a performance target.

### Rendering at baseline

All 90 routes are dynamic (`ƒ`); nothing is statically rendered or revalidated, including the landing page and public directories.

## What changed (by code, not measured)

| Change | Commit | Expected effect | Measured? |
| --- | --- | --- | --- |
| `getAuthContext()` wrapped in React `cache()` | 247f0d8 | Layout, page and loaders share one session check and one set of lookups per render instead of repeating them | No |
| Its three lookups (`public_profiles`, unread notification count, `platform_admins`) run in one `Promise.all`; before, the operator lookup ran after the others | 247f0d8 | One fewer sequential round trip per render | No |
| Uploads go browser → Storage directly | 1898fa7 | File bytes no longer pass through a Vercel function | No |
| `FIRST_PARTY_ANALYTICS=off` | 247f0d8 | Removes analytics writes in dev and test runs only | n/a |

Server actions and route handlers run outside a render pass, so `cache()` does not memoise there (stated in `src/lib/data/query.ts`).

## Known performance findings still open (from the audits)

| ID | Sev | Issue |
| --- | --- | --- |
| auth-session-13 | P2 | The proxy adds an Auth round trip and a profile query to every matched request, on top of the render's lookup (partially addressed by memoisation) |
| data-privacy-18 | P2 | Detail loaders run twice (metadata + page); profile pages await three calls serially |
| data-privacy-26 | P2 | Unbounded selects, per-row loops, always-on exact counts; public discover endpoint unthrottled |
| actions-content-29 | P2 | `/api/search/discover` scans all organisations twice; journal list loads full entry bodies under a shared 500-row cap |
| rls-opportunities-18 | P2 | Jobs, careers and gigs lists issue one organisation query plus a full auth-context rebuild per card |
| data-privacy-28 | P2 | Journal directory pipeline runs twice and ships full entry bodies to a client component |
| actions-social-32 | P3 | `requireUser()` costs four round trips and two Supabase clients per action |
| rls-social-27, rls-organisations-32, rls-opportunities-20 | P3 | Missing or duplicate indexes |

## To do before claiming any performance result

1. Re-measure `.next/static` after the sprint build and compare with the baseline table.
2. Run Lighthouse (mobile and desktop) on `/`, `/professionals`, `/service-brands/<slug>`, `/jobs`, `/journals/<slug>` against a production build over https.
3. Record Core Web Vitals from Vercel Analytics or the field once deployed.
