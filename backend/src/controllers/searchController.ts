import { Response } from "express";
import prisma from "../lib/prisma";
import { runInBackground } from "../lib/background";
import { geminiKeyManager } from "../lib/geminiKeyManager";
import { AuthenticatedRequest } from "../middleware/authMiddleware";
import { searchQuotaConfig } from "../config/security";
import { nextUtcDay, startOfUtcDay } from "../utils/searchQuota";
import { schemas, sendValidationError, validateBody } from "../utils/requestValidation";
import { GeneratedResource, buildSearchPrompt, parseGeneratedResources, sortByGroup } from "../services/aiResources";
import { CheckedResource, LINK_CHECK_LIMITS, verifyResources } from "../services/linkCheck";

type SearchRequest = {
  topic: string;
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

    // The user's preferred formats get more of the 30 slots.
    const userPref = await prisma.userPreference.findUnique({ where: { userId } });
    const preferredFormats = Array.isArray(userPref?.preferredSources)
      ? (userPref.preferredSources as unknown[]).filter((value): value is string => typeof value === "string")
      : [];
    const prompt = buildSearchPrompt(topic, preferredFormats);

    let generatedResources: GeneratedResource[] | null = null;
    let geminiCalls = 1;
    try {
      const { response, attempts } = await geminiKeyManager.generateWithStats(prompt, "gemini-2.5-flash", {
        responseMimeType: "application/json",
      });
      geminiCalls = attempts;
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

    // Drop links that don't exist (models invent plausible-looking URLs, especially YouTube IDs).
    // Gemini retries on other keys used requests from the same per-search limit, so check with fewer.
    const dropped: string[] = [];
    let checkedResources: CheckedResource[] = await verifyResources(generatedResources, {
      topic,
      requestBudget: Math.max(10, LINK_CHECK_LIMITS.requestBudget - (geminiCalls - 1)),
      onDrop: (url, reason) => dropped.push(`${url} -> ${reason.slice(0, 120)}`),
    });
    // One line per search so link quality can be followed in the Worker logs (no user or topic in it).
    console.info(
      JSON.stringify({ linkCheck: { generated: generatedResources.length, kept: checkedResources.length, dropped } })
    );
    if (checkedResources.length === 0) {
      // Every check failed, which usually means the checks themselves couldn't run. Show the first
      // few unverified rather than nothing.
      console.warn(`Link check kept none of ${generatedResources.length} links for this search.`);
      checkedResources = generatedResources.slice(0, 6).map((r) => ({ ...r, author: null, thumbnail: null }));
    }
    const rankedResources = sortByGroup(checkedResources);

    const searchHistory = await prisma.searchHistory.create({
      data: {
        query: topic,
        userId: userId,
        resources: {
          createMany: {
            data: rankedResources.map((r, rank) => ({
              title: r.title,
              description: r.description,
              url: r.url,
              type: r.type,
              popularity: r.popularity,
              author: r.author,
              thumbnail: r.thumbnail,
              rank,
              source: "gemini",
            })),
          },
        },
      },
      include: {
        resources: { orderBy: [{ rank: "asc" }, { createdAt: "asc" }] },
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
        resources: { orderBy: [{ rank: "asc" }, { createdAt: "asc" }] },
      },
    });

    res.status(200).json({ history });
  } catch (error) {
    console.error("Error fetching history:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

// New endpoints for ownership validation examples
/**
 * Deletes every search (and its results) for the signed-in user, plus what was derived from them:
 * the cached "learn next" suggestions and the favourite topic in their stats.
 */
export const clearHistory = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const userId = req.userId;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  try {
    const [deleted] = await prisma.$transaction([
      prisma.searchHistory.deleteMany({ where: { userId } }),
      prisma.userRecommendation.deleteMany({ where: { userId } }),
      prisma.userAnalytics.updateMany({ where: { userId }, data: { favoriteTopic: null } }),
    ]);
    res.status(200).json({ success: true, deleted: deleted.count });
  } catch (error) {
    console.error("Error clearing history:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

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
