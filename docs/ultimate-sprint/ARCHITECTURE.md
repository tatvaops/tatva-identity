# Architecture as built

State of branch `sprint/ultimate-hardening` at `d1a062f`. Layers added or changed in this sprint are marked **(sprint)** with the commit. Background detail: README sections 3, 10, 11, 19, 21, 22 and `docs/professional-network-architecture.md`.

## System map

```
Browser
  └── Next.js 16.4.6 App Router on Vercel (React 19, TypeScript strict)
        ├── src/proxy.ts → lib/supabase/middleware.ts
        │     session refresh, route gate (lib/auth/route-gate.ts, sprint b11b2a7),
        │     onboarding redirect
        ├── Server Components  → lib/data/*   (anon key + user cookie, RLS applies)
        │     getAuthContext(): React cache(), parallel lookups (sprint 247f0d8)
        ├── Server Actions     → lib/actions/*, lib/admin/*
        ├── Route handlers     → app/api/*, app/auth/callback
        ├── Supabase
        │     Postgres + RLS + column grants + pinning triggers (sprint 500c238)
        │     Auth (WhatsApp OTP → session)   Storage (identity-public, identity-private)
        ├── Tatva Vision Users API (WhatsApp OTP send / verify)
        ├── Redis (optional; OTP state and rate limits; per-instance memory otherwise)
        ├── Groq (optional; journal "Publish with AI", operator path)
        └── Vantage Forums (signed redirect out, webhook in; IDENTITI hosts no posts)
```

There is no Vertex connection. Hire and Quote stay explicit unavailable boundaries.

## Supabase clients

| Client | File | Key | Use |
| --- | --- | --- | --- |
| Server (cookie) | `src/lib/supabase/server.ts` | anon + user session | Pages, actions; RLS is the boundary |
| Browser | `src/lib/supabase/browser.ts` | anon | Direct-to-storage uploads through a signed URL (sprint 1898fa7) |
| Admin | `src/lib/supabase/admin.ts` | service role, server only | Operator console, OTP user creation, forum webhook, signed upload URLs |

## Authentication

Unchanged architecture: WhatsApp OTP through Tatva Vision → `auth.admin.createUser` → server-verified magic-link token → `@supabase/ssr` cookie session.

Sprint changes (b11b2a7):

- `visionVerificationAccepted()` (`src/lib/auth/tatva-vision.ts`): a 2xx reply whose body reports failure is a rejection.
- `safeNextPath()` (`src/lib/auth/next-path.ts`) resolves `next` like a browser and rejects dot-segment and encoded-backslash bypasses; redirects keep the query string and the refreshed session cookies.

## Route gate (sprint b11b2a7)

`requiresSignIn()` in `src/lib/auth/route-gate.ts` is pure and unit tested (`route-gate.test.ts`). It matches whole path segments:

- Sections (and everything under them): `/admin`, `/messages`, `/notifications`, `/settings`, `/insights`, `/saved`, `/graph`, `/onboarding`, `/applications`, `/profile`, `/network`, `/connections`, `/followers`, `/passport/documents`, `/jobs/create`, `/gigs/create`, `/companies/new`, `/journals/new`, `/forum/new`.
- Exact: `/passport` (public passports live at `/passport/<handle>`).
- Staff leaves: `/{jobs|gigs|companies}/<id>/{edit|applications}`.

It is a convenience redirect, not the security boundary: pages, actions and RLS check the session themselves.

## Operator console gate (sprint 247f0d8, fail closed)

`src/lib/admin/bootstrap.ts` (pure, tested) and `src/lib/admin/access.ts`:

1. A `platform_admins` row admits.
2. A profile id in `PLATFORM_ADMIN_USER_IDS` is inserted into `platform_admins` on first visit (written to `audit_logs`).
3. A handle in `PLATFORM_ADMIN_HANDLES` bootstraps only while `platform_admins` is empty.
4. `PLATFORM_ADMIN_OPEN` admits every signed-in account only when it is exactly `true`/`1`/`on` **and** `NODE_ENV` is not `production`. Every `next build` output, including Vercel preview, ignores it.
5. Any lookup error, missing service role or unlisted account is a refusal. The denied page shows the visitor's own profile id so the first operator can be configured.

Operator writes are rate limited per operator after the check (b11b2a7). `getAuthContext().isPlatformAdmin` only drives the nav link; it never trusts a handle.

## Database security layers (sprint 500c238, b11b2a7)

Migration `supabase/migrations/20261206090000_security_hardening.sql` (1,138 lines, idempotent, explicit revokes from `anon` and `authenticated` so it behaves the same under both Supabase default-grant regimes):

