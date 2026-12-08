# Security audit (this session)

Scope: the new demonstration seed and the journal visibility change. This is not a full re-audit of OTP, storage, or admin.

## Controls kept

- `seed_identiti_network()` and `seed_quality_report()` are `security definer`, revoked from `public`, `anon`, and `authenticated`, and granted only to `service_role`.
- The function refuses to run without existing demonstration profiles and does not call `seed_auth_user`.
- Projects are inserted with `verified = false`. No GSTIN values are written.
- Job and gig rows are marked in `seed_manifest`. Existing policy from `20261207090000_trust_and_listings.sql` refuses real applications to demonstration listings.
- Journal text does not invent costs, dates of completion, or named outcomes beyond the fictional diary sentence.

## Change

Public `site_journals` reads now include `seed_visible('journal', id)`.

- A demonstration journal disappears when `platform_settings.seed_data_enabled` is false.
- A journal that is not in `seed_manifest` stays readable under the same published/public/not-restricted/listed-owner rules as before.
- Owners and contributors can still read their own journals.

## Not tested here

Adversarial cross-user access, upload limits, and admin escalation were not re-run. Do not treat this file as a pentest.
