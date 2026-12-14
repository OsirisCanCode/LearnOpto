# LearnOpto bug report #3

Tested on 15 December 2026 against https://learnopto.site, running `main` at `17531c9` (all of bug report #2 deployed).

## How it was tested

- **Public pages:** every sitemap URL (18) plus edge paths (unknown pages, trailing slashes, upper case, `www`, `http://`, static files). Checked status, title, description, canonical and Open Graph tags, robots.txt and security headers.
- **API:** every route signed out, cross-site writes, CORS, forged and `alg=none` tokens, bad OAuth state, and repeated requests.
- **Signed in, in Chrome as the admin account:**
  - a real search ("SQL joins", 13 results);
  - format filters;
  - save and unsave;
  - the Saved tab and recommendations;
  - delete with Undo, then a real delete;
  - Settings and the data download;
  - all four admin tabs;
  - API response times.
- **Phone width (375px):** 9 public pages, checked for sideways scrolling, tap-target sizes, missing alt text, unlabeled buttons and heading structure.
- **Code review** of the parts the live tests pointed at: auth middleware, search quota, delete-undo, recommendations panel and static-file serving.

**What works:**
- Every sitemap page returns 200 with its own title, description and Open Graph tags. Unknown pages return 404 with `noindex`.
- `http://` and `www` redirect correctly.
- Every private API route refuses signed-out requests (401). Cross-site writes get 403, and forged tokens are rejected.
- Search, filters, the counts hidden during a search, save/unsave, Undo, Settings, the data download and the admin panel all work, with no console errors.
- No public page scrolls sideways on a phone.

**Used for testing:** 1 of today's 25 searches. I deleted that search afterwards and un-saved the one resource I saved, so your history and library are as they were.

## Summary

| # | Bug | Severity |
|---|---|---|
| 1 | Signed-in pages are slow: every signed-in request takes 1.2–2.8 s | High |
| 2 | "Meet the creator" link goes to a site that doesn't exist | Medium |
| 3 | After each deploy, open tabs break when changing page | Medium |
| 4 | Deleting a search is lost if the page is reloaded or closed within 5 s | Medium |
| 5 | Save button and Saved count lag 3–5 s behind the "saved" message | Low |
| 6 | Home page has no canonical link | Low |
| 7 | No PNG app icons; missing icon files return the HTML page | Low |
| 8 | Recommendations panel vanishes on any refresh error | Low |
| 9 | Breadcrumb "Home" link is too small to tap on phones | Low |
| 10 | `/dashboard/` doesn't redirect to `/dashboard` like other pages do | Low |

---

## 1. Signed-in pages are slow — High

**What happens:** every request that touches the database takes 1.2–2.8 seconds. The dashboard makes several of these when it opens, and the admin overview waits about 3 seconds before showing anything.

| Request (signed in, measured in the browser) | Time |
|---|---|
| `/api/admin/overview` | 2.8 s |
| `/api/admin/users`, `/api/admin/audit-log` | 2.0 s |
| `/api/search/history`, `/api/user/analytics` | 2.0 s |
| `/api/resources/saved`, `/api/admin/system` | 1.2 s |
| Signed-out requests and `/health` (no database) | 0.22–0.40 s |

**Why:**
- The Worker runs at Cloudflare's location nearest the visitor (Singapore, `cf-ray …-SIN`), but the database is in Neon's US East (Ohio) region.
- Each request opens a new database connection over that distance, then runs its queries one after another: first the session check, then the page's own queries. Each step is a round trip of about 250 ms.

**Fix (any one):**
- Turn on **Smart Placement** (`"placement": { "mode": "smart" }` in `wrangler.jsonc`), so Cloudflare runs the Worker near the database. Free, and one line.
- Or put **Cloudflare Hyperdrive** in front of Neon, which keeps connections open between requests.
- Or move the Neon database to a region near your users (Singapore, `aws-ap-southeast-1`).

## 2. "Meet the creator" link goes to a site that doesn't exist — Medium

**Where:**
- The home page's "Meet the creator" link (`frontend/src/pages/Index.tsx:458`).
- The About page (`AboutCreator.tsx:101`).
- The structured data that search engines read (`schemaHelpers.ts:36`, `:75`; `scripts/prerender-seo.mjs:53`).

