# Tatva IDENTITI

**Tatva IDENTITI** (package `tatva-identity`) is a standalone professional identity network for construction, interiors, manufacturing and allied trades. People and organisations publish a public passport: who they are, what they delivered, labelled evidence, availability, jobs and gigs. Discussions about a brand happen on **Vantage Forums**. Hire, quote, attendance, payroll and site operations stay in **Tatva Vertex**, which is not this repository.

- Live development site: [https://tatva-identity-dev.vercel.app](https://tatva-identity-dev.vercel.app/)
- Repository: [https://github.com/tatvaops/tatva-identity](https://github.com/tatvaops/tatva-identity)
- Vantage (separate product): [https://vantage.withtatva.ai](https://vantage.withtatva.ai)

This README is the engineering and operator reference for the platform **as built**. It documents every route, HTTP endpoint, server action, library module, UI component, database object and environment variable. Deeper design notes live in [`docs/`](#27-related-documents).

> **Reading guide.** New engineer? Read [Latest changes](#latest-changes), then sections 1–6 and 7–9. Operator? Read 18, 5 and [`docs/OPERATIONS.md`](docs/OPERATIONS.md). Integrating Vantage? Read 14 and `docs/vantage-forum-integration.md`. Changing the database? Read 21 and 22.

---

## Latest changes

This is the current state of branch `sprint/ultimate-hardening` (through `e5dcc7e`). It is what is in the working tree and on that branch, not a roadmap. Deeper measurements live in [`docs/ultimate-sprint/`](docs/ultimate-sprint/) and [`docs/OPERATIONS.md`](docs/OPERATIONS.md).

### Reliability and operations

The live site used to hang for 7–14 seconds when the Supabase hostname did not resolve, because `supabase-js` retried failed reads three times (1 s + 2 s + 4 s). Every Supabase client now shares `src/lib/supabase/resilient-fetch.ts`:

- None of `supabase-js`'s own retries. A read whose connection was dropped is sent once more, straight away; a write never is.
- Hard request timeout (8 seconds; 6 seconds in the session proxy).
- A per-instance circuit breaker. After three network-level failures in a row (DNS, refused connection, timeout) with no answer in between, further calls fail immediately for 10 seconds. One dropped connection or one slow query never opens it, and neither do HTTP 4xx/5xx responses.
- Measured against an unreachable database: pages fail in about 0.02–0.22 s instead of 7–14 s, and show an honest unavailable state.

Serving and uptime:

| Piece | Behaviour |
| --- | --- |
| Region | `vercel.json` pins functions to **`hnd1` (Tokyo)**, next to the current Supabase project (`ap-northeast-1`). An earlier pass used Mumbai; Tokyo is the current setting because that is where the database is. |
| Health | `GET /api/health` returns **200** when the app and database answer, **503** otherwise. Body is status, a boolean, latency, region and a short commit SHA. No secrets or row data. |
| Keep-alive | Vercel Cron (`17 3 * * *`) calls `GET /api/cron/keepalive`. It requires `Authorization: Bearer <CRON_SECRET>`. One real query a day so a free-plan project is not paused for inactivity. GitHub Actions also pings `/api/health` as a second keep-alive. |
| Backups | Local: `npm run backup:data` → `backups/backup-<stamp>/` (gitignored); one-shot restore: `npm run restore:data -- --confirm --users` (`scripts/backup-data.mjs` / `restore-data.mjs`). Nightly GitHub Actions (`.github/workflows/db-backup.yml`) encrypts the same service-role export. No `pg_dump` required on Windows. Details: [`docs/OPERATIONS.md`](docs/OPERATIONS.md). |
| Schema bundles | `supabase/bundles/identiti-schema-production.sql` (no demo) and `identiti-schema-with-demo.sql` are one-paste schemas for a new project. Apply any newer file in `supabase/migrations/` after the bundle. |

Repository secrets for backups: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `BACKUP_PASSPHRASE`. Optional Actions variable: `HEALTH_URL`. Vercel also needs `CRON_SECRET`.

### Database (December 2026 migrations)

Apply these after the September migrations, in filename order. Database tests (`npm run test:db`) cover both grant regimes; the Wave 2 commit recorded **224** database tests passing.

| Migration | What changed |
| --- | --- |
| `20261206090000_security_hardening.sql` | Hardening pass on grants and policies |
| `20261206110000_site_journals_link_only.sql` | Unlisted journals, entries and field notes are no longer listable through the table API. Readers load them by slug via `journal_get_by_slug`, `journal_entries_for` and `journal_field_notes_for` |
| `20261206120000_profile_handle_history.sql` | A renamed handle still resolves (`identity_resolve_handle`) and stays reserved for its owner. Old URLs redirect permanently |
| `20261206130000_recommendation_requests.sql` | Only the person who was asked can answer a request, once. One open request per pair. Readable without relying on Supabase default grants |
| `20261206160000_operator_console_trust.sql` | Verification review is truthful. GST/KYC verification stores evidence notes. AI pulse is no longer free-typed operator text |
| `20261207090000_trust_and_listings.sql` | Contributors cannot write other people's projects. Project–organisation links need the other side to confirm. Review labels come from evidence; one review per organisation. Recruiters cannot edit the organisation; the last owner cannot be removed. Operators can take down jobs and gigs. **Demonstration listings refuse real applications** |
| `20261207091000_social_and_journals.sql` | Blocks apply in both directions. Viewer and searcher identities stay private (aggregate counts only). Hidden profiles and organisations hide their child records. Recommendations can be edited and removed. Journal contributor invitations, owner editing, and operator-only journal fields are pinned |
| `20261207120000_identiti_signup_scope.sql` | `profiles` rows are created only for IDENTITI accounts, so other apps on a shared Supabase project are left alone |
| `20261222150000_tatva_pm_identity.sql` | **Applied status not recorded: confirm with the owner before relying on the number-to-TatvaOps-id binding.** TatvaOps WhatsApp identity and encrypted token store. `tatva_pm_identities` records, per profile, the TatvaOps PM user id and the API host that issued it, so Dev and production ids never mix; sign-in refuses a number already bound to a different PM id. `tatva_ops_token_store` keeps TatvaOps access and refresh tokens, encrypted with `TATVA_TOKEN_ENCRYPTION_KEY`. RLS on; anon and authenticated cannot read either table (service role only). Until it is applied, sign-in still works but records neither, and the TatvaOps panels and vendor-image actions stay off, because `loadTatvaCallerSession` refuses any session without a binding. After it is applied, each member must sign in with WhatsApp again to be bound. Safe to re-run |
| `20261222170000_crew_invites.sql` | **Not applied yet: needs the owner's approval.** Crew join links (`organisation_invites`; only a sha256 hash of each link's secret is stored), a team roster, and `professional_experiences.confirmed_at`. Members can no longer mark their own role `organisation_verified`; only the organisation named on the role can confirm it, through `crew_confirm_role`, once the business has a checked GST or KYC record. Leaving a team ends the open role there. **One-time cleanup:** `organisation_verified` labels that no organisation gave go back to `self_declared` (seeded demonstration rows are untouched). Safe to re-run |
| `20261222200000_work_confirmations.sql` | **Not applied yet: needs the owner's approval.** Work confirmations by link (`work_confirmations`). Only a sha256 hash of each link token is stored. Answers go through `answer_work_confirmation` only. Editing a confirmed role or photo lapses its confirmation, and a block between the two people hides it. Safe to re-run |
| `20261223090000_opening_alerts.sql` | **Not applied yet: needs the owner's approval.** Job and gig alerts (`opening_alerts`, `opening_alert_deliveries`), owner-only RLS, no anon grant. A trigger on new `job_posts`/`gig_posts` sends `opening_alert` notifications: 5 a day per member then one summary; 3 alerting openings a day per organisation without a checked KYC or GST record, 20 once one is checked; none from such an organisation in its first day. `notify_profile` is unchanged, so members cannot send this kind. Publishing never fails because of alerts. Safe to re-run |
| `20261223100000_enquiries.sql` | **Not applied yet: needs the owner's approval.** Structured enquiries (`enquiries`): a status (New, Replied, Closed) on a request thread between a buyer and an organisation's recipient or a person. Only the two people involved can read a request, and members can only close it. `create_enquiry` (signed in only, SECURITY DEFINER) refuses hidden and demonstration targets, the organisation's own team, organisations nobody receives for and blocked pairs. Triggers mark a request Replied on the first reply and close open requests when either side blocks the other. `enquiry_reply_median` returns only a median first-reply time, and only once enough people asked. Safe to re-run |

### Crew invites and team page

Owners and admins bring their crew onto IDENTITI with join links shared on WhatsApp or as a QR code: one person (single use, 14 days), a crew link (5 to 50 uses, 1 to 30 days), or an existing member by handle. A joiner signs in, finishes onboarding if needed, and joins from `/join/<token>`; the role they add is saved as self declared. The team page (`/companies/<slug>/team`) lists members, access, roles waiting for confirmation and the invite links. Once the business has a checked GST or KYC record, an owner or admin can confirm a member's role, which then shows as **Employer confirmed**. Members manage their teams under **Where you work** in Settings (switch `settings-where-you-work`, which works without the migration).

- Switch: `company-crew-invites`, plus a check that the migration above is applied; both fail closed. Until then `/join/<token>` and the team page answer 404 and no invite buttons show.
- Join links are noindex, kept out of robots.txt and sent with `Referrer-Policy: no-referrer`.
- Before applying the migration to a live project, count the roles its one-time cleanup will reset: `select count(*) from public.professional_experiences e where e.source = 'organisation_verified' and not exists (select 1 from public.seed_manifest s where s.entity_kind = 'experience' and s.entity_id = e.id);`
- Tests: `tests/db/crew-invites.test.ts` (database) and `src/lib/domain/crew-invites.test.ts`.

### Work confirmations by link

A member asks a supervisor or client to confirm one self-declared role or one claimed work photo. The link works once and lasts 14 days. The person who opens it signs in, picks how they know the work, and confirms or declines. A confirmation shows on public pages as **Confirmed by &lt;name&gt;, &lt;role&gt; at &lt;company&gt;**, under the record's own label. It never says verified and never changes that label. Declines stay private. The member can hide a confirmation, either person can remove it, and operators can remove one (with an evidence note) from the person's console page.

- Switch: `passport-work-confirmations`. Nothing shows until the migration above is applied. With the switch off, the ask buttons go, `/confirm/<token>` answers 404 and the lines are hidden.
- Limits: 3 open links per item and 20 per member, 20 answers a day per person, and 5 confirmations between the same two people.
- Tests: `tests/db/work-confirmations.test.ts` (database) and `src/lib/domain/work-confirmation.test.ts`.

### Job and gig alerts

Members keep up to 5 alerts (the work and/or the place; gigs, jobs or both; optional job type) at `/jobs/alerts`, started from a filtered board ("Alert me about new matches"), the For you band, or a closed or full listing. When a new opening names them, the database sends one in-app notification.

- Switch: `posting-opening-alerts`. Nothing shows until the migration above is applied (cached readiness probe). Off: the alert UI and `/jobs/alerts` go and nothing is sent; saved alerts are kept.
- Limits: 5 alert notifications a day per member, then one summary (every match waits on `/jobs/alerts`); 3 alerting openings a day per organisation without a checked KYC or GST record, 20 once one is checked; nothing from such an organisation in its first day; never demonstration, closed, hidden or full openings, the poster, the organisation's creator or staff, or anyone with a block or mute.
- Tests: `tests/db/opening-alerts.test.ts` (database), `src/lib/domain/opening-alerts.test.ts`, `src/lib/domain/opening-fit.test.ts`, `src/lib/domain/opening-match.test.ts` and `src/lib/features/table-ready.test.ts`.

### Enquiries

Buyers send a short, structured request from company, service brand and product brand pages ("Request a callback", "Ask about this service", "Ask the brand about this product") and from the pages of professionals and gig workers who are open to work or list services. The request (call me back, visit my site or send details; what it is about, where, when, an optional budget band, and how to reply) lands in Messages with a status card. `/enquiries` lists sent and received requests with New, Replied and Closed. Every request says it is not a quote or a booking; quotes and hiring belong to Tatva Vertex.

- Switches: `company-enquiries` (main), `company-reply-time` (the "Usually replies within …" line) and `posting-pro-callback` (people's pages), plus a check that the migration above is applied; all fail closed. Until then every page keeps the earlier contact dialogs and `/enquiries` answers 404.
- Reply times are never estimated: the median of real first replies on IDENTITI, shown only once at least 5 people asked in the last 90 days and at least half got a reply.
- Never offered on demonstration pages, to the page's own team, between blocked people, or where nobody receives requests (the button says why).
- Limits: 5 requests per 10 minutes and 30 a day per member, 3 a day to the same page, and 30 closes an hour.
- Tests: `tests/db/enquiries.test.ts` (database), `src/lib/domain/enquiry.test.ts` and `src/lib/domain/conversation-identity.test.ts`.

### Trust, journals and the operator console (app)

- Journal owners can edit and delete; contributors are invited from the journal UI. **My journals** lists the signed-in person's own drafts and unlisted journals. `GET /api/site-journals` no longer accepts another person's `ownerId` to list their unlisted journals.
- Admin Contacts shows vendor-request notes from the contact form, not the latest private message of every organisation thread.
- The operator console is gated per page. Trust controls match the migrations above (labelled evidence, not a typed score).
- Profile saves report fields the database dropped instead of failing silently.
- Directories paginate. Unknown `/projects/[id]` returns not-found. Staff messaging checks that the sender is an applicant before opening a hiring thread.
- Follows, reactions and endorsements are rate-limited. Session bootstrap adopts only a matching account. Repeated reads in one request are deduped.
- Social actions reject non-UUIDs before an id reaches a PostgREST filter. Posts allow only known types (no badge spoofing), cap body length, and accept media only from the author's own upload. Organisation directory search escapes `?q=` before it is spliced into an `or()` filter.
- Site-journal AI copy keeps the evidence-only label. Demonstration records are labelled wherever they appear. A gig with no seats left shows **Full** on the card.
- Uploads go directly to Storage (the browser does not proxy the file through the Next.js server).

### Public product experience

The same sprint redesigned the public and signed-in surfaces inside the existing brand system (ink, `#2437d4`, Source Serif display, Inter UI). It did not add Vertex, payroll, or invented scores.

- Landing, shared cards, directories, person / brand / company / project passports, jobs, careers, journals, feed, messaging, onboarding and the passport workspace are mobile-first, with honest empty states.
- Global chrome targets WCAG 2.2 AA: accessible names, contrast tokens, 44px targets, combobox semantics on header search, dialogs and drawers that scroll on small screens, no iOS input zoom. Playwright (`npm run test:e2e`) visits public routes on desktop and a phone viewport and checks status, a single `h1`, console errors, sideways scroll and critical axe violations. The recorded public suite was **38/38** with no axe violations.
- SEO: `metadataBase` and title template, `robots.txt`, `sitemap.xml` (public, non-demo records only), web manifest, `X-Robots-Tag: noindex` on private routes, canonical and privacy-safe metadata, JSON-LD for jobs, organisations and people.
- i18n: typed dictionaries with per-key English fallback. Navigation, sign-in, onboarding and common actions are translated for Hindi, Kannada, Tamil, Telugu, Marathi, Bengali and Gujarati. Those translations are marked for native-speaker review.
- Profiles can remove a connection and mute. The passport has a recommendation-request inbox. Careers stays the shareable apply surface (`/careers`, `/careers/[id]` → canonical job).

Unit tests: `npm test` runs every `src/**/*.test.ts` (the Wave 2 commit recorded **378** passing). `npm run typecheck`, `npm run lint` and `npm run build` are the release gate alongside `npm run test:db`.

### Demonstration network expansion

`supabase/migrations/20261208120000_identiti_network_seed.sql` adds `seed_identiti_network()` and `seed_quality_report()`. It does **not** create auth users. Run `select public.seed_demo_data();` first, then `select public.seed_identiti_network();` on a non-production database. The function is idempotent (clears prior `demo-net-%` rows first) and every new row is in `seed_manifest`, so `select public.unseed_platform();` removes it with the rest of the demo.

When run it adds 45 organisations, 40 projects, 30 jobs, 30 gigs, 12 journals (48 weekly entries) and 48 posts, all labelled "Demonstration". Projects stay `verified = false`. Listings sit on seed organisations, so demonstration listings refuse real applications. This was not executed against the live database in the authoring session. Counts after a run come from `select public.seed_quality_report();`. See `SEED_DATA_REPORT.md`.

---

## Table of contents

- [Latest changes](#latest-changes)

1. [What this product is](#1-what-this-product-is)
2. [Hard product rules](#2-hard-product-rules)
3. [Technology stack and architecture](#3-technology-stack-and-architecture)
4. [Getting started](#4-getting-started)
5. [Environment variable reference](#5-environment-variable-reference)
6. [Repository structure](#6-repository-structure)
7. [Pages and routing](#7-pages-and-routing)
8. [HTTP API reference](#8-http-api-reference)
9. [Server actions reference](#9-server-actions-reference)
10. [Authentication in depth](#10-authentication-in-depth)
11. [Authorization, visibility and privacy](#11-authorization-visibility-and-privacy)
12. [Data access layer (`src/lib/data`)](#12-data-access-layer-srclibdata)
13. [Domain layer (`src/lib/domain`)](#13-domain-layer-srclibdomain)
14. [Integrations (Vantage, Vertex, Groq, Tatva Vision)](#14-integrations)
15. [Feature deep dives](#15-feature-deep-dives)
16. [Operations console (`/admin`)](#16-operations-console-admin)
17. [UI layer: design system, components and features](#17-ui-layer)
18. [Operator runbook](#18-operator-runbook)
19. [Media and storage](#19-media-and-storage)
20. [Internationalisation](#20-internationalisation)
21. [Database](#21-database)
22. [Security model](#22-security-model)
23. [Testing](#23-testing)
24. [Deployment](#24-deployment)
25. [What is still not connected](#25-what-is-still-not-connected)
26. [Troubleshooting](#26-troubleshooting)
27. [Related documents](#27-related-documents)

---

## 1. What this product is

IDENTITI is a **proof-led identity layer**, not a brochure site and not a workforce-management system.

| It does | It does not |
| --- | --- |
| Public people, companies, brands, projects, jobs, gigs, feed, messages | Host forum threads (Vantage does) |
| WhatsApp OTP sign-in and a Supabase session | Store Aadhaar, bank, payroll, PF/ESI, medical or home address |
| Operator console to publish and moderate **live** records with photos | Duplicate Vertex sites, gangs, attendance, DPR |
| Labelled trust, requirement fit and AI pulse from first-party fields | Invent a hidden reputation score |
| Map a brand to a Vantage thread after a human publishes | Auto-publish a forum post or invent a thread slug |
| First-party vendor contact / enquiry on IDENTITI | Fulfil Vertex Hire or Quote |
| Weekly **site journals** (execution diaries) with field notes | Replace a verified project record or a Vertex site |
| Global **careers portal** and application pipeline | Run payroll or onboarding for hires |

Display name, tagline and ecosystem name come from env (`NEXT_PUBLIC_PRODUCT_*`, read in `src/lib/config.ts`). UI copy uses **IDENTITI**.

### Who uses it

| Persona | What they do |
| --- | --- |
| **Visitor (signed out)** | Browse brands, professionals, gig workers, projects, published journals, careers; search; view public passports |
| **Person (signed in)** | Own a passport (experience, skills, credentials, evidence, services, availability), connect/follow, message, apply to jobs/gigs, write site journals |
| **Organisation staff** (`owner` / `admin` / `recruiter`) | Edit the company/brand page, post jobs and gigs, manage applications, invite members |
| **Platform operator** | Use `/admin` to publish live records, moderate, verify, map forums, mint webhook credentials |
| **Vantage (external system)** | Receives signed discussion hand-offs; calls the webhook to save thread slugs |

---

## 2. Hard product rules

These are enforced in schema, UI and admin copy. Do not "finish" a screen by violating them.

1. **No Vertex operational tables** in this database (no sites, gangs, attendance, payroll).
2. **Hire** and **Quote** stay explicit Vertex boundaries (`vertexHireAvailable` / `vertexQuoteAvailable` are `false` in `src/lib/integrations/vertex.ts`). Buttons explain that the path is not connected.
3. **No Aadhaar, bank, payroll, PF/ESI, medical, home address** columns. `gstin` exists on organisations for operators but is **not** granted to `anon` or `authenticated` public selects.
4. **No mysterious hidden score.** Passport strength is completeness of real sections. Trust breakdown is labelled public evidence.
5. **WhatsApp OTP** via Tatva Vision; session is Supabase. Phone users are created as `phone_91{digits}@tatvaops.local`.
6. **First-party `product_events` only.** No third-party analytics vendor.
7. **Demo rows are labelled demonstration data** (handles like `seed-ananya`). They can be hidden without delete.
8. **Never invent a live Vantage API URL.** Leave `VANTAGE_API_BASE_URL` empty until Vantage confirms a partner hub API.
9. IDENTITI **never auto-publishes** a forum post and **never invents** a `thread_slug`.
10. **AI output is always labelled and evidence-only.** Site-journal summaries/insights carry an "AI-assisted … evidence-only" prefix and never invent dates, costs, people or outcomes.
11. **Site journals are not verified projects.** They live in their own tables (`site_journals*`) separate from `network_projects`.

---

## 3. Technology stack and architecture

### 3.1 Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16.3 (App Router, Turbopack), React 19, TypeScript 5.9 (`strict`) |
| Host | **Vercel only.** There is no Render worker or separate API process |
| Database | Supabase Postgres. Schema in `supabase/migrations/` |
| Auth | WhatsApp OTP → `auth.admin.createUser` → magic-link token verified server-side → cookie session (`@supabase/ssr`) |
| Storage | Supabase Storage: `identity-public` (images ≤ 5 MB, MP4/WebM ≤ 50 MB), `identity-private` (owner documents ≤ 10 MB) |
| Styling | Tailwind CSS v4 (`@tailwindcss/postcss`), tokens in `src/app/globals.css`, shadcn "new-york" primitives (`components.json`) |
| UI primitives | Radix UI, `cmdk`, `vaul` (drawer), `sonner` (toasts), `lucide-react` icons, `framer-motion` |
| Forms / validation | `react-hook-form` + `@hookform/resolvers`, **`zod` v4** |
| Client data | `@tanstack/react-query` (provider only), `@tanstack/react-table` |
| Graph / charts | `@xyflow/react` (work graph), `recharts` |
| Cache / limiter | `ioredis` when `REDIS_URL` is set, in-memory `Map` otherwise |
| QR codes | `qrcode` (passport QR) |
| Fonts | Inter (UI) + Source Serif 4 (display) via `next/font/google` |
| Tests | Node test runner via `tsx` (`npm test`) |
| Lint | ESLint 9 with `eslint-config-next` (core-web-vitals + typescript) |

Path alias: `@/*` → `./src/*` (`tsconfig.json`).

### 3.2 System diagram

```
Browser
  └── Next.js 16 (App Router) on Vercel
        ├── src/proxy.ts            Session refresh + auth gate + onboarding redirect
        ├── Server components       Fetch via src/lib/data/*  (anon key + RLS, user cookie)
        ├── Server actions          src/lib/actions/*, src/lib/admin/*  (mutations)
        ├── Route handlers          src/app/api/*, src/app/auth/callback
        ├── Supabase (Postgres + Auth + Storage)
        │     ├── anon key + user JWT  → RLS is the security boundary
        │     └── service role (server only) → /admin writes, OTP user create, forum links
        ├── Tatva Vision Users API  (WhatsApp OTP send/verify)   [TATVA_USERS_API_BASE_URL]
        ├── Groq API (optional)     (site journal "Publish with AI") [GROQ_API_KEY]
        ├── Redis (optional)        (OTP state + rate limits shared across instances)
        └── Redirect / webhook ↔ Vantage Forums (separate product)
```

### 3.3 Three Supabase clients

| Client | File | Key used | Where | Purpose |
| --- | --- | --- | --- | --- |
| Server (cookie) | `src/lib/supabase/server.ts` → `createServerSupabase()` | anon + user session cookies | Server components, server actions | Everything a signed-in user can do under RLS |
| Browser | `src/lib/supabase/browser.ts` → `createBrowserSupabase()` | anon | Client components | Rarely used; reads obey RLS |
| Admin | `src/lib/supabase/admin.ts` → `createAdminSupabase()` | **service role** | Server only | Operator writes, OTP user creation, forum link resolution, webhook. Returns `null` if env is missing |

`src/lib/supabase/middleware.ts` (`updateSession`) is the cookie-refresh and gate logic used by `src/proxy.ts`.

### 3.4 Request lifecycle

1. **`src/proxy.ts`** runs on every request except `_next/static`, `_next/image`, `favicon.ico` and image files. It calls `updateSession()`:
   - Skips `/api/auth/*` entirely.
   - Refreshes the Supabase session cookie via `supabase.auth.getUser()`.
   - If a signed-in user hits `/auth/sign-in`, redirects to `safeNextPath(?next)` (default `/feed`).
   - For `/auth/*` returns the response untouched.
   - **Auth gate**: if the path is protected and there is no user → redirect to `/auth/sign-in?next=<path>`. Protected = prefixes `/admin`, `/messages`, `/notifications`, `/settings`, `/insights`, `/saved`, `/jobs/create`, `/gigs/create`, `/companies/new`, `/graph`, `/onboarding`, `/applications`, `/profile`, `/passport/documents`; exact `/passport`; and any path ending in `/applications` or `/edit`.
   - **Onboarding gate**: a signed-in user whose `public_profiles.full_name` is empty or `"New professional"` is redirected to `/onboarding` (with `?next=` preserving intent), except on `/onboarding` and `/api/*`.
2. **Layouts** build the shell:
   - `src/app/layout.tsx` — fonts, `<html lang>` from the locale cookie, `AppProviders`.
   - `src/app/(network)/layout.tsx` — calls `getAuthContext()`, wraps in `SessionProvider` + `AppShell`.
   - `src/app/admin/layout.tsx` — `requirePlatformAdmin()` / `requireOperatorPage()`; redirects anonymous users, renders `AdminDenied` for non-operators, shows a development-only amber banner when `PLATFORM_ADMIN_OPEN=true` on a non-production build.
3. **Pages** are async server components that call `src/lib/data/*` loaders and pass plain props to feature components in `src/features/*`.
4. **Mutations** are server actions (`"use server"`) that call `requireUser()`, validate with `zod`, rate-limit with `limitAction()`, write via Supabase, then `revalidatePath()`.

### 3.5 Result and error conventions

- Loaders return `ListResult<T>` / `ItemResult<T>` (`{ data, meta: { configured, error }, total? }`) from `src/lib/data/query.ts`. Database error text is **never** surfaced; `publicErrorMessage()` returns a fixed friendly string.
- Actions return `ActionResult = { ok: true; id?: string } | { ok: false; error: string }`. `fail()` runs the message through `publicActionError()` which hides anything that looks like a database/PostgREST error or is longer than 140 chars.
- "Supabase not configured" is a first-class state (`meta.configured = false`) rendered by `QueryNotice`.

---

## 4. Getting started

### 4.1 Prerequisites

- Node.js 20+ and npm
- A Supabase project (Postgres + Auth + Storage)
- (Optional) Redis, a Tatva Vision API reachable from your machine, a Groq key

### 4.2 Install and run

```bash
npm install
cp .env.example .env.local     # PowerShell: Copy-Item .env.example .env.local
# fill in secrets (see section 5)
npm run dev                    # http://localhost:3000
```

### 4.3 Apply the database schema

Apply **all** files in `supabase/migrations/` to the linked Supabase project, **in filename order** (SQL editor or Supabase CLI). Then optionally load demo content:

```sql
select public.seed_demo_data();
select public.seed_identiti_marketplace();
select public.seed_identiti_media_connect();
```

(`supabase/seed.sql` runs exactly these three calls. `supabase/unseed.sql` runs `select public.unseed_platform();`.)

### 4.4 Local sign-in without WhatsApp

Set `TATVA_VISION_OTP_ENABLED=false`. In development the send-OTP API returns `dev_otp` in the JSON response and the sign-in form shows it. Production builds and Vercel runtimes never issue on-screen codes: there, mobile sign-in is paused instead (`503`, `code: "signin_paused"`).

On-screen codes also need `IDENTITI_LOCAL_OTP=on` and your own number in `IDENTITI_LOCAL_OTP_PHONES` in `.env.local`, on a development server reached from the same machine (`npm run dev` binds to `127.0.0.1`). See section 5.3 and [`docs/whatsapp-sign-in.md`](docs/whatsapp-sign-in.md), which also covers the operator switch for WhatsApp sign-in (`settings-signin-whatsapp`, on by default).

### 4.5 Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | `next dev --turbopack -H 127.0.0.1` (this machine only) |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | `eslint` |
| `npm test` | Every `src/**/*.test.ts` via `tsx --test` (see section 23) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run test:db` | Database tests under `tests/db/` (needs the local test database) |
| `npm run test:e2e` | Playwright public smoke (`playwright test`) |
| `npm run check` | Typecheck, lint and unit tests |

Run before deploying: `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`, `git diff --check`.

---

## 5. Environment variable reference

Copy `.env.example` → `.env.local`. **Never commit `.env.local`** (it is git-ignored). Set the same keys on the Vercel project (Production) and **redeploy** after changes.

### 5.1 Product branding

| Variable | Default | Used in |
| --- | --- | --- |
| `NEXT_PUBLIC_PRODUCT_NAME` | `Tatva Identity` | `config.ts`, metadata, `utils.productName()` |
| `NEXT_PUBLIC_PRODUCT_TAGLINE` | `Verified professional identity for every kind of work` | default meta description |
| `NEXT_PUBLIC_ECOSYSTEM_NAME` | `Tatva` | `utils.ecosystemName()` |

### 5.2 Required to run

| Variable | Scope | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | public | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | public | Browser + RLS client |
| `SUPABASE_SERVICE_ROLE_KEY` | **server only** | Admin console, OTP user create, storage as operator, forum links. Also fallback HMAC secret for local OTP. Never `NEXT_PUBLIC_`. For a hosted project (`https://<ref>.supabase.co`) only the legacy `service_role` JWT for that same project is accepted: not an `sb_secret_` key, the project's `anon` key or another project's key. Without a usable key, sign-in pauses itself: the sign-in page says sign-in isn't set up on this site yet, no code is sent or shown (WhatsApp or on-screen), and both OTP routes answer `503` with `code: "SIGN_IN_NOT_CONFIGURED"`. It comes back by itself on the first deploy with a usable key. `GET /api/health` reports `sessionConfigured` and `sessionKey` (`ok`, `missing`, `not_a_jwt`, `other_project` or `not_service_role`, never the value), and opening the sign-in page logs an `auth.session_not_configured` error, at most every 10 minutes per server instance |
| `TATVA_STACK` | server | Optional kill switch. `dev` forces devopsapi even on production Identiti. Cannot force opsapi from a non-prod deployment |
| `TATVA_USERS_API_BASE_URL` | server | **Ignored for host selection** (Drawn2 rule). Host is `devopsapi.withtatva.ai` unless production Supabase (`ridivwybxpmryutaublg`) + `NODE_ENV`/`VERCEL_ENV=production` and `TATVA_STACK` is not `dev`, then `opsapi.withtatva.ai`. Both hosts are in CSP `connect-src` |
| `TATVA_SERVICE_TOKEN` | server | Vendor list, vendor detail, and service catalog (`Authorization: Bearer`) |
| `TATVA_VENDOR_API_KEY` | server | Vendor address and vendor image delete (`x-api-key`, never Bearer) |
| `TATVA_PM_USERS_API_KEY` | server | Signed-in user's own address (`x-api-key`, never Bearer) |
| `TATVA_MEDIA_HOSTS` | server | Extra public hosts TatvaOps pictures may come from. Production accepts none until its CloudFront host is confirmed |
| `TATVA_VISION_OTP_ENABLED` | server | Anything but `false` ⇒ WhatsApp codes through the TatvaOps Users API. `false` ⇒ no WhatsApp codes: mobile sign-in is paused, except for on-screen codes on an opted-in development server (section 4.4) |
| `NEXT_PUBLIC_APP_ORIGIN` | public | This deployment's origin: JWT `return_url`, webhook host, canonical/OpenGraph URLs |

The three TatvaOps credentials (`TATVA_SERVICE_TOKEN`, `TATVA_VENDOR_API_KEY`, `TATVA_PM_USERS_API_KEY`) never stand in for one another, and each belongs to one TatvaOps stack: never set a Dev value on production.

Optional: `SUPABASE_DB_URL` (CLI/local use only; not read by the app).

### 5.3 Auth support

| Variable | Purpose |
| --- | --- |
| `REDIS_URL` | Shared state for OTP and rate limits across Vercel instances. Without it, an in-memory `Map` is used (per instance, lost on cold start) |
| `OTP_HMAC_SECRET` | **Server only.** Signs the short-lived proof that a sign-in code was accepted, and keys on-screen codes on a developer machine. Development falls back to a dev-only value; production builds (every Vercel deployment, Dev included) have no fallback. Without it, production keeps no accepted-login retry: a used code entered again goes back to TatvaOps, which refuses it. Sign-in itself is unaffected. Set it on production and Dev deployments if you want the same-browser retry (one session at most, within 2 minutes). Production never issues on-screen codes |
| `TATVA_TOKEN_ENCRYPTION_KEY` | **Server only.** Encrypts the TatvaOps access and refresh tokens and the short-lived sign-in records the server keeps (AES-256-GCM). It also keys the short references to ids in `tatva.session_mismatch` warnings, so log readers cannot match them against guessed ids; without it those warnings carry no ids, even outside production. Use 32 random bytes as hex or base64. In production, without it, none of these are stored; outside production a development key is derived instead |
| `IDENTITI_WHATSAPP_SIGNIN` | Overrides the operator switch `settings-signin-whatsapp` (WhatsApp sign-in codes; on by default, and an operator can pause it at `/admin/features`): `on` forces it on, `off` forces it off, unset leaves it to the switch. See [`docs/whatsapp-sign-in.md`](docs/whatsapp-sign-in.md) |
| `IDENTITI_LOCAL_OTP` | `on` lets a development server show the site's own sign-in codes on screen, to requests from the same machine only, while WhatsApp codes are not in use. No effect in production builds. **Never set it on Vercel or any shared server** |
| `IDENTITI_LOCAL_OTP_PHONES` | Required with `IDENTITI_LOCAL_OTP`: the only mobile numbers that can get an on-screen code (comma or semicolon separated). Unset or empty refuses every number. List only your own |

### 5.4 Operations

| Variable | Default | Purpose |
| --- | --- | --- |
| `PLATFORM_ADMIN_OPEN` | **closed** (unset) | Must be an explicit `true`/`1`/`on` **and** a non-production runtime to admit every signed-in account. Production builds (`NODE_ENV=production`, including Vercel) **always ignore** this flag |
| `PLATFORM_ADMIN_USER_IDS` | — | Comma-separated profile UUIDs. Recommended bootstrap: ids never change hands. Visiting `/admin` upserts a match into `platform_admins` |
| `PLATFORM_ADMIN_HANDLES` | — | Comma-separated handles (no `@`). Honoured **only while `platform_admins` is empty** (first-operator bootstrap). Handles are reserved so they cannot be claimed by someone else |
| `CRON_SECRET` | — | Bearer secret for `GET /api/cron/keepalive`. If unset, the route returns 401. Vercel Cron sends `Authorization: Bearer <CRON_SECRET>` when this is set |
| `FIRST_PARTY_ANALYTICS` | on | Set to `off` for local/dev and automated browser tests so test traffic never lands in the shared `product_events` / view counters |

### 5.5 AI (optional)

| Variable | Default | Purpose |
| --- | --- | --- |
| `GROQ_API_KEY` | — | Enables "Publish with AI" via Groq. Server-only. Without it the app falls back to deterministic evidence-only text |
| `GROQ_MODEL` | `llama-3.1-8b-instant` | Chat-completions model |

### 5.6 Vantage Forums

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_VANTAGE_FORUMS_ORIGIN` | Default `https://vantage.withtatva.ai`. No trailing slash |
| `IDENTITI_FORUM_PRIVATE_KEY` | HMAC-SHA256 secret used to sign context JWTs. **Required for "Discuss"** |
| `VANTAGE_FORUM_PUBLIC_KEY` | Same secret held by Vantage. IDENTITI only checks "is it set" for the Settings page |
| `VANTAGE_FORUM_WRITE_TOKEN` | Bearer for `POST /api/forum/webhooks/discussion-created` |
| `VANTAGE_ALLOWED_RETURN_ORIGINS` | Extra allowed `return_url` origins (comma-separated). `http://localhost:3000`, `https://tatva-identity-dev.vercel.app` and `NEXT_PUBLIC_APP_ORIGIN` are always allowed |
| `VANTAGE_API_BASE_URL` | **Leave empty** until Vantage ships partner hubs |
| `VANTAGE_FORUM_READ_TOKEN` | Bearer for that future API |

### 5.7 Generating secrets (PowerShell; OpenSSL is often missing on Windows)

```powershell
# IDENTITI_FORUM_PRIVATE_KEY (give Vantage the same string as VANTAGE_FORUM_PUBLIC_KEY)
$bytes = New-Object byte[] 48
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
[Convert]::ToBase64String($bytes)

# VANTAGE_FORUM_WRITE_TOKEN
$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
($bytes | ForEach-Object { $_.ToString('x2') }) -join ''
```

Do not paste generated values into chat or git. After adding keys on Vercel, **redeploy**. Admin → Settings must show **Signing key: set**. Vantage must still implement `GET /forums/new?context=` verification; IDENTITI only mints the JWT.

Keep the production origin on the **Supabase Auth allow-list** for `/auth/callback`.

---

## 6. Repository structure

```
PassportIdentity/
├── .env.example                 Template for env vars (committed)
├── .env.local                   Real secrets (git-ignored — never commit)
├── .gitignore
├── components.json              shadcn/ui config (style new-york, lucide icons, aliases)
├── document.md                  Long-form product roadmap (vision / phases), not API docs
├── eslint.config.mjs            ESLint flat config (next core-web-vitals + typescript)
├── next.config.ts               Security headers, CSP, image remotePatterns
├── next-env.d.ts                (generated, git-ignored)
├── package.json / package-lock.json
├── postcss.config.mjs           Tailwind v4 PostCSS plugin
├── tsconfig.json                strict TS, `@/*` → `src/*`
├── docs/                        Architecture, data model, security, gaps, release, Vantage
├── supabase/
│   ├── migrations/              Source of truth for schema (19 SQL files, apply in order)
│   ├── seed.sql                 Loads demo data
│   └── unseed.sql               Removes demo data
└── src/
    ├── proxy.ts                 Next 16 proxy (formerly middleware): session + gates
    ├── app/                     Routes (App Router)
    │   ├── (network)/           Public + signed-in product pages (inside AppShell)
    │   ├── admin/               Operations console (inside AdminShell)
    │   ├── api/                 JSON route handlers
    │   ├── auth/                Sign-in page + callback route
    │   └── layout/page/error/not-found/globals.css   Root shell
    ├── components/              Reusable UI (ui, identity, layout, providers, states, cards)
    ├── features/                Domain UI: one folder per product area
    └── lib/                     Everything that is not UI
        ├── actions/             User server actions
        ├── admin/               Operator gate, listings, create/edit actions
        ├── auth/                Phone normalisation, OTP, session, KV, rate limit
        ├── data/                Read queries + mappers (granted columns only)
        ├── domain/              Pure rules and zod schemas (no I/O)
        ├── i18n/                Locale list + dictionaries
        ├── integrations/        Vantage, Vertex (stub), Groq
        ├── media/               publicMediaUrl, YouTube helpers
        ├── supabase/            Clients + env helpers
        ├── types/               Shared TypeScript types
        └── config.ts / public-error.ts / utils.ts
```

Layering rule: **`domain` has no I/O**, `data` reads, `actions`/`admin` write, `features`/`components` render. Pages orchestrate.

---

## 7. Pages and routing

All routes are under `src/app`. `(network)` is a route group (no URL segment). Most directories also contain a `loading.tsx` skeleton; `(network)/error.tsx`, `admin/error.tsx` and root `error.tsx` render `ErrorState` with a retry.

### 7.1 Primary navigation

Header (`GlobalHeader` in `components/layout/app-shell.tsx`): **Service brands, Product brands, Professionals, Gig workers, Projects, Site journals, Careers, Brand forum**, plus **Admin** for operators. Feed, Jobs, Gigs, Messages, Companies, Notifications, Saved, Applications, Insights and Profile sit in the Work/account menus. Mobile uses a bottom nav (Discover, People, Careers, Proof, Inbox, More) via `MobileBottomNav`.

### 7.2 Public directories and profiles

| Route | File | What it shows |
| --- | --- | --- |
| `/` | `app/page.tsx` | Concept landing (`MarketingHome`) with featured brands, people, projects, jobs, gigs, posts |
| `/service-brands` | `(network)/service-brands/page.tsx` | Organisations with `passport_kind = service_brand` (`BrandDirectory`) |
| `/service-brands/[slug]` | `…/[slug]/page.tsx` | `ServiceBrandView`: overlay hero, showreel, requirement fit, projects, strengths, labelled AI pulse, trust ring, vendor contact, discuss button |
| `/product-brands` | `product-brands/page.tsx` | `passport_kind = product_brand` |
| `/product-brands/[slug]` | `…/[slug]/page.tsx` | `ProductBrandView`: product families, application proof, factory video, people |
| `/product-brands/[slug]/products/[productId]` | `…/products/[productId]/page.tsx` | Single product with project uses |
| `/professionals` | `professionals/page.tsx` | People with `occupation_mode` `white_collar` or `freelancer` (`IdentitiPeopleDirectory`) |
| `/professionals/[handle]` | `professionals/[handle]/page.tsx` | `ProfessionalView`: career, projects, experience, certs, endorsements. Redirects gig occupations to `/gig-workers/…` |
| `/gig-workers` | `gig-workers/page.tsx` | `blue_collar` or `contractor` (`GigWorkerDirectory`) |
| `/gig-workers/[handle]` | `gig-workers/[handle]/page.tsx` | `GigWorkerView`: portfolio photos, skill facts, supervisor reviews. Redirects non-gig occupations away |
| `/people` | `people/page.tsx` | Redirects to `/professionals` preserving query string |
| `/people/[username]` | `people/[username]/page.tsx` | Legacy person URL → `personPublicHref()` |
| `/companies` | `companies/page.tsx` | All organisation types (`CompanyDirectory`) |
| `/companies/[slug]` | `companies/[slug]/page.tsx` | Generic company page (`CompanyProfileView`). Typed brands redirect to their brand route. Records an org view |
| `/companies/[slug]/edit` | `…/edit/page.tsx` | Staff-only org editor (`OrganisationForm` + catalogue/invite forms) |
| `/companies/[slug]/followers` | `…/followers/page.tsx` | Org followers list |
| `/companies/new` | `companies/new/page.tsx` | Create an organisation (creator becomes owner) |
| `/org/[slug]` | `org/[slug]/page.tsx` | Alias → `/companies/[slug]` |
| `/org/[slug]/[tab]` | `org/[slug]/[tab]/page.tsx` | Company page on a tab: `about`, `services`, `projects`, `people`, `jobs`, `posts`, `credentials`, `reviews` (404 otherwise) |
| `/org/[slug]/passport` | `org/[slug]/passport/page.tsx` | Public Business Passport (shareable, QR). Typed brands redirect to their brand page |
| `/projects` | `projects/page.tsx` | Network projects (verified project identity). Not a Vertex site record |
| `/projects/[id]` | `projects/[id]/page.tsx` | `ProjectProfileView` (covers, YouTube, QC notes, contributors, product uses). Falls back to a site-journal slug and redirects to `/journals/[slug]` |
| `/projects/new` | `projects/new/page.tsx` | Redirects to `/journals/new` |
| `/journals` | `journals/page.tsx` | Site-journal directory with filters (`JournalsFeedView`) |
| `/journals/[slug]` | `journals/[slug]/page.tsx` | `SiteJournalView`: timeline, health, AI summary, field notes |
| `/journals/new` | `journals/new/page.tsx` | Create a journal (`SiteJournalCreateForm`). Auth required |
| `/careers` | `careers/page.tsx` | Global careers portal (reuses `JobsView`) |
| `/careers/[id]` | `careers/[id]/page.tsx` | **Stable share link**; redirects to `/jobs/[id]` |
| `/jobs`, `/jobs/[id]` | `jobs/…` | Job list and detail (`JobsView`, `JobDetail`) |
| `/jobs/create`, `/jobs/[id]/edit`, `/jobs/[id]/applications` | `jobs/…` | Staff forms and applicant review |
| `/gigs`, `/gigs/[id]` | `gigs/…` | Shift/crew listings (`GigsView`, `GigDetail`) |
| `/gigs/create`, `/gigs/[id]/edit`, `/gigs/[id]/applications` | `gigs/…` | Staff forms and applicant review |
| `/services` | `services/page.tsx` | Organisation + profile services catalogue |
| `/skills` | `skills/page.tsx` | Skills catalogue; each links to `/search?q=…` |
| `/forums` | `forums/page.tsx` | Hub of brand → Vantage mappings (`ForumsHubView`). IDENTITI does not host posts |
| `/search` | `search/page.tsx` | Weighted ranking over people, orgs, jobs, gigs (`SearchView`). Not vector search |

Occupation routing: `personPublicHref(handle, occupationMode)` sends `blue_collar`/`contractor` to `/gig-workers/…`, everyone else to `/professionals/…`. Brand routing: `brandPublicHref(kind, slug)` → `/service-brands/…`, `/product-brands/…`, else `/companies/…`.

### 7.3 Signed-in workspace

| Route | Purpose |
| --- | --- |
| `/auth/sign-in` | WhatsApp OTP (`SignInForm`). Accepts `?next=` and `?error=link` |
| `/onboarding` | 7-step wizard (`OnboardingWizard`); `ProfileBootstrapRecovery` repairs a missing profile row |
| `/feed` | Network posts, comments, reactions (`FeedView`) |
| `/messages` | Direct threads. `?org=slug`, `?person=id` or `?c=conversationId` start/open a conversation |
| `/notifications` | In-app notifications with mark-all-read |
| `/passport` | Owner **passport workspace**; `?section=` one of `identity, employment, skills, services, projects, credentials, education, references, availability, evidence, documents` (aliases `overview`, `experience`, `certifications`, `reputation` map to the nearest section) |
| `/passport/[handle]` | **Public** passport projection with QR; privacy applied by viewer relation. If `[handle]` matches a workspace section name it redirects to `/passport?section=…` |
| `/passport/documents` | Private vault (JPEG/PNG/WebP/PDF ≤ 10 MB). Never shown on public pages |
| `/profile` | Shortcut → your own public profile (or `/onboarding`). Editing happens in `/passport` |
| `/connections`, `/followers`, `/network` | Graph lists, pending requests, org invites (`NetworkView`) |
| `/graph` | React Flow work graph (`WorkGraphView`) |
| `/saved` | Saved people, orgs, jobs, gigs, projects |
| `/applications` | Candidate/worker application tracker (`MyApplicationsTable`) |
| `/insights` | First-party views and search appearances |
| `/settings` | Account settings: handle, language, privacy, notification prefs, blocked people |

### 7.4 Forum hand-off routes

| Route | Behaviour |
| --- | --- |
| `/forum/go/[entityType]/[entityId]` | `entityType` ∈ `service_brand | product_brand | product`. If `forum_entity_links` has `canonical_url` or `thread_slug` → 302 to Vantage. Otherwise shows **No Vantage thread mapped yet** with a "Start a signed discussion" button |
| `/forum/new/[entityType]/[entityId]` | Must be signed in. Mints an HS256 context JWT (8 min TTL), records its `jti`, and 302s to `{VANTAGE}/forums/new?context={jwt}`. If `IDENTITI_FORUM_PRIVATE_KEY` is empty shows **Cannot start this discussion yet** |

### 7.5 Operations console routes

All under `/admin` (see section 16): `/admin`, `/admin/verifications`, `/admin/people`, `/admin/people/[id]`, `/admin/organisations`, `/admin/organisations/[id]`, `/admin/projects`, `/admin/site-journals`, `/admin/opportunities`, `/admin/contacts`, `/admin/moderation`, `/admin/activity`, `/admin/audit`, `/admin/forums`, `/admin/settings`.

### 7.6 Special files

| File | Role |
| --- | --- |
| `app/error.tsx`, `app/(network)/error.tsx`, `app/admin/error.tsx` | Error boundaries |
| `app/not-found.tsx`, `app/admin/not-found.tsx` | 404 pages ("Couldn't find that page") |
| `app/(network)/loading.tsx` and per-route `loading.tsx` | Skeletons (`components/states/skeletons.tsx`) |
| `app/auth/callback/route.ts` | Magic-link/PKCE callback (section 8.8) |

---

## 8. HTTP API reference

IDENTITI exposes the route handlers below (plus the two operations routes). Most product writes are server actions (section 9) rather than REST. JSON in, JSON out. Errors are always `{ "error": string }` with a user-safe message.

| # | Method | Path | Auth | Purpose |
| --- | --- | --- | --- | --- |
| 1 | POST | `/api/auth/whatsapp/send-otp` | none | Send WhatsApp (or local) OTP |
| 2 | POST | `/api/auth/whatsapp/verify-otp` | none | Verify OTP and set session cookies |
| 3 | GET | `/auth/callback` | none | Complete Supabase magic-link/PKCE sign-in |
| 4 | POST | `/api/forum/webhooks/discussion-created` | Bearer token | Vantage saves a thread mapping |
| 5 | GET | `/api/search/discover` | none | Search-box suggestions |
| 6 | GET | `/api/site-journals` | session (RLS) | List journals |
| 7 | POST | `/api/site-journals` | session | Create a journal |
| 8 | GET | `/api/site-journals/[slug]` | session (RLS) | Fetch one journal |
| 9 | POST | `/api/site-journals/[slug]/entries` | session | Add a weekly entry |
| 10 | POST | `/api/site-journals/[slug]/submit` | session (owner) | Submit for review |
| 11 | GET/POST | `/api/site-journals/[slug]/entries/[entryId]/field-notes` | session | List / add field notes |
| 12 | DELETE | `/api/site-journals/[slug]/entries/[entryId]/field-notes/[commentId]` | session (author) | Soft-delete own note |
| 13 | GET | `/api/admin/site-journals` | operator | List journals for review |
| 14 | PATCH | `/api/admin/site-journals/[id]` and `/api/admin/site-journals/entries/[entryId]` | operator | Moderate a journal / entry |
| 15 | GET | `/api/health` | none | Uptime probe. 200 when the database answers, 503 otherwise. Booleans, latency, region, a 7-character commit SHA and `sessionKey` (which case holds for the service-role key, never the key) only |
| 16 | GET | `/api/cron/keepalive` | `Bearer CRON_SECRET` | Daily real query so a free-plan Supabase project is not paused. 401 without the secret |

### 8.1 `POST /api/auth/whatsapp/send-otp`

Request:

```json
{ "phone": "9876543210" }
```

`phone` is 10–20 chars; it is normalised by `normalizeIndianMobile()` (accepts `+91…`, `91…`, leading `0`; must match `^[6-9]\d{9}$`).

| Status | Body | When |
| --- | --- | --- |
| 200 | `{ "ok": true, "provider": "tatva-otp" \| "local" }` (+ `"dev_otp": "123456"` only for on-screen codes on an opted-in development server reached at localhost) | Sent |
| 400 | `{ "error": "Enter a 10-digit Indian mobile number." }` | Bad JSON or number |
| 403 | `{ "error": "…", "code": "local_phone_not_listed" }` | On-screen codes for a number not in `IDENTITI_LOCAL_OTP_PHONES`. A cross-site request also gets 403, with no `code` |
| 415 | `{ "error": "Send the request as JSON." }` | Not sent as JSON |
| 429 | `{ "error": "Too many codes requested. Wait a few minutes.", "code": "OTP_RATE_LIMITED", "retryAfterSeconds": n }` + `Retry-After` | More than 3 sends in 10 minutes or 10 a day per phone, or 20 an hour per IP |
| 502 | `{ "error": "Could not send the WhatsApp code. Try again in a moment." }` | Provider failure |
| 503 | `{ "error": "Mobile sign-in is paused on this site.", "code": "signin_paused" }` | WhatsApp sign-in paused (switch, `IDENTITI_WHATSAPP_SIGNIN=off` or `TATVA_VISION_OTP_ENABLED=false`) and no on-screen codes here |
| 503 | `{ "error": "Sign-in isn't set up on this site yet.", "code": "SIGN_IN_NOT_CONFIGURED" }` | This deployment cannot start sessions (no usable `SUPABASE_SERVICE_ROLE_KEY`, section 5.2), whatever the switch says. Answered right after the cross-site and JSON checks, before the rate limits: no code is sent and nothing is stored |

### 8.2 `POST /api/auth/whatsapp/verify-otp`

Request:

```json
{ "phone": "9876543210", "code": "123456" }
```

`code` must match `^\d{6}$`. The body may carry `continuationToken` instead of `code`. Rate limit: 10 attempts per 15 minutes per phone and 10 per IP (429 with `code: "OTP_RATE_LIMITED"` and `Retry-After`).

| Status | Body | When |
| --- | --- | --- |
| 200 | `{ "ok": true, "sessionReady": true, "provider": "tatva-otp" \| "local", … }` + `Set-Cookie` Supabase session cookies | Verified; session created |
| 200 | `{ "ok": true, "sessionReady": false, "retryable": true, "continuationToken": "…" }` | TatvaOps accepted the code but the session did not start; post the token back to finish without a new code |
| 400 | `{ "error": "Enter a valid phone number and 6-digit code." }` | Invalid input |
| 401 | `{ "error": "This WhatsApp code was already used or expired. Tap Resend and enter the latest 6 digits." }` (on-screen codes: `"That code is wrong or expired. Request a new one."`) | Wrong or expired code, or a used or expired continuation token |
| 401 | `{ "error": "TatvaOps did not return a user id for this number.", "code": "pm_identity_required" }` | TatvaOps accepted the code but sent no user id |
| 403 | as in 8.1 (`local_phone_not_listed`) | On-screen codes for an unlisted number, or a cross-site request |
| 409 | `{ "error": "This number is already linked to a different account." \| "This number is linked to an account that needs a manual check. Contact support to sign in." }` | The number or TatvaOps user id is bound to another account, or an older account for the number needs a manual check |
| 415 | as in 8.1 | Not sent as JSON |
| 429 | `{ "error": "Too many attempts. Wait a few minutes." }` | Rate limited |
| 500 | `{ "error": "Could not create your profile." \| "Could not start a session." \| "Sign-in is not configured." }` | Session creation failed |
| 503 | as in 8.1 (`signin_paused`) | Mobile sign-in paused |
| 503 | as in 8.1 (`SIGN_IN_NOT_CONFIGURED`) | This deployment cannot start sessions. Answered before the rate limits, TatvaOps, a remembered login or a continuation token, which all stay usable for when it can |

See section 10 for the full flow.

### 8.3 `GET /auth/callback`

Query: `code` (PKCE) **or** `token_hash` + `type` (email OTP type), optional `next`.
Behaviour: exchanges the code / verifies the token, writes session cookies on a redirect to `safeNextPath(next ?? cookie tatva-auth-next)`, then clears the `tatva-auth-next` cookie. On any failure redirects to `/auth/sign-in?error=link`.

### 8.4 `POST /api/forum/webhooks/discussion-created`

Called by Vantage (or an operator-minted credential holder) to **save a thread mapping**. It never creates the forum post.

Headers: `Authorization: Bearer <token>`, `Content-Type: application/json`.

```json
{
  "entity_type": "service_brand",
  "entity_id": "7b6c1f0e-…",
  "forum_hub_id": "optional",
  "forum_thread_id": "optional",
  "thread_slug": "aurum-habitat-kitchens",
  "canonical_url": "https://vantage.withtatva.ai/forums/aurum-habitat-kitchens"
}
```

| Field | Rule |
| --- | --- |
| `entity_type` | Required; `service_brand`, `product_brand` or `product` |
| `entity_id` | Required UUID |
| `forum_hub_id`, `forum_thread_id` | Optional ≤ 120 chars |
| `thread_slug` | Optional ≤ 200 chars, trimmed |
| `canonical_url` | Optional valid URL ≤ 2000 chars |

Authorization accepts either:

1. `VANTAGE_FORUM_WRITE_TOKEN` (compared with `timingSafeEqual`), or
2. A credential minted in Admin → Settings: the token is hashed (`hashCredential`) and looked up in `api_credentials`; it must not be revoked/expired and must carry scope `forum:links:create`. `last_used_at` is updated.

Behaviour: upserts `forum_entity_links` by `(entity_type, entity_id)`; `status` becomes `active` if a slug or canonical URL is present, else `pending`.

| Status | When |
| --- | --- |
| 200 `{ "ok": true }` | Saved |
| 400 | Invalid JSON, payload or entity type; or DB write failed |
| 401 | Missing/invalid token |
| 429 | > 120 requests / minute (`Retry-After` header set) |
| 503 | Service role not configured |

Example:

```bash
curl -X POST https://tatva-identity-dev.vercel.app/api/forum/webhooks/discussion-created \
  -H "Authorization: Bearer $VANTAGE_FORUM_WRITE_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"entity_type":"service_brand","entity_id":"<uuid>","thread_slug":"my-thread"}'
```

### 8.5 `GET /api/search/discover`

No parameters. Returns a `SearchDiscovery` object used by the search box dropdown:

```json
{
  "people": [{ "id": "…", "href": "/professionals/ananya", "title": "…", "subtitle": "…" }],
  "companies": [], "serviceBrands": [], "productBrands": [],
  "projects": [], "jobs": [], "gigs": [], "services": []
}
```

Caps: 4 people/companies/brands/projects, 3 jobs/gigs/services. Reads obey RLS (anonymous-safe).

### 8.6 Site journal API (`/api/site-journals/**`)

These are thin wrappers over the same server actions the UI uses. **They do not check auth themselves**: visibility is enforced by Supabase RLS using the caller's session cookie, and mutating actions call `requireUser()` (an unauthenticated call returns `400 {"error":"Sign in to continue."}`).

#### `GET /api/site-journals`

Query params (all optional): `q`, `city`, `projectType`, `risk` (`stable|watch|risk|all`), `includeUnpublished=true`, `ownerId`.

- Default → only `status=published` and `visibility=public`.
- `includeUnpublished=true` → the signed-in caller's own journals (or `ownerId`, still filtered by RLS); signed-out falls back to public.
- Text search matches `title`, `city`, `description` (sanitised by `sanitizeJournalSearchTerm`, ≤ 80 chars). Max 80 results.

Response `200`: `{ "journals": SiteJournalProject[] }`. `503` with `{ "error" }` if Supabase fails.

#### `POST /api/site-journals`

Body (`createSiteJournalSchema`):

| Field | Rule |
| --- | --- |
| `title` | 3–300 chars (required) |
| `timeline_start_date` | required, parseable date |
| `description` | ≤ 10 000 |
| `cover_media` | ≤ 2000 |
| `project_type`, `budget_range` | ≤ 120 / 80 |
| `city`, `region` | ≤ 80 |
| `tags` | ≤ 20 tags, each ≤ 40 |
| `visibility` | `public` (default) \| `unlisted` \| `private` |

Creates a **draft** owned by the caller (slug from `slugify(title)`), adds the owner as contributor (badge "Owner"). Rate limit 8/min/user. `201 { "journal": … }`, `400 { "error" }`.

#### `GET /api/site-journals/[slug]`

`200 { "journal": SiteJournalProject }`, `404 { "error": "Not found" }`, `503`.

#### `POST /api/site-journals/[slug]/entries`

Body (`createSiteJournalEntrySchema`): `week_number` (1–500), `entry_type` (one of `Execution Update, Procurement Insight, Labor Update, Vendor Change, Risk Alert, Milestone, Cost Change, Material Delivery, AI Observation, Field Note`), `title` (3–300), `content` (3–20 000), optional `media[]` (≤ 12 of `{type: image|video, url, caption?}`), `location_context {city, region, area}`, `risk_level` (`low|medium|high`), `tags`, `ai_insight`, `related_discussion_ids`.
Only the owner or a contributor may add; archived journals reject. Rate limit 20/min/user. `201 { "journal" }`.

#### `POST /api/site-journals/[slug]/submit`

Owner only; allowed only from `draft` → `pending_review`. `200 { "journal" }`.

#### `GET|POST /api/site-journals/[slug]/entries/[entryId]/field-notes`

- `GET` → `{ "notes": FieldNoteView[] }` (threaded, one reply level).
- `POST` body `{ "content": "…1–2000", "parent_comment_id": "uuid|null" }` → `201 { "notes" }`. Rate limit 30/min/user. Replies are one level only.

#### `DELETE …/field-notes/[commentId]`

Author only. Soft delete (`deleted_at` set, content replaced with `"Removed"`). `200 { "ok": true }`.

### 8.7 Admin journal API (`/api/admin/site-journals/**`)

All operator-only; every write goes through the service role and is audited.

| Request | Body (zod) | Effect |
| --- | --- | --- |
| `GET /api/admin/site-journals?status=&q=` | — | Up to 200 journals, newest first. `403` for non-operators |
| `PATCH /api/admin/site-journals/[id]` | `status` (`draft|pending_review|published|archived`), `featured`, `health_status` (`stable|watch_procurement|delay_risk|stabilized`), `moderation_status` (`clean|flagged|restricted`), `ai_summary` (≤ 4000) | Updates the journal, writes `audit_logs` `patch_site_journal` |
| `PATCH /api/admin/site-journals/entries/[entryId]` | `moderation_status`, `ai_insight` (≤ 4000), `risk_level` | Updates the entry, audit `patch_site_journal_entry` |

Rate limit: shared `admin-write` bucket, 80/min.

### 8.8 Auth callback and cookies

Cookie `tatva-auth-next` (`AUTH_NEXT_COOKIE`) carries the post-login destination. `safeNextPath()` rejects anything not starting with a single `/`, containing `://`, `\`, `%00` or whitespace, and falls back to `/feed` (open-redirect guard).

---

## 9. Server actions reference

All files begin with `"use server"` (except pure helpers). Typical shape: `requireUser()` → zod parse → `limitAction()` → Supabase write → `notify()` / `trackEvent()` → `revalidatePath()`.

### 9.1 Shared helpers

| File | Exports | Notes |
| --- | --- | --- |
| `actions/shared.ts` | `ActionResult`, `fail`, `requireUser` | `requireUser` loads session + profile, self-heals a missing profile with `ensureProfileForUser` |
| `actions/notify.ts` | `notify`, `audit`, `trackEvent`, `limitAction` | Wrappers over RPCs `notify_profile`, `write_audit`, `record_product_event`, and `rateLimit` |

### 9.2 `actions/network.ts` — social graph, feed, applications, messages

`requestConnection`, `acceptConnection`, `declineConnection`, `withdrawConnection`, `removeConnection`, `toggleFollowPerson`, `toggleFollowOrganisation`, `createPost`, `addComment`, `deleteOwnPost`, `togglePostReaction`, `reportEntity`, `reportPost`, `toggleBlock`, `toggleMute`, `applyToJob`, `applyToGig`, `sendMessage`, `updateProfileAbout`, `signOut`.

Rate limits: `apply:{user}` 20/min (jobs and gigs share), `message:{user}` 40/min, `report:{user}` 10/min.

### 9.3 `actions/messaging.ts` — conversations

`startOrGetPersonConversation`, `startOrGetOrgConversation`, `startJobConversation`, `startGigConversation`, `sendEnquiry`, `closeEnquiry` (enquiries.ts), `submitVendorContact`, `markMessagesRead`.

`submitVendorContact({organisationId, body, intent})`: body 8–2000 chars; blocks contacting your own org; refuses blocked pairs, and once enquiries are ready also demonstration organisations and organisations nobody receives for; reuses or creates the thread with the organisation's creator (else its earliest active owner), marked `enquiry`; inserts a message prefixed `Vendor request:` or `Contact:`; notifies the org owner; records `vendor_contacted`. Rate limit 12/min.

### 9.4 `actions/profile.ts` — passport editing

`updateProfileAbout`, `addExperience`/`removeExperience`, `addSkill`/`removeSkill`, `addCertification`/`removeCertification`, `updateAvailability`, `addOptedInProject`, `addProfileService`/`removeProfileService`, `requestVerification`, `endorseSkill`, `addEvidenceItem`/`removeEvidenceItem`, `addPortfolioItem`/`removePortfolioItem`, `addSkillFact`/`removeSkillFact`, `addEducation`/`removeEducation`, `updatePrivacy`, `updateNotificationPrefs`, `updateProfileHandle`, `saveOnboardingProgress`, `completeOnboarding`, `skipRemainingOnboarding`, `bootstrapOwnProfile`.

### 9.5 `actions/opportunity.ts` — jobs and gigs

`createJobPost`, `createGigPost`, `updateJobPost`, `updateGigPost`, `closeJobPost`/`reopenJobPost`, `closeGigPost`/`reopenGigPost`, `updateJobApplicationStatus`, `updateGigApplicationStatus`, `withdrawApplication`. Operators move applications through the lifecycle in section 13.4; applicants may only withdraw.

### 9.6 `actions/organisation.ts`

`createOrganisation`, `updateOrganisation`, `addOrganisationService`, `addOrganisationCredential`, `inviteOrganisationMember`, `respondToOrganisationInvite`, `writeOrganisationReview` (requires a shared opted-in project — `can_review_organisation`).

### 9.7 `actions/growth.ts` — engagement

`recordProfileViewAction`, `recordOrganisationView`, `recordProjectView` (60/min), `toggleSavedItem`, `writeRecommendation`, `requestRecommendation`, `requestRecommendationByHandle`, `markNotificationRead`, `markAllNotificationsRead`, `setLocale` (sets the locale cookie).

### 9.8 `actions/media.ts` — uploads

| Action | Behaviour |
| --- | --- |
| `uploadPublicImage(formData)` | Fields `file`, `kind` (`avatar`, `cover`, `org-logo`, `org-cover`, `video`, …), `slug` for org kinds. Images ≤ 5 MB (JPEG/PNG/WebP/GIF); videos ≤ 50 MB (MP4/WebM). Stores at `{userId}/{kind}-{timestamp}.{ext}` in `identity-public`; for avatar/cover/org logo/cover it also updates the row and rolls back the upload if the row update fails. Org kinds require owner/staff |
| `uploadPrivateDocument(formData)` | `file` ≤ 10 MB (JPEG/PNG/WebP/PDF), `label`; stores `{userId}/documents/…` in `identity-private` and inserts `profile_documents`; rolls back on failure |
| `createPrivateDocumentUrl(id)` | Owner only; returns a **60-second signed URL** |
| `deletePrivateDocument(id)` | Owner only; removes row and object |

### 9.9 `actions/site-journals.ts`

`createSiteJournalAction`, `addSiteJournalEntryAction`, `submitSiteJournalAction`, `addFieldNoteAction`, `deleteFieldNoteAction` — see section 8.6 for rules and limits.

### 9.10 Operator actions (`src/lib/admin/*`)

All call `gated()` first: `limitAction("admin-write", 80, 60 000)` then `requirePlatformAdminResult()`. Writes use the service role and append to `audit_logs`.

**`admin/actions.ts`** — moderation and curation:

| Group | Actions |
| --- | --- |
| Verification | `adminSetProfileVerification(profileId, "identity" \| "employment" \| "trade", value)`, `adminReviewVerification`, `adminSetCertificationState`, `adminSetOrgCredentialState`, `adminSetProjectVerified` |
| Hide/unhide | `adminHideProfile` (cannot hide yourself), `adminHideOrganisation`, `adminHidePost`, `adminResolveReport` |
| Opportunities | `adminCloseJob`, `adminCloseGig` |
| Settings | `adminSetSeedEnabled`, `adminGrantOperator(handle)`, `adminRevokeOperator` (cannot revoke yourself or the last operator) |
| Forum / AI | `adminSetAiReviewSource`, `adminSaveForumLink`, `adminMintCredential(name, "read" \| "write")`, `adminRevokeCredential`, `adminSaveAiReview` |
| Media | `adminSetOrganisationMedia`, `adminSetProfileMedia`, `adminSetProjectMedia` (accept an `https://` URL or a storage path) |
| Brand content | `adminSetPassportKind`, `adminSaveBrandProduct`, `adminSavePerformance`, `adminSaveStrength`, `adminSaveVideo`, `adminLinkProductProject`, `adminAddProjectContributor` |
| Person proof | `adminSavePortfolioItem`, `adminSaveSupervisorReview`, `adminSaveSkillFact` |

**`admin/create-actions.ts`** — create live records:

`adminUploadPublicFile`, `adminCreatePerson`, `adminUpdatePerson`, `adminCreateOrganisation`, `adminCreateProject`, `adminCreateJob`, `adminCreateGig`, `adminCreatePost`, `adminCreateVerificationRequest`, `adminCreateExperience`, `adminCreateCertification`, `adminCreateOrgCredential`. Helpers in `admin/create-helpers.ts`: `suggestedHandle`, `isValidHandle`, `splitList`, `alreadyExists`.

**`admin/site-journal-actions.ts`**: `listAdminSiteJournals`, `adminPatchSiteJournal`, `adminPatchSiteJournalEntry`, `adminPublishSiteJournalWithAi` (section 15.3).

### 9.11 Rate limit summary

| Key | Limit | Where |
| --- | --- | --- |
| `otp:send:phone:{digits}` | 5 / 15 min | send-otp API |
| `otp:send:ip:{ip}` | 5 / 15 min | send-otp API |
| `otp:verify:{digits}:{ip}` | 10 / 15 min | verify-otp API |
| `forum-webhook` | 120 / min (global) | webhook |
| `apply:{user}` | 20 / min | job and gig applications |
| `message:{user}` | 40 / min | `sendMessage` |
| `report:{user}` | 10 / min | reports |
| `vendor-contact:{user}` | 12 / min | vendor contact |
| `view:{user}` / `project-view:{user}` | 60 / min | view recording |
| `site-journal-create:{user}` | 8 / min | journals |
| `site-journal-entry:{user}` | 20 / min | entries |
| `site-journal-note:{user}` | 30 / min | field notes |
| `admin-write` | 80 / min (global bucket) | all operator writes |

Limits are backed by Redis when available; without it they are per-instance only.

---

## 10. Authentication in depth

**Identity key.** A person is identified by their Indian mobile number. `auth.users.email` is a synthetic identifier `phone_91{10digits}@tatvaops.local` (not a mailbox), `phone` is `+91{digits}`, and `user_metadata` stores `identity_key = phone:+91…`, `auth_provider = whatsapp-otp`, plus optional `full_name`, `avatar_url`, `tatva_email` from Tatva Vision. `profiles.id` **is** `auth.users.id`.

### 10.1 Flow

1. **`/auth/sign-in`** → `SignInForm` collects the phone, calls `POST /api/auth/whatsapp/send-otp`.
2. **Send** (`lib/auth/phone-otp.ts → sendPhoneOtp`):
   - WhatsApp sign-in not paused (`lib/auth/whatsapp-switch.ts`) and `TATVA_VISION_OTP_ENABLED !== "false"` → `visionSendOtp` → `POST {BASE}/users/api/auth/send-otp` with `{ phoneNumber, countryCode: "+91" }` (15 s timeout; tried up to 3 times while TatvaOps answers 502, 503 or 504). `BASE` follows the TatvaOps stack (`src/lib/tatva-ops/stack.ts`); retired `/users/api/auth/vision/*` paths 404.
   - Else **local OTP**: 6-digit `randomInt`, stored as `HMAC-SHA256(secret, "digits:otp")` in KV for **5 minutes**; `dev_otp` returned outside production. Production and Vercel runtimes never issue local codes.
3. User enters the 6-digit code → `POST /api/auth/whatsapp/verify-otp`.
4. **Verify** (`verifyPhoneOtp`):
   - Vision: `POST {BASE}/users/api/auth/verify-otp` with `{ phoneNumber, otp }`. If the response has a token but incomplete profile, `visionFetchMe` tries `/users/api/auth/me`, then `/users/api/users/me`, `/users/api/user/me`. Access/refresh tokens are bound to the stack issuer in httpOnly cookies (never cross-stack).
   - Local: `consumeLocalOtp` — max 3 wrong attempts per code, constant-time compare, single use.
5. **Session** (`create-whatsapp-session.ts`, uses the service role):
   1. `auth.admin.createUser` with the synthetic email + phone (falls back to email-only; "already exists" is fine).
   2. `auth.admin.generateLink({ type: "magiclink" })` to get a `hashed_token`.
   3. Updates `profiles.full_name` only if it is still `"New professional"`, refreshes user metadata.
   4. Server-side `supabase.auth.verifyOtp({ token_hash })` using an SSR client wired to the response → **Supabase session cookies are set on the JSON response**. No email is ever sent.
6. The `handle_new_user` trigger inserts `profiles` with a generated handle `u-{id fragment}`. Until the person picks a handle, `OnboardingBanner` nudges them. `proxy.ts` forces `/onboarding` while the name is unset.
7. `ensure_own_profile` RPC / `ensureProfileForUser()` repair a missing profile row on demand.

### 10.2 Supporting modules (`src/lib/auth`)

| File | Role |
| --- | --- |
| `phone.ts` | `normalizeIndianMobile`, `e164India`, `phoneIdentityKey`, `phoneLoginEmail`, `phoneUsername` |
| `phone-otp.ts` | Chooses Vision vs local for send/verify |
| `tatva-vision.ts` | HTTP client for TatvaOps Users auth (send/verify/refresh/me); host from `tatva-ops/stack` |
| `tatva-ops/*` | Stack host selection, path builders, projects + vendors clients, issuer-bound session cookies |
| `local-otp.ts` | Local OTP issue/consume (HMAC, TTL, attempt cap) |
| `whatsapp-identity.ts` | `VerifiedPhone` / `VerifyFailure` types, `sessionUserMeta` |
| `create-whatsapp-session.ts` | Creates the Supabase user and cookie session |
| `ensure-profile.ts` | Guarantees a `profiles` row (RPC → view lookup → service-role insert) |
| `kv.ts` | `kvGet/kvSet/kvDel/kvIncr` over Redis or in-memory Map (falls back if Redis errors) |
| `rate-limit.ts` | `rateLimit({key,max,windowMs})`, `clientIp(headers)` |
| `next-path.ts` | `safeNextPath`, `AUTH_NEXT_COOKIE` |

### 10.3 Sign-out

`signOut()` server action (in `actions/network.ts`) first ends the TatvaOps session with `endTatvaOpsSession`: it deletes the four `tatva_ops_*` cookies and the member's own row in `tatva_ops_token_store` (never a row the cookies name). Then it clears the Supabase session. Cleanup failures are logged and never block sign-out.

---

## 11. Authorization, visibility and privacy

### 11.1 Layers

1. **Row Level Security + column grants** in Postgres — the real boundary. UI hiding is not security.
2. **`requireUser()`** on every mutating server action.
3. **`requirePlatformAdmin()`** for `/admin` and operator actions.
4. **Pure rules** in `lib/domain/authorization.ts` and `lib/domain/messaging-rules.ts`, unit-tested.

### 11.2 Operator access (`lib/admin`)

| Mode | Env | Behaviour |
| --- | --- | --- |
| **Closed (default)** | `PLATFORM_ADMIN_OPEN` unset / anything but explicit true | Only rows in `platform_admins`. Bootstrap via `PLATFORM_ADMIN_USER_IDS` (always) or `PLATFORM_ADMIN_HANDLES` (first operator only) |
| Development open | `PLATFORM_ADMIN_OPEN=true` **and** not a production build | Every signed-in account is an operator. `AdminLayout` shows an amber warning |
| Production | any value of `PLATFORM_ADMIN_OPEN` | Open mode is **refused**. Named operators only |

Functions: `isPlatformAdminOpenToSignedIn`, `isPlatformAdminOpenIgnored`, `mayBootstrapOperator`, `isReservedOperatorHandle` (`bootstrap.ts`); `ensurePlatformAdminRecord`, `requirePlatformAdmin`, `requirePlatformAdminResult`, `requireOperatorPage` (`access.ts`). `AuthContext.isPlatformAdmin` drives the "Admin" nav link.

> **Bootstrap**: sign in, open `/admin`, copy the refused profile id into `PLATFORM_ADMIN_USER_IDS`, redeploy, open `/admin` again, then grant others from Settings. Remove `PLATFORM_ADMIN_OPEN` from Vercel.

### 11.3 Organisation roles

`canActForOrganisation()` allows `owner`, `admin`, `recruiter` with `status = active`. Org creators are treated as owners. Staff can edit the org, post/close jobs and gigs, read and move applications, and message applicants (`canMessageApplicant`).

### 11.4 Profile visibility (`lib/domain/visibility.ts`)

Each profile section has an audience: `public`, `connections`, `recruiters`, `private`.

| Audience | Who sees it |
| --- | --- |
| `public` | Everyone |
| `connections` | Accepted connections (and the owner) |
| `recruiters` | Recruiters (`viewer_is_recruiter()` RPC) **or** connections |
| `private` | Owner only |

`ViewerRelation = { isOwner, isConnected, isRecruiter }`. `applyProfilePrivacy()` blanks `about`, location fields and availability for viewers who may not see them. `showExperience/Projects/Activity/Connections/Availability` gate sections. Server helper `data/privacy.ts → viewerRelationFor()` builds the relation. Postgres mirrors this with `audience_allows()` and the `public_profiles` view.

### 11.5 What is never public

- Private rates (`daily_rate_inr`, `monthly_salary_inr`) — owner update path only; not on `public_profiles`.
- `gstin` — not granted to `anon`/`authenticated`; `select("*")` on organisations fails on purpose. Use `ORGANISATION_GRANTED_COLUMNS`.
- Private documents — `identity-private`, folder = owner UUID, 60-second signed URLs.
- Phone numbers — not stored on the public profile.

---

## 12. Data access layer (`src/lib/data`)

Read-only loaders (plus a few view-recording writes). Every loader selects **granted columns only** and returns `ListResult`/`ItemResult`.

| File | Contents |
| --- | --- |
| `query.ts` | `getAuthContext()` (session, profile, unread count, `isPlatformAdmin`), `emptyMeta`, `listOk/listFail/itemOk/itemFail`, `unconfigured*`, `pageRange` |
| `mappers.ts` | DB row → camelCase types (`mapPublicProfile`, `mapOrganisation`, `mapProject`, `mapJob`, `mapGig`, `mapPost`, `mapExperience`, `mapSkill`, `mapCert`), `ORGANISATION_SAFE_COLUMNS`, `ORGANISATION_GRANTED_COLUMNS`, `inferPassportKind` |
| `network.ts` | Core reads: profiles, organisations, projects, jobs, gigs, feed + reactions + comments, experiences, skills, certifications, recommendations, org people/services/credentials/reviews/projects/jobs/gigs, skills catalogue, services, **`searchNetwork`**, conversations, messages, notifications, connections, follow state, `seedDataEnabled` |
| `identiti.ts` | IDENTITI marketplace: brands (`listIdentitiBrands`, `getIdentitiBrand`), featured projects, performance, strengths, videos, **AI review** (`getBrandAi`), products, professionals, gig workers, portfolio, supervisor reviews, skill facts, `recordIdentitiEvent`, forum links and `resolveForumTarget` |
| `workspace.ts` | Signed-in workspace: pending/outgoing connections, followers/following, worked-with, owned/member/staff organisations, applications (mine and received), profile services, milestones/media, view counts, search appearances, documents, saved items, work graph, `discoverPeople`, education, evidence, onboarding progress, blocked/muted, org invites, notification prefs, `userCanManageOrganisation` |
| `site-journals.ts` | Journal list/detail/facets/market pulse/directory/related/field notes (RLS-aware) |
| `discovery.ts` | `getSearchDiscovery` for `/api/search/discover` |
| `privacy.ts` | `viewerIsRecruiter`, `viewerRelationFor` |
| `profile-write.ts` | Owner profile update with an allow-list of columns (`PROFILE_CORE_UPDATE_COLUMNS`), tolerant of missing columns |
| `opportunity.ts`, `organisation.ts`, `profile.ts`, `project.ts` | Thin re-export barrels |

Pagination uses `ListOptions { page, pageSize }` and `pageRange()`; the UI uses `PageNav`.

---

## 13. Domain layer (`src/lib/domain`)

Pure functions and zod schemas. Every file with a sibling `*.test.ts` is covered by `npm test`.

### 13.1 Routing helpers

| File | Exports |
| --- | --- |
| `identiti-routes.ts` | `isGigOccupation`, `personPublicHref`, `personMessageHref`, `brandPublicHref`, `isForumEntityType`, `appOrigin` |
| `career-routes.ts` | `CAREERS_PATH` (`/careers`), `careerJobPath(id)` |
| `site-journal-routes.ts` | `SITE_JOURNALS_PATH` (`/journals`), `NEW_SITE_JOURNAL_PATH`, `siteJournalPath(slug)` |
| `passport-workspace.ts` | `PASSPORT_WORKSPACE_SECTIONS`, `resolvePassportSection`, `isPassportWorkspaceSection` |
| `slug.ts` | `slugify` |
| `seo.ts` | `entityMetadata` — title, description, canonical, OpenGraph/Twitter |

### 13.2 Trust, strength, fit — **labelled, never hidden**

**Passport strength** (`passport-strength.ts`): completeness = share of the **seven scored components** that are complete: identity (name + photo), headline, location, experience, skills, projects, credentials. `education` and `references` are shown but **not scored**. Each component is `verified` / `present` / `not_provided` with a human detail line. Also: `hireLabel`, `initialsFromName`, `hueFromId`. Next-step suggestions come from `passport-next.ts` (`passportNextActions`, `nextActionForComponent`).

**Trust score** (`trust-score.ts`) for organisations. Inputs: GST+KYC verified, verified project count, QC notes present, verified review count, on-time %, quality rating. Breakdown rows: KYC & GST, project calls checked, QC records, verified reviews (≥ `minReviews`, default 2). If there are fewer than 2 verified reviews **and** zero verified projects the result is `Insufficient evidence` (no number). Otherwise `score = 55 + 8 × checksPassed (+ up to 10 for on-time %) (+ 2 × qualityRating)`, clamped to 0–100. The UI always shows the breakdown.

**Requirement fit** (`requirement-fit.ts`): for one of six buyer requirements (`premium_interiors`, `full_home_renovation`, `villa_construction`, `budget_interiors`, `commercial_interiors`, `solar_installation`) produces five cards — Design & finish, Project complexity, Budget alignment (range overlap vs a requirement budget band), Location availability, Delivery capacity — each `strong | good | clarify`, plus an overall level and the "clarify" questions to ask.

**Reputation signals** (`reputation.ts`): lists only real, sourced signals (identity/employment/trade verified, recommendations, verified credentials, verified projects).

**Evidence trust** (`evidence.ts`): `claimed` → `evidence_backed` (media or document attached) → `verified` (operator/issuer confirmed).

**AI review** (`ai-review.ts`): `presentAiReview()` returns `ready`, `disabled` or `low_evidence` depending on the admin-selected source (`google_reviews` or `vantage_forum`), enabled flag, and a minimum source count. Always shows its source label.

**Credentials** (`credentials.ts`, `org-config.ts`): person credential categories (certification, licence, training, safety, professional qualification) and 11 business credential categories (registration, GST, PAN, office address, bank, insurance, trade licence, CLRA, PF, ESI, professional) with explanations that state which details stay private. `publicCredentialState` turns expired dates into `expired`.

**Other**: `availability.ts` (`AVAILABILITY_COPY`, `isOpenToWork`), `org-metrics.ts`, `profile-metrics.ts`, `professional-titles.ts`, `profile-config.ts` (which sections each occupation mode shows).

### 13.3 Search ranking (`search-rank.ts`)

Simple weighted scoring (not vector search). People: identity verified +6, employment +4, trade +3, open to work +3 (+1 available immediately), name match +5, city/locality match +3, other text +1. Organisations: name +5, city +3, text +1. Jobs: title +5, skill +4, city +3, easy apply +1. Gigs: analogous, with `sortGigsNearby`. `search-appearances.ts` decides which results record a `search_appearances` row (feeds `/insights`).

`recommendations.ts` (`relevanceScore`, `rankSuggestions`) ranks "people you may know".

### 13.4 Application lifecycle (`application-lifecycle.ts`)

Statuses: `submitted → reviewing → shortlisted → interview → accepted | rejected`, plus `withdrawn`. UI labels: Applied, Reviewed, Shortlisted, Interview, Selected, Rejected, Withdrawn. Legacy values (`hired`, `pending`, `selected`, `reviewed`) are normalised.

| Rule | Function |
| --- | --- |
| Operator can move forward/back freely **until a terminal state** (`accepted`, `rejected`, `withdrawn`); cannot set `withdrawn` | `canOperatorTransition` |
| Applicant may only set `withdrawn`, and only while `submitted/reviewing/shortlisted/interview` | `applicantMaySetStatus`, `canApplicantWithdraw` |
| Cannot apply to a missing listing, a closed listing (`closed_at`), or a gig with 0 seats | `canApplyToListing` |

Database triggers decrement gig seats on accept (`decrement_gig_seats`).

### 13.5 Onboarding (`onboarding.ts`)

Seven steps: **Identity** (required), **Type** (required), Presence, Craft, Proof, Availability, **Publish** (required). `RESERVED_HANDLES` blocks route names (`admin`, `api`, `jobs`, `passport`, `tatva`, `identiti`, …). Handles are normalised to `[a-z0-9-]`, ≤ 64 chars; handles starting with `u-` are "generated". `shouldClaimOnboardingHandle` claims only valid, non-reserved, non-generated handles. `occupationFromTitle` maps professional titles to occupation modes.

### 13.6 Messaging and notifications

`messaging-rules.ts`: `isUuid`, `canStartDirectConversation` (not yourself), `canReadConversation` (members only), `canMessageApplicant` (org staff only). `notifications.ts` maps kinds to preference keys (`notifyConnections`, `notifyMessages`, `notifyApplications`, `notifySocial`, `notifyOrganisation`, otherwise always delivered) and `shouldDeliverNotification` honours opt-outs.

### 13.7 Zod schemas

`profile-schemas.ts` (about, experience, skill, education, privacy, notification prefs, report, certification, availability, project, service, verification request, endorsement, handle, onboarding, evidence, portfolio, skill fact, record id), `workspace-schemas.ts` (organisation + 13 organisation types, services, credentials, job, gig, recommendation, application status, member, review, recommendation request), `site-journal.ts` (journals, entries, field notes, admin patches).

### 13.8 Forum domain

`forum.ts` (`ForumEntityType`, `ForumLink`, `existingThreadUrl`, `newDiscussionUrl`, `isAllowedReturnUrl`, `forumHubKey`), `forum-env.ts` (origins, allow-list, `forumEnvStatus()` — booleans only), `forum-token.ts` (JWT mint/verify, credential hashing/scopes). See section 14.1.

### 13.9 Site-journal domain (`site-journal.ts`)

Constants (`JOURNAL_STATUSES`, `JOURNAL_HEALTH`, `JOURNAL_VISIBILITY`, `MODERATION_STATUSES`, `ENTRY_TYPES`, `RISK_LEVELS`), derivations (`mapHealthToUi`: `watch_procurement→watch`, `delay_risk→risk`, others→`stable`; `progressPercent = min(100, week × 4)`; `timelineStage`: Mobilisation (<8), Structure (8–19), Finishes (≥20), overridden by "Procurement watch"/"Delay watch"), view-model builders (`toTimelineEntry`, `toSiteJournalProject`), rules (`canSubmitJournal` = draft only; `canAddEntry` = not archived), and deterministic AI text generators (`generateSiteJournalAiSummary`, `generateSiteJournalAiInsight`).

---

## 14. Integrations

### 14.1 Vantage Forums

IDENTITI maps `service_brand` | `product_brand` | `product` to a Vantage thread. It stores the mapping, not the discussion. Full protocol: [`docs/vantage-forum-integration.md`](docs/vantage-forum-integration.md).

**Context JWT** (`createForumContextToken`): HS256 signed with `IDENTITI_FORUM_PRIVATE_KEY`.

| Claim | Value |
| --- | --- |
| `iss` / `aud` | `tatva-identiti` / `vantage-forums` |
| `sub` | Signed-in user UUID |
| `entity_type`, `entity_id`, `brand_id`, `product_id?` | What is being discussed |
| `return_url` | Must pass `isAllowedReturnUrl` (allow-listed origin; `http` only for `localhost`) |
| `iat`, `exp` | `exp = iat + 480 s` (8 minutes) |
| `jti` | Random UUID, stored in `forum_token_jti` with expiry |

No API key travels in the URL — only the JWT: `{VANTAGE}/forums/new?context={jwt}`.

**Outbound modules**: `integrations/vantage-forums.ts` — `resolveForumLink`, `ensureForumHub` (creates a `pending` link), `startDiscussionRedirect`, `outboundDiscussionUrl`, and `fetchVantageHub` (calls `{VANTAGE_API_BASE_URL}/forums/hubs` **only if** both base URL and read token are set; otherwise returns `null`).

**Credentials**: Admin → Settings mints a random 32-byte hex token, shows it **once**, stores only its HMAC hash with scopes — read: `forum:hubs:read`, `forum:threads:read`, `forum:summaries:read`; write: `forum:hubs:create`, `forum:drafts:create`, `forum:links:create`. Only `forum:links:create` is honoured by the webhook.

### 14.2 Tatva Vertex (stub)

`integrations/vertex.ts` exports `getVerifiedWorkHistory()` and `getVertexReliabilitySignals()` (both return `[]`) and `vertexHireAvailable` / `vertexQuoteAvailable` (`false`). Do not add attendance/payroll here. UI boundaries: `QuoteBoundary` (company) and `HireBoundary` (profile).

### 14.3 Groq (optional)

`integrations/groq.ts → generateGroqJournalContent(journal, entries)`: if `GROQ_API_KEY` is set, calls `https://api.groq.com/openai/v1/chat/completions` (temperature 0.2, `max_tokens` 900, JSON mode, 8 s timeout) with a system prompt forbidding invention. Input is capped (20 entries, 700 chars each). Output is validated with zod and entry IDs are filtered to real ones; summary/insights are prefixed `AI-assisted … · Groq · evidence-only:`. Returns `null` on any failure, in which case the deterministic generators are used.

### 14.4 Tatva Vision

HTTP client in `auth/tatva-vision.ts` (`/users/api/auth/send-otp`, `/users/api/auth/verify-otp`, and profile lookup on `/users/api/users/me`). 8-second timeouts, `no-store`. A 2xx body that reports failure is treated as a failed send/verify.

---

## 15. Feature deep dives

### 15.1 Careers portal, jobs and gigs

- `/careers` is the public, cross-platform entry point for all open roles; it reuses `JobsView` and the same data and application pipeline as `/jobs`.
- HR publishes from **Admin → Jobs & gigs → Add a job** (org, title, location, employment type, experience, salary label, skills, description, responsibilities, requirements) or from the company page as staff (`/jobs/create`).
- **Copy apply link** (`CopyJobLinkButton`) copies `/careers/[job-id]`, a deliberately stable URL that redirects to `/jobs/[id]`, so the shared link survives internal navigation changes. `ShareJobButton` is the public equivalent.
- Candidates are sent through sign-in/WhatsApp OTP before applying (`applyToJob`). Applications appear under `/applications` for candidates and under **Admin → Contacts** and `/jobs/[id]/applications` for operators/staff.
- Closing a job (`closed_at`) immediately stops new applications while preserving history; reopening is supported.
- Gigs add `seats`, trade, site name, pay label and distance; accepting an application decrements seats.
- Employment types: `permanent`, `contract`, `part_time`, `temporary`, `internship`.

### 15.2 Vendor contact (IDENTITI, not Vertex)

On service brands, product brands and company pages, **Request this vendor** / **Contact this brand** opens `VendorContactForm` (signed-in). It: creates/reuses an `enquiry` conversation with `organisation_id`; inserts a message prefixed `Vendor request:` or `Contact:`; notifies the org owner; records `vendor_contacted` in `product_events`; sends the person to `/messages?c=…`. Operators see these under **Admin → Contacts**. **Request quote / Hire** remain disabled dialogs and are not Vertex work packages.

### 15.3 Site journals (weekly execution diaries)

A journal is a weekly diary for a build/fit-out, **not** a verified project. Data lives in `site_journals`, `site_journal_contributors`, `site_journal_entries`, `site_journal_field_notes` (migration `20260908180000_site_journals.sql`).

**Lifecycle**

```
draft ──submit (owner)──▶ pending_review ──operator publish──▶ published ──▶ archived
   ▲                                              (optionally "Publish with AI")
   └─ owner can keep adding weekly entries while draft / pending_review / published
```

| Concept | Details |
| --- | --- |
| Roles | **Owner** (creator) and **contributors** (row in `site_journal_contributors`) can add entries; anyone signed in can add field notes on journals they can read |
| Visibility | `public` (listed), `unlisted` (reachable by link once published), `private` |
| Health | `stable`, `watch_procurement`, `delay_risk`, `stabilized` (UI: stable / watch / risk) |
| Moderation | `clean`, `flagged`, `restricted` (restricted rows are hidden by RLS) |
| Entries | One per week/update: type, title, content, up to 12 media items, location, risk level, tags, optional AI insight |
| Field notes | Threaded comments, **one reply level**, soft delete by author |
| Derived UI | Progress % (`week × 4`, max 100), stage (Mobilisation / Structure / Finishes / watch states), procurement and execution signals, high-risk highlight, similar journals by city |
| `/projects/[id]` fallback | A journal slug under `/projects/` redirects to `/journals/[slug]`; `/projects/new` redirects to `/journals/new` |

**Publish with AI** (Admin → Site journals): `adminPublishSiteJournalWithAi` loads the journal and up to 500 entries, builds a deterministic evidence-only summary, tries Groq (if configured), fills **only missing** `ai_insight` fields (`ai_insight is null` guard), then sets `status=published` and `ai_summary`. If any insight write fails the journal is **not** published. Archived journals must be restored first. Audited as `publish_site_journal_with_ai`.

**RLS summary**: owner/contributors read everything of theirs; the public reads only `published` + (`public`|`unlisted`) + not `restricted`; inserts require ownership/contribution; owners may update only while `draft`/`pending_review`; field-note authors can soft-delete their own notes; operators write through the service role.

### 15.4 Passport workspace and public passport

- **Workspace** `/passport?section=…` (`PassportView`, `PassportStrength`, `DocumentVault`, `ProfileEditors`): strength meter, next-best actions, per-section editors, evidence ("Claimed / Evidence-backed / Verified"), services, education, documents.
- **Public passport** `/passport/[handle]` (`PublicPassportView`) shows only what the viewer may see (`applyProfilePrivacy`), with a **QR code** (`PassportQr`) and a PNG download (`PassportQrDownload`).
- **Public business passport** `/org/[slug]/passport` (`PublicBusinessPassportView`) for non-branded organisations.

### 15.5 Messaging and notifications

Conversation kinds: person, organisation, `enquiry`, job, gig. Start via `/messages?person=<id>`, `?org=<slug>`, `?c=<conversationId>`. Membership is enforced in SQL (`start_direct_conversation` creates a 1:1 thread atomically; `conversation_previews` and `unread_message_counts` power the inbox). Message bodies cannot be edited by members; only `read_at` updates. Notifications are written by `notify_profile` (security definer) and filtered by each person's preferences.

### 15.6 Network graph, saved items, insights

Connections (request/accept/decline/withdraw/remove), follows (people and orgs), blocks (remove connections) and mutes. `/graph` renders work-graph edges (from `getWorkGraph`) with React Flow. `/saved` lists saved people, orgs, jobs, gigs, projects. `/insights` shows unique profile views, org views, project views and search appearances **only when rows exist**.

---

## 16. Operations console (`/admin`)

URL: `/admin`. Sign-in is always required. Anonymous users redirect to `/auth/sign-in?next=/admin`. Not indexed (`robots: noindex`). Always dynamic.

### 16.1 Shell and shared UI

| File | Role |
| --- | --- |
| `app/admin/layout.tsx` | Gate, session provider, open-mode banner |
| `features/admin/admin-shell.tsx` | `AdminShell` (sidebar from `lib/admin/nav.ts → ADMIN_NAV`), `AdminDenied` |
| `features/admin/admin-chrome.tsx` | `AdminHeader`, `AdminStat`, `AdminSearch`, `AdminPager`, `AdminTable`, `adminDate` |
| `features/admin/admin-action.tsx` | `AdminActionButton` — runs an action with pending/error state |
| `features/admin/admin-media-field.tsx` | `AdminMediaField` — paste an `https://` URL **or** upload from device |
| `features/admin/copy-job-link-button.tsx` | Copy `/careers/[id]` |
| `features/admin/site-journals-table.tsx` | Journal review table (Publish with AI / Publish / Archive …) |
| `features/admin/admin-create-forms.tsx` | Create/edit forms: person, organisation, project, job, gig, post, verification request, experience, certification, org credential |
| `features/admin/admin-forms.tsx` | Detail forms: grant operator, verification review, credential state, AI source, forum link, mint credential, media forms, product, AI review body, product use, passport kind, performance, strength, video, portfolio, supervisor review, skill fact, contributor |
| `lib/admin/data.ts` | Service-role listings + `loadAdminStats`, `countAdminViews` |
| `lib/admin/search.ts` | `adminSearchTerm` — sanitises search input |

### 16.2 Sections

| Section | Route | Operators can |
| --- | --- | --- |
| **Overview** | `/admin` | See queues, volume, demo visibility, links to publish live records |
| **Verifications** | `/admin/verifications` | File identity / employment / trade requests; approve or decline. Approval sets the public flag. Does not mint a Vertex credential |
| **People** | `/admin/people`, `/admin/people/[id]` | **Add a live person** (Indian mobile, name, handle, occupation, portrait/cover upload). Hide, verify ID. Detail: photos, portfolio, experience, wallet certs, supervisor reviews, skill facts |
| **Organisations** | `/admin/organisations`, `/admin/organisations/[id]` | **Add a live company / service brand / product brand** (cover, logo). Hide. Detail: passport kind, media, products, YouTube videos, strengths, performance, labelled AI pulse, credentials, name people on projects |
| **Projects** | `/admin/projects` | **Add a live project** (cover upload, YouTube URL, client/contractor). Mark verified, QC notes |
| **Site journals** | `/admin/site-journals` | Review draft/pending weekly diaries and **publish** (optionally with AI). Not a Vertex site |
| **Jobs & gigs** | `/admin/opportunities` | **Publish** a job or gig against an organisation; Close / Reopen; copy apply link |
| **Contacts** | `/admin/contacts` | Vendor enquiries and messages; job applications; gig applications |
| **Moderation** | `/admin/moderation` | **Publish a feed post** (person or org author, optional image); hide posts; action reports |
| **Activity** | `/admin/activity` | First-party events last 7 days. Operators do not invent rows |
| **Audit** | `/admin/audit` | Actor, action, entity. No Aadhaar or payroll |
| **Forums** | `/admin/forums` | Map entity UUID → Vantage thread slug / canonical URL / status |
| **Settings** | `/admin/settings` | Demo data on/off, grant/revoke operator, mint/revoke Vantage webhook credential (plaintext once), forum env **booleans only** (never prints secrets) |

Guard rails: an operator cannot hide their own profile or revoke their own access or the last operator. Every write is rate-limited (80/min) and written to `audit_logs`.

### 16.3 Adding live people

Admin create uses the WhatsApp-compatible identity:

- Normalise Indian mobile (`6–9` + 9 digits).
- `auth.admin.createUser` with email `phone_91{digits}@tatvaops.local`, E.164 `+91…`, metadata `auth_provider: whatsapp-otp`.
- Trigger `handle_new_user` inserts `profiles`; admin then sets handle, city, occupation, media.
- Phone is **not** stored on the public profile.

Occupation: Professional (`white_collar`), Freelancer, Gig / site worker (`blue_collar`), Contractor. That chooses `/professionals` vs `/gig-workers`.

---

## 17. UI layer

### 17.1 Design system

Defined in `src/app/globals.css` (Tailwind v4 `@theme inline` + CSS variables).

- **Palette**: cool paper, no peach wash: background `#f4f6f8`, paper and `surface-muted` `#eef1f5`, foreground `#0f172a`, ink `#0b1224` / `#161f36`, primary/brand `#1f35d8`, card white. Semantic tokens: `verify`, `success`, `warning`, `info`, `destructive`, `surface*`, `border-strong`, `text-secondary`. Theme colour meta `#1f35d8`.
- **Typography**: Inter for UI, Source Serif 4 for display. Utilities `type-display`, `type-page`, `type-section`, `type-card`, `type-meta`, `type-micro` (uppercase eyebrow), `type-lead`.
- **Layout utilities**: `page-wrap` and `content-wrap` (full width, no max width: the shell and pages pad with `px-4 sm:px-6 lg:px-8`; long text keeps a readable measure such as `max-w-prose`), `surface-card/plain/panel`, `ink-wash` and `identiti-grid` (dark brand moments), `media-hover`, `pressable`, `lift`, `hairline`, `skeleton-shimmer`.
- **Radii**: 4 / 6 / 8 / 12 px.
- **Principles**: proof-led, editorial, restrained borders, labelled verification, honest empty/loading/unavailable states. Visual redesigns must not invent data or move product boundaries.

### 17.2 `src/components/ui` — primitives (shadcn-style)

`badge`, `button` (cva variants), `card` (+Header/Title/Description/Content), `dialog`, `drawer` (vaul), `dropdown-menu`, `input`, `textarea`, `tabs`, `tooltip`, `sonner` (Toaster), `misc` (Label, Separator, Skeleton, Progress), `section` (Eyebrow, PageHeader, Section, Stat, ProofStrip, MetaRow).

### 17.3 `src/components/layout`

| File | Role |
| --- | --- |
| `app-shell.tsx` | `Wordmark`, `GlobalHeader`, `MobileBottomNav`, `DesktopSidebar`, `AppShell` (`bleed` option for the landing page) |
| `demo-data-banner.tsx` | Amber banner when demo data is visible (links to Admin → Settings) |
| `onboarding-banner.tsx` | Asks members with a generated handle to choose a public link |
| `filter-drawer.tsx` | Mobile filter drawer |
| `page-nav.tsx` | `SkipLink` (a11y) and `PageNav` pagination preserving query params |
| `route-gate.tsx` | `HideOnRoutes` — hide chrome on given prefixes |

### 17.4 `src/components/providers`

`app-providers.tsx` (React Query client, tooltip provider, toaster, locale provider), `session-provider.tsx` (`SessionProvider`, `useSession()` → `AuthContext`), `locale-provider.tsx` (`LocaleProvider`, `useDictionary()`).

### 17.5 `src/components/identity`

`credential-card`, `media-photo` (`SafeMediaImg`, `MediaPhoto`, `PhotoFrame`, `SafePhotoStrip` — hide on load error so no empty navy panels), `network-buttons` (`ConnectionButton`, `FollowButton`), `owner-delete-button`, `passport-qr` / `passport-qr-download`, `safety-actions` (`ReportEntityButton`, `BlockPersonButton`), `save-button`, `verification` (`VerificationBadge`, `VerificationTooltip`, `AvailabilityBadge`), `visuals` (`CoverBand`, `InitialsAvatar`), `youtube-embed`.

### 17.6 `src/components/cards` and `states`

- `cards/entity-cards.tsx`: `PersonCard`, `CompanyCard`, `JobCard`, `GigCard`, `ProjectCard`, `ServiceCard`, `ProfileMiniCard`, `PassportStrength`, `ServiceLedger`.
- `states/empty-state.tsx`: `EmptyState`, `ErrorState`, `QueryNotice` (handles the "Supabase not configured" state).
- `states/skeletons.tsx`: `SkeletonPulse`, `CardSkeleton`, `ProfileSkeleton`, `CompanySkeleton`, `ProjectSkeleton`, `JobSkeleton`, `FeedSkeleton`, `ConversationSkeleton`, `NotificationSkeleton`, `TableSkeleton`, `DirectorySkeleton`, `SearchSkeleton`.

### 17.7 `src/features` — one folder per product area

(S = server component, C = client component)

| Folder / file | Exports | Purpose |
| --- | --- | --- |
| **marketing** `home.tsx` (S) | `MarketingHome` | Landing page |
| **auth** `sign-in-form.tsx` (C) | `SignInForm` | Two-step phone → code form; shows `dev_otp` in local mode |
| **onboarding** `onboarding-wizard.tsx` (C) | `OnboardingWizard` | 7-step wizard (identity, type, presence, craft, proof, availability, publish) with saved progress |
| **onboarding** `profile-bootstrap.tsx` (C) | `ProfileBootstrapRecovery` | Repairs a missing profile row |
| **identiti** `brand-directory.tsx` | `BrandDirectory` | Service/product brand grids |
| **identiti** `service-brand-view.tsx` (C) | `ServiceBrandView` | Service brand passport (requirement-fit picker, projects, AI pulse, trust ring, contact, discuss) |
| **identiti** `product-brand-view.tsx` (C) | `ProductBrandView` | Product brand passport |
| **identiti** `professional-view.tsx` | `ProfessionalView` | White-collar/freelancer profile |
| **identiti** `gig-worker-view.tsx` | `GigWorkerView` | Gig worker profile (portfolio, skill facts, supervisor reviews) |
| **identiti** `people-directory.tsx` | `IdentitiPeopleDirectory`, `GigWorkerDirectory` | Directories with filters |
| **identiti** `forums-view.tsx` | `ForumsHubView` | Brand → thread mappings |
| **identiti** `identiti-chrome.tsx` | `IdentitiSection`, `StarRating`, `OverlayHero`, `formatInr`, `visibleAbout`, `IdentitiChip` | Shared building blocks |
| **identiti** `identiti-network-bar.tsx` (C) | `IdentitiNetworkBar` | Connect/follow/save/message bar |
| **company** `company-profile.tsx` | `CompanyProfileView` | Generic org page with tabs |
| **company** `company-sections.tsx` | `CompanyHeader`, `ServiceCatalogue`, `OrganisationProjectGrid`, `OrganisationPeople`, `OrganisationCredentials`, `OrganisationReviews`, `OrganisationJobs`, `OrganisationContact`, `OrganisationPosts` | Org page sections |
| **company** `company-directory.tsx`, `company-actions.tsx` (C) | `CompanyDirectory`, `CompanyActionBar` | Directory and follow/contact actions |
| **company** `org-forms.tsx` (C) | `OrganisationForm`, `OrganisationCatalogueForms`, `OrganisationLogoUpload`, `OrganisationInviteForm`, `OrganisationReviewForm` | Staff forms |
| **company** `business-passport.tsx`, `public-business-passport.tsx` | `OrganisationMetricStrip`, `BusinessPassport`, `PublicBusinessPassportView` | Business passport |
| **company** `vendor-contact-form.tsx` (C), `quote-boundary.tsx` (C), `record-org-view.tsx` (C) | `VendorContactForm`, `QuoteBoundary`, `RecordOrgView` | Contact form, Vertex quote boundary, view recorder |
| **profile** `person-profile.tsx`, `sections.tsx` | `PersonProfileView`, `ProfileHeader`, `AboutSection`, `ExperienceSection`, `VerifiedExperienceSection`, `ProjectPortfolio`, `SkillsSection`, `CredentialsSection`, `RecommendationsSection`, `ReputationSection`, `IndependentServicesSection`, `ProfileSidebar`, `PassportSection`, `ProfilePosts` | Profile layout and sections |
| **profile** `profile-edit.tsx` (C) | `ProfileEditors`, `EndorseSkillButton`, `ProfileSectionEdit` | Owner editors |
| **profile** `profile-actions.tsx`, `profile-share.tsx`, `hire-boundary.tsx`, `recommend-form.tsx`, `recommend-request.tsx` (C) | `ProfileActionBar`, `ProfileShareButton`, `HireBoundary`, `RecommendForm`, `RequestRecommendationButton`, `AskRecommendationForm` | Actions, sharing, Vertex hire boundary, recommendations |
| **passport** `passport-view.tsx` | `PassportView` | Owner workspace |
| **passport** `public-passport.tsx` | `PublicPassportView` | Public passport with QR |
| **passport** `document-vault.tsx` (C) | `DocumentVault` | Private documents |
| **projects** `project-profile.tsx`, `record-project-view.tsx` | `ProjectProfileView`, `RecordProjectView` | Project page |
| **journals** `journals-feed.tsx` (C) | `JournalCard`, `JournalsFeedView` | Directory with filters and pulse |
| **journals** `journal-view.tsx` | `SiteJournalView` | Journal detail/timeline |
| **journals** `journal-forms.tsx` (C) | `SiteJournalCreateForm`, `SiteJournalEntryComposer`, `SubmitJournalButton`, `EntryFieldNotes` | Create, add weekly entry, submit, threaded notes |
| **jobs** `jobs-gigs.tsx` | `JobsView`, `GigsView` | Listings |
| **jobs** `job-gig-detail.tsx` (C) | `JobDetail`, `GigDetail` | Details + apply |
| **jobs** `opportunity-forms.tsx` (C) | `JobCreateForm`, `GigCreateForm` | Staff create/edit |
| **jobs** `applications-view.tsx` (C) | `ApplicationsView`, `MyApplicationsTable` | Staff review / candidate tracker |
| **jobs** `share-job-button.tsx` (C) | `ShareJobButton` | Copy share link |
| **feed** `feed-view.tsx`, `feed-ui.tsx` | `FeedView`, `PostComposer`, `PostCard` | Posts, comments, reactions |
| **messaging** `messages-view.tsx`, `notifications-view.tsx`, `mark-all-read.tsx` (C) | `MessagesView`, `NotificationsView`, `MarkAllReadButton` | Inbox and notifications |
| **network** `network-view.tsx`, `people-directory.tsx`, `pending-connections.tsx`, `org-invites.tsx` | `NetworkView`, `PeopleDirectory`, `PendingConnections`, `OrganisationInvites` | Connections, followers, invites |
| **graph** `work-graph.tsx`, `work-graph-canvas.tsx` (C) | `WorkGraphView`, `WorkGraphCanvas` | React Flow graph |
| **insights** `insights-view.tsx` | `InsightsView` | First-party analytics |
| **search** `search-box.tsx` (C), `search-view.tsx` | `SearchBox`, `SearchView`, `SearchEntity` | Header search + results |
| **settings** `settings-workspace.tsx`, `handle-form.tsx`, `language-form.tsx` (C) | `SettingsWorkspace`, `HandleForm`, `LanguageForm` | Account settings |
| **verification** `index.ts` | — | Reserved barrel |

---

## 18. Operator runbook

**First-time setup**

1. Create the Supabase project; apply all migrations in order; confirm buckets `identity-public` and `identity-private` exist (`select id, file_size_limit, allowed_mime_types from storage.buckets;`).
2. Set env on Vercel (section 5) and redeploy.
3. Sign in with WhatsApp OTP. Open `/admin` (you will be refused until bootstrapped).
4. Put your profile id into `PLATFORM_ADMIN_USER_IDS`, remove `PLATFORM_ADMIN_OPEN` from Vercel if present, redeploy, open `/admin` again, then grant others in **Settings**.

**Backup and one-shot restore**

Requires `NEXT_PUBLIC_SUPABASE_URL` (or `SUPABASE_URL`) and `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`. Dumps land in `backups/` and are gitignored.

```bash
npm run backup:data
# → backups/backup-<UTC-stamp>/  (tables + auth users + storage object lists)

npm run restore:data -- --dry-run
npm run restore:data -- --confirm --users          # truncate + reload latest
npm run restore:data -- backup-<stamp> --confirm --users
```

Schema must exist first (`supabase/bundles/identiti-schema-production.sql`, then newer `supabase/migrations/` in filename order). Full runbook: [`docs/OPERATIONS.md`](docs/OPERATIONS.md).

**Demo data**

```sql
select public.seed_demo_data();
select public.seed_identiti_marketplace();
select public.seed_identiti_network();                     -- labelled demo-net expansion (no new auth users)
select public.seed_quality_report();
update public.platform_settings set seed_data_enabled = false;  -- hide demo (or Admin → Settings)
select public.unseed_platform();                           -- delete demo forever
```

**Wire up Vantage**

1. Generate and set `IDENTITI_FORUM_PRIVATE_KEY` (give the same value to Vantage as `VANTAGE_FORUM_PUBLIC_KEY`), set `VANTAGE_FORUM_WRITE_TOKEN`, redeploy.
2. Admin → Settings must show **Signing key: set**.
3. Give Vantage the webhook URL `POST {origin}/api/forum/webhooks/discussion-created` and the bearer token (or mint a write credential in Settings — copy it immediately).
4. Map threads manually in **Admin → Forums** until Vantage calls the webhook.

**Suggested live check**

1. Sign in with WhatsApp OTP.
2. Open `/service-brands` and `/product-brands`. Empty sections stay empty; demo rows are labelled.
3. Signed-out Discuss → sign-in. Signed-in Discuss → Vantage or the honest missing-key page.
4. **Request this vendor** → `/messages` → **Admin → Contacts** shows the note.
5. **Admin → People / Organisations / Projects / Jobs** → add live rows with photos; confirm they appear on public directories.
6. Create a site journal, add an entry, submit it, publish it from **Admin → Site journals**.
7. Admin → Settings: demo toggle, forum key status, mint webhook token (copy once).
8. Expect Hire, Quote and Vertex work history to stay empty on purpose.

---

## 19. Media and storage

| Bucket | Public | Limit | MIME types | Write rule |
| --- | --- | --- | --- | --- |
| `identity-public` | yes | 50 MB (images are limited to 5 MB in app code) | JPEG, PNG, WebP, GIF, MP4, WebM | Object path must start with the caller's `auth.uid()` folder |
| `identity-private` | no | 10 MB | JPEG, PNG, WebP, PDF | Owner-only (`all` policy on folder = uid) |

- Operators may upload to the public bucket through `adminUploadPublicFile` (service role) or paste an `https://` URL; `AdminMediaField` supports both.
- `publicMediaUrl(path)` (`lib/media/public-url.ts`) turns a stored path into `{SUPABASE_URL}/storage/v1/object/public/identity-public/{path}`, passes `http(s)` URLs through, and runs `remapBrokenMediaUrl` to replace seed Unsplash IDs that now 404.
- `PhotoFrame` hides itself on load error so empty navy panels never show.
- YouTube: `lib/media/youtube.ts` (`youtubeVideoId`, `youtubeEmbedUrl`, `isUploadedVideoRef`, `isPlayableVideoRef`); `YoutubeEmbed` uses the nocookie-allowed frame hosts.
- `next.config.ts` image `remotePatterns`: `images.unsplash.com` and `*.supabase.co/storage/v1/object/public/**`.

---

## 20. Internationalisation

`lib/i18n/index.ts` defines locales `en, hi, kn, ta, te, mr, bn, gu` with native labels (`localeLabels`). The locale is stored in the `LOCALE_COOKIE`, read in the root layout for `<html lang>`, and set by the `setLocale` action / `LanguageForm`. Dictionaries live in `src/lib/i18n/dictionaries/`. Navigation, sign-in, onboarding and common actions are translated for Hindi, Kannada, Tamil, Telugu, Marathi, Bengali and Gujarati, with a per-key English fallback. Those translations are **marked for native-speaker review**; they are not a certified localisation. Components read strings via `useDictionary()`.

---

## 21. Database

Full model: [`docs/professional-network-data-model.md`](docs/professional-network-data-model.md). Schema source of truth: `supabase/migrations/`. `profiles.id` **is** `auth.users.id` — you cannot insert a person without an auth user.

### 21.1 Tables by area

| Area | Tables |
| --- | --- |
| Identity | `profiles`, `profile_handles`, `public_profiles` (view), `profile_education`, `profile_services`, `profile_documents`, `profile_views`, `profile_blocks`, `profile_mutes` |
| Organisations | `organisations`, `organisation_members`, `organisation_services`, `organisation_credentials`, `organisation_views`, `reviews` |
| Skills & proof | `skills`, `profile_skills`, `skill_verifications`, `endorsements`, `profile_certifications`, `professional_experiences`, `evidence_items`, `recommendations`, `recommendation_requests`, `verification_requests` |
| Projects | `network_projects`, `project_contributors`, `project_organisations`, `project_milestones`, `project_media`, `project_skills`, `project_services`, `project_views` |
| Feed | `posts`, `post_media`, `post_reactions`, `comments` |
| Opportunities | `job_posts`, `job_applications`, `gig_posts`, `gig_applications` |
| Messaging | `conversations`, `conversation_members`, `messages`, `notifications` |
| Graph | `connections`, `follows`, `saved_items` |
| IDENTITI marketplace | `brand_products`, `product_project_uses`, `organisation_videos`, `organisation_performance`, `organisation_strengths`, `organisation_ai_review_settings`, `organisation_ai_reviews`, `work_portfolio_items`, `supervisor_reviews`, `skill_passport_facts`, `platform_evidence_settings` |
| Vantage | `forum_entity_links`, `forum_token_jti`, `api_credentials` |
| Site journals | `site_journals`, `site_journal_contributors`, `site_journal_entries`, `site_journal_field_notes` |
| Operations | `platform_admins`, `platform_settings`, `seed_manifest`, `content_reports`, `audit_logs`, `product_events`, `search_appearances` |

### 21.2 Functions and triggers

| Object | Purpose |
| --- | --- |
| `handle_new_user` (trigger on `auth.users`) | Creates the `profiles` row with generated handle |
| `ensure_own_profile()` | Self-heal missing profile |
| `set_updated_at`, `sync_profile_handle` | Housekeeping triggers |
| `is_org_creator`, `is_org_staff`, `can_review_organisation` | Org authorization |
| `is_platform_admin` | Operator check |
| `are_connected`, `viewer_is_recruiter`, `audience_allows` | Privacy |
| `notify_profile`, `write_audit`, `record_product_event` | Definer functions for notifications, audit and first-party events |
| `record_search_appearances`, `unread_message_counts`, `conversation_previews`, `existing_person_conversation`, `start_direct_conversation` | Search attribution and messaging |
| `apply_community_endorsement` | Community skill endorsement |
| `enrich_verified_project` (trigger) | Enriches verified projects |
| `decrement_gig_seats` (trigger) | Seats on accepted gig applications |
| `is_site_journal_contributor`, `site_journal_is_readable` | Journal RLS helpers |
| `seed_demo_data`, `seed_identiti_marketplace`, `seed_identiti_media_connect`, `seed_identiti_media_connect_legacy`, `seed_auth_user`, `mark_seed`, `seed_visible`, `unseed_platform` | Demo data lifecycle |

### 21.3 Migrations (apply in filename order)

| File | What it adds |
| --- | --- |
| `20260902120000_identity_foundation.sql` | Core Identity schema, RLS, `handle_new_user`, `public_profiles` |
| `20260903100000_profile_write_grants.sql` | Profile write grants |
| `20260903120000_credential_wallet.sql` | Certification category |
| `20260903140000_identity_write_paths.sql` | Conversation and application write policies |
| `20260904120000_seed_toggle.sql` | `platform_settings.seed_data_enabled` |
| `20260904130000_demo_seed_data.sql` | Labelled demonstration network |
| `20260904160000_identity_gap_fill.sql` | Storage buckets, FTS, org contact columns, conversation links, notify/audit/events |
| `20260904180000_platform_admin.sql` | Operators, hide flags, reports, audit |
| `20260905120000_identiti_marketplace.sql` | Brands, products, videos, portfolio, forum links, AI review |
| `20260905121000_identiti_seed.sql` | Aurum / Nandi / Aditi / Ramesh sample IDENTITI rows |
| `20260905130000_identiti_media_connect.sql` | Media wiring |
| `20260905140000_identiti_ui_media_repair.sql` | Media repair |
| `20260907120000_identiti_self_service.sql` | Owner portfolio/skill-fact writes, feed media insert, org staff application access |
| `20260907140000_identiti_product_complete.sql` | Onboarding, education, evidence, privacy view (`audience_allows`) |
| `20260907160000_identiti_production_hardening.sql` | Onboarding step, current roles, evidence visibility |
| `20260907180000_identiti_integrity.sql` | Notification prefs, search appearance attribution, privacy RLS |
| `20260907180000_profile_owner_grants.sql` | Owner grants for onboarding/privacy/notification columns |
| `20260907200000_identiti_security_repair.sql` | Conversation IDOR fix, GSTIN grants, applicant withdraw, staff job updates |
| `20260908120000_identity_public_video.sql` | Public bucket allows MP4/WebM (50 MB) |
| `20260908180000_site_journals.sql` | Site journals, weekly entries, field notes, RLS |
| `20261206090000_security_hardening.sql` | Grant and policy hardening |
| `20261206110000_site_journals_link_only.sql` | Unlisted journals readable by slug helpers, not by table listing |
| `20261206120000_profile_handle_history.sql` | Renamed handles still resolve and stay reserved |
| `20261206130000_recommendation_requests.sql` | One open recommendation request per pair; only the recipient answers |
| `20261206160000_operator_console_trust.sql` | Truthful verification review; AI pulse is not operator-typed text |
| `20261207090000_trust_and_listings.sql` | Project write rules, confirmed org links, review evidence, org roles, listing takedown, demo listings refuse applications |
| `20261207091000_social_and_journals.sql` | Mutual blocks, private viewer identity, hidden-record cascade, journal contributor controls |
| `20261207120000_identiti_signup_scope.sql` | Profile rows only for IDENTITI accounts on a shared Supabase project |
| `20261208120000_identiti_network_seed.sql` | `seed_identiti_network()` / `seed_quality_report()` on existing demo accounts. Not applied to live in the authoring session |

> Two files share the `20260907180000` prefix; they sort by full filename and both must be applied. `supabase/bundles/` is a paste of the schema up to an earlier cutoff — after pasting a bundle, still apply any later file in this table.

---

## 22. Security model

Detail: [`docs/professional-network-security.md`](docs/professional-network-security.md).

- **Secrets**: service role, HMAC and webhook tokens are server-only. Forum Settings prints **set / missing**, never the value. Minted credentials are shown once and stored hashed.
- **Context JWT**: `iss=tatva-identiti`, `aud=vantage-forums`, 8-minute `exp`, `jti` persisted. Only the JWT is in the query string.
- **Open-redirect guards**: `safeNextPath()` for sign-in, `isAllowedReturnUrl()` for forum `return_url`.
- **Webhook**: bearer compared with `timingSafeEqual`; per-minute rate limit; scoped DB credentials; no secret leakage in errors.
- **Errors**: database messages are scrubbed (`publicErrorMessage`, `publicActionError`).
- **RLS + column grants**: public organisation `select(*)` that includes `gstin` fails on purpose; use `ORGANISATION_GRANTED_COLUMNS`. `created_by` is not exposed to `anon`.
- **Conversations**: cannot be joined by guessing a UUID; `start_direct_conversation` is atomic; message bodies are immutable to members.
- **Applications**: applicants may only withdraw; closed listings reject new applications at RLS.
- **Reviews** require a shared opted-in project (`can_review_organisation`).
- **Operator safety**: cannot hide yourself or revoke the last operator; all writes audited.
- **Security headers** (`next.config.ts`, all routes): `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy` (camera, microphone, geolocation, payment disabled), HSTS (2 years, preload), and a CSP:
  - `default-src 'self'`; `script-src 'self' 'unsafe-inline'` (+ `'unsafe-eval'` in dev only); `style-src 'self' 'unsafe-inline'`
  - `img-src` self, data:, blob:, Unsplash, `*.supabase.co`, `i.ytimg.com`; `media-src` self, blob:, `*.supabase.co`
  - `connect-src` self, `*.supabase.co` (+ `wss://`), `https://devopsapi.withtatva.ai`, `https://opsapi.withtatva.ai`
  - `frame-src` YouTube / YouTube-nocookie; `object-src 'none'`; `frame-ancestors 'none'`; `form-action 'self'`; `upgrade-insecure-requests`
  - **TatvaOps host follows the stack, not `TATVA_USERS_API_BASE_URL`.** OTP and project/vendor calls are server-side.
- **Abuse controls**: see the rate limit table in section 9.11; blocks remove connections; mutes are viewer-owned.

---

## 23. Testing

`npm test` runs every `src/**/*.test.ts` with the Node test runner (`tsx --test`). The Wave 2 commit recorded **378** unit tests passing. The files below are the domain coverage that must stay green; new `*.test.ts` files are picked up automatically.

| Area | Test files |
| --- | --- |
| Search & ranking | `domain/search-rank.test.ts`, `domain/search-appearances.test.ts`, `admin/search.test.ts` |
| Trust & fit | `domain/trust-score.test.ts`, `domain/requirement-fit.test.ts`, `domain/ai-review.test.ts`, `domain/evidence.test.ts`, `domain/recommendations.test.ts` |
| Forum | `domain/forum-token.test.ts`, `domain/forum-env.test.ts`, `domain/identiti-routes.test.ts` |
| Workflow rules | `domain/application-lifecycle.test.ts`, `domain/authorization.test.ts`, `domain/messaging-rules.test.ts`, `domain/notifications.test.ts`, `domain/onboarding.test.ts`, `domain/visibility.test.ts` |
| Site journals / careers | `domain/site-journal.test.ts`, `domain/site-journal-routes.test.ts`, `domain/career-routes.test.ts` |
| Admin | `admin/bootstrap.test.ts`, `admin/create-helpers.test.ts` |
| Auth / data / media | `auth/next-path.test.ts`, `data/profile-write.test.ts`, `media/public-url.test.ts`, `media/youtube.test.ts` |

Also:

| Command | What it covers |
| --- | --- |
| `npm run test:db` | SQL/RLS behaviour in `tests/db/` against a local Postgres. Wave 2 recorded **224** database tests passing under both grant regimes |
| `npm run test:e2e` | Playwright visits public routes on desktop and a phone viewport (status, one `h1`, console errors, horizontal scroll, critical axe). Read-only; it does not sign in or mutate data |

Staging still needs a human pass for OTP, storage and webhook credentials. See [`docs/release-readiness.md`](docs/release-readiness.md) and [`docs/OPERATIONS.md`](docs/OPERATIONS.md).

---

## 24. Deployment

- **Vercel only.** Link the repo; set Production env vars (section 5), including `CRON_SECRET`; redeploy after changes. Functions run in **`hnd1`** (`vercel.json`). The `.vercel/` folder is local linkage and is git-ignored.
- Point an uptime monitor at `GET /api/health`. The daily cron hits `/api/cron/keepalive`. Nightly encrypted backups are GitHub Actions, not `pg_dump` — the shared Supabase project has no IDENTITI database password. Restore steps are in [`docs/OPERATIONS.md`](docs/OPERATIONS.md).
- Add the production origin to the **Supabase Auth allow-list** for `/auth/callback`, and set `NEXT_PUBLIC_APP_ORIGIN` to it.
- Set `REDIS_URL` on Vercel so OTP state and rate limits are shared across serverless instances.
- Apply new migrations to **staging first**; verify anonymous, owner, contributor and unrelated-user access and storage policies before applying to live.
- Before production: bootstrap named operators with `PLATFORM_ADMIN_USER_IDS`, remove `PLATFORM_ADMIN_OPEN`, add authenticated browser E2E on staging, add alerting for Supabase, Redis, WhatsApp OTP, storage and Vantage failures.

Release checks:

```text
npm test
npm run lint
npx tsc --noEmit
npm run build
git diff --check
```

---

## 25. What is still not connected

| Item | Status |
| --- | --- |
| Vertex verified work history, nearby GPS, Hire, Quote | Ports return empty / `false` |
| Vantage JWT verify on `/forums/new?context=` | IDENTITI mints; Vantage must verify |
| Vantage partner hub REST API | Keep `VANTAGE_API_BASE_URL` empty |
| Payments, sponsored listings, vector search, graph AI | Out of scope |
| Non-English copy beyond the translated chrome | Hindi, Kannada, Tamil, Telugu, Marathi, Bengali and Gujarati cover navigation, sign-in, onboarding and common actions, pending native-speaker review. Long-form pages stay English |
| Admin open mode in production | Already refused by every production build. Still set `PLATFORM_ADMIN_USER_IDS` (or an empty-table handle bootstrap) so someone can open the console |
| Authenticated browser E2E | Public Playwright smoke exists. Signed-in flows (OTP, apply, journal publish) are not automated |

---

## 26. Troubleshooting

| Symptom | Likely cause / fix |
| --- | --- |
| Pages fail in under a second with "unavailable" | Circuit breaker is open (`src/lib/supabase/resilient-fetch.ts`). The database host is down, paused, or DNS is failing: three calls in a row got no answer. Check `GET /api/health`. Calls are tried again after 10 seconds, and the first answer closes it |
| `/api/health` returns 503 | App is up; the database probe failed. Latency and `database.error` are in the JSON; no row data |
| `/api/cron/keepalive` returns 401 | `CRON_SECRET` missing or the `Authorization: Bearer` header does not match |
| "Supabase is not configured" / `QueryNotice` | `NEXT_PUBLIC_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_ANON_KEY` missing |
| Sign-in: "Could not send the WhatsApp code" | TatvaOps unreachable for this stack (`devopsapi` / `opsapi`); for local work, use on-screen codes (section 4.4) |
| Sign-in: "Mobile sign-in is paused on this site" | WhatsApp sign-in is paused: `settings-signin-whatsapp` off, `IDENTITI_WHATSAPP_SIGNIN=off`, or `TATVA_VISION_OTP_ENABLED=false`. See `docs/whatsapp-sign-in.md` |
| Sign-in: "Sign-in isn't set up on this site yet" | This deployment cannot start sessions: `sessionKey` in `GET /api/health` says whether `SUPABASE_SERVICE_ROLE_KEY` is missing, not a JWT, for another project or not the `service_role` key. Add the project's legacy `service_role` key and redeploy (section 5.2) |
| OTP works locally but fails on Vercel | In-memory KV is per instance — set `REDIS_URL` |
| Redirect loop to `/onboarding` | Profile name is still "New professional"; complete the wizard |
| `/admin` shows "operators only" | You are not in `platform_admins` and not listed for bootstrap (`PLATFORM_ADMIN_USER_IDS` / first-operator handle); or `SUPABASE_SERVICE_ROLE_KEY` is missing / for the wrong project |
| **Discuss** shows "Cannot start this discussion yet" | `IDENTITI_FORUM_PRIVATE_KEY` unset; set it and redeploy |
| Discuss goes to "No Vantage thread mapped yet" | No `thread_slug`/`canonical_url` — map it in Admin → Forums or via webhook |
| Webhook returns 401 | Wrong token, or credential lacks `forum:links:create` / is revoked or expired |
| Webhook returns 429 | > 120 requests/min |
| Organisation query error mentioning `gstin` | Don't `select("*")`; use `ORGANISATION_GRANTED_COLUMNS` |
| Images 404 or blank | Seed Unsplash IDs remapped in `public-url.ts`; for uploads check bucket policy and folder = your user id |
| Upload rejected | Images ≤ 5 MB JPEG/PNG/WebP/GIF; videos ≤ 50 MB MP4/WebM; private docs ≤ 10 MB |
| Journal not visible publicly | Must be `published`, `visibility` `public`/`unlisted`, and not `restricted` |
| "Publish with AI" didn't use Groq | `GROQ_API_KEY` unset, timeout (8 s) or invalid response — it falls back to deterministic text |

---

## 27. Related documents

- [`docs/professional-network-architecture.md`](docs/professional-network-architecture.md) — Identity vs Vertex vs Vantage
- [`docs/professional-network-data-model.md`](docs/professional-network-data-model.md) — tables and constraints
- [`docs/professional-network-security.md`](docs/professional-network-security.md) — RLS, grants, PII
- [`docs/vantage-forum-integration.md`](docs/vantage-forum-integration.md) — JWT, webhook, env
- [`docs/implementation-gaps.md`](docs/implementation-gaps.md) — honest leftover list
- [`docs/release-readiness.md`](docs/release-readiness.md) — staging checks and deferred items
- [`docs/OPERATIONS.md`](docs/OPERATIONS.md) — region, health, keep-alive, backups and restore
- [`SEED_DATA_REPORT.md`](SEED_DATA_REPORT.md) — demonstration network (`seed_identiti_network`), actual counts and what is deliberately not seeded
- [`ENGINEERING_PROGRESS.md`](ENGINEERING_PROGRESS.md), [`ENGINEERING_AUDIT.md`](ENGINEERING_AUDIT.md), [`SECURITY_AUDIT.md`](SECURITY_AUDIT.md), [`RELEASE_REPORT.md`](RELEASE_REPORT.md) — sprint notes for the December network seed
- [`docs/ultimate-sprint/`](docs/ultimate-sprint/) — sprint baseline, reports and handover
- [`document.md`](document.md) — long-form product roadmap and vision
