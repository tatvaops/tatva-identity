# Operations: setup, uptime, backups and restore

How IDENTITI is kept up, backed up and recovered. Keep this current.

## Architecture

| Piece | Where | Notes |
| --- | --- | --- |
| Web app | Vercel, functions in `hnd1` (Tokyo) | Set in `vercel.json`. Keep it in the same region as the database. |
| Database, auth, storage | Supabase project `ridivwybxpmryutaublg` (Tokyo, `ap-northeast-1`), shared with the estimator app | Schema = `supabase/migrations`, applied in filename order. IDENTITI profiles are created only for IDENTITI accounts. |
| Keep-alive | Vercel Cron daily → `/api/cron/keepalive`, plus GitHub Actions daily → `/api/health` | Two independent pings, so a free-plan project never counts as idle. |
| Backups | Local one-command + GitHub Actions nightly | `scripts/backup-data.mjs` → `backups/` (gitignored); CI encrypts via `.github/workflows/db-backup.yml` |
| Health | `GET /api/health` → 200 ok / 503 degraded | Point an uptime monitor at it. |
| Outage behaviour | Supabase clients time out and fail fast (`src/lib/supabase/resilient-fetch.ts`) | Pages show "unavailable right now" in under a second instead of hanging. |

**Strongly recommended for a real product: Supabase Pro.** Pro projects are never paused and include daily backups with point-in-time recovery as an add-on. The keep-alive and GitHub / local API backups are the free-plan safety net, not a substitute.

## Local backup and one-shot restore

Application-level export through the **service-role API** (no `pg_dump`, works on Windows). Writes under `backups/` (gitignored). Does not weaken RLS. Storage object **lists** are included; binary files are not downloaded.

### Prerequisites

| Variable | Notes |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` or `SUPABASE_URL` | Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key (secret; never commit) |
| Optional `SUPABASE_DB_URL` | Only if you also want a native `pg_dump` / `psql` path |

```bash
# Dry-run (discover tables / migrations, write nothing)
node --env-file=.env.local scripts/backup-data.mjs --dry-run

# Full backup → backups/backup-<UTC-stamp>/
npm run backup:data
# or: node --env-file=.env.local scripts/backup-data.mjs
```

Each backup folder contains `manifest.json`, `tables/*.json`, `auth-users.json` (ids / phone / metadata — never password hashes), `migrations.txt`, and `storage/` object lists for `identity-public` / `identity-private`.

### One-shot restore (destructive)

Target must already have schema: apply `supabase/bundles/identiti-schema-production.sql`, then any newer files in `supabase/migrations/` in **filename order**.

```bash
# Plan only
node --env-file=.env.local scripts/restore-data.mjs --dry-run

# Restore LATEST backup: truncate matching public tables, reload, recreate auth users
npm run restore:data -- --confirm --users
# or: node --env-file=.env.local scripts/restore-data.mjs latest --confirm --users

# Specific stamp / path
node --env-file=.env.local scripts/restore-data.mjs backup-20261209T120000Z --confirm --users

# Upsert only (no truncate)
node --env-file=.env.local scripts/restore-data.mjs latest --confirm --merge --users
```

`--confirm` is required. Default mode is truncate + reload (fails closed if truncate stalls). People sign in again with WhatsApp OTP after `--users`. Re-copy Storage buckets from the old project if binaries are needed (see `storage-manifest.json`).

### Optional `pg_dump` (when you have the DB password)

```bash
docker run --rm -e PGPASSWORD=<db-password> postgres:16 \
  pg_dump -h db.<ref>.supabase.co -p 5432 -U postgres -d postgres --schema=public \
  -Fc -f - > backups/pgdump-<stamp>.dump
```

The Node scripts remain the supported path when only the service-role key is available (shared project / Windows).

## First-time setup of a new Supabase project

1. **Create the project in South Asia (Mumbai).** Save the database password in your password manager.
2. **Apply the schema.** Supabase Dashboard → SQL Editor → New query → paste `supabase/bundles/identiti-schema-production.sql` → Run. It contains every migration up to `20261207120000`, without demo data. Then run any newer files in `supabase/migrations` one by one, in filename order.
   - Alternatively, with a connection string: `psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 --single-transaction -f supabase/bundles/identiti-schema-production.sql`.
3. **Auth settings** (Authentication → Providers / Sign In): keep the Email provider enabled (the WhatsApp OTP flow creates users through the admin API and signs them in with a server-side magic link; no email is ever sent). Turn **off** "Allow new users to sign up" for public email sign-up, so accounts are created only by the app. Add your site URL and `https://<your-domain>/auth/callback` to the redirect allow-list.
4. **Vercel environment variables** (Project → Settings → Environment Variables → Production, then Redeploy):

   | Variable | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | `https://wqfxjxvlmssttmxvzltm.supabase.co` |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API → anon public key |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API → service_role key (secret) |
   | `CRON_SECRET` | any long random string (enables the keep-alive cron) |
   | `PLATFORM_ADMIN_USER_IDS` | your profile id (shown on `/admin` when you are refused) |
   | `REDIS_URL` | recommended (Upstash Redis, Mumbai): shared rate limits and OTP state |

   Remove `PLATFORM_ADMIN_OPEN` if present.
5. **Backups:** GitHub → repository → Settings → Secrets and variables → Actions:
   - secret `SUPABASE_URL` = the project URL;
   - secret `SUPABASE_SERVICE_ROLE_KEY` = the service_role key;
   - secret `BACKUP_PASSPHRASE` = a long random passphrase (also store it in your password manager);
   - variable `HEALTH_URL` = `https://<your-domain>/api/health`;
   - then Actions → "Database backup and keep-alive" → Run workflow once and check it is green.
6. **Uptime monitor:** add `https://<your-domain>/api/health` to a free monitor (UptimeRobot or Better Stack), alerting by email/WhatsApp. On production, make it a keyword monitor for `"sessionConfigured":true`: without a usable `SUPABASE_SERVICE_ROLE_KEY` sign-in pauses itself while `/api/health` still answers 200 (`sessionKey` says why).
7. **Verify:** open `/api/health` (expect `"status":"ok"` and `"sessionConfigured":true`), sign in, open `/admin`.

## Restore from a GitHub Actions artifact

1. GitHub → Actions → "Database backup and keep-alive" → pick a run → download the artifact.
2. Decrypt and unpack: `gpg --batch --passphrase "<BACKUP_PASSPHRASE>" --output identiti.tar.gz --decrypt identiti-<stamp>.tar.gz.gpg && tar -xzf identiti.tar.gz`
3. Prefer one-shot: `node --env-file=.env.local scripts/restore-data.mjs ./backup-<stamp> --confirm --users`
   (or merge-only: `node scripts/backup-restore.mjs backup-<stamp> --users`).
4. Point Vercel at the project and redeploy. Storage files are not in the export; copy the `identity-public` and `identity-private` buckets with the Supabase CLI or dashboard if the old project is reachable.

Test a restore into a scratch project at least once a quarter: a backup that has never been restored is a hope, not a backup.

## Known limits

- GitHub disables scheduled workflows in a repository with no activity for 60 days; GitHub emails a warning and one click re-enables it.
- Artifacts are kept 30 days. For longer retention, upgrade to Supabase Pro (daily backups) or copy artifacts to your own storage.
- Free Vercel plans run crons once a day, which is enough for the keep-alive.
