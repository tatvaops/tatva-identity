# Route inventory

Every `page.tsx` and `route.ts` under `src/app` at `d1a062f`: **76 pages and 14 route handlers** (90, the same as the baseline build in [BASELINE.md](BASELINE.md)). Parallel workstreams may add files such as `robots.ts` / `sitemap.ts`; those are not listed.

Sources: the code, the ten audit reports and the public browser run. "Smoke" = covered by `e2e/public/public-routes.spec.ts` (status < 500, one `h1`, no sideways scroll, no critical axe violation, no console errors) at desktop 1440x900 and Pixel 7.

## Classifications

| Class | Meaning |
| --- | --- |
| fully_functional | Works end to end with no known open defect of P1 or higher in its path |
| backend_connected | Reads / writes real data through Supabase; works, with open P2/P3 issues or not exercised in a browser |
| partially_functional | Works, but a P1 gap (or a missing part of the feature) remains on this route |
| ui_only | Renders without its own data path (redirects included here when the route only forwards) |
| integration_dependent | Needs an external service or secret (Tatva Vision, Vantage, signing key) |
| broken-before-sprint-now-fixed | Was broken or unsafe at `fb005a2`; fixed on this branch. **Database fixes need migration `20261206090000` applied** |
| intentionally_unavailable | Deliberately not built (product rules) |

No route is classed fully_functional: none has been exercised signed-in in a browser, and the database fixes are not live. Hire and Quote are intentionally unavailable controls inside brand pages, not routes.

Auth: **public**, **signed-in**, **staff** (signed-in and organisation staff, checked in page and RLS), **operator** (platform operator, fail-closed gate in `src/app/admin/layout.tsx`).

## Public pages

| Route | Auth | Class | Notes |
| --- | --- | --- | --- |
| `/` | public | backend_connected | Demo tiles labelled (24718bc). Smoke: failed critical axe `aria-allowed-attr` on the header search box; fixed in d1a062f, not re-run |
| `/service-brands` | public | backend_connected | Smoke: only http-only console noise |
| `/service-brands/[slug]` | public | partially_functional | AI review pulse is operator-typed (admin-console-security-07, open). Hire / Quote intentionally unavailable. Discuss is integration_dependent |
| `/product-brands` | public | backend_connected | Smoke: only http-only console noise |
| `/product-brands/[slug]` | public | backend_connected | Demo label (24718bc) |
| `/product-brands/[slug]/products/[productId]` | public | backend_connected | |
| `/professionals` | public | partially_functional | Directory sees only the first N profiles, filtered in memory (data-privacy-16, open). Smoke: http-only noise |
| `/professionals/[handle]` | public | backend_connected | Section privacy now enforced by the database (500c238). Demo label (24718bc). Message button crash fixed (b11b2a7) |
| `/gig-workers` | public | partially_functional | Same directory limit as `/professionals` |
| `/gig-workers/[handle]` | public | backend_connected | As `/professionals/[handle]` |
| `/people` | public | ui_only | Redirect to `/professionals` (stable legacy URL) |
| `/people/[username]` | public | ui_only | Redirect to the person's canonical URL |
| `/companies` | public | backend_connected | `?q=` was spliced into a PostgREST `or()` filter; escaped in df0fe7c |
| `/companies/[slug]` | public | broken-before-sprint-now-fixed | Slugs starting with `new` were forced to sign in (auth-session-06); fixed b11b2a7, browser test added |
| `/companies/[slug]/followers` | public | backend_connected | |
| `/org/[slug]` | public | ui_only | Alias redirect to `/companies/[slug]` |
| `/org/[slug]/[tab]` | public | backend_connected | Unknown tab → 404 |
| `/org/[slug]/passport` | public | backend_connected | Business passport; still lists Bank / PF / ESI / PAN verification rows (rls-organisations-24, P2, open) |
| `/projects` | public | backend_connected | Serious axe `color-contrast` (a11y workstream in progress) |
| `/projects/[id]` | public | partially_functional | Unknown non-UUID slug shows an error state, so the journal redirect and 404 never run (data-privacy-17, open) |
| `/projects/new` | public | ui_only | Redirect to `/journals/new` |
| `/journals` | public | backend_connected | |
| `/journals/[slug]` | public | partially_functional | AI labels honest and "not a verified project" shown (0aafa85). No edit / delete (actions-content-14). Unlisted journals still enumerable through the table API (DB fix in progress) |
| `/careers` | public | broken-before-sprint-now-fixed | `jobs_read` sub-selected an ungranted column, so job reads failed wherever `20260907200000` is applied; fixed in 500c238 |
| `/careers/[id]` | public | ui_only | Stable share link, redirects to `/jobs/[id]` |
| `/jobs` | public | broken-before-sprint-now-fixed | As `/careers`. Demo listings labelled but still accept applications |
| `/jobs/[id]` | public | broken-before-sprint-now-fixed | As `/careers` |
| `/gigs` | public | broken-before-sprint-now-fixed | `gigs_read`, same defect |
| `/gigs/[id]` | public | broken-before-sprint-now-fixed | Last seat can no longer be oversold (500c238) |
| `/services` | public | backend_connected | |
| `/skills` | public | backend_connected | |
| `/forums` | public | integration_dependent | Lists Vantage mappings; IDENTITI hosts no posts. Serious axe `color-contrast` (in progress) |
| `/search` | public | backend_connected | Search appearance event still never recorded (P2). Smoke: critical axe fixed in d1a062f, not re-run |
| `/feed` | public read, signed-in to post | backend_connected | Post type allow-list, length limits, own-media check, rate limits (df0fe7c); composer uploads above 1 MB fixed (1898fa7) |
| `/forum/go/[entityType]/[entityId]` | public | broken-before-sprint-now-fixed | Was an open redirect (actions-content-07); now Vantage https origin only (b11b2a7). Depends on Vantage |
| `/auth/sign-in` | public | integration_dependent | WhatsApp OTP via Tatva Vision. Smoke: passed on both viewports. `?next=` hardened (b11b2a7) |

