/**
 * Tells IndexNow search engines (Bing, which also feeds ChatGPT search and Copilot, Yandex, Seznam,
 * Naver…) that the public pages changed, so they recrawl them soon. Run after a deploy:
 *   node scripts/indexnow.mjs
 * The key file public/<key>.txt proves the site owns the key.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const KEY = "b0afc4a7b5d5d80cb000949ee7b40ba4";
const HOST = "learnopto.site";
const sitemap = readFileSync(resolve(import.meta.dirname, "../public/sitemap.xml"), "utf-8");
const urlList = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList }),
});
console.log(`IndexNow: ${res.status} ${res.statusText} for ${urlList.length} URLs`);
if (!res.ok && res.status !== 202) process.exit(1);
