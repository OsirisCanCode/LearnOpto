# LearnOpto — user-journey review, fixes and admin panel (2026-12-14)

Tested locally: `wrangler dev` (API + Worker runtime) on :8787, Vite on :8080, and a throwaway
local Postgres built from the migrations and filled with test users. I walked every page signed out,
as a new user, as a returning user, as a suspended user and as the admin, on desktop and at 375 px.

## What was wrong, and what changed

| # | Area | Problem found | Fix |
|---|---|---|---|
| 1 | Repo | PR #6 (the 18 fixes from the last bug report) was merged into its old base branch 13 s after #5 landed, so **`main` never got those fixes**. The live site has them because it was deployed from the branch. | This branch includes PR #6's merge commit, so merging it brings `main` in line. |
| 2 | Database | Migrations could not build a fresh database: the passkey-removal migration dropped a table no migration ever created. | Made it `IF EXISTS`. Migrations now rebuild the schema exactly (checked with `prisma migrate diff`). |
| 3 | Security | Sessions could not be revoked: a copied cookie stayed valid for 7 days after logout, and abusive accounts could not be stopped. Deleted users kept a valid token until the database lookup. | Sessions are now checked against the database on every request, with a `tokenVersion` (sign out everywhere) and `blockedAt` (suspension). Suspended users can't sign in. |
| 4 | Security | In production the API still trusted `localhost` origins for CORS and as the OAuth return URL. | Local origins are only trusted outside production. |
| 5 | Security | There was no Origin check on requests that change data (only SameSite=Lax). | Added: a browser `POST`/`DELETE` from a foreign origin is refused with 403. |
| 6 | Dashboard | **"Create New Entry" did nothing** once you had history: the newest search's results came back immediately. | Renamed "New Search"; it now clears the results and focuses the search box. |
| 7 | Every page | Clicking the logo **reloaded the current page** instead of going home (11 pages). | The logo is now a real link to `/`. |
| 8 | Dashboard (phone) | At 375 px the header overflowed and the log-out button was cut off. | Compact header, with an account menu instead of a bare log-out button. |
| 9 | Dashboard | No sign of the 25-searches-a-day limit until you hit it. | Shows "N of 25 searches left today", and when it resets. |
| 10 | Dashboard | Results had no heading, so it was unclear which search you were looking at. | "Results for "…"", with the date for history entries. "1 items" is now "1 item". |
| 11 | Dashboard | A brand-new user saw an empty box. | Welcome message with five starter topics to try. |
| 12 | Session | When a session ended mid-use, the cached "signed in" state could bounce the user between `/login` and the dashboard for up to 30 s. After deleting an account, the home page still said "Open Dashboard". | One shared "clear session" path; guards no longer redirect from a page that is already leaving. |
| 13 | Sign-in | Every failure showed the same "failed or cancelled" toast after a 2 s delay; the real reason (unverified email, expired link, suspended) was discarded. Pressing Back from Google/GitHub left a spinner stuck. | Specific inline messages for each error code; the spinner resets on Back. Terms and Privacy are now links. |
| 14 | Home page | Signed-in visitors were still offered "Sign In". | Buttons say "Open Dashboard" (or "Admin Panel" for the admin). |
| 15 | Privacy | No way to delete your account. | "Delete my account" in the account menu (type DELETE to confirm) and `DELETE /api/user/account`. Also "Sign out of all devices". |
| 16 | Privacy policy | Called interaction logs "anonymized" (they are linked to your account), called the JWT "encrypted" (it is signed), and didn't mention Gemini, Cloudflare or Neon, deletion, or admin access. | Corrected and extended. |
| 17 | Copy | The sign-in page promised features that don't exist ("highlight key insights", "adaptive milestones"); the home page claimed "thousands of learners". | Rewritten to describe what the app actually does. |
| 18 | Reliability | No error boundary: any crash while rendering, including a page file missing after a new deploy, left a blank white screen. | A friendly "Something went wrong — Reload" fallback that clears when you navigate. |

**Not changed, needs your decision:** the privacy policy's contact address is
`privacy@learnopto.dev`, a domain this project doesn't use. Replace it with an inbox you read.

## Admin panel (`/admin`)

