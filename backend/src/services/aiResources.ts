// Pure helpers for turning the model's text output into safe resource records (unit-tested).

export const RESOURCE_TYPES = ["video", "podcast", "course", "article", "documentation"] as const;
export type ResourceType = (typeof RESOURCE_TYPES)[number];

export type GeneratedResource = {
  title: string;
  description: string | null;
  url: string;
  type: ResourceType;
  /** Short label for why it ranks well, e.g. "2.2M views" or "4.7/5 (200k+ ratings)". */
  popularity: string | null;
};

/** Most resources one search returns (the original LearnOpto returned 30). */
export const MAX_RESOURCES = 30;
const MAX_POPULARITY_LENGTH = 40;

const TYPE_ALIASES: Record<string, ResourceType> = {
  video: "video",
  youtube: "video",
  "youtube video": "video",
  podcast: "podcast",
  audio: "podcast",
  episode: "podcast",
  course: "course",
  "online course": "course",
  article: "article",
  blog: "article",
  tutorial: "article",
  guide: "article",
  documentation: "documentation",
  docs: "documentation",
  "official documentation": "documentation",
  reference: "documentation",
};

/** Map whatever label the model used onto the five types the UI filters understand. */
export const normalizeResourceType = (value: unknown): ResourceType => {
  if (typeof value !== "string") return "article";
  return TYPE_ALIASES[value.trim().toLowerCase()] ?? "article";
};

/** Accept only absolute http(s) URLs without embedded credentials. */
export const toSafeHttpUrl = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (url.username || url.password || !url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
};

/**
 * Pull the JSON array out of a model response, tolerating code fences (```json / ```JSON / ```),
 * leading or trailing prose. Returns null when no array can be parsed.
 */