**What happens:** `https://ronitmexson.netlify.app` returns 404, and Netlify's page says no site has that name. This isn't the `learnopto` Netlify project deleted earlier; that was a different name.

**Fix:** point these links at your real portfolio address, or remove them.

## 3. After each deploy, open tabs break when changing page — Medium

**What happens:**
- Each page's code is a separate file named after its contents (for example `/assets/Dashboard-abc123.js`), and a deploy replaces those files.
- Someone with the site already open who then moves to a page they hadn't visited yet asks for an old file. The Worker answers with the HTML page instead of a 404.
- The browser can't run HTML as code, so they get "Something went wrong on this page" and have to reload.

**Evidence:** `GET /assets/Dashboard-OLD123.js` returns `200`, `content-type: text/html`, `cache-control: public, max-age=31536000, immutable`. The wrong content is also marked cacheable for a year.

**Fix:**
- Return a real 404 for missing files under `/assets/`.
- In the app, listen for Vite's `vite:preloadError` event and reload the page once, so the visitor quietly gets the new version.

## 4. Deleting a search is lost if the page is reloaded or closed within 5 s — Medium

**What happens:**
- Since the Undo fix, a deleted search is hidden at once and only actually deleted after 5 seconds.
- The pending delete is sent early only when the dashboard is left by moving to another page inside the app (`Dashboard.tsx:459-466`).
- Reloading, closing the tab or typing a new address within those 5 seconds doesn't trigger that, so the search is never deleted. It's back on the next visit, though the person saw it disappear.

**How found:** code review. I didn't reproduce it live, because testing the opposite outcome risked deleting one of your real searches.

**Fix:** also send pending deletes on the browser's `pagehide` event, using the same request with `keepalive`.

## 5. Save button and Saved count lag behind the "saved" message — Low

**Steps:** on the dashboard, click the bookmark on any result.

**What happens:** "Resource Saved" appears at once, but the bookmark stays unfilled and the tab still says "Saved (2)" for 3–5 seconds. Then both update to "Saved (3)". During that gap it looks as if the save didn't work, so people click again. That's harmless, because the server de-duplicates saves, but it's confusing.

**Why:** the page waits to re-download the saved list before updating (`Dashboard.tsx:266-275`), and that download is slow because of bug 1.

**Fix:** update the icon and count immediately (an optimistic update) and undo it if the request fails. The search-history delete already works this way.

## 6. Home page has no canonical link — Low

Every other page has `<link rel="canonical">`, but the pre-rendered home page has none. Search engines then have to guess between `/`, `/?ref=…` and other variants.

**Fix:** add `https://learnopto.site/` as the canonical URL for the root route in `scripts/prerender-seo.mjs`.

## 7. No PNG app icons; missing icon files return the HTML page — Low

**What happens:**
- The only icon is `/logo.svg`, in both the page and `site.webmanifest`.
- There's no `apple-touch-icon.png`, so an iPhone's "Add to Home Screen" uses a screenshot of the page as the icon.
- Chrome's install prompt expects 192px and 512px PNG icons.
- Browsers and crawlers also ask for `/favicon.ico` and `/apple-touch-icon.png` on their own. Both return the HTML page with status 200, not an image or a 404.

**Fix:** add `favicon.ico`, `apple-touch-icon.png` (180px) and 192/512px PNGs to the manifest. Fixing bug 3 to return 404 for missing files also covers other missing files.

## 8. Recommendations panel vanishes on any refresh error — Low

**What happens:**
- The "Recommended for you" panel reloads after every search, save, unsave and delete.
- That route allows 10 requests a minute per person.
- If any reload fails (rate limit, network blip or a slow AI response), the panel hides completely, even though it still has the previous suggestions (`RecommendationsPanel.tsx:102`, `if (isError || !data) return null`).

**How found:** code review. I didn't reproduce it live: 11 quick requests all succeeded, because Cloudflare's limit is approximate.

**Fix:** keep showing the previous suggestions when a reload fails, and hide the panel only when there's nothing to show.

## 9. Breadcrumb "Home" link is too small to tap on phones — Low

