import { test } from "node:test";
import assert from "node:assert/strict";
import { extractHtmlTitle, isReachableStatus, isTitleRelevant, verifyResources, youtubeOEmbedUrl } from "../src/services/linkCheck.ts";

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
    const payload = body === undefined ? null : typeof body === "string" ? body : JSON.stringify(body);
    return new Response(status === 204 || (status >= 300 && status < 400) ? null : payload, { status, headers });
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

test("isTitleRelevant drops pages that are clearly about something else (real cases from a live search)", () => {
  const topic = "React hooks";
  const drop = (title: string, claimed: string, url: string) => assert.equal(isTitleRelevant(title, topic, claimed, url), false, title);
  const keep = (title: string | null, claimed: string, url: string, t = topic) => assert.equal(isTitleRelevant(title, t, claimed, url), true, String(title));

  // Invented episode URLs that the site redirected to a real, unrelated episode.
  drop("Hasty Treat - Old Browsers, Fallbacks and Polyfills - Part 3 - Syntax #87", "React Hooks with Dan Abramov", "https://syntax.fm/show/87/x");
  drop("A Look Forward to 2019 - Syntax #106", "Deep Dive into React Hooks - Syntax #106", "https://syntax.fm/show/106/x");
  drop("83: David Khourshid on XState, Statecharts, and the Future of Designer—Coder Collaboration | chantastic.fm (previously React Podcast)", "Deep Dive into React Hooks", "https://chantastic.fm/episodes/83");
  // Sharing only the show name isn't a match.
  drop("Jumping off the Edge into Chromium (JS Party #57)", "Hooked on React - JS Party #57", "https://changelog.com/jsparty/57");

  keep("102: Eve and Alex on Learning React | chantastic.fm (previously React Podcast)", "Custom Hooks Best Practices", "https://chantastic.fm/episodes/102");
  keep("Meta Front-End Developer Professional Certificate | Coursera", "Coursera Meta Front-End Developer Professional Certificate", "https://www.coursera.org/x");
  keep("Front End Development Libraries Certification | freeCodeCamp.org", "Front End Development Libraries Certification", "https://www.freecodecamp.org/learn/x");
  keep("Learn Custom Hooks In 10 Minutes", "Custom hooks", "https://www.youtube.com/watch?v=6ThXsUwLWvc");
  // A site named after the topic, a bare site name, or too little to judge.
  keep("Managing State – React", "Managing State", "https://react.dev/learn/managing-state");
  keep("Get Started | Docker Docs", "Docker Getting Started Guide", "https://docs.docker.com/get-started/", "docker");
  keep("Front End Happy Hour Podcast", "Hooked on a Feeling", "https://www.frontendhappyhour.com/episodes/x/");
  keep("Udemy", "React - The Complete Guide", "https://www.udemy.com/course/x/");
  keep("Learn useRef in 11 Minutes", "useRef explained", "https://www.youtube.com/watch?v=t2ypzz6gJm0");
  keep(null, "Anything", "https://example.com");
});

test("isTitleRelevant trusts the exact path the model gave when it names the topic, but never a 'not found' page", () => {
  const k8s = "Kubernetes";
  // Real cases from a live search: a generic title, and a site that moved to a new domain.
  const udemy = "https://www.udemy.com/course/certified-kubernetes-administrator-course/";
  assert.equal(isTitleRelevant("Online Courses - Learn Anything, On Your Schedule | Udemy", k8s, "CKA with Practice Tests", udemy, udemy), true);
  assert.equal(
    isTitleRelevant("Deploy & Scale Containerized Applications | Master.dev", k8s, "Kubernetes Fundamentals", "https://master.dev/courses/kubernetes/", "https://frontendmasters.com/courses/kubernetes/"),
    true
  );
  // Redirected to a different path: judged by the title as usual.
  assert.equal(
    isTitleRelevant("A Look Forward to 2019 - Syntax #106", "React hooks", "Deep Dive into React Hooks", "https://syntax.fm/show/106/a-look-forward-to-2019", "https://syntax.fm/show/106/react-hooks"),
    false
  );
  // Soft 404s are dropped even on a site named after the topic.
  assert.equal(isTitleRelevant("Page Not Found | Docker Docs", "docker", "Docker volumes", "https://docs.docker.com/x/", "https://docs.docker.com/x/"), false);
  assert.equal(isTitleRelevant("404 - Kubernetes course", k8s, "Kubernetes course", "https://example.com/kubernetes"), false);
});

test("extractHtmlTitle reads <title> or og:title and decodes entities", () => {
  assert.equal(extractHtmlTitle("<html><head><title> React &amp; Hooks &#8211; Guide </title></head>"), "React & Hooks – Guide");
  assert.equal(extractHtmlTitle('<head><meta property="og:title" content="Learn React | Codecademy"><title></title></head>'), "Learn React | Codecademy");
  assert.equal(extractHtmlTitle("<p>no title</p>"), null);
});

test("verifyResources drops a link that redirects to an unrelated page", async () => {
  const { fetchImpl } = fakeWeb({
    "https://pod.example.com/show/87/react-hooks": [301, { location: "/show/87/old-browsers" }],
    "https://pod.example.com/show/87/old-browsers": [200, { "content-type": "text/html" }, "<head><title>Old Browsers, Fallbacks and Polyfills - Pod #87</title></head><body>"],
    "https://pod.example.com/show/106/react-hooks": [200, { "content-type": "text/html; charset=utf-8" }, "<head><title>React Hooks - Pod #106</title></head><body>"],
  });
  const kept = await verifyResources(
    [
      { ...resource("https://pod.example.com/show/87/react-hooks", "podcast"), title: "React Hooks with Dan" },
      { ...resource("https://pod.example.com/show/106/react-hooks", "podcast"), title: "Deep dive into hooks" },
    ],
    { fetchImpl, checkDns: false, topic: "React hooks" }
  );
  assert.deepEqual(kept.map((r) => r.url), ["https://pod.example.com/show/106/react-hooks"]);
});

test("verifyResources reports why each link was dropped", async () => {
  const { fetchImpl } = fakeWeb({
    "https://ok.example.com/": [200, { "content-type": "text/html" }, "<title>React hooks guide</title>"],
  });
  const reasons: string[] = [];
  await verifyResources(
    [resource("https://ok.example.com/", "documentation"), resource("https://gone.example.com/x", "documentation"), resource("http://127.0.0.1/", "documentation")],
    { fetchImpl, checkDns: false, topic: "React hooks", onDrop: (url, reason) => reasons.push(`${url} ${reason}`) }
  );
  assert.deepEqual(reasons.sort(), ["http://127.0.0.1/ not a public address", "https://gone.example.com/x HTTP 404"]);
});
