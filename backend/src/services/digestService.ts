import prisma from "../lib/prisma";
import { appConfig, authConfig } from "../config/security";
import { computeInterests, fallbackSuggestions } from "./recommendationEngine";
import {
  sendWeeklyDigestBatch,
  type DigestSavedItem,
  type DigestTopicItem,
  type WeeklyDigestRecipient,
} from "./emailService";
import { buildDigestContent as planDigestContent } from "./digestContent";
import { createDigestUnsubscribeToken } from "../utils/unsubscribeToken";

const DIGEST_COOLDOWN_MS = 6 * 24 * 60 * 60 * 1000;
const DIGEST_BATCH_LIMIT = 100;

export const buildDigestContent = (input: {
  cachedTopics: unknown;
  recentSearches: { query: string; createdAt: Date }[];
  savedResources: DigestSavedItem[];
}): { suggestedTopics: DigestTopicItem[]; savedResources: DigestSavedItem[] } =>
  planDigestContent(input, (searches) => {
    const interests = computeInterests(searches);
    const alreadySearched = Array.from(new Set(searches.map((s) => s.query.trim())));
    return fallbackSuggestions(interests, alreadySearched)
      .slice(0, 3)
      .map((t) => ({ topic: t.topic, reason: t.reason }));
  });

export const buildDigestRecipient = (user: {
  id: string;
  email: string;
  name: string | null;
  recommendation: { topics: unknown } | null;
  searches: { query: string; createdAt: Date }[];
  savedResources: DigestSavedItem[];
}): WeeklyDigestRecipient | null => {
  const { suggestedTopics, savedResources } = buildDigestContent({
    cachedTopics: user.recommendation?.topics ?? null,
    recentSearches: user.searches,
    savedResources: user.savedResources,
  });

  if (suggestedTopics.length === 0 && savedResources.length === 0) {
    return null;
  }

  const token = createDigestUnsubscribeToken(user.id, authConfig.jwtSecret);
  const encodedToken = encodeURIComponent(token);

  return {
    toEmail: user.email,
    userName: user.name || undefined,
    unsubscribeUrl: `${appConfig.frontendUrl}/unsubscribe?token=${encodedToken}`,
    apiUnsubscribeUrl: `${appConfig.frontendUrl}/api/user/digest/unsubscribe?token=${encodedToken}`,
    suggestedTopics,
    savedResources,
  };
};

/**
 * Finds opted-in, non-suspended learners who have not received a digest in the last 6 days
 * and sends a weekly "Learn Next" study digest via Resend's batch API.
 */
export const runWeeklyDigestJob = async (
  now: Date = new Date()
): Promise<{ eligible: number; sent: number; failed: number; dryRun: boolean }> => {
  const cutoff = new Date(now.getTime() - DIGEST_COOLDOWN_MS);
  const users = await prisma.user.findMany({
    where: {
      blockedAt: null,
      preferences: {
        is: {
          weeklyDigestEnabled: true,
          OR: [{ digestLastSentAt: null }, { digestLastSentAt: { lt: cutoff } }],
        },
      },
    },
    take: DIGEST_BATCH_LIMIT,
    select: {
      id: true,
      email: true,
      name: true,
      recommendation: { select: { topics: true } },
      searches: {
        orderBy: { createdAt: "desc" },
        take: 25,
        select: { query: true, createdAt: true },
      },
      savedResources: {
        orderBy: { createdAt: "desc" },
        take: 4,
        select: { title: true, url: true, type: true },
      },
    },
  });

  const entries = users
    .map((user) => ({ userId: user.id, recipient: buildDigestRecipient(user) }))
    .filter((entry): entry is { userId: string; recipient: WeeklyDigestRecipient } => entry.recipient !== null);

  if (entries.length === 0) {
    return { eligible: 0, sent: 0, failed: 0, dryRun: false };
  }

  const result = await sendWeeklyDigestBatch(entries.map((e) => e.recipient));
  if (result.sent > 0) {
    await prisma.userPreference.updateMany({
      where: { userId: { in: entries.map((e) => e.userId) } },
      data: { digestLastSentAt: now },
    });
  }

  return { eligible: entries.length, ...result };
};
