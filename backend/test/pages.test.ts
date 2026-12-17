import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { resetKnownPages, servePage } from "../src/pages.ts";

const SHELL = "<!doctype html><div id=root></div>";
const FAQ = "<!doctype html><h1>FAQ</h1>";
const ETAG = '"shell-v1"';

// Behaves like Workers static assets: files at "/" and "/faq", conditional requests get a 304 with no body.
const env = {
  ASSETS: {
    fetch: async (request: Request): Promise<Response> => {
      const { pathname } = new URL(request.url);
      if (pathname === "/routes.json") return Response.json(["/", "/faq", "/dashboard", "/settings"]);
      const body = pathname === "/" ? SHELL : pathname === "/faq" ? FAQ : null;
      if (body === null) return new Response("not found", { status: 404 });
      const etag = pathname === "/" ? ETAG : '"faq-v1"';
      if (request.headers.get("If-None-Match") === etag) return new Response(null, { status: 304, headers: { ETag: etag } });
      return new Response(body, { headers: { ETag: etag, "Content-Type": "text/html" } });
    },
  },
};

const get = (path: string, headers: Record<string, string> = {}) => servePage(new Request(`https://learnopto.site${path}`, { headers }), env);

beforeEach(() => resetKnownPages());

test("a signed-in page sends the full app on a repeat visit, never an empty 200", async () => {
  for (const path of ["/dashboard", "/settings"]) {
    const first = await get(path);
    assert.equal(first.status, 200);
    assert.equal(await first.text(), SHELL);
    assert.equal(first.headers.get("ETag"), null, "no validator, so the browser has nothing to send back");

    const repeat = await get(path, { "If-None-Match": ETAG, "If-Modified-Since": "Wed, 16 Dec 2026 00:00:00 GMT" });
    assert.equal(repeat.status, 200, path);
    assert.equal(await repeat.text(), SHELL, path);
    assert.equal(repeat.headers.get("Cache-Control"), "no-cache");
    assert.equal(repeat.headers.get("X-Robots-Tag"), "noindex, nofollow");
  }
});

test("an unknown path is a 404 with the full app, even on a repeat visit", async () => {
  const res = await get("/nope", { "If-None-Match": ETAG });
  assert.equal(res.status, 404);
  assert.equal(await res.text(), SHELL);
  assert.equal(res.headers.get("Cache-Control"), "no-store");
});

test("a pre-rendered page still answers 304 for its own cached copy", async () => {
  const res = await get("/faq", { "If-None-Match": '"faq-v1"' });
  assert.equal(res.status, 304);
  assert.equal((await get("/faq")).status, 200);
});

test("slash variants redirect to one address and HEAD has no body", async () => {
  const res = await get("/dashboard/?x=1");
  assert.equal(res.status, 301);
  assert.equal(res.headers.get("Location"), "https://learnopto.site/dashboard?x=1");
  const head = await servePage(new Request("https://learnopto.site/dashboard", { method: "HEAD" }), env);
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
});