| Layer | Objects |
| --- | --- |
| Privilege check | `security_is_privileged()`: true for `postgres`, `service_role`, `supabase_admin` or a `service_role` JWT |
| Generic pinning trigger | `security_pin_columns('col:jsonvalue', …)`: for non-privileged callers forces the value on INSERT and keeps the old value on UPDATE. Applied to `profiles` (identity / employment / trade verified, admin_hidden), `organisations` (GST / KYC verified, admin_hidden, rating, review count), `network_projects` (verified, customer_verified), `profile_skills`, `profile_certifications`, `organisation_credentials`, `organisation_performance`, `product_project_uses`, `posts` (hidden_at, created_at, authors), `job_posts` / `gig_posts` (organisation, created_at, id), `verification_requests` (decision fields) |
| Dedicated guards | `security_evidence_guard` (owner may mark evidence-backed, never verified), `security_application_guard` (application lifecycle in the database), `security_connection_guard`, `security_org_member_guard`, `security_org_creator_guard`, `security_conversation_guard`, `security_message_guard`; `decrement_gig_seats` refuses the last seat twice |
| Definer helpers for policies | `security_org_listed`, `security_is_conversation_member`, `security_conversation_member_count`, `security_conversation_peer_blocked`, `security_is_org_owner`, plus `is_org_creator`, `viewer_is_recruiter` (now requires a KYC- or GST-verified organisation), `can_review_organisation` (operator-verified shared project, not staff) |
| RPC surface | Seed and maintenance functions, trigger bodies and `write_audit`: service role only. Signed-in-only RPCs: `ensure_own_profile`, `start_direct_conversation`, `apply_community_endorsement`, `record_search_appearances`, `conversation_previews`, `existing_person_conversation`, `unread_message_counts`. `record_product_event` validates names. `notify_profile` validates kind, link, length, blocks; records `actor_profile_id` |
| Profile privacy | `profiles` SELECT limited to public columns (no about, location, availability details, rates). `public_profiles` is the one owner-rights view (`security_invoker = false`) and applies seed visibility, operator hide and per-section audiences |
| Platform tables | `audit_logs`, `api_credentials`, `forum_token_jti`, `seed_manifest`, `product_events`: no API-role access. `platform_admins`, `platform_settings`, `search_appearances`: no API-role writes |
| Re-creation | Every object of `20260907180000_identiti_integrity.sql`, in case that file never applied |

Guard rails enforced by tests (`tests/db/function-privileges.test.ts`): every `public` table has RLS; every SECURITY DEFINER function pins `search_path`; only `public_profiles` runs with owner rights.

## Uploads (sprint 1898fa7)

```
browser ── prepareMediaUpload / prepareDocumentUpload (server action: user, kind, type, size, org rights)
        ←─ short-lived signed upload URL for <userId>/… in identity-public or identity-private
browser ── uploadToSignedUrl: file goes straight to Supabase Storage (src/lib/media/client-upload.ts)
browser ── finishMediaUpload / finishDocumentUpload (server re-reads the stored object's size and type,
           deletes it on mismatch, then attaches it)
```

Rules shared by client and server: `src/lib/media/upload-rules.ts` (images 5 MB, video MP4/WebM 50 MB, documents JPEG/PNG/WebP/PDF 10 MB). Operator uploads use the same path; operator storage paths reject `.` and `..`. Reason: server actions accept 1 MB and Vercel functions 4.5 MB, so the advertised limits never worked.

## Demo labelling (sprint 24718bc)

Seeded records use fixed ids. `isDemoRecordId()` (`src/lib/domain/demo.ts`) recognises them without a query; `DemoBadge` (`src/components/identity/demo-badge.tsx`) shows "Demo" on entity cards, detail headers, directories, feed posts, job/gig detail, brand, professional, gig-worker, passport, project pages and landing tiles. `tests/db/demo-ids.test.ts` fails if a seed breaks the id convention or a live record matches it.

## Other sprint additions

| Module | Purpose | Commit |
| --- | --- | --- |
| `src/lib/observability/log.ts` | Structured JSON logging with key and value redaction (OTP, tokens, phones, e-mails, JWTs). At `d1a062f` it is used only in `src/lib/actions/media.ts`; wider wiring is part of the reliability workstream, in progress | 247f0d8 |
| `firstPartyAnalyticsEnabled()` in `src/lib/config.ts` | `FIRST_PARTY_ANALYTICS=off` stops product events, view counters and search appearances (dev and browser tests) | 247f0d8 |
| `src/lib/domain/post-types.ts` | Post-type allow-list shared by composer and server | df0fe7c |
| `src/lib/domain/site-journal.ts` | `MEMBER_ENTRY_TYPES`; AI summary only from operator-published text | 0aafa85 |
| `tests/db/*` | Local PostgreSQL 17 harness, catalog snapshot / diff tools | 247f0d8 |
| `playwright.config.ts`, `e2e/public/*` | Read-only public browser smoke suite (desktop 1440x900, Pixel 7) | 247f0d8, d1a062f |
