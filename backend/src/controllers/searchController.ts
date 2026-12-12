import { Response } from "express";
import dns from "dns/promises";
import net from "net";
import prisma from "../lib/prisma";
import { runInBackground } from "../lib/background";
import { geminiKeyManager } from "../lib/geminiKeyManager";
import { AuthenticatedRequest } from "../middleware/authMiddleware";
import { searchQuotaConfig } from "../config/security";
import { schemas, sendValidationError, validateBody } from "../utils/requestValidation";
import { GeneratedResource, parseGeneratedResources } from "../services/aiResources";

type SearchRequest = {
  topic: string;
};

const urlValidationConfig = {
  timeoutMs: 3500,
  maxRedirects: 3,
};

const startOfUtcDay = (date: Date): Date => {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
};

const nextUtcDay = (date: Date): Date => {
  const next = startOfUtcDay(date);
  next.setUTCDate(next.getUTCDate() + 1);
  return next;
};

const consumeDailySearchQuota = async (
  userId: string
): Promise<
  | { allowed: true }
  | { allowed: false; reason: "missing-user" }
  | { allowed: false; reason: "quota"; used: number; quota: number; resetAt: Date }
> => {
  const now = new Date();
  const today = startOfUtcDay(now);

  await prisma.user.updateMany({
    where: {
      id: userId,
      OR: [{ dailySearchDate: null }, { dailySearchDate: { lt: today } }],
    },
    data: {
      dailySearchCount: 0,
      dailySearchDate: today,
    },
  });

  const quotaUpdate = await prisma.user.updateMany({
    where: {
      id: userId,
      dailySearchCount: { lt: searchQuotaConfig.dailyQuota },
    },
    data: {
      dailySearchCount: { increment: 1 },
      dailySearchDate: today,
      totalGeminiRequests: { increment: 1 },
      searchCount: { increment: 1 },
    },
  });

  if (quotaUpdate.count > 0) {
    return { allowed: true };
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { dailySearchCount: true },
  });

  if (!user) {
    return { allowed: false, reason: "missing-user" };
  }

  return {
    allowed: false,
    reason: "quota",
    used: user.dailySearchCount,
    quota: searchQuotaConfig.dailyQuota,
    resetAt: nextUtcDay(now),
  };
};

// Give back a reserved search when the AI step fails, so errors don't burn the daily quota.
const refundDailySearchQuota = async (userId: string): Promise<void> => {
  await prisma.user.updateMany({
    where: { id: userId, dailySearchCount: { gt: 0 } },
    data: {
      dailySearchCount: { decrement: 1 },
      searchCount: { decrement: 1 },
    },
  });
};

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

const isPublicHttpUrl = async (url: URL): Promise<boolean> => {
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  const hostname = getHostnameForNetworkCheck(url.hostname);
  if (isBlockedHostname(hostname)) return false;

  const literalIpVersion = net.isIP(hostname);
  if (literalIpVersion) {
    return !isBlockedNetworkAddress(hostname);
  }

  const addresses = await resolveHostAddresses(hostname);
  return addresses.length > 0 && addresses.every((address) => !isBlockedNetworkAddress(address));
};

