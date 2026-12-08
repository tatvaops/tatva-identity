# Engineering progress

Branch: `sprint/ultimate-hardening`. This file records what was actually implemented in the autonomous sprint, not a plan.

## Done this session

- Repository state inspected: latest commit `e5dcc7e`, uncommitted README and schema-bundle edits already present.
- Existing seed path inspected (`seed_auth_user`, `seed_demo_data`, `seed_identiti_marketplace`, `unseed_platform`, `seed_manifest`).
- Added `supabase/migrations/20261208120000_identiti_network_seed.sql`.
  - `seed_identiti_network()` builds a fictional network on the **existing** demonstration profiles.
  - It does **not** insert auth users. Creating 150 extra accounts would violate the "do not mint hundreds of auth users" rule and the shared-project signup scope.
  - Rows are deterministic, labelled, `verified = false`, idempotent on the `demo-net-` prefix, and registered in `seed_manifest`.
  - Public journal reads now also require `seed_visible('journal', id)`, so hiding demonstration data hides these journals. Non-seed journals are unaffected.
  - `seed_quality_report()` returns manifest counts, network counts, unlabelled orgs, and verified demo projects (expected 0).
- Regression test: `src/lib/domain/network-seed.test.ts`.
- README already documents the December reliability, backup, and trust work (uncommitted in this branch).

## Passport comparison on jobs and gigs

Signed-in passports are compared with open roles using skills and city already stored on the records.

- `src/lib/domain/opening-fit.ts` decides label overlap. A shared generic word such as "engineer" is not treated as the same skill. There is no match percentage.
- Job and gig pages explain the overlap, or say clearly when skills are missing or could not be loaded.
- `/jobs`, `/careers` and `/gigs` say how many listings on the current page name a passport skill.
- Other open roles on a job page are ordered by skills shared with that role, then by the existing recency order.

## Not done, and why

- 150 new professionals, 100 feed comments/reactions, and product-catalogue rows were **not** seeded. They need either more auth users or marketplace tables this function deliberately does not invent.
- Migrations were **not** applied to the live Supabase project.
- `npm run test:db` and Playwright were not run in this session (local database and browser were not part of this change).
- Passport, admin, and directory redesigns already landed in earlier commits. This session did not reopen them.

## How to load the network

After the original demonstration seed is present:

```sql
select public.seed_identiti_network();
select public.seed_quality_report();
```

Remove everything, including the original demo, with `select public.unseed_platform();`.
