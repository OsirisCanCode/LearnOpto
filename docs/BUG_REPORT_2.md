# LearnOpto bug report #2

Tested 14 December 2026 against the live site, https://learnopto.site, at `main` 5905845.

## How it was tested

| Area | How |
|---|---|
| Public pages | All 18 sitemap URLs and edge routes (unknown pages, trailing slashes, `http://`, `www`) fetched with curl; status, title and canonical checked |
| Security headers and SEO | Response headers, CSP, robots.txt, sitemap, pre-rendered titles and descriptions |
| API | Every route signed out (expects 401), cross-site requests (expects 403), forged session cookie, malformed JSON, OAuth callbacks with missing or wrong state, and with `error=access_denied` |
| Signed-in journey (Chrome, admin account) | Home page topic box → live search (1 search used, then deleted) → results, filters, save and unsave, Saved tab, recommendations, deleting a history entry, Settings, admin panel (all 4 tabs and their API routes) |
| Signed-out journey (built-in browser) | Home page topic chip → sign-in page with the topic kept for after sign-in |
| Phones (375 px) | 10 public pages: horizontal overflow, one `h1` per page, tap-target sizes |
| Accessibility | Dashboard: unlabelled buttons, images and inputs; console errors |
| Code review | Return-after-sign-in, saving, account deletion, email sending, admin statistics |

**What passed:** every page loads (HTTP 200) and fits a phone screen, with no console errors. Signed-out requests to every private API route get 401, and cross-site writes get 403. A forged session is treated as signed out. OAuth rejects missing or wrong state. Search, save, unsave, recommendations, history delete, Settings and all admin tabs work. The topic typed on the home page survives sign-in. Every dashboard control has an accessible name. The `www` redirect works.

## Summary

| # | Severity | Bug |
|---|---|---|
| 1 | High | `http://learnopto.site` is served unencrypted instead of redirecting to HTTPS |
| 2 | High (likely) | Sign-in alert emails can't be sent: learnopto.site isn't set up for Resend |
| 3 | Medium | robots.txt rules don't apply to Googlebot, Bingbot or the other named crawlers |
| 4 | Medium | `/cookies` isn't pre-rendered, so crawlers and link previews get the home page's title |
| 5 | Medium | Unknown pages answer HTTP 200 instead of 404 |
| 6 | Medium | Admin "Searches today" can be higher than "Searches in 7 days" |
| 7 | Medium | Deleting a search from history takes one click, with no confirmation or undo |
| 8 | Low | For the admin, the home page search button says "Open Admin Panel" |
| 9 | Low | While a search runs, the filter chips show the previous search's counts |
| 10 | Low | Footer links are too small to tap reliably on phones |
| 11 | Low | The sign-in page doesn't say the chosen topic will be searched afterwards |
| 12 | Low | The home page title changes after the page loads |

---

## 1. Plain HTTP isn't redirected to HTTPS — High

**Steps:** `curl -sI http://learnopto.site/`

**Expected:** `301` to `https://learnopto.site/`.
**Actual:** `HTTP/1.1 200 OK`. The whole site is served unencrypted.

**Impact:**
- **First visits by `http://` link** (typed or old links) aren't encrypted. The HSTS header only protects people who already visited over HTTPS.
- **Sign-in breaks.** The session cookie is `Secure`, so the browser won't send it over HTTP. Someone on `http://` who signs in comes back looking signed out.

**Fix:** in Cloudflare → learnopto.site → SSL/TLS → Edge Certificates, turn on **Always Use HTTPS**. Optionally, once that's confirmed working, add the domain to the HSTS preload list.

## 2. Sign-in alert emails can't be sent — High (likely)

**Evidence:**
- The Worker has a `RESEND_API_KEY` and sends alerts from `no-reply@learnopto.site` (`backend/src/services/emailService.ts:27`).
- learnopto.site has none of the DNS records Resend needs before it will send from a domain: `resend._domainkey` returns nothing, and neither does `send.learnopto.site` (MX or TXT).
- Resend rejects mail from domains that aren't verified. The code catches the error, so no one notices.

**Impact:** the "new sign-in to your account" security email never arrives.

**Not confirmed:** I didn't trigger a fresh sign-in while watching the Worker logs.

**Fix:**
1. In Resend → Domains, add `learnopto.site`.
2. Add the DKIM, SPF and MX records it lists in Cloudflare DNS. Resend's SPF goes on the `send` subdomain, so it doesn't clash with the Email Routing SPF record on the main domain.
3. Wait for Resend to show "Verified".

## 3. robots.txt rules don't reach the named crawlers — Medium

**Evidence:** robots.txt has separate groups for Googlebot, Bingbot, GPTBot, ClaudeBot and others, each with only `Allow: /`. The `Disallow: /api/auth/` and `Disallow: /dashboard` lines are in the `User-agent: *` group. A crawler follows only the most specific group that matches it, so Googlebot never sees those `Disallow` lines.

**Impact:** search engines may crawl `/dashboard` and the `/api/auth/*` sign-in redirects. `/settings` and `/admin` are safe, because they send `X-Robots-Tag: noindex`. `/dashboard` doesn't send that header.

**Fix:** replace the named groups with a single `User-agent: *` group: `Allow: /`, then `Disallow` for `/api/`, `/dashboard`, `/settings` and `/admin`. Also send `X-Robots-Tag: noindex` on `/dashboard` in `_headers`.

## 4. `/cookies` isn't pre-rendered — Medium

**Steps:** `curl -s https://learnopto.site/cookies | grep '<title>'`

**Actual:** `LearnOpto — AI-Powered Learning Resource Engine`, the home page's title and description. All the other sitemap pages return their own. `/cookies/` (with a trailing slash) also returns 200 as a duplicate, where the other pages redirect it.