On the topic, roadmap and FAQ pages, the breadcrumb's "Home" link is 34×16px at phone width, under the 24×24px minimum. (Links inside sentences, like "Privacy Policy" on the sign-in page, are exempt and fine.)

**Fix:** give breadcrumb links a minimum height of 24–32px, as was done for the footer.

## 10. `/dashboard/` doesn't redirect to `/dashboard` — Low

`/faq/`, `/cookies/` and other public pages redirect to the version without the slash (307). `/dashboard/` and `/settings/` load directly instead (200), so the same page has two addresses. These pages are `noindex`, so this only matters for consistency and analytics.

**Fix:** in the Worker's page handler, redirect any path ending in `/` (except `/`) to the version without it.

---

## Fix status

Branch `fix-bug-report-3`, deployed to learnopto.site. Bug 2 is waiting for the real portfolio address.

Also confirmed while testing: a fresh Google sign-in sent the "New Sign-In" alert email, and Resend shows it **Delivered** (bug 2 of report #2).

| # | Fix | Checked |
|---|---|---|
| 1 | The Worker is pinned to the database's region (`"placement": { "mode": "targeted", "region": "aws:us-east-2" }`). Smart Placement was tried first, but never moved this low-traffic Worker (`cf-placement: local-SIN`) | Live (`cf-placement: remote-ORD`), signed in, from India: history 1.7 s → 0.6 s, analytics 2.0 s → 0.6 s, profile 1.9 s → 0.5 s, saved 1.3 s → 0.55 s, admin overview 2.8 s → 0.6 s. Trade-off: signed-out page HTML 0.25 s → 0.55 s; static files are unchanged (0.3 s) |
| 2 | Waiting for the portfolio address | — |
| 3 | Missing files now get a real 404 (`not_found_handling: none`; the Worker serves the app for signed-in pages). The app reloads once when a page's code is gone after a deploy (`vite:preloadError`, at most once a minute) | Local: `/assets/Dashboard-OLD.js`, `/llms.txt` → 404; real pages 200; hiding a page file triggered one reload, then the error page, with no loop |
| 4 | Pending deletes are also sent on `pagehide` | Local: delete, then reload after 0.5 s → row gone from the database |
| 5 | Save and unsave update the bookmark and count at once and roll back on failure; clicking again while a save is in flight shows "Still saving" | Local, with the request delayed 2.5 s: updated within 150 ms; a forced 500 rolled back with an error message |
| 6 | Home page gets `<link rel="canonical" href="https://learnopto.site/">` | Build output |
| 7 | Added `favicon.ico`, `apple-touch-icon.png`, 192/512 and maskable 512 PNG icons to the page and manifest | Local: served as images |
| 8 | The recommendations panel keeps its last suggestions when a refresh fails | Local: with every recommendations request forced to 429, the panel stayed through save and unsave |
| 9 | Breadcrumb "Home" links are 32px tall | Local: 42×32 |
| 10 | Any page path ending in `/` (or with `//`) redirects (301) to the clean address, keeping the query string | Local: `/dashboard/`, `/faq/`, `//faq`, `/settings/?x=1` |

## Not bugs, but worth knowing

- **Signed-out `/api/auth/me` returns 200 with `{"user":null}`.** That's intended, so the site can check whether you're signed in without an error.
- **Writes with no `Origin` header are allowed.** Browsers always send `Origin` on cross-site writes, and the login cookie is `SameSite=Lax`, so this isn't exploitable from a web page.
- **Search quota resets at midnight UTC**, which is 5:30 AM in India. The admin panel says "UTC"; the dashboard just says "today".
- **Admin numbers:**
  - "Searches today 3", "3 in 7 days" and "4 in the last 30 days" are consistent: the 30-day figure includes another account's older search.
  - Your quota shows 5 used today because two of today's searches were deleted, and the admin figures don't count deleted searches (as the label says).

## Not tested

- Whether sign-in alert emails arrive now that Resend shows the domain as Verified. That needs a fresh sign-in.
- Account deletion and "Clear all history" on a real account (destructive).
- Admin actions (suspend, sign out, reset quota, delete).
- GitHub sign-in this round.
- Signed-in pages at phone width (Chrome's window couldn't be resized from here).