## Signed-in pages

| Route | Auth | Class | Notes |
| --- | --- | --- | --- |
| `/onboarding` | signed-in | backend_connected | Gate exists only in the proxy (auth-session-18, P3) |
| `/forum/new/[entityType]/[entityId]` | signed-in | integration_dependent | Needs `IDENTITI_FORUM_PRIVATE_KEY`; Vantage must verify the JWT. GET mints tokens (actions-content-28, P2) |
| `/messages` | signed-in | broken-before-sprint-now-fixed | Every member query failed with infinite recursion (rls-social-01) and the Message button crashed the page (actions-social-04); fixed 500c238, b11b2a7. `?person=` still starts a thread on GET (rls-social-30) |
| `/notifications` | signed-in | backend_connected | Notifications constrained in the database (500c238); free-text ordinary kinds remain |
| `/passport` | signed-in | partially_functional | Owner cannot read back private rates and saving Availability erases them (rls-identity-05, actions-content-25) |
| `/passport/[handle]` | public | backend_connected | Demo label (24718bc); section audiences enforced by the database |
| `/passport/documents` | signed-in | broken-before-sprint-now-fixed | Uploads above 1 MB were rejected before the action ran; direct-to-storage since 1898fa7 (not exercised against a real bucket) |
| `/profile` | signed-in | ui_only | Redirect to own profile or `/onboarding` |
| `/network` | signed-in | partially_functional | Was not gated (auth-session-14, fixed b11b2a7). Remove connection / Mute unreachable (rls-social-15, open). Re-request after decline fixed in the database |
| `/connections` | signed-in | partially_functional | As `/network` |
| `/followers` | signed-in | partially_functional | As `/network` |
| `/graph` | signed-in | backend_connected | |
| `/saved` | signed-in | backend_connected | |
| `/applications` | signed-in | backend_connected | Applicants can only withdraw; lifecycle enforced by the database (500c238) |
| `/insights` | signed-in | backend_connected | UI shows counts; RLS still lets the owner read searcher ids (data-privacy-09, open) |
| `/settings` | signed-in | broken-before-sprint-now-fixed | Handle changes always failed (rls-identity-14); fixed 500c238. Handle history / reserved names still open |
| `/companies/new` | signed-in | partially_functional | Forms no longer throw after save (b11b2a7). "Public identity" choice ignored on create (rls-organisations-27, P2) |
| `/companies/[slug]/edit` | staff | partially_functional | Recruiters can still edit the organisation and credentials (actions-content-08). Self-promotion to owner blocked in the database |
| `/journals/new` | signed-in | backend_connected | Form no longer throws after save (b11b2a7); members cannot create AI-labelled entries (0aafa85) |
| `/jobs/create`, `/gigs/create` | staff | backend_connected | |
| `/jobs/[id]/edit`, `/gigs/[id]/edit` | staff | backend_connected | Gig edit overwrites the live seat counter (rls-opportunities-14, P2) |
| `/jobs/[id]/applications`, `/gigs/[id]/applications` | staff | partially_functional | Decisions are final and cannot be re-pointed (500c238). 'Message applicant' does not check the person applied (actions-social-14) |