**Cause:** `frontend/scripts/prerender-seo.mjs` has entries for `/privacy` and `/terms` but not `/cookies`.

**Fix:** add a `/cookies` entry with its own title, description and canonical URL.

## 5. Unknown pages return HTTP 200 — Medium

**Steps:** `curl -s -o /dev/null -w '%{http_code}' https://learnopto.site/nope`, and the same for `/topics/nope`, `/roadmaps/nope` and `/features/nope`.

**Actual:** `200` for all four. The page shows "Page Not Found", but search engines see a real page (a "soft 404").

**Fix:** have the Worker return status 404 for paths that aren't real routes. It can check against the route list, or the list of pre-rendered pages plus the app's own routes, while still serving the app's 404 page.

## 6. Admin "Searches today" can exceed "in 7 days" — Medium

**Seen live:** the Overview tab showed **4** searches today and "**3** in 7 days".

**Cause:** `backend/src/controllers/adminController.ts` counts the two differently.
- **Today** (line 111) adds up each user's daily quota counter. That counter still includes searches people later deleted.
- **7 days** counts search-history rows, which disappear when deleted.
- "Today" also starts at midnight UTC, which is 5:30 AM in India.

**Fix:** count both from the same source. The quota counter is the honest "searches made" figure; for the 7-day and 30-day figures, keep a small per-day counter or an append-only log. Label the window as UTC, or use India time.

## 7. History delete has no confirmation or undo — Medium

**Steps:** dashboard → Search history → the trash icon on any entry.

**Actual:** the search and all its results are deleted at once and permanently. The icon sits right next to the entry you click to reopen it, so a slip loses data.

**Fix:** show an "Undo" toast for about 5 seconds and delete only after it closes, or confirm in place, as the Settings page does.

## 8. Admin sees "Open Admin Panel" on the home page search button — Low

**Steps:** sign in as the admin and open `/`.

**Actual:** the topic box's submit button reads "Open Admin Panel" until you type something. Pressing Enter on an empty box opens `/admin`.

**Fix:** label the button "Search" (or "Go to my dashboard") for everyone, and give the admin link its own place in the header.

## 9. Stale filter counts while searching — Low

**Steps:** with a previous search showing, run a new one.

**Actual:** while the placeholder cards show, the chips still say "All 11 · Video 3 · …" from the previous results, and the previous search stays highlighted in history.

**Fix:** hide the counts, or show them as "–", while `searchMutation.isPending`.

## 10. Footer links are too small to tap on phones — Low

**Measured at 375 px:** 7–17 links per page are under 24 px tall. That covers the shared footer (FAQ, About, Privacy, Terms, Cookies, Your data, Contact) and the home page's footer columns. 24 × 24 px is the WCAG 2.2 AA minimum.

**Fix:** give footer links `py-1.5` or more, or `min-h-6` (24 px), with `inline-flex items-center`.

## 11. Sign-in page doesn't mention the pending topic — Low

**Steps:** signed out, click "React hooks" on the home page.

**Actual:** the sign-in page looks the same as always. The search does run after sign-in, but nothing tells the visitor that.

**Fix:** when `learnopto:pendingSearch` is set, show a line such as "Sign in to see resources for *React hooks*."

## 12. Home page title changes after load — Low

**Actual:** the server sends "LearnOpto — AI-Powered Learning Resource Engine"; once the app loads, the tab reads "LearnOpto — Fast, Smart & Focused Learning Engine". Link previews and search results show one, the browser tab the other.

**Fix:** use one title in `index.html`, the pre-render script and the page's `SEOHead`.

---

## Fix status

All 12 are fixed on branch `fix-bug-report-2`.

| # | Fix | Checked |
|---|---|---|
| 1 | Cloudflare **Always Use HTTPS** turned on | Live: `http://learnopto.site/faq` → 301 to `https://` |
| 2 | learnopto.site added in Resend (us-east-1); DKIM TXT `resend._domainkey` and CNAMEs `send`/`rsend` (DNS only) added in Cloudflare. The "receiving" MX was skipped so it doesn't clash with Email Routing | Records resolve on Cloudflare's nameservers; Resend verification was pending at commit time |
| 3 | robots.txt is a single `User-agent: *` group; `/dashboard` also sends `X-Robots-Tag: noindex` | Local build |
| 4 | `/cookies` added to the pre-render list | Local build: correct title |
| 5 | Worker runs first for page requests and returns the app shell with **404**, `noindex` and `no-store` for paths not in `routes.json` (written at build) | Local: `/nope`, `/topics/nope`, `/features/nope` → 404; real pages → 200 with security headers |
| 6 | "Searches today" counts the same table as "in 7 days"; label says UTC and that deleted searches aren't counted | Local admin panel |
| 7 | Deleting a search hides it at once with an **Undo** toast; the delete is sent after 5 s (or on leaving the page) | Local: Undo restored the row; the other was deleted from the DB |
| 8 | Home search button always reads "Find resources" | Local |
| 9 | Filter counts hidden while a search runs | Code review |
| 10 | Footer links (and "Meet the creator") are 32px tall | Local at 375px: no links under 24px |
| 11 | Sign-in page says "Sign in to see resources for “topic”…" | Local |
| 12 | Pre-rendered and runtime home titles match | Local build |

## Not bugs, but worth knowing

- **Few videos in some searches.** "Git branching" returned 11 results with only 1 video, because the AI invents many YouTube links and the link checker removes them. As noted before, fetching videos from the YouTube Data API instead would fix this; it needs an API key you'd create.
- **Cancelling Google or GitHub sign-in** shows "Sign-in failed or was cancelled. Please try again." That's correct.
- **My test changes.** The test search and the test save were removed afterwards. The test did use 1 of today's 25 searches on your account, and it signed nothing out.
