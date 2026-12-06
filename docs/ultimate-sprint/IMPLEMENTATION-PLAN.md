# Implementation plan

How the sprint chose what to fix, and in which order. Status columns are as of `d1a062f`; [PROGRESS.md](PROGRESS.md) has the per-commit log.

## Method

1. **Measure first** ([BASELINE.md](BASELINE.md)): gates, bundle, routes, dependencies at `fb005a2`.
2. **Make the database testable.** There was no way to build the schema and test it, so `tests/db/` applies the real migrations to a throwaway local PostgreSQL 17 and runs tests as `anon`, a signed-in member, staff and the service role. The baseline run was 27 tests, 3 passing; the 24 failures were confirmed defects written as assertions.
3. **Audit in parallel.** Ten read-only audits (RLS by domain, data privacy, auth/session, content actions, social actions, operator console) produced 298 findings with severity P0-P3, evidence and a suggested fix.
4. **Fix by severity and blast radius**, one commit per theme, each with tests. Database defects go into one new idempotent migration; old migrations are not edited (one exception, explained in [SECURITY-REPORT.md](SECURITY-REPORT.md)).

## Priorities

| Priority | Rule | Examples |
| --- | --- | --- |
| P0 | Anonymous or any-member compromise of other people's data or of trust signals; whole features dead | Anonymous seed RPCs and a shared demo password; operator console open to every account; self-promotion to organisation owner; forged accepted connections; self-verification; messaging and job reads failing for everyone; uploads above 1 MB impossible; a migration that cannot install |
| P1 | Privacy leaks, spoofing and broken core flows affecting real users | `notify_profile` spoofing; private rates and audience fields readable; open redirect; OTP fail-open; route gate catching public pages; forms throwing after save; AI labels on member text; unlisted journals enumerable |
| P2 | Integrity, abuse and correctness gaps with limited reach | Unbounded counters, missing pagination, non-atomic writes, audit log quality, cookie flags |
| P3 | Hygiene | Dead code, missing indexes, copy drift |

Ordering inside a priority: (a) reachable with the public anon key before signed-in only; (b) database boundary before application code, because the anon key talks to PostgREST directly and app checks can be bypassed; (c) fixes that unblock testing (the migration chain, the harness) first.

## What was planned and what happened

| # | Item | Priority | Status | Evidence |
| --- | --- | --- | --- | --- |
| 1 | Baseline measurement | - | Done | BASELINE.md (247f0d8) |
| 2 | Local database harness + catalog snapshot / diff tools | P0 enabler | Done | `tests/db/` (247f0d8) |
| 3 | Make the migration chain installable | P0 | Done | in-place index correction (247f0d8) + re-creation in §12 (500c238) |
| 4 | Operator console fail-closed | P0 | Done | 247f0d8, `bootstrap.test.ts` |
| 5 | Dependency advisories (`next` critical RCE, `zod`) | P0 | Done | 12 → 0 (247f0d8) |
| 6 | Hardening migration: RPC surface, pinning, membership, connections, applications, messaging, notifications, profile privacy | P0/P1 | Done in repository, **not applied** | 500c238, b11b2a7; 59/59 DB tests |
| 7 | Auth redirects, route gate, OTP reply check | P1 | Done (OTP partially) | b11b2a7 |
| 8 | Open redirect via forum mappings | P1 | Done | b11b2a7 |
| 9 | Broken forms, Message button crash, admin credential | P1 | Done | b11b2a7 |
| 10 | Direct-to-storage uploads | P0 | Done, not exercised against real Storage | 1898fa7 |
| 11 | Demo labelling | P1 | Done | 24718bc |
| 12 | Honest site-journal AI labels | P1 | Done (app); DB columns still writable | 0aafa85 |
| 13 | Social action validation and limits | P1 | Done for posts, comments, connections | df0fe7c |
| 14 | Unlisted journals via API, Admin Contacts disclosure | P1 | Done | 5524240 |
| 15 | Public browser smoke suite | - | Done; 8/38 on first run, fixes after it not yet re-run | d1a062f |
| 16 | Accessibility + mobile chrome | P1/P2 | In progress (parallel) | |
| 17 | SEO / indexing | P2 | In progress (parallel) | |
| 18 | Unlisted journals link-only in the database | P1 | In progress (parallel) | uncommitted `20261206110000_site_journals_link_only.sql` |
| 19 | i18n | P2 | In progress (parallel) | |
| 20 | Reliability / observability | P2 | In progress (parallel) | |
| 21 | Admin console UX | P1/P2 | In progress (parallel) | |
| 22 | Project child-table policies (`rls-organisations-06`) | P0 | **Not done** | |
| 23 | Handle history, recommendations moderation, journal editing, operator GST/KYC, moderation actions | P1 | Not done | REMAINING-GAPS.md |
| 24 | Signed-in browser tests | P1 | Not done: needs a disposable Supabase project | |
| 25 | Lighthouse / Core Web Vitals | P2 | Not done | PERFORMANCE-REPORT.md |

## Next sprint, in order

1. Apply `20261206090000` (staging → dev → production) after the live catalog check (RELEASE-CHECKLIST).
2. New migration: qualified project child-table policies (`rls-organisations-06`), pin `professional_experiences.source`, member DELETE on `organisation_members` limited to owners, `site_journals` column grants.
3. Operator GST/KYC control, so "Recruiters" audiences and verified badges can be earned.
4. Signed-in Playwright suite against a disposable Supabase project.
5. Remaining P1s in [REMAINING-GAPS.md](REMAINING-GAPS.md).
