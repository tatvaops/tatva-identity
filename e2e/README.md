# Browser tests (Playwright)

```bash
npm run build
npx playwright test                          # starts `next start -p 3100` with FIRST_PARTY_ANALYTICS=off
E2E_BASE_URL=https://staging.example npx playwright test   # against a deployment
```

## Projects

| Project | What it does | Writes data? |
| --- | --- | --- |
| `public-desktop` (1440×900) and `public-mobile` (Pixel 7) | Visits every public route: status < 500, exactly one `h1`, no console errors, no sideways scroll, no critical axe (WCAG 2.2 AA) violations, a screenshot per route in `test-results/`. Also checks the sign-in gate keeps `next` and that unsafe `next` values are refused. | No. Safe against any deployment. |
| `signed-in` | Reserved for journeys that create accounts and content (sign-in with OTP, onboarding, passport edits, applications, messaging, journals, operator review). Runs only with `E2E_WRITABLE_BACKEND=1`. | Yes. **Only ever point it at a disposable Supabase project**, never the live one. |

The local server runs with `FIRST_PARTY_ANALYTICS=off`, so browsing during tests never writes `product_events`, view counters or search appearances.

When the local server is plain `http://`, the CSP's `upgrade-insecure-requests` turns same-origin subresource requests into failing `https://` requests; those `ERR_SSL_PROTOCOL_ERROR` console messages are ignored for `http` runs only.

## Signed-in journeys: what is needed

1. A disposable Supabase project with all migrations applied (`supabase/migrations`, in order).
2. `TATVA_VISION_OTP_ENABLED=false` and `OTP_HMAC_SECRET` set on the test server, so sign-in codes are issued locally (the code is shown only to localhost requests in development builds).
3. `E2E_WRITABLE_BACKEND=1`.

Database-level rules (RLS, grants, triggers, RPC privileges) are covered separately and without any Supabase project by `npm run test:db` (see `tests/db/README.md`).
