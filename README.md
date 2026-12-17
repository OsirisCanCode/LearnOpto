# LearnOpto: AI learning resource search

[![Live site](https://img.shields.io/badge/live-learnopto.site-21ca7d)](https://learnopto.site)
[![Try a sample search](https://img.shields.io/badge/no%20sign--in-sample%20search-21ca7d)](https://learnopto.site/sample)
[![CI](https://github.com/ronitmexson2924/LearnOpto/actions/workflows/ci.yml/badge.svg)](https://github.com/ronitmexson2924/LearnOpto/actions/workflows/ci.yml)

Type a topic, get up to 30 of the best free resources for it (YouTube videos, podcasts, documentation and courses) ranked by popularity. AI picks them, and LearnOpto checks every link before you see it.

**Live:** [learnopto.site](https://learnopto.site) · **No account?** See a [real sample search](https://learnopto.site/sample).

<p align="center">
  <img src="docs/images/results.png" alt="Results for “React hooks”: video, podcast, docs and course cards with format filters and search history" width="100%" />
</p>

## What it does

- **One search, four formats.** Up to 30 resources per topic, filterable by video, audio, docs and course. Videos play on the page.
- **No dead links.** Every AI-suggested link is verified before it's shown (see [how](#hard-problems-i-solved)).
- **Your study desk.** Save resources to a personal library, revisit past searches, and see your activity.
- **Learn next.** Topic suggestions based on what you've searched.
- **Your data, your call.** Download everything stored about you, clear your history, sign out of all devices, or delete your account.
- **Works on phones.** The whole app is responsive.

| Saved library and history | Learn next |
|---|---|
| <img src="docs/images/library.png" alt="Saved library with search history and activity" /> | <img src="docs/images/recommendations.png" alt="Learn-next topic suggestions" /> |

| Settings and your data | On a phone |
|---|---|
| <img src="docs/images/your-data.png" alt="Settings page with data download, clear history and delete account" /> | <img src="docs/images/mobile.png" alt="Search and results on a phone" /> |

## How it works

```mermaid
flowchart LR
  B[Browser] -->|learnopto.site| W[Cloudflare Worker]
  W -->|pages, JS, CSS| A[(Static assets<br/>React build)]
  W -->|/api| E[Express API]
  E -->|pick resources| G[Google Gemini 2.5 Flash]
  E -->|check every link| L[YouTube oEmbed<br/>and the pages themselves]
  E -->|Prisma| N[(Neon Postgres<br/>AWS us-east-2)]
  E -->|sign-in alerts| R[Resend email]
  B -->|OAuth| O[Google / GitHub]
```

One Worker serves both the site and the API from the same origin, so the session cookie is first-party and no CORS is needed in production. The Worker is pinned to the database's region.

## Hard problems I solved

**AI models invent links.** Gemini sometimes returns URLs that look right but don't exist. Every result is checked before it's shown:
- YouTube links go to YouTube's oEmbed endpoint, which (unlike the watch page) returns 404 for videos that don't exist, and gives the real title and channel.
- Every other link is fetched, following up to 3 redirects, reading only up to the page's `<title>`.
- A link can exist and still be wrong: some sites redirect an invented episode URL to a different episode. So the real title must match the topic, or the link is dropped.

**Workers allow 50 outgoing requests per incoming request.** One search can return 30 links, and each Gemini call costs requests too. The link checker shares a fixed request budget, runs 6 checks at a time (the Workers connection limit), and costs one request per link in the common case.

**Signed-in pages were slow from India.** The Worker ran near the visitor (Singapore) while the database was in Ohio, so each request crossed the world several times. Smart Placement never moved this low-traffic Worker, so it is pinned next to the database: signed-in requests went from up to 2.8 s to about 0.6 s.

**Gemini quotas.** Up to 10 API keys rotate with automatic failover, and each user has a daily search limit (25) with a refund when the AI step fails.

## Security

- Sign-in only through Google or GitHub OAuth; no passwords are stored.
- Sessions are signed JWTs in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie, checked against a per-user token version so they can be revoked ("sign out of all devices", suspension).
- State-changing requests are only accepted from the site's own origin.
- Rate limits per user and per IP (Cloudflare rate-limit bindings), Helmet security headers and a Content Security Policy.
- Admin routes need a verified email on a server-side allow-list, and answer 404 to everyone else.
- An email alert on every new sign-in.

## Tech stack

| Area | Tools |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui, Radix UI, TanStack React Query, Framer Motion |
| Backend | Node.js, Express, TypeScript, on Cloudflare Workers (`nodejs_compat`) |
| Database | Neon Postgres, Prisma 7 |
| AI | Google GenAI SDK, `gemini-2.5-flash` |
| Email | Resend |
| Quality | Node test runner, ESLint, GitHub Actions |

## Run it locally

You need Node.js 24, a Postgres database (local, or a Neon branch) and a Gemini API key from [Google AI Studio](https://aistudio.google.com/).

```bash
git clone https://github.com/ronitmexson2924/LearnOpto.git
cd LearnOpto
npm --prefix backend install
npm --prefix frontend install
```

Copy `backend/.dev.vars.example` to `backend/.dev.vars` and fill it in. Each variable is explained in the file. Then create the schema and start both servers:

```bash
cd backend && npx prisma migrate deploy && npm run dev     # API on http://localhost:8787
```

```bash
cd frontend && npm run dev                                 # app on http://localhost:8080
```

Run the checks the same way CI does:

```bash
npm --prefix backend run build && npm --prefix backend test
```

```bash
npm --prefix frontend run lint && npm --prefix frontend run build
```

Deploying to Cloudflare is described in [docs/DEPLOY_CLOUDFLARE.md](docs/DEPLOY_CLOUDFLARE.md).

## API

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/auth/google/login`, `/api/auth/github/login` | Start sign-in |
| `GET` | `/api/auth/me` | The signed-in user, or `null` |
| `POST` | `/api/auth/logout`, `/api/auth/logout-all` | Sign out here, or on every device |
| `POST` | `/api/search` | Find and check resources for a topic |
| `GET` / `DELETE` | `/api/search/history`, `/api/search/history/:id` | Search history |
| `GET` / `POST` / `DELETE` | `/api/resources/saved`, `/api/resources/save`, `/api/resources/save/:id` | Saved library |
| `GET` | `/api/user/analytics` | Activity stats and today's search quota |
| `POST` | `/api/user/preferences` | Preferred formats |
| `GET` | `/api/recommendations` | Learn-next topics and related resources |
| `DELETE` | `/api/user/account` | Delete the account (`{"confirm":"DELETE"}`) |
| | `/api/admin/*` | Admin panel (overview, users, audit log, system health) |

## Author

Built by **Ronit Mexson**: [GitHub](https://github.com/ronitmexson2924) · [About the creator](https://learnopto.site/about) · feedback to [support@learnopto.site](mailto:support@learnopto.site?subject=LearnOpto%20feedback)
