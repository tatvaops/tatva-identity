# Visual review

**A full visual review has not been done.** It is pending.

## What exists

Screenshots exist only for public routes, from one run of the read-only smoke suite (`e2e/public/public-routes.spec.ts`) before commit `d1a062f`, in `test-results/` (git-ignored, local to the machine that ran it):

| Kind | Count | Notes |
| --- | --- | --- |
| `public-desktop.png` / `public-mobile.png` (viewport, 1440x900 and Pixel 7) | 28 | 14 routes x 2 viewports. Missing for `/` and `/search?q=site`: those tests failed on the critical axe check before the screenshot step |
| `test-failed-1.png` (Playwright on-failure screenshot) | 30 | One per failed test, including `/` and `/search?q=site` |
| `trace.zip`, `error-context.md` | 30 each | Traces and page snapshots of the failures |

Routes covered: `/`, `/service-brands`, `/product-brands`, `/professionals`, `/gig-workers`, `/companies`, `/projects`, `/journals`, `/careers`, `/jobs`, `/gigs`, `/services`, `/skills`, `/forums`, `/search?q=site`, `/auth/sign-in`.

These screenshots were not reviewed against the brand palette (background `#f4f5f8`, navy `#111a42`, ink `#0b1028` / `#1a2248`, primary `#2437d4`, white cards, Inter + Source Serif 4) in this sprint. They are above-the-fold only (`fullPage: false`).

## Not covered

- Detail pages (brands, people, passports, projects, journals, jobs, gigs).
- Every signed-in page and the operator console.
- Demo badges added in `24718bc` and the journal wording from `0aafa85` (code reviewed, not seen in a screenshot).
- Before / after comparison: there was no browser baseline at `fb005a2`.

## To do

1. Re-run `npx playwright test` after the accessibility and SEO workstreams land.
2. Review every screenshot at both viewports against the palette and typography.
3. Add detail pages and, with a disposable Supabase project, signed-in pages to the suite.
