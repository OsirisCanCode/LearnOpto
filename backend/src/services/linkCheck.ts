// Checks that AI-suggested links really exist before they are shown.
//
// One search returns up to 30 links. Cloudflare Workers on the free plan allow 50 outgoing requests
// per incoming request and 6 open connections at a time, so the checks share a fixed request budget
// and run 6 at a time, and each link costs one request in the common case:
// - YouTube video and playlist links go to YouTube's oEmbed endpoint. Unlike the watch page (which
//   answers 200 even for videos that don't exist), it returns 404 for missing videos and playlists,
//   and it gives the real title and channel, which replace whatever the model wrote.
// - Every other link gets a GET request, following up to 3 redirects, and only the start of the page is
//   read, up to its <title>. When the fetched page title is meaningful, it replaces the AI's title.
//
// A link can exist and still be wrong: sites like syntax.fm redirect an invented episode URL to
// whatever episode has that number, and shows like Talk Python serve any episode under a guessed
// slug. So the page's real title must fit the topic, redirect slugs cannot drift to unrelated
// episodes, and podcast episodes must match the claimed episode title rather than just the show
// or broad language name; otherwise the link is dropped.

import dns from "dns/promises";
import net from "net";
import type { GeneratedResource, ResourceType } from "./aiResources";

export type CheckedResource = GeneratedResource & {
  /** Channel name, from YouTube. */
  author: string | null;
  thumbnail: string | null;
};

export const LINK_CHECK_LIMITS = {
  timeoutMs: 4000,
  maxRedirects: 3,
  concurrency: 6,
  /**
   * Outgoing requests one search may spend on link checks when Gemini answered on the first try.
   * Workers Free allows 50 per request: this leaves 1 for Gemini and 5 for the database.
   */
  requestBudget: 44,
};

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
};

const isWorkersRuntime = (): boolean =>
  typeof navigator !== "undefined" && (navigator as { userAgent?: string }).userAgent === "Cloudflare-Workers";

const parseIpv4Parts = (address: string): number[] | null => {
  const parts = address.split(".");
  if (parts.length !== 4) return null;

  const parsed = parts.map((part) => Number.parseInt(part, 10));
  if (parsed.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return null;
  }

  return parsed;
};

const isBlockedIpv4Address = (address: string): boolean => {
  const parts = parseIpv4Parts(address);
  if (!parts) return true;

  const [first, second, third] = parts;

  return (
    first === 0 ||
    first === 10 ||
    first === 127 ||
    (first === 100 && second >= 64 && second <= 127) ||
    (first === 169 && second === 254) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 0 && (third === 0 || third === 2)) ||
    (first === 192 && second === 168) ||
    (first === 198 && (second === 18 || second === 19)) ||
    (first === 198 && second === 51 && third === 100) ||
    (first === 203 && second === 0 && third === 113) ||
    first >= 224
  );
};

const isBlockedIpv6Address = (address: string): boolean => {
  const normalized = address.toLowerCase();

  if (normalized === "::" || normalized === "::1") return true;
  if (normalized.startsWith("::ffff:")) return true;
  if (normalized.startsWith("64:ff9b:")) return true;
  if (normalized.startsWith("2001:db8:") || normalized === "2001:db8::") return true;
  if (normalized.startsWith("2002:")) return true;

  const firstHextet = Number.parseInt(normalized.split(":")[0] || "0", 16);
  if (!Number.isFinite(firstHextet)) return true;

  const isUniqueLocal = (firstHextet & 0xfe00) === 0xfc00;
  const isLinkLocal = (firstHextet & 0xffc0) === 0xfe80;
  const isMulticast = (firstHextet & 0xff00) === 0xff00;

  return isUniqueLocal || isLinkLocal || isMulticast;
};

const isBlockedNetworkAddress = (address: string): boolean => {
  const ipVersion = net.isIP(address);
  if (ipVersion === 4) return isBlockedIpv4Address(address);
  if (ipVersion === 6) return isBlockedIpv6Address(address);
  return true;
};

