// Checks that AI-suggested links really exist before they are shown.
//
// One search returns up to 30 links. Cloudflare Workers on the free plan allow 50 outgoing requests
// per incoming request and 6 open connections at a time, so the checks share a fixed request budget
// and run 6 at a time, and each link costs one request in the common case:
// - YouTube video and playlist links go to YouTube's oEmbed endpoint. Unlike the watch page (which
//   answers 200 even for videos that don't exist), it returns 404 for missing videos and playlists,
//   and it gives the real title and channel, which replace whatever the model wrote.
// - Every other link gets a HEAD request (GET if the server refuses HEAD), following up to 3 redirects.

import dns from "dns/promises";
import net from "net";
import type { GeneratedResource } from "./aiResources";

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

  const request = async (url: string, init: RequestInit): Promise<Response | null> => {
    if (!budget.take()) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), LINK_CHECK_LIMITS.timeoutMs);
    try {
      return await fetchImpl(url, { ...init, signal: controller.signal });
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  const checkYouTube = async (resource: GeneratedResource, oembedUrl: string): Promise<CheckedResource | null> => {
    const response = await request(oembedUrl, { headers: { Accept: "application/json" } });
    if (!response) return null;
    // 401: the video exists but its owner turned off embedding. It still plays on YouTube.
    if (response.status === 401) {
      await discardBody(response);
      return { ...resource, author: null, thumbnail: null };
    }
    if (!response.ok) {
      await discardBody(response);
      return null;
    }
    const info = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    const thumbnail = cleanText(info?.thumbnail_url, 500);
    return {
      ...resource,
      title: cleanText(info?.title, 300) ?? resource.title,
      author: cleanText(info?.author_name, 200),
      thumbnail: thumbnail?.startsWith("https://") ? thumbnail : null,
    };
  };

  const checkPage = async (resource: GeneratedResource): Promise<CheckedResource | null> => {
    let current: URL;
    try {
      current = new URL(resource.url);
    } catch {
      return null;
    }

    for (let hop = 0; hop <= LINK_CHECK_LIMITS.maxRedirects; hop++) {
      if (!(await isPublicHttpUrl(current, checkDns))) return null;

      let response = await request(current.toString(), { method: "HEAD", redirect: "manual", headers: BROWSER_HEADERS });
      if (response && (response.status === 405 || response.status === 501)) {
        await discardBody(response);
        response = await request(current.toString(), { method: "GET", redirect: "manual", headers: BROWSER_HEADERS });
      }
      if (!response) return null;

      const { status } = response;
      const location = response.headers.get("location");
      await discardBody(response);

      if (status >= 300 && status < 400) {
        if (!location) return null;
        try {
          current = new URL(location, current);
        } catch {
          return null;
        }
        continue;
      }
      return isReachableStatus(status) ? { ...resource, author: null, thumbnail: null } : null;
    }
    return null;
  };

  const checked = await mapWithConcurrency(resources, LINK_CHECK_LIMITS.concurrency, (resource) => {
    const oembedUrl = youtubeOEmbedUrl(resource.url);
    return oembedUrl ? checkYouTube(resource, oembedUrl) : checkPage(resource);
  });
  return checked.filter((resource): resource is CheckedResource => resource !== null);
};
