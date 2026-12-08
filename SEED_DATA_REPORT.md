# Seed data report

The network seed is defined. It has **not** been executed against a database in this session, so live row counts are not invented.

## What the function inserts (when run)

| Kind | Count | Label | Verified? |
| --- | --- | --- | --- |
| Organisations | 45 (15 service brands, 15 product brands, 15 contractors) | `Demonstration organisation.` | GST/KYC columns left unset |
| Organisation services | 45 | `Demonstration service.` | n/a |
| Projects | 40 | `Demonstration project.` | `verified = false` |
| Jobs | 30 | Title prefix `Demonstration role:` | Applications blocked by existing demo-listing RLS |
| Gigs | 30 | Title prefix `Demonstration gig:` | Same |
| Site journals | 12 published | `Demonstration site journal.` | Not a verified project |
| Journal entries | 48 (4 per journal) | `Demonstration field update` | No `AI Observation` rows |
| Feed posts | 48 | `Demonstration network post.` | Linked to a demonstration project |

Cities used: Bengaluru, Chennai, Hyderabad, Mumbai, Pune, Delhi, Kochi, Ahmedabad, Jaipur, Lucknow.

Owners and recruiters are existing `seed_manifest` profiles only. No new `auth.users` rows.

## Explicitly not seeded

- 150 new professionals (would require 150 auth users).
- Comments, reactions, reviews, certifications presented as verified, product catalogue SKUs, or job applications.
- Any record whose text does not say it is a demonstration.

## Quality checks inside `seed_quality_report()`

- Counts by manifest kind and by `demo-net-` / title prefix.
- `unlabelled_network_orgs` must be 0.
- `verified_network_projects` must be 0.

## Removal

`select public.unseed_platform();` deletes manifest organisations, projects, posts, and seed auth users. Journals cascade from those users. Re-running `seed_identiti_network()` first deletes only the `demo-net-` expansion.