const isBlockedHostname = (hostname: string): boolean => {
  const normalized = hostname.toLowerCase().replace(/\.$/, "");
  return normalized === "localhost" || normalized.endsWith(".localhost");
};

const getHostnameForNetworkCheck = (hostname: string): string => {
  return hostname.replace(/^\[(.*)\]$/, "$1");
};

// Resolve A/AAAA records. Uses node:dns when available, else DNS-over-HTTPS (Cloudflare 1.1.1.1).
const resolveHostAddresses = async (hostname: string): Promise<string[]> => {
  try {
    const records = await dns.lookup(hostname, { all: true, verbatim: false });
    return records.map(({ address }) => address);
  } catch {
    // fall through to DoH
  }

  const lookup = async (type: "A" | "AAAA"): Promise<string[]> => {
    try {
      const response = await fetch(
        `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(hostname)}&type=${type}`,
        { headers: { Accept: "application/dns-json" } }
      );
      if (!response.ok) return [];
      const body = (await response.json()) as { Answer?: { type: number; data: string }[] };
      const wanted = type === "A" ? 1 : 28;
      return (body.Answer || []).filter((answer) => answer.type === wanted).map((answer) => answer.data);
    } catch {
      return [];
    }
  };

  const [v4, v6] = await Promise.all([lookup("A"), lookup("AAAA")]);
  return [...v4, ...v6];
};

const isPublicHttpUrl = async (url: URL, checkDns: boolean): Promise<boolean> => {
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  const hostname = getHostnameForNetworkCheck(url.hostname);
  if (isBlockedHostname(hostname)) return false;

  const literalIpVersion = net.isIP(hostname);
  if (literalIpVersion) {
    return !isBlockedNetworkAddress(hostname);
  }

  // On Cloudflare Workers outbound fetch can't reach loopback or private networks, and each DNS
  // lookup would spend a request from the 50-per-search budget, so the lookup only runs elsewhere.
  if (!checkDns) return true;

  const addresses = await resolveHostAddresses(hostname);
  return addresses.length > 0 && addresses.every((address) => !isBlockedNetworkAddress(address));
};

const YOUTUBE_VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_LIST_ID = /^[A-Za-z0-9_-]{10,64}$/;

/** The oEmbed lookup URL for a YouTube video or playlist link, or null for anything else (channels, other sites). */
export const youtubeOEmbedUrl = (raw: string): string | null => {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  let canonical: string | null = null;

  if (host === "youtu.be") {
    const id = url.pathname.slice(1).split("/")[0];
    if (YOUTUBE_VIDEO_ID.test(id)) canonical = `https://www.youtube.com/watch?v=${id}`;
  } else if (host === "youtube.com") {
    const videoId = url.searchParams.get("v");
    const listId = url.searchParams.get("list");
    const pathId = url.pathname.match(/^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})(?:\/|$)/)?.[1];
    if (url.pathname === "/watch" && videoId && YOUTUBE_VIDEO_ID.test(videoId)) {
      canonical = `https://www.youtube.com/watch?v=${videoId}`;
    } else if (url.pathname === "/playlist" && listId && YOUTUBE_LIST_ID.test(listId)) {
      canonical = `https://www.youtube.com/playlist?list=${listId}`;
    } else if (pathId) {
      canonical = `https://www.youtube.com/watch?v=${pathId}`;
    }
  }

  return canonical ? `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(canonical)}` : null;
};

/**
 * Whether a final (non-redirect) status means the page exists. 429 means the site is rate-limiting
 * us: it is up and we can't tell more, so the link is kept. 403 and 404 are not.
 */
export const isReachableStatus = (status: number): boolean => (status >= 200 && status < 300) || status === 429;

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type LinkCheckOptions = {
  /** What the user searched for; used to drop pages whose real title is about something else. */
  topic?: string;
  /** Called once for each link that is dropped, with a short reason (for logs). */
  onDrop?: (url: string, reason: string) => void;
  fetchImpl?: FetchLike;
  requestBudget?: number;
  /** Resolve hostnames and refuse private addresses. Defaults to on, except on Cloudflare Workers. */
  checkDns?: boolean;
};