export const extractJsonArray = (text: string | undefined | null): unknown[] | null => {
  if (!text) return null;
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start === -1 || end <= start) return null;
  try {
    const parsed: unknown = JSON.parse(text.slice(start, end + 1));
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

export const normalizeGeneratedResource = (resource: unknown): GeneratedResource | null => {
  if (!resource || typeof resource !== "object") return null;
  const item = resource as Record<string, unknown>;

  const url = toSafeHttpUrl(item.url);
  if (!url) return null;

  return {
    title: typeof item.title === "string" && item.title.trim() ? item.title.trim().slice(0, 300) : "Untitled Resource",
    description:
      typeof item.description === "string" && item.description.trim() ? item.description.trim().slice(0, 2000) : null,
    url,
    type: normalizeResourceType(item.type),
    popularity: toPopularityLabel(item.popularity ?? item.views),
  };
};

const toPopularityLabel = (value: unknown): string | null => {
  if (typeof value === "number" && Number.isFinite(value)) value = value.toLocaleString("en-US");
  if (typeof value !== "string") return null;
  const label = value.replace(/\s+/g, " ").trim();
  if (!label) return null;
  return label.length > MAX_POPULARITY_LENGTH ? `${label.slice(0, MAX_POPULARITY_LENGTH - 1).trimEnd()}…` : label;
};

const PAID_COURSE_HOSTS = new Set([
  "udemy.com",
  "coursera.org",
  "pluralsight.com",
  "frontendmasters.com",
  "skillshare.com",
  "educative.io",
  "datacamp.com",
  "teamtreehouse.com",
  "codecademy.com",
]);

const PAID_LABEL_PATTERN = /\b(paid course|subscription required|pro only)\b|\$\s*\d+/i;

/** Whether a candidate course comes from a paid-only platform or explicitly states a price. */
export const isLikelyPaidCourse = (resource: Pick<GeneratedResource, "type" | "url" | "title" | "description" | "popularity">): boolean => {
  if (resource.type !== "course") return false;
  try {
    const parsed = new URL(resource.url);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (PAID_COURSE_HOSTS.has(host)) return true;
    if (host === "linkedin.com" && parsed.pathname.toLowerCase().startsWith("/learning")) return true;
  } catch {
    return true;
  }
  const combined = `${resource.title} ${resource.description ?? ""} ${resource.popularity ?? ""}`;
  return PAID_LABEL_PATTERN.test(combined);
};

/** Normalise, drop unsafe, paid-course, or duplicate entries, and keep at most MAX_RESOURCES. */
export const parseGeneratedResources = (text: string | undefined | null): GeneratedResource[] | null => {
  const raw = extractJsonArray(text);
  if (!raw) return null;
  const seen = new Set<string>();
  const results: GeneratedResource[] = [];
  for (const entry of raw) {
    const resource = normalizeGeneratedResource(entry);
    if (!resource || seen.has(resource.url) || isLikelyPaidCourse(resource)) continue;
    seen.add(resource.url);
    results.push(resource);
    if (results.length === MAX_RESOURCES) break;
  }
  return results;
};

// ---------------------------------------------------------------------------------------------
// The search prompt. It reproduces the original LearnOpto (Lovable) search: about 30 resources in
// four groups, YouTube first, each group ranked by popularity and relevance, each with a label.

export const SEARCH_GROUPS = ["video", "podcast", "documentation", "course"] as const;
export type SearchGroup = (typeof SEARCH_GROUPS)[number];

/** The original mix for 30 results. */
const DEFAULT_MIX: Record<SearchGroup, number> = { video: 9, podcast: 7, documentation: 7, course: 7 };

const groupOf = (type: string): SearchGroup | null => {
  const normalized = normalizeResourceType(type);
  if (normalized === "article") return "documentation";
  return (SEARCH_GROUPS as readonly string[]).includes(normalized) ? (normalized as SearchGroup) : null;
};

/**
 * How many of each format to ask for. With no preference (or every format preferred) this is the
 * original 9/7/7/7 mix; otherwise preferred formats get twice the weight of the others.
 */
export const planResourceMix = (preferredFormats: readonly string[] = []): Record<SearchGroup, number> => {
  const preferred = new Set(preferredFormats.map(groupOf).filter((g): g is SearchGroup => g !== null));
  if (preferred.size === 0 || preferred.size === SEARCH_GROUPS.length) return { ...DEFAULT_MIX };

  const weights = SEARCH_GROUPS.map((group) => (preferred.has(group) ? 2 : 1));
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  const exact = weights.map((w) => (MAX_RESOURCES * w) / totalWeight);
  const counts = exact.map(Math.floor);
  // Hand out the rounding remainder to the largest fractional parts so the total stays 30.
  let remainder = MAX_RESOURCES - counts.reduce((sum, c) => sum + c, 0);
  const byFraction = exact.map((value, index) => ({ index, fraction: value - Math.floor(value) })).sort((a, b) => b.fraction - a.fraction);
  for (const { index } of byFraction) {
    if (remainder-- <= 0) break;
    counts[index] += 1;
  }
  return Object.fromEntries(SEARCH_GROUPS.map((group, i) => [group, counts[i]])) as Record<SearchGroup, number>;
};

export const buildSearchPrompt = (topic: string, preferredFormats: readonly string[] = []): string => {
  const mix = planResourceMix(preferredFormats);
  return `You are LearnOpto, an expert curator of learning resources. The learner wants to learn: ${JSON.stringify(topic)}.

Return up to ${MAX_RESOURCES} of the best real learning resources for this topic, in this order:
1. ${mix.video} YouTube videos or playlists (type "video"): the most-watched and highest-rated, from well-known channels.
2. ${mix.podcast} podcast episodes (type "podcast"): specific episodes about this topic from established shows.
3. ${mix.documentation} documentation pages or written guides (type "documentation"): official documentation first, then well-known references and tutorials.
4. ${mix.course} free courses (type "course"): completely free courses and open curricula without paywalls, from platforms such as freeCodeCamp, The Odin Project, Full Stack Open, Harvard CS50, MIT OpenCourseWare, Khan Academy, Microsoft Learn, web.dev, MDN Curriculum, Google Developers, or Scrimba's free courses (no paid courses, subscriptions, or checkout-gated platforms like Udemy, Coursera, Pluralsight, or Frontend Masters).

Within each group, rank from best to worst by popularity (views, ratings, enrolments, GitHub stars) and by how well it teaches this topic. If you don't know enough real resources for a group, return fewer for that group; never invent one.

Rules:
- Only include resources that are free to read, watch, or take without a paywall or checkout page.
- Use only URLs you are confident are real and currently live, linking to the specific video, episode, page or course (not a search page, and not a homepage unless the homepage is the resource).
- YouTube links must be full watch or playlist URLs: https://www.youtube.com/watch?v=... or https://www.youtube.com/playlist?list=...
- No duplicates.

Return a JSON array. Each item is an object with:
- "title": the resource's real title
- "description": one sentence (at most 25 words) on what the learner gets from it
- "url": the full https URL
- "type": one of "video", "podcast", "documentation", "course"
- "popularity": a short label (at most 30 characters) showing why it ranks well, e.g. "2.2M views", "4.7/5 (200k+ ratings)", "Official documentation", "Top-rated episode", "40k+ GitHub stars". Give figures only when you are confident of them; otherwise use a short descriptive label.

Output only the JSON array.`;
};

/** Order results as the original did (videos, podcasts, docs, courses), keeping the model's ranking within each group. */
export const sortByGroup = <T extends { type: string }>(resources: readonly T[]): T[] => {
  const position = (type: string) => {
    const group = groupOf(type);
    return group === null ? SEARCH_GROUPS.length : SEARCH_GROUPS.indexOf(group);
  };
  return resources
    .map((resource, index) => ({ resource, index }))
    .sort((a, b) => position(a.resource.type) - position(b.resource.type) || a.index - b.index)
    .map(({ resource }) => resource);
};
