# Deploying LearnOpto to Cloudflare

Everything runs in **one Cloudflare Worker**, configured in `backend/wrangler.jsonc`:

| Request | Served by |
|---|---|
| `/api/*`, `/health` | Express API on Workers (`httpServerHandler`, `nodejs_compat`) |
| everything else | React build in `frontend/dist` (Workers static assets, SPA fallback) — no Worker invocation |
| `www.learnopto.site/*` | 301 to `https://learnopto.site/*` (a zone **Redirect Rule**, see below) |

The site and API share one origin, so the auth cookie is first-party (works on Safari, iOS and Brave)
and production needs no CORS. The database is **Neon Postgres**, reached with Prisma 7 and
`@prisma/adapter-neon`; each request gets its own client because Workers can't reuse a socket
across requests (`backend/src/lib/prisma.ts`).

## One-time setup

1. **Domain.** `learnopto.site` must be a zone in the Cloudflare account, with the registrar
   (GoDaddy) pointing at Cloudflare's nameservers. Delete any `A`/`AAAA`/`CNAME` records on `@` and
   `www`; `wrangler deploy` creates the Worker custom domains for both.

2. **www → apex redirect.** Dashboard → learnopto.site → Rules → Redirect Rules → template
   *Redirect from WWW to root*: request URL `https://www.*`, target `https://${1}`, **301**,
   **Preserve query string** on. It runs at the edge before the Worker, so it costs no Worker
   requests. (Running the Worker first on every request would also work, but every JS/CSS/image
   request would then count against the Workers request quota.)

3. **Database migrations.** Production was originally created with `prisma db push`, so it has no
   `_prisma_migrations` table. Before ever running `prisma migrate deploy` against it, baseline the
   migrations that already exist in the database:
   ```bash
   cd backend
   export DATABASE_URL="postgresql://…"          # Neon → Connect → pooled connection string
   npx prisma migrate resolve --applied 20260613001739_security_and_schema_update
   npx prisma migrate resolve --applied 20260613003206_add_password_hash
   npx prisma migrate resolve --applied 20260804000000_auth_limits_and_usage
   npx prisma migrate resolve --applied 20261205000000_recommendations_and_auth_challenges
   npx prisma migrate resolve --applied 20261205120000_remove_password_and_passkey_auth
   npx prisma migrate resolve --applied 20261214000000_admin_panel   # once applied, see below
   npx prisma migrate resolve --applied 20261214160000_resource_popularity
   npx prisma migrate resolve --applied 20261226000000_email_preferences
   ```
   (The 2026-12-05 migrations were applied by hand in Neon's SQL editor.) A brand-new database
   only needs `npx prisma migrate deploy`; every migration now runs cleanly from an empty database.

   **Admin panel migration (`20261214000000_admin_panel`).** Apply it *before* deploying the code
   that uses it: from then on every signed-in request reads `User.tokenVersion`/`blockedAt`, so a
   Worker running against a database without those columns would reject every session. The SQL
   only adds columns, a table and indexes (with `IF NOT EXISTS`), so the code that is live keeps
   working after it runs. Paste `backend/prisma/migrations/20261214000000_admin_panel/migration.sql`
   into Neon's SQL editor, or run `npx prisma migrate deploy` once the database is baselined.

4. **Secrets.** Stored in Cloudflare, never in git. The easiest way is the deploy script, which asks
   for each value at a hidden prompt, generates `JWT_SECRET`, deploys, and deletes its temp file:
   ```bash
   cd backend && ./scripts/deploy-with-secrets.sh
   ```
   Or one at a time with `npx wrangler secret put <NAME>`:

   | Secret | Where it comes from |
   |---|---|
   | `DATABASE_URL` | Neon → project → **Connect** → pooled connection string |
   | `JWT_SECRET` | 32+ random characters (changing it signs everyone out) |
   | `GEMINI_API_KEYS` | Google AI Studio key(s), comma-separated |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google Cloud → project **learn-opto** → Clients → *Web client 1* |
   | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | GitHub → Settings → Developer settings → OAuth Apps → *LearnOpto* |
   | `RESEND_API_KEY` | optional; without it, login-alert emails are only logged |
   | `ADMIN_EMAILS` | comma-separated sign-in emails allowed into `/admin`; unset means no admins. Kept as a secret so the address isn't in the public repo |

   Non-secret settings (URLs, cookie options) are `vars` in `wrangler.jsonc`.

5. **OAuth redirect URIs.** The Google client and the GitHub OAuth app must both list
   `https://learnopto.site/api/auth/google/callback` / `https://learnopto.site/api/auth/github/callback`.

## Deploy

```bash
cd frontend && npm ci && npm run build
cd ../backend && npm ci && npx wrangler deploy
```

Secrets persist across deploys; only re-run the secrets script to change one.

## Rate limits

Limits use Cloudflare's Rate Limiting binding (shared across Worker isolates), declared under
`ratelimits` in `wrangler.jsonc`. Periods must be 10 or 60 seconds. Gemini cost is additionally
capped per user per day in the database (`GEMINI_DAILY_SEARCH_QUOTA`, default 25).

## Plan limits to know about

The free Workers plan allows **10 ms of CPU per request**. Sign-in is Google and GitHub OAuth
only (no passwords or passkeys), so nothing CPU-heavy like password hashing runs in the Worker
and the free plan is enough. Workers Paid ($5/month) raises the limit if that changes.

## Local development

```bash
cd backend
cp .dev.vars.example .dev.vars    # fill in DATABASE_URL (a Neon dev branch works well)
npm install && npm run dev        # wrangler dev → http://localhost:8787 (API + last frontend build)

cd ../frontend && npm install && npm run dev   # http://localhost:8080, calls the API on :8787
```

Tests: `cd backend && npm test`.

## Admin panel

`/admin` is for the emails in the `ADMIN_EMAILS` secret. Signing in with one of them (Google or
GitHub, verified email only) lands on the admin panel; everyone else lands on the dashboard and gets
a 404 at `/admin` and at every `/api/admin/*` route. The server decides on every request, from the
session's current database row and the allow-list, so nothing in the browser can grant access.
Admin actions (suspend, sign out everywhere, reset quota, delete) are written to `AdminAuditLog`.
To add or remove an admin: `npx wrangler secret put ADMIN_EMAILS` (takes effect immediately).
