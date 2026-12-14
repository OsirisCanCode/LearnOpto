# LearnOpto — Full-App Test & Bug Report

**Date:** 2026-12-05 · **Tested:** https://learnopto.site (Cloudflare Worker version `9bca5cd5`, i.e. `main` + PR #5)
**Status:** all 18 bugs fixed and deployed (Worker version `966a1756`), each re-verified as noted below.
**Method:** live testing in Chrome (signed in with Google and GitHub), a phone-size viewport (375×812),
direct API calls, header inspection, and a code review of the frontend and backend.

## What was tested

| Area | Checks | Result |
|---|---|---|
| Public pages | All 17 sitemap URLs, `/about`, `/faq`, `/privacy`, `/terms`, internal links on every page | Load OK; dead/misleading links found (BUG-08, BUG-09) |
| Routing | Unknown paths and unknown topic/roadmap/feature slugs | Wrong content / indexable filler (BUG-09, BUG-16) |
| Sign-in | Google, GitHub, `/login` + `/signup` guard, logout, signed-out 401s, forged/`alg=none` JWTs, bad OAuth state | Works; account-linking flaws in code (BUG-01, BUG-02) |
| Dashboard | Search, type filters, save/unsave, Saved tab, history select/delete, preferences, analytics, recommendations + refresh, "Learn next" chips | Works with defects (BUG-04, -05, -06, -07, -10, -12) |
| Entry points | Topic/roadmap CTAs → `/dashboard?q=…` | Broken (BUG-03) |
| API edge cases | Empty/blank/oversized topic, unknown props, malformed JSON, 40 KB body, `javascript:` URLs, other users' IDs, bad preferences, rate limits | Validation solid; non-JSON errors (BUG-13) |
| Security headers & caching | Headers on HTML, assets, API | Missing on HTML; no asset caching (BUG-11, BUG-14) |
| Mobile (375 px) | Overflow scan on 9 page types | One clipped CTA (BUG-15) |

## Summary

| ID | Severity | Area | Title | Status |
|---|---|---|---|---|
| BUG-01 | 🔴 High (security) | Auth | GitHub sign-in can link an **unverified** email → account takeover | ✅ Fixed — verified emails only; GitHub sign-in re-tested live |
| BUG-02 | 🔴 High (security) | Auth | Google sign-in doesn't check `verified_email` | ✅ Fixed — `verified_email` required; Google sign-in re-tested live |
| BUG-03 | 🟠 Medium | Dashboard | Topic/roadmap "Search…" buttons do nothing (`?q=` ignored) | ✅ Fixed — topic CTA auto-runs the search (live) |
| BUG-04 | 🟠 Medium | Search | Podcasts can never be returned — Audio filter and Podcast preference are dead | ✅ Fixed — results now include `podcast` (live) |
| BUG-05 | 🟠 Medium | Analytics | "Saved" counter over-counts (re-saving a link increments it) | ✅ Fixed — re-save: analytics 2 = saved 2 (live) |
| BUG-06 | 🟠 Medium | Dashboard | Stats panel doesn't refresh after save/unsave/view | ✅ Fixed — Saved stat updates instantly (live) |
| BUG-07 | 🟠 Medium | Search | Failed AI searches still use up the daily quota | ✅ Fixed — refund on AI/parse/unexpected failure (code + types) |
| BUG-08 | 🟠 Medium | Privacy | "Trending" shows any single user's raw search text to everyone | ✅ Fixed — trending requires ≥2 users (live: empty) |
| BUG-09 | 🟠 Medium | Routing/SEO | Unknown roadmap/feature slugs show another page; unknown topics render indexable filler | ✅ Fixed — `/roadmaps/typo`, `/features/x`, unknown topics → 404 noindex (live) |
| BUG-10 | 🟡 Low | Search | AI response parsing is brittle; non-`http(s)` links can slip through the fallback | ✅ Fixed — robust parser + http(s)-only; 4 new unit tests |
| BUG-11 | 🟡 Low (security) | Hosting | HTML pages have no security headers (clickjacking, no HSTS/nosniff) | ✅ Fixed — HSTS, XFO DENY, CSP, nosniff on pages (live) |
| BUG-12 | 🟡 Low | Dashboard | Deleting the current search leaves its results on screen | ✅ Fixed — deleting current search clears it (live) |
| BUG-13 | 🟡 Low | API | Malformed / oversized JSON returns an HTML error page | ✅ Fixed — JSON 400/413 (live) |
| BUG-14 | 🟡 Low (perf) | Hosting | Hashed JS/CSS served with `max-age=0` | ✅ Fixed — assets `max-age=31536000, immutable` (live) |
| BUG-15 | 🟡 Low | Mobile | Topic page CTA is clipped on phones | ✅ Fixed — CTA fits at 375 px (live) |
| BUG-16 | 🟡 Low | Auth | GitHub user whose email changed can't sign in (unique-key error) | ✅ Fixed — lookup by provider id first; no duplicate users (DB checked) |
| BUG-17 | 🟡 Low (a11y) | Dashboard | Search-history items can't be opened with the keyboard | ✅ Fixed — focusable, Enter/Space, `aria-pressed` (live) |
| BUG-18 | ⚪ Cosmetic | Console | Every signed-out page logs a 401 error | ✅ Fixed — `/api/auth/me` → `200 {"user":null}` (live) |

