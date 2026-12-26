/**
 * Pre-renders the public pages with real content, after `prerender-seo.mjs`.
 *
 * Search engines run JavaScript late or not at all, and AI crawlers (ChatGPT, Perplexity, Claude…)
 * not at all, so a React page's HTML is an empty <div id="root">. This script serves the build,
 * opens every public page in headless Chrome, and writes what it renders back into the page's
 * index.html: the content, the title and meta tags, and the JSON-LD. main.tsx then swaps the live
 * app in without a flash.
 *
 * It also writes:
 *   app-shell.html  the empty shell the Worker serves for signed-in pages (/dashboard…), so they
 *                   never carry the home page's content, canonical or structured data
 *   llms-full.txt   every public page as plain text, for AI tools (see llms.txt)
 *
 * Needs Google Chrome (or CHROME_PATH). Without it the build still succeeds, with a warning, and
 * pages keep the meta-only HTML from prerender-seo.mjs.
 */
import { createServer } from "node:http";
import { existsSync, readFileSync, writeFileSync, rmSync, mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, extname } from "node:path";
import { spawn } from "node:child_process";

const DIST = resolve(import.meta.dirname, "../dist");
const SITE_URL = "https://learnopto.site";
// Pages that only make sense signed in, or only redirect.
const APP_ONLY = new Set(["/dashboard", "/settings", "/admin", "/signup", "/unsubscribe"]);

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".json": "application/json", ".woff2": "font/woff2",
  ".woff": "font/woff", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml", ".webmanifest": "application/manifest+json" };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const escapeAttr = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const escapeText = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

// ── 1. The shell for signed-in pages: the template without the home page's canonical or schema ──
const indexHtml = readFileSync(join(DIST, "index.html"), "utf-8");
const shell = indexHtml
  .replace(/\s*<link rel="canonical"[^>]*>/g, "")
  .replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "")
  .replace("</head>", '    <meta name="robots" content="noindex, nofollow">\n  </head>');
writeFileSync(join(DIST, "app-shell.html"), shell, "utf-8");

const chrome = CHROME_CANDIDATES.find((p) => existsSync(p));
if (!chrome) {
  console.warn("⚠️  Chrome not found (set CHROME_PATH): pages keep their meta-only HTML, no content snapshot.");
  process.exit(0);
}

const routes = JSON.parse(readFileSync(join(DIST, "routes.json"), "utf-8")).filter((p) => !APP_ONLY.has(p));
const fileFor = (path) => (path === "/" ? join(DIST, "index.html") : join(DIST, path.slice(1), "index.html"));

// ── 2. Serve the build the way the Worker does (enough for rendering) ──
const server = createServer((req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  if (pathname === "/api/auth/me") {
    res.writeHead(200, { "Content-Type": "application/json" }).end('{"user":null}');
    return;
  }
  if (pathname.startsWith("/api/")) {
    res.writeHead(401, { "Content-Type": "application/json" }).end('{"error":"Unauthorized"}');
    return;
  }
  let file = join(DIST, pathname);
  if (!file.startsWith(DIST)) file = join(DIST, "app-shell.html");
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  if (!existsSync(file)) file = existsSync(join(DIST, pathname.slice(1), "index.html")) ? join(DIST, pathname.slice(1), "index.html") : join(DIST, "app-shell.html");
  res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream" }).end(readFileSync(file));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const origin = `http://127.0.0.1:${server.address().port}`;

// ── 3. Headless Chrome over the DevTools protocol ──
const profile = mkdtempSync(join(tmpdir(), "learnopto-snapshot-"));
const browser = spawn(chrome, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run",
  "--no-default-browser-check", "--hide-scrollbars", "--disable-gpu", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const wsUrl = await new Promise((resolveUrl, reject) => {
  let buf = "";
  const timer = setTimeout(() => reject(new Error("Chrome did not start")), 20000);
  browser.stderr.on("data", (d) => {
    buf += d;
    const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
    if (m) { clearTimeout(timer); resolveUrl(m[1]); }
  });
});
const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let msgId = 0;
const pending = new Map();
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) {
    const p = pending.get(m.id);
    pending.delete(m.id);
    m.error ? p.reject(new Error(m.error.message)) : p.resolve(m.result);
  }
});
const send = (method, params = {}, sessionId) =>
  new Promise((resolveMsg, reject) => {
    const i = ++msgId;
    pending.set(i, { resolve: resolveMsg, reject });
    ws.send(JSON.stringify({ id: i, method, params, sessionId }));
  });

