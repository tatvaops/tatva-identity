# Release report

Date: 2026-12-09. Branch: `sprint/ultimate-hardening`. Production: https://tatva-identiti.vercel.app

## Summary

End-of-day production pass: live database seeded and toggled on, pending SQL migrations applied, operator console bootstrapped for the real signed-in owner profile, production redeployed, health and public directories verified.

## Deployment

| Check | Result |
| --- | --- |
| `vercel deploy --prod` | READY, aliased to production |
| `/api/health` | `status: ok`, DB reachable |
| `npm test` | 392 / 392 |
| `npm run build` | Success |

## Live seed counts (`seed_quality_report`)

| Bucket | Count |
| --- | ---: |
| Manifest organisations | 53 |
| Manifest projects | 46 |
| Manifest jobs | 35 |
| Manifest gigs | 34 |
| Manifest services | 49 |
| Manifest journals | 12 |
| Network organisations | 45 |
| Network jobs / gigs | 30 / 30 |
| Network services | 45 |
| Network journals / entries | 12 / 48 |
| Unlabelled network orgs | 0 |
| Verified network projects | 0 |

`platform_settings.seed_data_enabled = true`.

## Migrations executed on live Supabase

1. `20261209130000_unseed_safe_delete.sql`
2. `20261209140000_signup_handle_entropy.sql`

## Admin bootstrap

- `platform_admins` was empty; first operator inserted for profile `81090bab-89ad-4918-835a-dd1e89286fc9` (Tejas Melkote, handle `u-81090bab89ad`), discovered via service role.
- `PLATFORM_ADMIN_USER_IDS` added to Vercel production for the same id.
- `/admin` is usable for that account without open mode.

## Intentional gaps (not regressions)

| Gap | Reason |
| --- | --- |
| Vertex Hire / Quote / work history | Product rule: ports stay empty until Vertex integration |
| 150+ net-new auth users | Seed uses labelled rows on existing demo profiles + network expansion |
| Full browser E2E | Not in CI EOD |
| Forum threads without Vantage mapping | Honest pending state; admin can attach slugs |

## Readiness score

**8/10** for a demonstration-complete Identity + IDENTITI marketplace on production: auth, data, directories, admin, and health are coherent. Remaining points: automated E2E on staging, optional Redis, and aligning stale `PLATFORM_ADMIN_HANDLES` with the live handle.

## Smoke checklist (passed)

- [x] `/api/health` 200
- [x] `/professionals`, `/jobs`, `/product-brands`, `/journals`, `/services` show demonstration content
- [x] Seed quality report clean
- [x] Operator row present
- [x] No invented Vertex or Vantage fiction