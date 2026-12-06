# Final handover

Branch `sprint/ultimate-hardening`, baseline `fb005a2`, last commit `d1a062f` (8 commits, 6 December 2026). Nothing has been pushed, applied to a Supabase project or deployed. This is not a claim that the product is bug-free or fully secure; see [REMAINING-GAPS.md](REMAINING-GAPS.md).

Where a number is not known it says so.

## 1. Routes inspected

All **90**: 76 pages and 14 route handlers, classified from the code and the ten audits ([ROUTE-INVENTORY.md](ROUTE-INVENTORY.md)). **16** public routes were also loaded in a browser at two viewports (38 browser tests).

## 2. Routes improved

**14** routes classed broken-before-sprint-now-fixed (13 pages, 1 handler): `/companies/[slug]`, `/careers`, `/jobs`, `/jobs/[id]`, `/gigs`, `/gigs/[id]`, `/forum/go/…`, `/messages`, `/passport/documents`, `/settings`, `/admin`, `/admin/contacts`, `/admin/forums`, `/api/site-journals`. Database-backed ones need the migration applied. Others were improved without having been broken: every person, brand, project, job, gig and feed surface (demo labels, 24718bc), `/journals/[slug]` (honest AI labels, 0aafa85), `/feed` (validation, uploads), `/network` `/connections` `/followers` (now gated), every upload form (1898fa7), every `/admin` page (fail-closed gate).

## 3. Features completed and partial

From [FEATURE-MATRIX.md](FEATURE-MATRIX.md) (42 rows): **9 restored** (were broken), **7 working**, **23 partial**, **1 not built** (operator GST/KYC verification), **2 unavailable by design** (Hire / Quote, Vertex data). No feature is claimed complete end-to-end, because signed-in flows were not browser-tested.

## 4. Bugs found

- Ten audits: **298 findings** (P0 68, P1 93, P2 108, P3 29). They mix security, privacy, integrity, correctness, UX and performance and overlap heavily across audits; the number of distinct defects and a bug / security split were not computed.
- Database harness at baseline: **24 failing assertions** out of 27, each a confirmed defect.
- Browser run: **2 causes** for 30 failures (critical `aria-allowed-attr`; http-only console errors) plus serious axe findings `label-content-name-mismatch` and `color-contrast`.
- Migration chain: `20260907180000_identiti_integrity.sql` could not be installed on any PostgreSQL.

## 5. Bugs fixed

Audit findings across all severities: **89 fixed, 67 partially fixed, 138 open, 4 open but in progress elsewhere** ([SECURITY-REPORT.md](SECURITY-REPORT.md) summary). The 24 failing database assertions now pass (82/82 total, both grant regimes). The browser suite was re-run on the final build: 38/38 passed with no axe violations of any severity. The migration chain installs.

## 6. Security issues found

The **161 P0/P1 findings** (68 P0, 93 P1) are treated as security-relevant and listed one by one in SECURITY-REPORT.md. Highlights: anonymous seed RPCs that minted logins and renamed profiles; a shared demo password; operator console open to every account; self-promotion to organisation owner; forged accepted connections; self-verification of profiles, skills, credentials, organisations and projects; private rates and audience fields readable with the anon key; spoofable notifications; forgeable audit log; open redirect; OTP fail-open; critical RCE advisory in `next` 16.3.4.

## 7. Security issues fixed