class RequestBudget {
  private remaining: number;
  constructor(limit: number) {
    this.remaining = limit;
  }
  take(): boolean {
    if (this.remaining <= 0) return false;
    this.remaining -= 1;
    return true;
  }
}

const discardBody = async (response: Response) => {
  await response.body?.cancel().catch(() => undefined);
};

/** Runs `worker` over `items` with at most `limit` in flight, keeping the input order. */
const mapWithConcurrency = async <T, R>(items: readonly T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> => {
  const results = new Array<R>(items.length);
  let next = 0;
  const run = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
};

// ---------------------------------------------------------------------------------------------
// Relevance: does the page's real title match what we asked for?

const IGNORED_WORDS = new Set(
  (
    "a an and are as at be by de del der die el en et for from how in into is it its la le of on or the to vs with your you " +
    "what why when which who best top new free full complete official intro introduction beginner beginners basics guide " +
    "tutorial tutorials course courses learn learning lesson lessons class part chapter episode episodes ep show podcast " +
    "video videos playlist doc docs documentation reference article blog page home minute minutes hour hours explained"
  ).split(" ")
);

/** Lower-case words worth comparing: no filler words, no bare numbers, simple plural folding. */
export const significantWords = (text: string, exclude: ReadonlySet<string> = new Set()): Set<string> => {
  const words = new Set<string>();
  for (const raw of text.toLowerCase().split(/[^\p{L}\p{N}+#]+/u)) {
    if (raw.length < 2 || /^\d+$/.test(raw) || IGNORED_WORDS.has(raw)) continue;
    const word = raw.length > 3 && raw.endsWith("s") && !raw.endsWith("ss") ? raw.slice(0, -1) : raw;
    if (!IGNORED_WORDS.has(word) && !exclude.has(word)) words.add(word);
  }
  return words;
};

const SOFT_404_TITLE = /\b(404|not found|page (?:does ?n[o']t|doesn't) exist|no longer available|page unavailable)\b/i;
const GENERIC_PAGE_TITLE = /^(home|index|welcome|mooc\.fi courses|online courses\b)/i;
const TITLE_SEPARATORS = [" | ", " – ", " — ", " - ", " · ", " :: "] as const;

/** Lower-cased path without a trailing slash, or null for a bad URL. */
const pathOf = (url: string): string | null => {
  try {
    return new URL(url).pathname.toLowerCase().replace(/\/+$/, "");
  } catch {
    return null;
  }
};

/** Last descriptive slug segment of a URL path (ignoring bare numeric segments). */
const lastSlugOf = (url: string): string | null => {
  const path = pathOf(url);
  if (!path) return null;
  const parts = path.split("/").filter((part) => part.length > 0 && !/^\d+$/.test(part));
  return parts.at(-1) ?? null;
};

const hostOf = (url: string): string | null => {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
};

/** Words in a URL's host name, e.g. "docs.docker.com" -> {docker}, "chantastic.fm" -> {chantastic}. */
const hostWords = (url: string): Set<string> => {
  try {
    return significantWords(new URL(url).hostname.replace(/^www\./, "").replace(/\.[a-z]+$/, "").replace(/[.-]/g, " "));
  } catch {
    return new Set();
  }
};

const countShared = (a: ReadonlySet<string>, b: ReadonlySet<string>): number => {
  let shared = 0;
  for (const word of a) if (b.has(word)) shared += 1;
  return shared;
};

const difference = (a: ReadonlySet<string>, b: ReadonlySet<string>): Set<string> => {
  const result = new Set<string>();
  for (const word of a) if (!b.has(word)) result.add(word);
  return result;
};

const matchesSite = (part: string, site: ReadonlySet<string>): boolean => {
  const partWords = significantWords(part);
  if (countShared(partWords, site) > 0) return true;
  const compactPart = part.toLowerCase().replace(/[^a-z0-9]/g, "");
  for (const siteWord of site) {
    if (siteWord.length >= 4 && compactPart.includes(siteWord)) return true;
  }
  return false;
};

/** Remove trailing site/show affixes ("| Talk Python To Me Podcast", "- Syntax #87") and leading prefixes ("PodRocket: "). */
const stripSiteAffix = (title: string, site: ReadonlySet<string>): string => {
  let own = title.trim();
  let bestCut = -1;
  let bestSepLen = 0;
  for (const sep of TITLE_SEPARATORS) {
    const idx = own.lastIndexOf(sep);
    if (idx > bestCut) {
      bestCut = idx;
      bestSepLen = sep.length;
    }
  }
  if (bestCut > 0) {
    const before = own.slice(0, bestCut).trim();
    const after = own.slice(bestCut + bestSepLen).trim();
    if (before && matchesSite(after, site)) {
      own = before;
    }
  }
  const colon = own.indexOf(": ");
  if (colon > 0) {
    const prefix = own.slice(0, colon).trim();
    const rest = own.slice(colon + 2).trim();
    if (rest && matchesSite(prefix, site) && significantWords(rest, site).size >= 2) {
      own = rest;
    }
  }
  return own;
};

const isSiteOnlyLabel = (words: ReadonlySet<string>, site: ReadonlySet<string>): boolean => {
  if (words.size === 0) return true;
  const label = [...site].join("");
  return Boolean(label) && label.includes([...words].join(""));
};

/**
 * Whether a same-site redirect changed a descriptive URL slug into a completely different one
 * (e.g. syntax.fm/show/243/hasty-treat-useeffect-gotchas -> .../hasty-treat-getting-buy-in-...).
 */
const hasRedirectedSlugDrift = (requestedUrl: string, finalUrl: string, site: ReadonlySet<string>): boolean => {
  const reqHost = hostOf(requestedUrl);
  const finalHost = hostOf(finalUrl);
  if (!reqHost || !finalHost || reqHost !== finalHost) return false;
  const reqSlug = lastSlugOf(requestedUrl);
  const finalSlug = lastSlugOf(finalUrl);
  if (!reqSlug || !finalSlug || reqSlug === finalSlug) return false;
  const reqWords = significantWords(reqSlug.replace(/[-_]/g, " "), site);
  const finalWords = significantWords(finalSlug.replace(/[-_]/g, " "), site);
  if (reqWords.size < 2 || finalWords.size < 2) return false;
  const shared = countShared(reqWords, finalWords);
  return shared === 0 || (shared < reqWords.size && shared * 2 < finalWords.size);
};

/**
 * Whether a page's real title fits the search. Only pages that clearly say they are about something
 * else are dropped: a title too short to judge, a bare site name, or (for non-podcasts) a site
 * named after the topic (react.dev for "React hooks") pass.
 *
 * `url` is the address the page was finally served from, after redirects; `requestedUrl` the one the
 * model gave.
 */
export const isTitleRelevant = (
  pageTitle: string | null,
  topic: string,
  claimedTitle: string,
  url: string,
  requestedUrl: string = url,
  resourceType?: ResourceType | string
): boolean => {
  if (!pageTitle) return true;
  // A "soft 404": the site answers 200 but says the page isn't there.
  if (SOFT_404_TITLE.test(pageTitle)) return false;

  const topicWords = significantWords(topic);
  const site = hostWords(url);
  const slugDrifted = hasRedirectedSlugDrift(requestedUrl, url, site);
  const isPodcast = resourceType === "podcast";

  const ownTitle = stripSiteAffix(pageTitle, site);
  const page = significantWords(ownTitle, site);
  if (page.size < 2 || isSiteOnlyLabel(page, site)) {
    return !slugDrifted;
  }

  const claimed = significantWords(stripSiteAffix(claimedTitle, site), site);

  if (isPodcast) {
    if (slugDrifted) return false;
    const pageSpecific = difference(page, topicWords);
    const claimedSpecific = difference(claimed, topicWords);
    const totalShared = countShared(page, claimed);
    if (pageSpecific.size === 0) {
      return countShared(page, topicWords) > 0 && (totalShared >= 1 || claimedSpecific.size === 0);
    }
    if (claimedSpecific.size > 0) {
      const specificShared = countShared(pageSpecific, claimedSpecific);
      return specificShared >= 1 && (totalShared * 2 >= page.size || (specificShared >= 2 && totalShared * 2 >= claimed.size));
    }
    return pageSpecific.size < 2 && countShared(page, topicWords) > 0;
  }

  if (!slugDrifted) {
    if (countShared(site, topicWords) > 0) return true;
    // Served at the very path the model gave (at most the host changed), and that path names the topic:
    // it's the page that was meant, even if the site gives it a generic title ("Online Courses | Udemy").
    const path = pathOf(url);
    if (path && path === pathOf(requestedUrl)) {
      const pathWords = significantWords(path.replace(/[/_.-]/g, " "));
      if (countShared(pathWords, topicWords) > 0) return true;
    }
    if (countShared(page, topicWords) > 0) return true;
  }

  // Otherwise the page must match the title we were promised, and not only by a shared show name.
  const shared = countShared(page, claimed);
  return shared >= 2 && shared * 2 >= page.size;
};

/** Prefer the fetched `<title>` when it describes the destination page better than the AI's guess. */
export const resolveDisplayTitle = (pageTitle: string | null, claimedTitle: string, finalUrl: string): string => {
  if (!pageTitle) return claimedTitle;
  const trimmed = pageTitle.trim();
  if (!trimmed || SOFT_404_TITLE.test(trimmed) || GENERIC_PAGE_TITLE.test(trimmed)) return claimedTitle;
  const site = hostWords(finalUrl);
  const ownTitle = stripSiteAffix(trimmed, site);
  const page = significantWords(ownTitle, site);
  if (page.size === 0 || isSiteOnlyLabel(page, site)) return claimedTitle;
  return trimmed;
};

const decodeEntities = (text: string): string =>
  text
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");

/** The page title from the start of an HTML document (<title>, else og:title). */
export const extractHtmlTitle = (html: string): string | null => {
  const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const og =
    html.match(/<meta[^>]+property=["']og:title["'][^>]*content=["']([^"']*)["']/i)?.[1] ??
    html.match(/<meta[^>]+content=["']([^"']*)["'][^>]*property=["']og:title["']/i)?.[1];
  const value = (title && title.trim()) || og;
  return value ? decodeEntities(value).replace(/\s+/g, " ").trim().slice(0, 300) || null : null;
};

const HTML_READ_LIMIT = 64 * 1024;

/** Read the response body only until the title has been seen (or 64 KB), then stop the download. */
const readPageTitle = async (response: Response): Promise<string | null> => {
  const type = response.headers.get("content-type") ?? "";
  if (type && !/html|xml/i.test(type)) {
    await discardBody(response);
    return null;
  }
  const reader = response.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let html = "";
  try {
    while (html.length < HTML_READ_LIMIT) {
      const { done, value } = await reader.read();
      if (done) break;
      html += decoder.decode(value, { stream: true });
      if (/<\/title>/i.test(html) && /<\/head>|<body/i.test(html)) break;
    }
  } catch {
    // A timeout mid-body still leaves whatever arrived.
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  return extractHtmlTitle(html);
};

const cleanText = (value: unknown, max: number): string | null => {
  if (typeof value !== "string") return null;
  const text = value.replace(/\s+/g, " ").trim();
  return text ? text.slice(0, max) : null;
};

export const verifyResources = async (
  resources: readonly GeneratedResource[],
  options: LinkCheckOptions = {}
): Promise<CheckedResource[]> => {
  const fetchImpl: FetchLike = options.fetchImpl ?? ((input, init) => fetch(input, init));
  const budget = new RequestBudget(options.requestBudget ?? LINK_CHECK_LIMITS.requestBudget);
  const checkDns = options.checkDns ?? !isWorkersRuntime();
  const topic = options.topic?.trim() ?? "";
  // Without a topic there's nothing to judge relevance against.
  const fits = (pageTitle: string | null, resource: GeneratedResource, finalUrl: string) =>
    !topic || isTitleRelevant(pageTitle, topic, resource.title, finalUrl, resource.url, resource.type);

  const drop = (resource: GeneratedResource, reason: string): null => {
    options.onDrop?.(resource.url, reason);
    return null;
  };

  /** A response, or why there is none ("budget": out of requests; "timeout or network error"). */
  const request = async (url: string, init: RequestInit): Promise<Response | string> => {
    if (!budget.take()) return "budget";
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LINK_CHECK_LIMITS.timeoutMs);
    try {
      return await fetchImpl(url, { ...init, signal: controller.signal });
    } catch {
      return "timeout or network error";
    } finally {
      clearTimeout(timer);
    }
  };

  const checkYouTube = async (resource: GeneratedResource, oembedUrl: string): Promise<CheckedResource | null> => {
    const response = await request(oembedUrl, { headers: { Accept: "application/json" } });
    if (typeof response === "string") return drop(resource, response);
    // 401: the video exists but its owner turned off embedding. It still plays on YouTube.
    if (response.status === 401) {
      await discardBody(response);
      return { ...resource, author: null, thumbnail: null };
    }
    if (!response.ok) {
      await discardBody(response);
      return drop(resource, `YouTube ${response.status}`);
    }
    const info = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    const realTitle = cleanText(info?.title, 300);
    // A real video ID for an unrelated video is a common model mistake.
    if (!fits(realTitle, resource, resource.url)) return drop(resource, `off-topic: ${realTitle}`);
    const thumbnail = cleanText(info?.thumbnail_url, 500);
    return {
      ...resource,
      title: realTitle ?? resource.title,
      author: cleanText(info?.author_name, 200),
      thumbnail: thumbnail?.startsWith("https://") ? thumbnail : null,
    };
  };

  const checkPage = async (resource: GeneratedResource): Promise<CheckedResource | null> => {
    let current: URL;
    try {
      current = new URL(resource.url);
    } catch {
      return drop(resource, "invalid URL");
    }

    for (let hop = 0; hop <= LINK_CHECK_LIMITS.maxRedirects; hop++) {
      if (!(await isPublicHttpUrl(current, checkDns))) return drop(resource, "not a public address");

      const response = await request(current.toString(), { method: "GET", redirect: "manual", headers: BROWSER_HEADERS });
      if (typeof response === "string") return drop(resource, response);

      const { status } = response;
      if (status >= 300 && status < 400) {
        const location = response.headers.get("location");
        await discardBody(response);
        if (!location) return drop(resource, `${status} without a location`);
        try {
          current = new URL(location, current);
        } catch {
          return drop(resource, "bad redirect");
        }
        continue;
      }
      if (!isReachableStatus(status)) {
        await discardBody(response);
        return drop(resource, `HTTP ${status}`);
      }
      if (status === 429) {
        await discardBody(response);
        return { ...resource, author: null, thumbnail: null };
      }
      const pageTitle = await readPageTitle(response);
      const finalUrl = current.toString();
      return fits(pageTitle, resource, finalUrl)
        ? { ...resource, title: resolveDisplayTitle(pageTitle, resource.title, finalUrl), author: null, thumbnail: null }
        : drop(resource, `off-topic: ${pageTitle}`);
    }
    return drop(resource, "too many redirects");
  };

  const checked = await mapWithConcurrency(resources, LINK_CHECK_LIMITS.concurrency, (resource) => {
    const oembedUrl = youtubeOEmbedUrl(resource.url);
    return oembedUrl ? checkYouTube(resource, oembedUrl) : checkPage(resource);
  });
  return checked.filter((resource): resource is CheckedResource => resource !== null);
};