**Who gets in.** Only accounts whose *verified* sign-in email is in the `ADMIN_EMAILS` secret
(set to your address; never committed, because the repo is public). Signing in with that account
lands on `/admin`. Everyone else lands on `/dashboard`.

**What it contains**
- **Overview:** total, new and recently signed-in users; searches today, this week and all time;
  Gemini requests; saves and link opens; suspended accounts; 30-day charts of searches and sign-ups
  (each with a table view); top topics with how many different people searched each; newest users;
  most-saved resources.
- **Users:** search by name or email, filter to suspended, sort by newest, last sign-in or most
  searches. Each user opens a panel with their activity, today's quota, recent searches and saved
  items. The actions are: reset today's quota, sign out everywhere, suspend (with a reason) or
  reactivate, and delete (you type their email to confirm).
- **Activity log:** every admin action, with who made it, when, and the IP address.
- **System:** database reachability and latency, number of Gemini keys, whether Google and GitHub
  sign-in and alert emails are configured, daily quota, and cache TTL. It reports whether each is
  configured, never the secret values.

**Why this can't be bypassed**
- The browser never decides. Every `/api/admin/*` call re-checks the session against the database
  and the server-side allow-list; the `/admin` page only chooses what to render.
- Non-admins get `404 Not found` from every admin route (the same as an unknown route). The
  `/admin` page shows the normal 404. It isn't in the sitemap or robots.txt, has `noindex`, and the
  admin email appears nowhere in the website's code.
- Tokens are HS256-only (forged `alg=none` and wrong-secret tokens: 401). Admin rights come from
  the account's current email, not from anything in the token, so removing an email from
  `ADMIN_EMAILS` revokes access on the next request.
- Email-based account linking only uses verified Google/GitHub addresses, so nobody can become
  admin without controlling the admin mailbox. Look-alikes (`+tag`, dots, other domains) don't match.
- Admin accounts can't be suspended, signed out or deleted from the panel, so one stolen admin
  session can't lock out the others. Cross-site writes get 403; responses are `no-store`.

## How it was verified (locally)

- **Access control (curl):**
  - Signed out: 401.
  - Normal user on every admin route, including writes: 404.
  - Admin: 200.
  - Forged `alg=none` token and wrong-secret token: 401.
  - Cross-site POST: 403.
  - Admin acting on an admin account: 400.
  - Bad user id: 400.
- **Suspension:** the user's old session is rejected at once and a fresh session gets 403
  `ACCOUNT_SUSPENDED`. The dashboard sends them to sign-in with the suspension message.
  Reactivating works; old tokens stay revoked.
- **Revocation:** after "Sign out everywhere" (admin action and self-service), the old cookie gets 401.
- **Browser:**
  - The admin landed on `/admin` after sign-in; a normal user landed on `/dashboard`.
  - A normal user at `/admin` saw the 404 page, and no admin API call was made.
  - Every tab, the user panel, suspension, "New Search", the quota line, starter topics, account
    deletion and the account menu were all checked, including at 375 px.
- **Builds and tests:** backend typecheck, 13/13 tests (3 new: admin allow-list and quota);
  frontend typecheck, production build and lint (0 errors). The Worker bundle is 1.82 MB gzipped,
  up 47 KB.
- **Not tested here:** real Google/GitHub sign-in (needs the production OAuth secrets; locally I
  used test sessions signed with a local key) and a real Gemini search.

## Shipped (2026-12-14)

1. Applied `20261214000000_admin_panel` in Neon's SQL editor, as one transaction. Afterwards all 4
   existing accounts were active with session version 0, so nobody was signed out.
2. Set the `ADMIN_EMAILS` Cloudflare secret.
3. Deployed and checked on learnopto.site:
   - Google sign-in with the admin account landed on `/admin`, which showed live data.
   - GitHub sign-in with a different account landed on `/dashboard`. That account saw the 404
     page at `/admin` and got `404` from all 8 admin API routes, including the write actions.
   - Signed-out requests to admin routes got `401`; cross-site writes got `403`.
4. Fixed two things found while checking the live site:
   - Pre-rendered pages (`/faq`, `/login`, topic pages…) answered with a 307 to a trailing-slash
     URL, while their canonical and sitemap URLs have none. They are now served directly; every
     sitemap URL returns 200.
   - Chart captions said "1 searches".
