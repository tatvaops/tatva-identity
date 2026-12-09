# Engineering progress

Branch: `sprint/ultimate-hardening`.

## Done this session (autonomous hardening)

### Production auth (WhatsApp OTP)
- Committed Vision Users API routes (`/users/api/auth/send-otp`, `verify-otp`) and Supabase project remapping for the retired host (`3c92e78`).
- **Live checks:** `GET /api/health` → ok (`ridivwybxpmryutaublg`). `POST /api/auth/whatsapp/send-otp` → 200 (`tatva-vision`). Invalid verify → 401 (not 500), so session bootstrap is configured.
- **Deploy:** production was still serving `71c509d` at session start; run `npx vercel deploy --prod --yes` after commit to ship `3c92e78` + seed fixes.

### Live demonstration seed
- Applied on project `ridivwybxpmryutaublg`:
  - `20261209130000_unseed_safe_delete.sql` (`delete … where true` for manifest).
  - `20261209140000_signup_handle_entropy.sql` (full-UUID signup handles so seed UUIDs no longer collide).
  - `20261208120000_identiti_network_seed.sql` (fixed `org_slug` ambiguity).
- Ran `seed_demo_data`, `seed_identiti_marketplace`, `seed_identiti_media_connect`, `seed_identiti_network`.
- `platform_settings.seed_data_enabled = true`.
- Helpers: `scripts/seed-live.mjs`, `scripts/apply-sql-file.mjs`, `scripts/db-query.mjs`, `scripts/reload-postgrest.mjs`.

### Quality
- `npm test` → 392/392 pass.

## Remaining blockers (honest)

| Item | Notes |
| --- | --- |
| Vercel production deploy | Ship latest branch to replace commit `71c509d` on `tatva-identiti.vercel.app`. |
| End-to-end WhatsApp verify | Requires a real OTP from Tatva Vision; code path verified through send + rejected verify + admin session wiring. |
| Operator bootstrap | Set `PLATFORM_ADMIN_USER_IDS` to your live profile id for `/admin`. |
| Vantage forum signing | Empty `VANTAGE_*` env shows honest “not configured” — expected. |
| Snyk | MCP auth not completed this session. |

## Not done (product rules)

- No Vertex ops tables, fake Hire/Quote, or hidden scores.
- Network seed does not mint auth users; uses existing demonstration profiles only.