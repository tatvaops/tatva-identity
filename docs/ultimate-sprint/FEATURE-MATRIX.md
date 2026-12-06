# Feature matrix

Status of each product feature at `d1a062f`. "Sprint change" cites the commit; database changes need migration `20261206090000_security_hardening.sql` applied before they are true anywhere but a local test database.

| Status | Meaning |
| --- | --- |
| Working | Implemented and backed by real data; open issues are P2 or lower |
| Partial | Implemented; a P0/P1 gap or a missing part remains |
| Restored | Was broken at `fb005a2`; fixed on this branch (pending migration where noted) |
| Not built | Missing |
| Unavailable by design | Product rule |

## Identity and passports

| Feature | Status | Sprint change | Remaining |
| --- | --- | --- | --- |
| WhatsApp OTP sign-in → Supabase session | Partial | OTP reply with a failure body rejected; safe `next`; query string and cookies kept on redirect (b11b2a7) | Empty 2xx accepted; verify limit per phone+IP; account bootstrap trusts the synthetic e-mail (auth-session-03/04/05) |
| Onboarding wizard | Working | | Gate only in the proxy (P3) |
| Passport workspace (`/passport`) | Partial | Uploads above 1 MB work (1898fa7) | Private rates cannot be read back by the owner and are erased on Availability save |
| Public passport and person pages | Working | Section audiences enforced in the database; demo label (500c238, 24718bc) | Hidden-profile child data still readable (rls-identity-17) |
| Handle change | Restored | `sync_profile_handle` runs as definer (500c238) | No handle history or redirects; old URLs break (actions-content-12) |
| Private document vault | Restored | Direct-to-storage upload, server re-check (1898fa7) | Not exercised against a real bucket |
| Skills, certifications, evidence | Partial | Self-added items start unverified; members cannot verify (500c238) | Experience `source` not pinned; one endorsement gives "Community endorsed" (P2) |
| Verification requests | Partial | Filed only for yourself / your organisation; decision fields operator-only (500c238) | Operator approval of skill / credential / project requests changes nothing (admin-console-security-09) |
| Recommendations | Partial | Forms no longer throw (b11b2a7) | Unlimited, unmoderated, undeletable (actions-social-10) |
| Profile privacy settings | Partial | Base table no longer leaks about / location / availability / rates (500c238) | `onboarding_step`, `notify_*` still readable; follow graph public |

## Organisations and brands

| Feature | Status | Sprint change | Remaining |
| --- | --- | --- | --- |
| Service / product brand pages, company pages | Working | Demo labels (24718bc); `/companies/new…` slugs no longer gated (b11b2a7) | Bank / PF / ESI / PAN rows on business passport (P2) |
| Create / edit organisation | Partial | Forms no longer throw after save (b11b2a7); trust columns and creator pinned (500c238) | Flat roles; "Public identity" ignored on create; slug / GSTIN writable by staff |
| Organisation membership and invites | Partial | No self-promotion; staff adds start as invited; only owners hand out owner (500c238) | Staff can still delete owners; no member removal UI |
| Organisation credentials | Restored | Staff-added credentials start `not_submitted`; operator "Add credential" works (500c238, b11b2a7) | |
| GST / KYC verification | Not built | | No operator control (admin-console-security-13). Recruiter audience now requires it, so no live organisation is a recruiter yet |
| Organisation reviews | Partial | Eligibility needs an operator-verified shared project and excludes staff (500c238) | `project_organisations` has no writer, so eligibility is never true for live organisations; reviewer chooses label |
| AI review pulse | Partial | | Operator-typed text and source count (admin-console-security-07) |
| Vendor contact | Working | Operators see only the vendor note (5524240) | |
| Hire / Quote | Unavailable by design | | Vertex boundary |

## Projects and site journals

| Feature | Status | Sprint change | Remaining |
| --- | --- | --- | --- |
| Network projects | Partial | Member-created projects never verified; no self-attach to verified projects (500c238) | Contributor writes to any project's milestones / media / skills (rls-organisations-06, P0); unknown slug error (data-privacy-17) |
| Site journals: create, weekly entries, field notes | Partial | AI labels honest, "not a verified project" shown, no invented progress (0aafa85); forms fixed (b11b2a7) | No edit / delete / contributor management; operator columns writable via table API |
| Unlisted journals | Partial | API no longer lists others' unlisted journals (5524240) | Database-level link-only in progress (parallel workstream) |

## Opportunities

| Feature | Status | Sprint change | Remaining |
| --- | --- | --- | --- |
| Jobs, gigs, careers listings | Restored | Readable again; hidden organisations' listings hidden (500c238) | Demo listings accept applications; no operator takedown |
| Applications | Restored | Lifecycle enforced in the database; decisions final; seats not oversold (500c238) | Seats not returned on later withdraw; staff can self-apply |
| Applicant messaging | Partial | Messaging works again | Does not check the person applied (actions-social-14) |

## Social

| Feature | Status | Sprint change | Remaining |
| --- | --- | --- | --- |
| Feed posts, comments, reactions | Partial | Post type allow-list, limits, own-media check, rate limits (df0fe7c); composer uploads work (1898fa7); author cannot undo hide (500c238) | Comments cannot be deleted or reported; like inflation (P2) |
| Connections | Restored | Cannot be forged accepted; re-request after decline works (500c238) | Remove connection / Mute not reachable in live UI |
| Follows | Working | | Follow graph world-readable (P2) |
| Messaging | Restored | Recursion and message-insert IDOR fixed (500c238); Message button no longer crashes (b11b2a7) | GET `?person=` creates a thread (P3); history capped at 100 |
| Notifications | Partial | Known kinds, same-site links, block-aware, actor recorded (500c238) | Members can still send free-text ordinary notifications |
| Blocks and mutes | Partial | Blocks respected by notifications and new conversation peers | Not enforced on connections, follows, comments, lists |

## Platform

| Feature | Status | Sprint change | Remaining |
| --- | --- | --- | --- |
| Operator console access | Restored | Fail closed (247f0d8) | Rows created while open persist; review them |
| Operator moderation queue | Partial | | Dead end (admin-console-security-10); admin UX workstream in progress |
| Operator audit log | Partial | Forgery via `write_audit` closed (500c238) | Best-effort, no detail (P2) |
| Demo data | Partial | Labelled everywhere by fixed id (24718bc); no demo logins (500c238); unseed completes | Demo rows still seeded into every environment (P2) |
| First-party analytics | Working | `FIRST_PARTY_ANALYTICS=off` for dev / tests (247f0d8); event names validated (500c238) | Search event never recorded; unbounded volume |
| Search | Working | Directory query escaped (df0fe7c); combobox role (d1a062f) | Weighted ranking only (vector search out of scope) |
| Vantage forum hand-off | Partial | No open redirect; URL / slug validation (b11b2a7) | Vantage must verify JWT; `jti` never consumed |
| i18n | Partial | | English only at `d1a062f`; translation workstream in progress |
| Uploads (images, video, documents) | Restored | Direct-to-storage (1898fa7) | Replaced files never deleted; public bucket listable (P2) |
| Structured logging | Partial | `src/lib/observability/log.ts` (247f0d8) | Wired only into media actions at `d1a062f` |
| Vertex data, payroll, attendance, Aadhaar, bank | Unavailable by design | | Product rules |