(The two create, two edit and two applications routes are six separate pages.)

## Operator console (`/admin`, all operator, fail-closed since 247f0d8)

Before the sprint every signed-in account was an operator with service-role writes unless `PLATFORM_ADMIN_OPEN=false` (admin-console-security-01). That applied to all 15 pages below; only `/admin` itself is counted as broken-before-sprint-now-fixed for it.

| Route | Class | Notes |
| --- | --- | --- |
| `/admin` | broken-before-sprint-now-fixed | Gate |
| `/admin/verifications` | partially_functional | Approving skill / credential / project requests changes nothing but notifies approval (admin-console-security-09) |
| `/admin/people` | partially_functional | `adminCreatePerson` overwrites an existing member found by phone (admin-console-security-04) |
| `/admin/people/[id]` | backend_connected | |
| `/admin/organisations` | backend_connected | |
| `/admin/organisations/[id]` | partially_functional | Add credential fixed (b11b2a7). No GST / KYC control (admin-console-security-13); AI pulse hand-typed (-07) |
| `/admin/projects` | partially_functional | Contributors added with `opted_in = true` and no consent (rls-organisations-15) |
| `/admin/site-journals` | backend_connected | |
| `/admin/opportunities` | partially_functional | No takedown, only close (rls-opportunities-12) |
| `/admin/contacts` | broken-before-sprint-now-fixed | Showed the latest private message of every member-to-organisation thread; vendor notes only since 5524240 |
| `/admin/moderation` | partially_functional | Reports cannot be opened or acted on (admin-console-security-10); admin UX workstream in progress |
| `/admin/activity` | partially_functional | Aggregates a capped sample (rls-platform-19) |
| `/admin/audit` | backend_connected | Forged rows through `write_audit` no longer possible (500c238) |
| `/admin/forums` | broken-before-sprint-now-fixed | Stored any URL that `/forum/go` then followed; validated since b11b2a7 |
| `/admin/settings` | backend_connected | Stale "temporarily open" copy replaced (247f0d8) |

## Route handlers

| Route | Methods / caller | Auth | Class | Notes |
| --- | --- | --- | --- | --- |
| `/api/auth/whatsapp/send-otp` | sign-in form | public | integration_dependent | Limits per phone and per IP (5 / 15 min); per instance without `REDIS_URL` |
| `/api/auth/whatsapp/verify-otp` | sign-in form | public | integration_dependent | 2xx-with-failure-body rejected (b11b2a7); empty 2xx still accepted; verify limit per phone+IP only (auth-session-03, -05) |
| `/auth/callback` | magic link / PKCE | public | backend_connected | |
| `/api/forum/webhooks/discussion-created` | Vantage | bearer credential | integration_dependent | URL and slug validated (b11b2a7); single global rate-limit bucket remains |
| `/api/search/discover` | header search box | public | backend_connected | Unthrottled and uncached (actions-content-29, data-privacy-26, P2) |
| `/api/site-journals` | no in-app caller | public | broken-before-sprint-now-fixed | Listed anyone's unlisted journals by `ownerId` (5524240) |
| `/api/site-journals/[slug]` | no in-app caller | public / owner | backend_connected | All failures return 400 (actions-content-20, P2) |
| `/api/site-journals/[slug]/submit` | no in-app caller | owner | backend_connected | |
| `/api/site-journals/[slug]/entries` | no in-app caller | contributor | backend_connected | |
| `/api/site-journals/[slug]/entries/[entryId]/field-notes` | no in-app caller | signed-in | backend_connected | |
| `/api/site-journals/[slug]/entries/[entryId]/field-notes/[commentId]` | no in-app caller | author | backend_connected | |
| `/api/admin/site-journals` | no in-app caller | operator | backend_connected | admin-console-security-29 (P2) |
| `/api/admin/site-journals/[id]` | no in-app caller | operator | backend_connected | |
| `/api/admin/site-journals/entries/[entryId]` | no in-app caller | operator | backend_connected | |

## Totals

| Class | Pages | Handlers |
| --- | --- | --- |
| broken-before-sprint-now-fixed | 13 | 1 |
| partially_functional | 20 | 0 |
| backend_connected | 34 | 10 |
| integration_dependent | 3 | 3 |
| ui_only | 6 | 0 |
| fully_functional | 0 | 0 |
| intentionally_unavailable | 0 (Hire / Quote are in-page controls) | 0 |
| **Total** | **76** | **14** |
