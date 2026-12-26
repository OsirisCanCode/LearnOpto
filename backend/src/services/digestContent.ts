import type { DigestSavedItem, DigestTopicItem } from "./emailService";

/** Picks up to 3 cached/fallback topic suggestions and up to 4 recent saved resources for a digest. */
export const buildDigestContent = (
  input: {
    cachedTopics: unknown;
    recentSearches: { query: string; createdAt: Date }[];
    savedResources: DigestSavedItem[];
  },
  fallbackTopicBuilder?: (searches: { query: string; createdAt: Date }[]) => DigestTopicItem[]
): { suggestedTopics: DigestTopicItem[]; savedResources: DigestSavedItem[] } => {
  const cached = Array.isArray(input.cachedTopics)
    ? (input.cachedTopics as { topic?: unknown; reason?: unknown }[])
        .filter((t) => typeof t?.topic === "string" && t.topic.trim().length > 0)
        .slice(0, 3)
        .map((t) => ({ topic: String(t.topic).trim(), reason: typeof t.reason === "string" ? t.reason : null }))
    : [];

  let suggestedTopics: DigestTopicItem[] = cached;
  if (suggestedTopics.length === 0 && input.recentSearches.length > 0 && fallbackTopicBuilder) {
    suggestedTopics = fallbackTopicBuilder(input.recentSearches).slice(0, 3);
  }

  return {
    suggestedTopics,
    savedResources: input.savedResources.slice(0, 4),
  };
};