// Runs in the page once it has rendered: scrolls through (for scroll-in sections), then reads it.
const READ_PAGE = `(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 100; i++) {
    const root = document.getElementById("root");
    if (root && root.querySelector("h1") && !document.body.innerText.includes("Loading LearnOpto")) break;
    await wait(100);
  }
  for (let y = 0; y < document.body.scrollHeight; y += 400) { window.scrollTo(0, y); await wait(60); }
  window.scrollTo(0, 0);
  await wait(900);
  const meta = (sel) => document.querySelector(sel)?.getAttribute("content") ?? null;
  const main = document.querySelector("main") ?? document.getElementById("root");
  return {
    html: document.getElementById("root").innerHTML,
    title: document.title,
    description: meta('meta[name="description"]'),
    robots: meta('meta[name="robots"]'),
    canonical: document.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? null,
    ogTitle: meta('meta[property="og:title"]'),
    ogDescription: meta('meta[property="og:description"]'),
    // The page's own JSON-LD (JsonLd.tsx gives it an id); the copy prerender-seo.mjs put in the HTML has none.
    schema: [...document.querySelectorAll('script[type="application/ld+json"][id]')].map((s) => s.textContent),
    h1: document.querySelector("h1")?.innerText.trim() ?? document.title,
    text: main.innerText,
  };
})()`;

// Visible-on-arrival leftovers from animations: nothing in the snapshot should start hidden.
const cleanHtml = (html) =>
  html
    .replace(/opacity:\s*0(?![.\d]);?/g, "opacity: 1;")
    .replace(/\bopacity-0\b/g, "opacity-100")
    .replace(/\btranslate-y-8\b/g, "translate-y-0")
    .replace(/filter:\s*blur\([^)]*\);?/g, "");

const setMeta = (html, attr, key, value) => {
  if (value == null) return html;
  const tag = `<meta ${attr}="${key}" content="${escapeAttr(value)}">`;
  const re = new RegExp(`<meta ${attr}="${key.replace(/[:]/g, "\\:")}"[^>]*>`);
  return re.test(html) ? html.replace(re, tag) : html.replace("</head>", `    ${tag}\n  </head>`);
};

const pages = [];
for (const path of routes) {
  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
  await send("Page.enable", {}, sessionId);
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false }, sessionId);
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] }, sessionId);
  await send("Page.navigate", { url: `${origin}${path}` }, sessionId);
  await sleep(1500);
  const { result, exceptionDetails } = await send("Runtime.evaluate", { expression: READ_PAGE, awaitPromise: true, returnByValue: true }, sessionId);
  await send("Target.closeTarget", { targetId });
  if (exceptionDetails || !result?.value?.html) {
    console.warn(`⚠️  ${path}: could not read the rendered page, keeping meta-only HTML`);
    continue;
  }
  const page = result.value;
  const file = fileFor(path);
  let html = readFileSync(file, "utf-8");
  html = html.replace(/<div id="root"><\/div>/, `<div id="root" data-prerendered>${cleanHtml(page.html)}</div>`);
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${escapeText(page.title)}</title>`);
  html = setMeta(html, "name", "description", page.description);
  html = setMeta(html, "name", "robots", page.robots);
  html = setMeta(html, "property", "og:title", page.ogTitle);
  html = setMeta(html, "property", "og:description", page.ogDescription);
  html = setMeta(html, "name", "twitter:title", page.ogTitle);
  html = setMeta(html, "name", "twitter:description", page.ogDescription);
  if (page.canonical) {
    html = html.replace(/<link rel="canonical"[^>]*>/g, "");
    html = html.replace("</head>", `    <link rel="canonical" href="${escapeAttr(page.canonical)}">\n  </head>`);
    html = setMeta(html, "property", "og:url", page.canonical);
  }
  // The page's own structured data replaces whatever prerender-seo.mjs put there.
  if (page.schema.length) {
    html = html.replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "");
    const scripts = page.schema.map((s) => `<script type="application/ld+json">${s.replace(/<\/script/gi, "<\\/script")}</script>`).join("\n    ");
    html = html.replace("</head>", `    ${scripts}\n  </head>`);
  }
  writeFileSync(file, html, "utf-8");
  if (!/noindex/.test(page.robots ?? "")) pages.push({ path, ...page });
}

ws.close();
const exited = new Promise((r) => browser.once("exit", r));
browser.kill();
await Promise.race([exited, sleep(5000)]);
server.close();
try {
  rmSync(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
} catch {
  // A temp folder Chrome is still closing; the OS cleans it up.
}

// ── 4. llms-full.txt: every public page as text ──
const ORDER = ["/", "/sample", "/faq", "/about"];
pages.sort((a, b) => (ORDER.indexOf(a.path) + 1 || 99) - (ORDER.indexOf(b.path) + 1 || 99) || a.path.localeCompare(b.path));
const tidy = (text) => text.replace(/\n{3,}/g, "\n\n").replace(/[ \t]+\n/g, "\n").trim();
const full = [
  "# LearnOpto: full text of the public pages",
  "",
  `> Generated at build time from ${SITE_URL}. A shorter guide is at ${SITE_URL}/llms.txt.`,
  "",
  ...pages.flatMap((p) => [`## ${p.h1}`, "", `URL: ${SITE_URL}${p.path === "/" ? "/" : p.path}`, "", tidy(p.text), "", "---", ""]),
].join("\n");
writeFileSync(join(DIST, "llms-full.txt"), full, "utf-8");

console.log(`✅ Snapshotted ${pages.length} public pages with real content (+ app-shell.html, llms-full.txt)`);
