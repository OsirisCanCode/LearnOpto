// Serves page paths (everything except /api and /health) from the static assets.

export type AssetEnv = { ASSETS: { fetch: (request: Request) => Promise<Response> } };

// Real page paths, written by the frontend build (scripts/prerender-seo.mjs). Loaded once per isolate.
let knownPages: Set<string> | null = null;
const loadKnownPages = async (env: AssetEnv, origin: string): Promise<Set<string>> => {
  if (knownPages) return knownPages;
  const res = await env.ASSETS.fetch(new Request(`${origin}/routes.json`));
  knownPages = new Set(res.ok ? ((await res.json()) as string[]) : []);
  return knownPages;
};

/** Only for tests: forget the cached page list. */
export const resetKnownPages = (): void => {
  knownPages = null;
};

// Request headers that would let the asset server answer "304 Not Modified" with no body.
const CONDITIONAL_HEADERS = ["if-none-match", "if-modified-since", "if-match", "if-unmodified-since", "if-range"];

/**
 * The app shell (index.html) for a path that has no file of its own. Always the full page: a browser's
 * cached copy belongs to this path, not to "/", so a 304 for "/" must never be passed on (it would arrive
 * as an empty page). The shell's validators are dropped for the same reason.
 */
const appShell = async (url: URL, request: Request, env: AssetEnv, status: number, cacheControl: string, robots: string): Promise<Response> => {
  const headers = new Headers(request.headers);
  for (const name of CONDITIONAL_HEADERS) headers.delete(name);
  // app-shell.html is index.html without the home page's content, canonical or structured data
  // (frontend/scripts/snapshot-pages.mjs). Older builds have only index.html.
  let shell = await env.ASSETS.fetch(new Request(`${url.origin}/app-shell`, { headers }));
  if (shell.status === 404) shell = await env.ASSETS.fetch(new Request(`${url.origin}/`, { headers }));
  const out = new Headers(shell.headers);
  out.set("Content-Type", "text/html; charset=utf-8");
  out.delete("ETag");
  out.delete("Last-Modified");
  out.set("Cache-Control", cacheControl);
  out.set("X-Robots-Tag", robots);
  return new Response(request.method === "HEAD" ? null : shell.body, { status, headers: out });
};

/**
 * Pages are static assets; this only decides the status. A real page without its own pre-rendered file
 * (the signed-in pages) gets the app shell. A path that isn't a real page still gets the app (which shows
 * "Page not found") but with HTTP 404, so search engines don't index it as a page.
 */
export const servePage = async (request: Request, env: AssetEnv): Promise<Response> => {
  const url = new URL(request.url);
  // One address per page: /dashboard/ and //faq redirect to /dashboard and /faq.
  const path = url.pathname.replace(/\/+/g, "/").replace(/(.)\/$/, "$1");
  if (path !== url.pathname) {
    return Response.redirect(`${url.origin}${path}${url.search}`, 301);
  }

  const pages = await loadKnownPages(env, url.origin);
  if (pages.size === 0 || pages.has(path)) {
    // A pre-rendered page answers for itself, including a correct 304 for its own cached copy.
    const page = await env.ASSETS.fetch(request);
    if (page.status !== 404) return page;
    // Only the signed-in pages (/dashboard, /settings, /admin, /signup) have no pre-rendered file.
    return appShell(url, request, env, 200, "no-cache", "noindex, nofollow");
  }

  return appShell(url, request, env, 404, "no-store", "noindex");
};
