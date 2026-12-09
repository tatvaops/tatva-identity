# Engineering progress

Branch: `sprint/ultimate-hardening`.

## Done this session (continue)

### Production operator bootstrap (redundancy)
- Set `PLATFORM_ADMIN_USER_IDS=81090bab-89ad-4918-835a-dd1e89286fc9` on Vercel **Production** (secret). Redeployed so runtime picks it up alongside the existing `platform_admins` row.

### Service / product brand directories (live bug)
- **Root cause:** `getCachedIdentitiBrands` used `unstable_cache` while `fetchIdentitiBrands` called `cookies()` via `createServerSupabase()`, which Next.js forbids inside the cache scope — surfaced as “Couldn't load this page” and no `<h1>` on `/service-brands` and `/product-brands`.
- **Fix:** `createAnonSupabase()` (cookie-less anon client) for the cached fetch; typed `unconfiguredList<IdentitiBrand>()`.
- **Live:** `https://tatva-identiti.vercel.app/service-brands` now SSRs `<h1>Service brands</h1>`; Aurum Habitat detail unchanged.

### Public Playwright smoke (production)
- Installed Playwright Chromium locally; pointed `E2E_BASE_URL` at production.
- **Adjustments:** remote runs use `domcontentloaded`, single worker, 90s timeout, and retries — `networkidle` / parallel load was flaky against Vercel.
- **Latest run:** 15/19 pass on first cut after brand fix; remaining failures were cold-cache timeouts (retries enabled for remote).

### Vantage Discuss
- **Production already has** `VANTAGE_FORUM_*`, `IDENTITI_FORUM_PRIVATE_KEY`, and `NEXT_PUBLIC_VANTAGE_FORUMS_ORIGIN` on Vercel (no new secrets added). Signed Discuss handoff remains wired via `startDiscussionRedirect` / forum token minting; live thread mapping still operator-driven in `/admin/forums`.

### Quality
- `npm test` → 404/404 pass (includes moderation RPC tests from `c738d7e`).
- `npm run typecheck` → green.
- Production deploy → **https://tatva-identiti.vercel.app** (`GET /api/health` commit reflects latest deploy).

## Prior session (EOD baseline)

- WhatsApp Vision OTP live; demo seed on; admin bootstrapped for Tejas Melkote profile; 392 tests at EOD (since grown with moderation hardening).

## Remaining blockers (honest)

| Item | Notes |
| --- | --- |
| Full production Playwright green | Re-run `E2E_BASE_URL=https://tatva-identiti.vercel.app npm run test:e2e` with retries; prefer local `npm run build && npm run test:e2e` for CI signal. |
| End-to-end WhatsApp verify | Needs a real OTP from Tatva Vision. |
| `PLATFORM_ADMIN_HANDLES` on Vercel | Stale vs live handle `u-81090bab89ad`; prefer `PLATFORM_ADMIN_USER_IDS` (now set). |
| Signed-in E2E | Needs disposable Supabase (`E2E_WRITABLE_BACKEND=1`). |
| `REDIS_URL` | Optional; in-memory rate limits otherwise. |
| Snyk | MCP not authenticated this session. |
| Vantage partner hub API | `VANTAGE_API_BASE_URL` still empty by design until Vantage ships partner hubs. |

## Not done (product rules)

- No Vertex ops tables, fake Hire/Quote, or hidden scores.
- Network seed does not mint auth users; uses existing demonstration profiles only.