# Release report

Date: 2026-12-08. Branch: `sprint/ultimate-hardening`.

## This change

One migration and one unit test. No application code paths changed except database policy for public journal reads.

## Before production

1. Apply `supabase/migrations/20261208120000_identiti_network_seed.sql` on **staging**, not by editing live data from this session.
2. Confirm original demo profiles exist, then `select public.seed_identiti_network();`
3. Confirm `seed_quality_report()` shows `unlabelled_network_orgs = 0` and `verified_network_projects = 0`.
4. Toggle `seed_data_enabled` off and confirm `demo-net-` journals disappear from the public list, then turn it back on.
5. Confirm a real (non-seed) published journal still loads.
6. Keep `PLATFORM_ADMIN_OPEN=false` with named operators before a production lock-down. This session did not change that flag.

## Quality gate run for this change

`npx tsx --test src/lib/domain/network-seed.test.ts` — 2 passed, 0 failed. The full `npm test` suite and Playwright were not re-run for this SQL-only change. `npm run test:db` was not run because the migration was not applied.

## Deployment readiness

**6/10** for production of *this* seed. The SQL is reversible and labelled, but it has not been applied or counted on a real database. The rest of the platform's operational readiness (health, backups, Tokyo region, admin lock) is documented in `docs/OPERATIONS.md` and is unchanged.

## Next command

```text
npm test
```

Then, on staging only:

```sql
select public.seed_identiti_network();
select public.seed_quality_report();
```
