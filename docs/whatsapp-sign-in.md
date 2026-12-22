# WhatsApp sign-in (switched off)

WhatsApp sign-in codes (sent through Tatva Vision) are **off by default** since 14 December 2026, because delivery was unreliable. The code path is intact; only the channel choice changed.

## What happens while it is off

| Where | Behaviour |
| --- | --- |
| A developer's own machine that has opted in (see below) | Mobile sign-in works with the site's own 6-digit codes, shown on screen. Sessions are keyed to the phone number, so you land in the same account as before. |
| Everywhere else: production, previews, and any development server that has not opted in | The sign-in page says mobile sign-in is paused (in every supported language) and links to the public directory. `POST /api/auth/whatsapp/send-otp` and `/verify-otp` answer `503` with `code: "signin_paused"`, and an open sign-in form switches to the paused panel. |

### On-screen codes on your own machine

On-screen codes sign whoever reads them in to a phone number's account, so they need four things, all on purpose:

1. `IDENTITI_LOCAL_OTP=on` in your own `.env.local`. **Never set it on Vercel or any shared server.**
2. A development server bound to loopback, so nobody else on the network can reach it. `npm run dev` binds to `127.0.0.1` (see `package.json`); add `-- -p 3100` for another port. Never pass `-H 0.0.0.0` while `IDENTITI_LOCAL_OTP` is on.
3. Requests from the same machine: a request that a proxy or tunnel reports as coming from elsewhere (`x-forwarded-for`, `forwarded`, `cf-connecting-ip` and similar) is refused, and so is any host other than `localhost`, `127.0.0.1` or `[::1]`. The caller sets these headers, so this is a second check, not the guard.
4. `IDENTITI_LOCAL_OTP_PHONES=+91 98765 43210, 09123456780` in the same `.env.local`: the only numbers that can get an on-screen code (comma or semicolon separated). **Required.** With the list unset or empty every number is refused with `403` and `code: "local_phone_not_listed"`, and the form says to add the number to the list. List only your own numbers, so a server that turns out to be reachable can never hand out a session for someone else's account, an operator's included.

## Bringing WhatsApp back (any one of these)

1. **Operator console:** `/admin/features` → *Settings, onboarding & sign-in* → **WhatsApp sign-in codes** → on, then confirm. This switch is never changed by an area's *All on* / *All off*. Live within about 30 seconds for console changes.
2. **Environment:** set `IDENTITI_WHATSAPP_SIGNIN=on` (wins over the switch; `off` forces it off). Redeploy. While the variable is set, or while Tatva Vision is off, the console row carries a warning that the switch has no effect, and saving it says so.
3. **SQL:**
   ```sql
   select public.console_set_feature_flags(array['settings-signin-whatsapp'], true, null, '{"scope":"sql"}'::jsonb);
   ```
   This writes the switch and its audit row together. A switch changed straight in SQL is picked up when the cached flags next refresh (up to about 30 seconds after the next request).

Tatva Vision itself must also be configured: `TATVA_VISION_OTP_ENABLED` must not be `false`, and `TATVA_USERS_API_BASE_URL` must point at the Tatva Users API.

## Where the code lives

- `src/lib/auth/whatsapp-switch.ts`: the switch, the env override, the local-code opt-in and allowlist, the forwarded-request check, and `chooseSignInChannel()` (`whatsapp` | `local` | `off`).
- `src/lib/auth/phone-otp.ts`: sends and verifies codes for the chosen provider.
- `src/app/api/auth/whatsapp/{send-otp,verify-otp}/route.ts`: refuse with 503 while the channel is `off`, and with 403 (`code: "local_phone_not_listed"`) for a number outside `IDENTITI_LOCAL_OTP_PHONES`.
- `src/app/auth/sign-in/page.tsx` and `src/features/auth/sign-in-form.tsx`: pick the copy and the paused panel; the paused copy is in `signIn.paused` in `src/lib/i18n/dictionaries/*.ts`.
- Registry entry: `settings-signin-whatsapp` in `src/lib/features/registry/settings.ts` (`defaultEnabled: false`, `sensitive`).
- Switch storage and the audited write: `supabase/migrations/20261214200000_platform_feature_flags.sql` (`console_set_feature_flags`).
