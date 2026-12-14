import { Response } from "express";
import prisma from "../lib/prisma";
import { geminiKeyManager } from "../lib/geminiKeyManager";
import { AuthenticatedRequest } from "../middleware/authMiddleware";
import { recommendationConfig } from "../config/security";
import {
  buildSuggestionPrompt,
  computeInterests,
  fallbackSuggestions,
  interestSignature,
  normalizeTopic,
  parseSuggestions,
  rankResources,
  SuggestedTopic,
  tokenize,
} from "../services/recommendationEngine";

const HISTORY_WINDOW = 100;
const CANDIDATE_LIMIT = 150;

type SuggestionSource = "ai" | "fallback" | "cache";

const getSuggestedTopics = async (
  userId: string,
  interests: ReturnType<typeof computeInterests>,
  alreadySearched: string[],
  forceRefresh: boolean
): Promise<{ topics: SuggestedTopic[]; source: SuggestionSource; generatedAt: Date }> => {
  const signature = interestSignature(interests);
  const cached = await prisma.userRecommendation.findUnique({ where: { userId } });
  const fresh =
    cached &&
    cached.signature === signature &&
    Date.now() - cached.generatedAt.getTime() < recommendationConfig.cacheTtlMs;

  if (cached && fresh && !forceRefresh) {
    return { topics: cached.topics as SuggestedTopic[], source: "cache", generatedAt: cached.generatedAt };
  }

  let topics: SuggestedTopic[] = [];
  let source: SuggestionSource = "ai";
  try {
    const response = await geminiKeyManager.generateContent(
      buildSuggestionPrompt(interests, alreadySearched),
      "gemini-2.5-flash"
    );
    topics = parseSuggestions(response.text || "", interests, alreadySearched);
  } catch (error) {
    console.error("Recommendation AI call failed:", error);
  }

  if (topics.length === 0) {
    topics = fallbackSuggestions(interests, alreadySearched);
    source = "fallback";
  }

  const generatedAt = new Date();
  // Only cache AI results, so a temporary AI outage doesn't pin fallback topics for hours.
  if (source === "ai") {
    await prisma.userRecommendation.upsert({
      where: { userId },
      update: { topics, signature, generatedAt },
      create: { userId, topics, signature, generatedAt },
    });
  }

  return { topics, source, generatedAt };
};

/**
 * Popular topics across LearnOpto in the last 30 days. A topic is only shown once at least
 * TRENDING_MIN_USERS different people searched it, so one person's (possibly personal) query
 * is never displayed to everyone else.
 */
const TRENDING_MIN_USERS = 2;

const getTrendingTopics = async (): Promise<{ topic: string; searches: number }[]> => {
  const since = new Date(Date.now() - 30 * 86_400_000);
  const rows = await prisma.searchHistory.groupBy({
    by: ["query", "userId"],
    where: { createdAt: { gte: since } },
    _count: { query: true },
    orderBy: { _count: { query: "desc" } },
    take: 500,
  });

  const byTopic = new Map<string, { topic: string; searches: number; users: Set<string> }>();
  for (const row of rows) {
    const key = normalizeTopic(row.query);
    if (!key || key.length > 60) continue;
    const entry = byTopic.get(key) ?? { topic: row.query.trim(), searches: 0, users: new Set<string>() };
    entry.searches += row._count.query;
    entry.users.add(row.userId);
    byTopic.set(key, entry);
  }

  return Array.from(byTopic.values())
    .filter((entry) => entry.users.size >= TRENDING_MIN_USERS)
    .sort((a, b) => b.users.size - a.users.size || b.searches - a.searches)
    .slice(0, 8)
    .map(({ topic, searches }) => ({ topic, searches }));
};

/**
 * GET /api/recommendations
 * Personalised recommendations from the user's own search history:
 *  - interests: their top topics, recency-weighted
 *  - suggestedTopics: what to learn next (Gemini, cached per interest set; heuristic fallback)
 *  - resources: links other learners got for similar searches, ranked by relevance + popularity
 *  - trending: popular topics across LearnOpto (always included; the only signal for new users)
 */
export const getRecommendations = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.userId;
    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";

    const [searches, saved, ownResourceUrls, trending] = await Promise.all([
      prisma.searchHistory.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: HISTORY_WINDOW,
        select: { query: true, createdAt: true },
      }),
      prisma.savedResource.findMany({ where: { userId }, select: { url: true } }),
      prisma.searchResource.findMany({
        where: { search: { userId } },
        orderBy: { createdAt: "desc" },
        take: 500,
        select: { url: true },
      }),
      getTrendingTopics(),
    ]);

    const interests = computeInterests(searches);

    if (interests.length === 0) {
      res.status(200).json({
        interests: [],
        suggestedTopics: [],
        resources: [],
        trending,
        source: "none",
        generatedAt: new Date().toISOString(),
      });
      return;
    }

    const alreadySearched = Array.from(new Set(searches.map((search) => search.query.trim())));
    const tokens = Array.from(new Set(interests.flatMap((interest) => tokenize(interest.topic)))).slice(0, 12);

    const [suggestions, candidates] = await Promise.all([
      getSuggestedTopics(userId, interests, alreadySearched, forceRefresh),
      tokens.length === 0
        ? Promise.resolve([])
        : prisma.searchResource.findMany({
            where: {
              search: {
                userId: { not: userId },
                OR: tokens.map((token) => ({ query: { contains: token, mode: "insensitive" as const } })),
              },
            },
            orderBy: { createdAt: "desc" },
            take: CANDIDATE_LIMIT,
            select: {
              id: true,
              title: true,
              description: true,
              url: true,
              type: true,
              source: true,
              search: { select: { query: true } },
            },
          }),
    ]);

    const candidateUrls = Array.from(new Set(candidates.map((candidate) => candidate.url)));
    const popularity = new Map<string, number>();
    if (candidateUrls.length > 0) {
      const [saveCounts, clickCounts] = await Promise.all([
        prisma.savedResource.groupBy({ by: ["url"], where: { url: { in: candidateUrls } }, _count: { url: true } }),
        prisma.resourceInteraction.groupBy({
          by: ["resourceUrl"],
          where: { resourceUrl: { in: candidateUrls }, clicked: true },
          _count: { resourceUrl: true },
        }),
      ]);
      for (const row of saveCounts) popularity.set(row.url, (popularity.get(row.url) ?? 0) + row._count.url * 2);
      for (const row of clickCounts)
        popularity.set(row.resourceUrl, (popularity.get(row.resourceUrl) ?? 0) + row._count.resourceUrl);
    }

    const exclude = new Set([...saved.map((item) => item.url), ...ownResourceUrls.map((item) => item.url)]);
    const resources = rankResources(
      candidates.map(({ search, ...candidate }) => ({ ...candidate, query: search.query })),
      interests,
      popularity,
      exclude
    );

    res.status(200).json({
      interests,
      suggestedTopics: suggestions.topics,
      resources,
      trending: trending.filter(
        (item) => !alreadySearched.some((query) => normalizeTopic(query) === normalizeTopic(item.topic))
      ),
      source: suggestions.source,
      generatedAt: suggestions.generatedAt.toISOString(),
    });
  } catch (error) {
    console.error("Error building recommendations:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};
