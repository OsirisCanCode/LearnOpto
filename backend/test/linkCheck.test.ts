import { test } from "node:test";
import assert from "node:assert/strict";
import { isReachableStatus, verifyResources, youtubeOEmbedUrl } from "../src/services/linkCheck.ts";

const resource = (url: string, type = "article") => ({ title: "AI title", description: null, url, type: type as "article", popularity: null });

test("youtubeOEmbedUrl recognises video and playlist links only", () => {
  const oembed = (u: string) => `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(u)}`;
  assert.equal(youtubeOEmbedUrl("https://www.youtube.com/watch?v=TNhaISOUy6Q&t=10"), oembed("https://www.youtube.com/watch?v=TNhaISOUy6Q"));
  assert.equal(youtubeOEmbedUrl("https://youtu.be/TNhaISOUy6Q"), oembed("https://www.youtube.com/watch?v=TNhaISOUy6Q"));
  assert.equal(youtubeOEmbedUrl("https://m.youtube.com/shorts/TNhaISOUy6Q"), oembed("https://www.youtube.com/watch?v=TNhaISOUy6Q"));
  assert.equal(
    youtubeOEmbedUrl("https://www.youtube.com/playlist?list=PLWKjhJtqVAbkE0Or3HVMRTy-mq_wFUNVv"),
    oembed("https://www.youtube.com/playlist?list=PLWKjhJtqVAbkE0Or3HVMRTy-mq_wFUNVv")
  );
  for (const other of ["https://www.youtube.com/@Fireship", "https://www.youtube.com/watch?v=short", "https://notyoutube.com/watch?v=TNhaISOUy6Q", "nonsense"]) {
    assert.equal(youtubeOEmbedUrl(other), null, other);
  }
});

test("isReachableStatus keeps 2xx and rate-limited pages, drops missing and forbidden ones", () => {
  assert.equal(isReachableStatus(200), true);
  assert.equal(isReachableStatus(429), true);
  for (const status of [400, 403, 404, 410, 500, 503]) assert.equal(isReachableStatus(status), false, String(status));
});

/** A fake web: maps URL -> [status, headers, body]. Records every request. */
const fakeWeb = (routes: Record<string, [number, Record<string, string>?, unknown?]>) => {
  const calls: string[] = [];
  const fetchImpl = async (url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? "GET"} ${url}`);
    const [status, headers = {}, body] = routes[url] ?? [404];
    return new Response(body === undefined ? null : JSON.stringify(body), { status, headers });
  };
  return { fetchImpl, calls };
};

test("verifyResources drops dead links, follows redirects and uses YouTube's real title", async () => {
  const realVideo = "https://www.youtube.com/watch?v=TNhaISOUy6Q";
  const fakeVideo = "https://www.youtube.com/watch?v=AbCdEfGhIjK";
  const { fetchImpl, calls } = fakeWeb({
    [youtubeOEmbedUrl(realVideo)!]: [200, {}, { title: "10 React Hooks Explained", author_name: "Fireship", thumbnail_url: "https://i.ytimg.com/vi/x/hq.jpg" }],
    [youtubeOEmbedUrl(fakeVideo)!]: [400],
    "https://docs.example.com/hooks": [301, { location: "/hooks/" }],
    "https://docs.example.com/hooks/": [200],
    "https://busy.example.com/ep/1": [429],
    "https://gone.example.com/course": [404],
    "https://nohead.example.com/page": [405],
  });
  const kept = await verifyResources(
    [resource(realVideo, "video"), resource(fakeVideo, "video"), resource("https://docs.example.com/hooks"), resource("https://busy.example.com/ep/1"), resource("https://gone.example.com/course"), resource("https://nohead.example.com/page")],
    { fetchImpl, checkDns: false }
  );
  assert.deepEqual(kept.map((r) => r.url), [realVideo, "https://docs.example.com/hooks", "https://busy.example.com/ep/1"]);
  assert.equal(kept[0].title, "10 React Hooks Explained");
  assert.equal(kept[0].author, "Fireship");
  assert.equal(kept[1].title, "AI title");
  assert.ok(calls.includes("GET https://nohead.example.com/page"), "falls back to GET when HEAD is refused");
});

test("verifyResources never spends more than its request budget", async () => {
  const { fetchImpl, calls } = fakeWeb({});
  const urls = Array.from({ length: 30 }, (_, i) => `https://site${i}.example.com/a`);
  const routes = Object.fromEntries(urls.map((u) => [u, [301, { location: u + "/" }]]));
  const web = fakeWeb(routes as Record<string, [number, Record<string, string>]>);
  await verifyResources(urls.map((u) => resource(u)), { fetchImpl: web.fetchImpl, checkDns: false, requestBudget: 34 });
  assert.equal(web.calls.length, 34);
  assert.equal(calls.length, 0);
});

test("verifyResources refuses local and private addresses without fetching them", async () => {
  const { fetchImpl, calls } = fakeWeb({ "http://127.0.0.1/": [200], "http://localhost/": [200], "http://[::1]/": [200] });
  const kept = await verifyResources([resource("http://127.0.0.1/"), resource("http://localhost/"), resource("http://[::1]/")], { fetchImpl, checkDns: false });
  assert.equal(kept.length, 0);
  assert.equal(calls.length, 0);
});
