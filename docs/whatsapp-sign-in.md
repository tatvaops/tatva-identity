# WhatsApp sign-in

WhatsApp sign-in codes are **on by default**. They are sent and checked by TatvaOps (the Users API, "Tatva Vision") on the stack this deployment belongs to: `devopsapi` on Dev and previews, `opsapi` only on production (see the host rule in `.env.example`). An operator can pause them when delivery is unreliable; the code path is the same either way, only the channel choice changes.

They were off by default from 14 December 2026, while delivery was unreliable, and are on by default again since 23 December 2026, now that sign-in follows the TatvaOps stack contract.

## Which channel a server offers

| Where | Behaviour |
| --- | --- |
| The switch is on (the default) and Tatva Vision is configured | Mobile sign-in sends a 6-digit code on WhatsApp. A verified number must come back from TatvaOps with a user id, and the session is tied to that TatvaOps identity and to the stack that issued it. |
| The switch is paused (or Tatva Vision is off), on a developer's own machine that has opted in (see below) | Mobile sign-in works with the site's own 6-digit codes, shown on screen. Sessions are keyed to the phone number, so you land in the same account as before. |
| The switch is paused (or Tatva Vision is off) everywhere else: production, previews, and any development server that has not opted in | The sign-in page says mobile sign-in is paused (in every supported language) and links to the public directory. `POST /api/auth/whatsapp/send-otp` and `/verify-otp` answer `503` with `code: "signin_paused"`, and an open sign-in form switches to the paused panel. |

Whatever the switch says, a deployment without a usable `SUPABASE_SERVICE_ROLE_KEY` (for a hosted project, that project's legacy `service_role` JWT: not an `sb_secret_` key, the project's `anon` key or another project's key) pauses sign-in by itself until the first deploy with one: the page says sign-in isn't set up on this site yet, no code is sent or shown, `send-otp` and `verify-otp` answer `503` with `code: "SIGN_IN_NOT_CONFIGURED"` before their rate limits, `/api/health` reports `sessionConfigured` and `sessionKey`, and opening the sign-in page logs an `auth.session_not_configured` error, at most every 10 minutes per server instance.

### On-screen codes on your own machine

On-screen codes sign whoever reads them in to a phone number's account, so they need four things, all on purpose:

1. `IDENTITI_LOCAL_OTP=on` in your own `.env.local`. **Never set it on Vercel or any shared server.** Production builds and Vercel runtimes never issue on-screen codes, whatever it says.
2. A development server bound to loopback, so nobody else on the network can reach it. `npm run dev` binds to `127.0.0.1` (see `package.json`); add `-- -p 3100` for another port. Never pass `-H 0.0.0.0` while `IDENTITI_LOCAL_OTP` is on.
3. Requests from the same machine: a request that a proxy or tunnel reports as coming from elsewhere (`x-forwarded-for`, `forwarded`, `cf-connecting-ip` and similar) is refused, and so is any host other than `localhost`, `127.0.0.1` or `[::1]`. The caller sets these headers, so this is a second check, not the guard.
4. `IDENTITI_LOCAL_OTP_PHONES=+91 98765 43210, 09123456780` in the same `.env.local`: the only numbers that can get an on-screen code (comma or semicolon separated). **Required.** With the list unset or empty every number is refused with `403` and `code: "local_phone_not_listed"`, and the form says to add the number to the list. List only your own numbers, so a server that turns out to be reachable can never hand out a session for someone else's account, an operator's included.

While WhatsApp sign-in is on, these settings change nothing: codes go out on WhatsApp.

## Pausing WhatsApp sign-in (any one of these)

1. **Operator console:** `/admin/features` → *Settings, onboarding & sign-in* → **WhatsApp sign-in codes** → off, then confirm. This switch is never changed by an area's *All on* / *All off*. Live within about 30 seconds for console changes. Turn it back on the same way.
2. **Environment:** set `IDENTITI_WHATSAPP_SIGNIN=off` (wins over the switch; `on` forces it on). Redeploy. While the variable is set, or while Tatva Vision is off, the console row carries a warning that the switch has no effect, and saving it says so. Remove the variable to hand control back to the switch.
3. **SQL:**
   ```sql
   select public.console_set_feature_flags(array['settings-signin-whatsapp'], false, null, '{"scope":"sql"}'::jsonb);
   ```
   Pass `true` instead of `false` to turn it back on. This writes the switch and its audit row together. A switch changed straight in SQL is picked up when the cached flags next refresh (up to about 30 seconds after the next request).

Admin → Settings → *WhatsApp sign-in (TatvaOps)* shows whether codes really go out on this deployment (the switch, Tatva Vision, and whether this deployment can start sessions with its `SUPABASE_SERVICE_ROLE_KEY`, all together), and why not when they do not.

Tatva Vision itself must also be configured: `TATVA_VISION_OTP_ENABLED` must not be `false`. The TatvaOps host follows the stack rule in `.env.example`, not `TATVA_USERS_API_BASE_URL`.

## Where the code lives

- `src/lib/auth/whatsapp-switch.ts`: the switch, the env override, the local-code opt-in and allowlist, the forwarded-request check, and `chooseSignInChannel()` (`whatsapp` | `local` | `off`).
- `src/lib/auth/phone-otp.ts`: sends and verifies codes for the provider the channel chose (`tatva-otp` or `local`); never issues on-screen codes in production or on a Vercel runtime.
- `src/lib/auth/tatva-vision.ts` and `src/lib/tatva-ops/stack.ts`: the TatvaOps Users API calls and the stack (host and issuer) this deployment uses.
- `src/app/api/auth/whatsapp/{send-otp,verify-otp}/route.ts`: after the cross-site and JSON checks, refuse with 503 (`code: "SIGN_IN_NOT_CONFIGURED"`) while this deployment cannot start sessions (`sessionsConfigured()` in `src/lib/supabase/env.ts`), before anything else; then rate limits (`src/lib/auth/otp-limits.ts`), then refuse with 503 while the channel is `off`, and with 403 (`code: "local_phone_not_listed"`) for a number outside `IDENTITI_LOCAL_OTP_PHONES`. When TatvaOps accepted a code but the session did not start, verify-otp hands back a short-lived continuation token so the form can finish without a new code (`src/lib/auth/otp-continuation.ts`). Besides that token, the browser that had the code accepted may retry with the same code within 2 minutes, and only one such retry can start a session. It needs the signed `tatva_otp_accepted` cookie that browser was given, so from any other device the code goes to TatvaOps, which refuses a used code. Production builds offer this retry only when `OTP_HMAC_SECRET` is set; a development server falls back to a dev-only key.
- `src/lib/auth/create-whatsapp-session.ts` and `src/lib/auth/pm-identity.ts`: the Supabase session, the binding to the TatvaOps user id, and the TatvaOps tokens (encrypted, never sent to the other stack).
- `src/app/auth/sign-in/page.tsx` and `src/features/auth/sign-in-form.tsx`: pick the copy and the paused panel (`pausedPanel()` in `src/features/auth/sign-in-logic.ts`); the paused copy is in `signIn.paused`, and the copy for a deployment that cannot start sessions in `signIn.notConfigured`, in `src/lib/i18n/dictionaries/*.ts`.
- Registry entry: `settings-signin-whatsapp` in `src/lib/features/registry/settings.ts` (`defaultEnabled: true`, `sensitive`).
- Switch storage and the audited write: `supabase/migrations/20261214200000_platform_feature_flags.sql` (`console_set_feature_flags`).