Of the 161 P0/P1 findings: **76 fixed** (P0 44, P1 32), **52 partially fixed** (P0 23, P1 29), **30 open** (P0 1, P1 29), **3 open, in progress elsewhere** (P1). The one fully open P0 is `rls-organisations-06` (contributor writes to any project's milestones / media / skills). Dependency advisories: 12 → 0. **Database fixes are not live** until the migration is applied.

## 8. Tests added

| Kind | Added |
| --- | --- |
| Unit | 83 → **260 tests** (new suites for the route gate, OTP provider, forum redirects, upload rules, demo ids, post types, logger, SEO, i18n, OTP/KV reliability, request guards, admin lists, sign-in logic) |
| Database | New harness `tests/db/` and 7 test files (`function-privileges`, `hardening`, `smoke-read`, `demo-ids`, `journals`, `handle-history`, `recommendation-requests`): 82 tests |
| Browser | `e2e/public/public-routes.spec.ts`: 38 tests (read-only) |
| Tools | `tests/db/catalog-snapshot.mjs`, `catalog-diff.mjs` (read-only live comparison) |

## 9. Unit test results

`npm test`: **260 / 260 passed** (baseline 83 / 83).

## 10. E2E results

Public suite: first run **8 passed, 30 failed** of 38; on the final build (`5975bfc`) **38 / 38 passed with zero axe violations** (critical, serious, moderate or minor) on every public route, desktop and Pixel 7. **No signed-in E2E exists** (needs a disposable Supabase project).

## 11. Database test results

`npm run test:db`: **82 / 82 passed** under the classic Supabase default-grant regime and under a no-default-grants regime (baseline: 3 / 27).

## 12. Typecheck

Pass (lead's run after the last commit; baseline 0 errors).

## 13. Lint

Pass (lead's run; baseline 0 errors, 0 warnings).

## 14. Build

`npm run build` passes on Next.js 16.4.6 (baseline: passed on 16.3.4, 131 s). Bundle size after the sprint was not measured.

## 15. Screenshots

28 viewport screenshots (14 public routes x desktop and Pixel 7) and 30 failure screenshots in `test-results/` (git-ignored) from the single run. No screenshots of detail or signed-in pages. A full visual review is pending ([VISUAL-REVIEW.md](VISUAL-REVIEW.md)).

## 16. Accessibility

Automated axe scan of 16 public routes: 1 critical rule (`aria-allowed-attr`, fixed), 2 serious rules open (`label-content-name-mismatch` in global chrome, `color-contrast` on `/projects` and `/forums`; being fixed by the accessibility workstream). No manual or signed-in testing ([ACCESSIBILITY-REPORT.md](ACCESSIBILITY-REPORT.md)).

## 17. Performance

Measured: baseline bundle only (JS 2,201 KB raw / 654 KB gzip across 74 chunks). Changed: `getAuthContext` memoised and parallelised, uploads bypass functions. **Lighthouse and Core Web Vitals were not run** ([PERFORMANCE-REPORT.md](PERFORMANCE-REPORT.md)).

## 18. Migrations created

| File | State |
| --- | --- |
| `supabase/migrations/20261206090000_security_hardening.sql` (1,138 lines) | Committed (500c238, b11b2a7). Tested locally. **Not applied anywhere** |
| `supabase/migrations/20260907180000_identiti_integrity.sql` | Existing file, index expression corrected in place (247f0d8); reasons in SECURITY-REPORT.md |
| `supabase/migrations/20261206110000_site_journals_link_only.sql` | Uncommitted, parallel journals workstream; not reviewed here |

## 19. External dependencies missing

Migration application to staging / dev / production; a disposable staging Supabase project for signed-in E2E and catalog comparison; `REDIS_URL` in production; `OTP_HMAC_SECRET` if local OTP is ever enabled; `PLATFORM_ADMIN_USER_IDS` for the first operator; confirmation that Supabase email/password sign-in is disabled; native-speaker review of translations; Lighthouse / field performance data; Vantage-side JWT verification. Details in REMAINING-GAPS.md section 3.

## 20. Known remaining defects

Every non-fixed finding is listed by area in REMAINING-GAPS.md section 4 (209 rows: 67 partially fixed, 138 open, 4 in progress). The most important:

1. `rls-organisations-06` (P0): contributor writes to any project.
2. Any member can still send free-text ordinary notifications to anyone not blocking them.
3. Blocks enforced only for notifications and new conversation peers.
4. No operator control for GST / KYC, so no live organisation can unlock "Recruiters" audiences or earn verified badges; `project_organisations` has no writer, so organisation reviews are never possible for live organisations.
5. Private rates cannot be read back by their owner and are erased on Availability save.
6. Site journals: operator / AI columns writable through the table API; no edit / delete; unlisted journals are now link-only at the database level (fixed in `4c145d6`).
7. Operator console: verification approvals change nothing, moderation queue is a dead end, AI review pulse is hand-typed, `adminCreatePerson` can overwrite an existing member.
8. OTP: empty 2xx replies accepted; verify limit per phone+IP; account bootstrap trusts the synthetic e-mail.
9. Handle changes break old URLs (no history).
10. Unknown non-UUID `/projects/<slug>` shows an error state.

## Exact steps before production

Follow [RELEASE-CHECKLIST.md](RELEASE-CHECKLIST.md) in order. In short:

1. Back up / snapshot each database.
2. Read-only catalog snapshot of staging and production; diff with the local build; check the live state of `20260907180000_identiti_integrity.sql`.
3. Apply `20261206090000_security_hardening.sql` to staging, verify, then dev, then production (with approval); re-diff after each.
4. Env: set `PLATFORM_ADMIN_USER_IDS`, remove `PLATFORM_ADMIN_OPEN`, set `REDIS_URL`, set `OTP_HMAC_SECRET` if local OTP is enabled, leave `FIRST_PARTY_ANALYTICS` unset; review `platform_admins` rows.
5. Supabase: confirm email/password sign-in is disabled; check storage bucket limits.
6. Gates: `npm run check`, `npm run test:db` (both regimes), `npm run build`, `npx playwright test`.
7. Push the branch only after the migration is live (public repository, descriptive commit messages).
8. Deploy only with explicit approval.