---

## Details

### BUG-01 — GitHub sign-in links unverified emails (High, security)
- **Where:** `backend/src/controllers/authController.ts` (`githubCallback`)
- **Problem:** if the GitHub profile has no public email, the code takes the primary *verified* email **or falls back to `emailsData[0]`**, which may be unverified. Users are matched by email, so the session belongs to whoever owns that address in LearnOpto.
- **Repro (attacker):** add the victim's address to your GitHub account without verifying it, keep your profile email private, sign in with GitHub → signed in as the victim.
- **Expected:** only verified addresses are accepted.
- **Fix:** accept only `verified` emails from `/user/emails` (primary first); otherwise refuse with `GithubEmailNotVerified`.

### BUG-02 — Google sign-in doesn't require a verified email (High, security)
- **Where:** `googleCallback`
- **Problem:** `profileData.verified_email` is never checked. Google accounts created with a non-Gmail address can be unverified, and the same email-matching applies.
- **Fix:** refuse sign-in unless `verified_email === true`.

### BUG-03 — `/dashboard?q=…` is ignored (Medium)
- **Repro:** open `/topics/react` → "Search React & Modern Frontend Engineering Resources" (or any roadmap's "Curate My Learning Feed"). The dashboard opens with an empty search box; nothing is searched. Verified live with `/dashboard?q=Python`.
- **Also:** a signed-out visitor is redirected to `/login` and the topic is lost.
- **Fix:** the dashboard reads `q` once, runs the search, and removes it from the URL; the route guard keeps a pending search across sign-in.

### BUG-04 — Podcasts never appear (Medium)
- **Where:** search prompt + `normalizeGeneratedResource` in `searchController.ts`
- **Problem:** the prompt limits `type` to `video | course | article | documentation`, so podcasts are labelled as something else. The **Audio** filter is always empty (verified live) and the **Podcasts** preference has no effect.
- **Fix:** allow `podcast` in the prompt and normalise types to the set the UI understands.

### BUG-05 — "Saved" counter over-counts (Medium)
- **Repro (verified live):** save a link, then save the same link again (e.g. double-click, or from a recommendation) → saved list has **1** item, analytics says **2**. Un-saving decrements, so the number drifts permanently.
- **Fix:** report the saved count from the `SavedResource` table instead of a separately incremented counter.

### BUG-06 — Stats don't refresh (Medium)
- **Repro (verified live):** save a resource → "Saved (1)" tab updates but the **Saved** stat stays at 0 until reload. Same for **Viewed** after "Visit Resource".
- **Fix:** invalidate the analytics query after save/unsave/visit/delete.

### BUG-07 — Failed searches consume quota (Medium)
- **Where:** `searchResources` reserves one of the 25 daily searches *before* calling Gemini; if Gemini errors or returns unparseable output the user gets a 500 and the search is still counted.
- **Fix:** refund the reservation when the AI step fails.

### BUG-08 — Trending leaks individual searches (Medium, privacy)
- **Where:** `getTrendingTopics` (`recommendationController.ts`)
- **Problem:** any query searched by a single other user in the last 30 days can appear under "Trending on LearnOpto" for everyone — including personal searches.
- **Fix:** only show topics searched by **at least 2 different users**, and cap length.

### BUG-09 — Wrong content on unknown slugs (Medium, SEO/UX)
- **Repro:** `/roadmaps/typo` shows the *Frontend Development* roadmap; `/features/x` shows *AI Search*; `/topics/anything` renders "ANYTHING Learning Path" (indexable). Related-topic links on real topic pages point to undefined topics (`typescript`, `nextjs`, `data-science`, `docker`, …) or to roadmap slugs under `/topics/`.
- **Fix:** unknown slugs render the 404 page (noindex); related links only point to pages that exist (roadmaps link to `/roadmaps/…`).

### BUG-10 — Brittle AI parsing / unchecked link schemes (Low)
- Parsing only strips an exact leading "```json" and trailing "```"; any other wrapping (leading text, "```JSON", plain "```") fails the whole search.
- When every link fails the reachability check, the code falls back to the raw AI list without checking the scheme, so a `javascript:`/`data:` URL could be stored and rendered as a link (self-only, since it's the user's own search).
- **Fix:** extract the JSON array robustly; drop any non-`http(s)` URL before storing.

### BUG-11 — No security headers on pages (Low, security)
- `curl -I https://learnopto.site/` has no `Strict-Transport-Security`, `X-Frame-Options`/`frame-ancestors`, `X-Content-Type-Options`, or `Referrer-Policy` — HTML is served by Workers static assets, so Helmet (API only) never runs. The site can be framed (clickjacking).
- **Fix:** `frontend/public/_headers` with HSTS, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, nosniff, `Referrer-Policy`, `Permissions-Policy`.

### BUG-12 — Deleted search stays on screen (Low)
- **Repro (verified live):** run a search, delete it from history → results remain visible although the entry is gone.
- **Fix:** the search API returns the history id; the dashboard clears the feed when that id is deleted.

### BUG-13 — HTML errors from the JSON API (Low)
- Malformed JSON → `400 text/html`; a 40 KB body → `413 text/html` (verified). Clients expecting JSON break.
- **Fix:** an Express error handler that returns JSON for body-parser errors (and a generic JSON 500).

### BUG-14 — No caching for hashed assets (Low, performance)
- `/assets/index-*.js` is served with `cache-control: public, max-age=0, must-revalidate`, so every visit revalidates every asset.
- **Fix:** `Cache-Control: public, max-age=31536000, immutable` for `/assets/*` (filenames are content-hashed).

### BUG-15 — Clipped CTA on mobile (Low)
- At 375 px the `/topics/*` "Search … Resources" button extends to x≈416 px; text and right edge are cut off (screenshot verified).
- **Fix:** allow the label to wrap on small screens.

### BUG-16 — GitHub email change breaks sign-in (Low)
- Lookup is by email only; if a user's GitHub email changes, a new row is created with the same `(provider, providerId)` and the unique constraint throws → "InternalServerError".
- **Fix:** look up by `(provider, providerId)` first, then by email.

### BUG-17 — History items not keyboard-accessible (Low, a11y)
- Sidebar history entries are `div`s with `onClick`: not focusable, no Enter/Space handling, no role.
- **Fix:** `role="button"`, `tabIndex=0`, Enter/Space handlers, `aria-pressed` for the active entry, labelled delete buttons.

### BUG-18 — 401 in the console on every signed-out page (Cosmetic)
- The session check calls `/api/auth/me`, which answers 401 when signed out, so every public page logs a red error; `NotFound` also `console.error`s.
- **Fix:** `/api/auth/me` returns `200 { user: null }` when signed out; drop the 404 console error.

## Not bugs (checked and fine)
- Signed-out API access → 401 everywhere; forged and `alg=none` tokens → 401; OAuth state forgery → rejected.
- Request validation (empty/oversized topic, unknown properties, `javascript:` save URLs, bad preferences) → 400 JSON.
- Other users' history/saved IDs → 404 (ownership enforced). Rate limiting returns 429.
- No horizontal page scroll on any tested page at 375 px. `www` → apex 301 works.
- Housekeeping: the 2 pre-existing ESLint errors (`App.tsx` prefer-const, `AuthContext.tsx` no-explicit-any) are fixed; `eslint` now reports 0 errors.

## Verification after fixes
- Backend: `tsc --noEmit` ✅, `npm test` 10/10 ✅ (6 recommendation + 4 new AI-parsing tests).
- Frontend: `tsc` ✅, `vite build` ✅, `eslint` 0 errors.
- Live (learnopto.site): every ✅ row above marked "live" was re-tested in Chrome or with curl after deploying; no CSP violations in the console; fonts and Cloudflare analytics load.
- Not exercised live: BUG-07 (forcing an AI failure in production) — covered by code review and types.
