# Mobile report

## What was tested

The public browser suite (`e2e/public/public-routes.spec.ts`, project `public-mobile`, Playwright `devices["Pixel 7"]`) ran once against a local production build on the dev Supabase data, before commit `d1a062f`. For each of 16 public routes it checks, in this order: HTTP status below 500, exactly one `h1`, horizontal overflow of at most 1 px (`scrollWidth - innerWidth`), no critical axe violation, a screenshot, no console errors.

Routes: `/`, `/service-brands`, `/product-brands`, `/professionals`, `/gig-workers`, `/companies`, `/projects`, `/journals`, `/careers`, `/jobs`, `/gigs`, `/services`, `/skills`, `/forums`, `/search?q=site`, `/auth/sign-in`.

## Results on Pixel 7

| Check | Result |
| --- | --- |
| Status < 500 | All 16 routes passed |
| One `h1` | All 16 passed |
| No sideways scroll | **All 16 passed** (the check runs before the axe and console checks, so it completed on every route) |
| No critical axe violation | 14 passed; `/` and `/search?q=site` failed `aria-allowed-attr` (header search box), fixed in `d1a062f`, not re-run |
| No console errors | Only `/auth/sign-in` passed; the 13 others that reached this check logged `ERR_SSL_PROTOCOL_ERROR`, caused by CSP `upgrade-insecure-requests` on a plain-http local server. Now ignored for http runs; not re-run |

The desktop project (1440x900) gave the same pattern. Screenshots: `test-results/*-public-mobile/public-mobile.png` for the 14 routes that got past the axe check (see [VISUAL-REVIEW.md](VISUAL-REVIEW.md)).

## Not tested

- Signed-in mobile flows: bottom navigation (`MobileBottomNav`), messages, passport editing, uploads from a phone camera, onboarding.
- Detail pages (`/service-brands/<slug>`, `/professionals/<handle>`, `/journals/<slug>`, …): not in the route list.
- Real devices, iOS Safari, slow networks, touch-target sizes, landscape.
- The sign-in form's paste handling (audit `auth-session-12`, P2, open: `maxLength` truncates pasted 91-prefixed numbers, no resend).

## In progress

The accessibility + mobile chrome workstream is working on the global chrome now. Its results are not part of this report.
