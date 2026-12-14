// Pure helpers for turning the model's text output into safe resource records (unit-tested).

export const RESOURCE_TYPES = ["video", "podcast", "course", "article", "documentation"] as const;
export type ResourceType = (typeof RESOURCE_TYPES)[number];

export type GeneratedResource = {
  title: string;
  description: string | null;
  url: string;
  type: ResourceType;
};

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
  };
};

/** Normalise, drop unsafe entries, and de-duplicate by URL. */
export const parseGeneratedResources = (text: string | undefined | null): GeneratedResource[] | null => {
  const raw = extractJsonArray(text);
  if (!raw) return null;
  const seen = new Set<string>();
  const results: GeneratedResource[] = [];
  for (const entry of raw) {
    const resource = normalizeGeneratedResource(entry);
    if (!resource || seen.has(resource.url)) continue;
    seen.add(resource.url);
    results.push(resource);
  }
  return results;
};