const fetchUrlHeaders = async (
  url: URL,
  method: "HEAD" | "GET"
): Promise<globalThis.Response | null> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), urlValidationConfig.timeoutMs);

  try {
    return await fetch(url.toString(), {
      method,
      signal: controller.signal,
      redirect: "manual",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
};

// Helper to validate URL existence via HEAD/GET request with timeout
const isUrlResolvable = async (urlStr: string): Promise<boolean> => {
  try {
    let currentUrl = new URL(urlStr);

    for (let redirectCount = 0; redirectCount <= urlValidationConfig.maxRedirects; redirectCount++) {
      if (!(await isPublicHttpUrl(currentUrl))) return false;

      let response = await fetchUrlHeaders(currentUrl, "HEAD");
      if (!response || response.status === 405) {
        response = await fetchUrlHeaders(currentUrl, "GET");
      }
      if (!response) return false;

      const status = response.status;
      const redirectLocation = response.headers.get("location");
      await response.body?.cancel().catch(() => undefined);

      if (status >= 300 && status < 400) {
        if (!redirectLocation) return false;
        currentUrl = new URL(redirectLocation, currentUrl);
        continue;
      }

      return status >= 200 && status < 400;
    }

    return false;
  } catch {
    return false;
  }
};

export const searchResources = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  let reservedFor: string | null = null;
  try {
    const validation = validateBody<SearchRequest>(req.body, schemas.search);
    if (!validation.ok) {
      sendValidationError(res, validation.errors);
      return;
    }

    const { topic } = validation.value;
    const userId = req.userId;

    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const quota = await consumeDailySearchQuota(userId);
    if (quota.allowed) reservedFor = userId;
    if (!quota.allowed) {
      if (quota.reason === "missing-user") {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }

      res.status(429).json({
        error: "Daily search quota reached",
        quota: quota.quota,
        used: quota.used,
        resetAt: quota.resetAt.toISOString(),
      });
      return;
    }

    // Fetch user format preferences if set
    let preferredFormatsHint = "";
    const userPref = await prisma.userPreference.findUnique({ where: { userId } });
    if (userPref && Array.isArray(userPref.preferredSources) && (userPref.preferredSources as string[]).length > 0) {
      preferredFormatsHint = `The user prefers learning resources in the following formats: ${(userPref.preferredSources as string[]).join(", ")}. Prioritize these preferred formats.`;
    }

    // Call Gemini API to generate resources (request 6 to 8 items to account for validation filtering)
    const prompt = `You are an expert learning resource curator. The user wants to learn about: "${topic}".
${preferredFormatsHint}

Find 6 to 8 real, currently live learning resources across a mix of formats (YouTube videos, podcast episodes, articles, documentation and courses).

Rules:
- Every URL must be real, accurate, and currently live — never construct, guess, or recall a fake URL from memory.
- Prefer official/canonical sources (official documentation, official YouTube channels, well-known platforms like MDN, Coursera, freeCodeCamp, etc.).
- If you cannot find a real, verifiable resource for a slot, return fewer items rather than inventing one.

Return the result strictly as a JSON array of objects with the following keys:
- title: String
- description: String
- url: String
- type: String (exactly one of: 'video', 'podcast', 'course', 'article', 'documentation')

Do not include any markdown formatting or extra conversational text, output only the raw JSON array.`;

    let generatedResources: GeneratedResource[] | null = null;
    try {
      const response = await geminiKeyManager.generateContent(prompt, "gemini-2.5-flash");
      generatedResources = parseGeneratedResources(response.text);
      if (!generatedResources) {
        console.error("Failed to parse Gemini response:", String(response.text ?? "").slice(0, 500));
      }
    } catch (error) {
      console.error("Gemini request failed:", error);
    }

    if (!generatedResources || generatedResources.length === 0) {
      reservedFor = null;
      await refundDailySearchQuota(userId).catch((error) => console.error("Quota refund failed:", error));
      res.status(502).json({
        error: generatedResources
          ? "No learning resources were found for that topic. Try rephrasing it."
          : "The AI service didn't respond properly. Please try again — this search wasn't counted.",
      });
      return;
    }

    // Option A: Validate each URL concurrently to filter out hallucinated/broken links
    const validationResults = await Promise.all(
      generatedResources.map(async (r) => {
        const valid = await isUrlResolvable(r.url);
        return valid ? r : null;
      })
    );

    // Keep valid resources, fallback to raw list if strict validation filtered out everything
    let validResources = validationResults.filter((r): r is GeneratedResource => r !== null);
    if (validResources.length === 0 && generatedResources.length > 0) {
      validResources = generatedResources.slice(0, 6);
    }

    // Map and store in Database
    const searchHistory = await prisma.searchHistory.create({
      data: {
        query: topic,
        userId: userId,
        resources: {
          create: validResources.map((r) => ({
            title: r.title,
            description: r.description,
            url: r.url,
            type: r.type,
            source: "gemini",
          })),
        },
      },
      include: {
        resources: true,
      },
    });

    // Increment analytics non-blockingly
    runInBackground(
      "analytics:search",
      prisma.userAnalytics.upsert({
        where: { userId },
        update: {
          totalSearches: { increment: 1 },
          lastActivity: new Date(),
        },
        create: {
          userId,
          totalSearches: 1,
          lastActivity: new Date(),
        },
      })
    );

    reservedFor = null;
    res.status(200).json({ searchId: searchHistory.id, resources: searchHistory.resources });
  } catch (error) {
    console.error("Error in searchResources:", error);
    if (reservedFor) {
      await refundDailySearchQuota(reservedFor).catch((refundError) => console.error("Quota refund failed:", refundError));
    }
    res.status(500).json({ error: "Internal server error" });
  }
};

export const getHistory = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.userId;

    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    // Scope to the authenticated user strictly
    // Bounded: the dashboard shows recent searches, and an unbounded query grows with every search.
    const requested = Number.parseInt(String(req.query.limit ?? ""), 10);
    const limit = Number.isFinite(requested) && requested > 0 ? Math.min(requested, 100) : 30;
    const history = await prisma.searchHistory.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: limit,
      include: {
        resources: { orderBy: { createdAt: "asc" } },
      },
    });

    res.status(200).json({ history });
  } catch (error) {
    console.error("Error fetching history:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

// New endpoints for ownership validation examples
export const deleteHistoryItem = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.userId;
    const id = req.params.id as string;

    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const deleted = await prisma.searchHistory.deleteMany({
      where: { id, userId },
    });

    if (deleted.count === 0) {
      res.status(404).json({ error: "Search history not found or unauthorized" });
      return;
    }

    res.status(200).json({ success: true, message: "Deleted successfully" });
  } catch (error) {
    console.error("Error deleting history:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};
