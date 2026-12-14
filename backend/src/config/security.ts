import type { CookieOptions } from "express";

const parsePositiveInt = (name: string, fallback: number): number => {
  const raw = process.env[name];
  if (!raw) return fallback;

  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const parseBoolean = (name: string, fallback: boolean): boolean => {
  const raw = process.env[name];
  if (!raw) return fallback;

  return ["1", "true", "yes", "on"].includes(raw.toLowerCase());
};

const parseSizeLimit = (name: string, fallback: string): string => {
  const raw = process.env[name];
  if (!raw) return fallback;

  const normalized = raw.trim().toLowerCase();
  return /^\d+(b|kb|mb)?$/.test(normalized) ? normalized : fallback;
};

// The frontend and API are served from the same origin, so the auth cookie is first-party and
// "lax" works everywhere (and blocks cross-site form CSRF). Override with AUTH_COOKIE_SAME_SITE.
const parseSameSite = (value?: string): CookieOptions["sameSite"] => {
  const normalized = value?.toLowerCase();
  if (normalized === "strict" || normalized === "lax" || normalized === "none") {
    return normalized as CookieOptions["sameSite"];
  }
  return "lax";
};

const parseUrl = (value: string, name: string): string => {
  try {
    const url = new URL(value);
    if (process.env.NODE_ENV === "production" && url.protocol !== "https:") {
      throw new Error(`${name} must use HTTPS in production`);
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new Error(`${name} must use HTTP or HTTPS`);
    }
    return url.toString();
  } catch (error) {
    throw new Error(`Invalid ${name}: ${(error as Error).message}`);
  }
};

const parseOrigin = (value: string, name: string): string => {
  try {
    const url = new URL(value);
    if (process.env.NODE_ENV === "production" && url.protocol !== "https:") {
      throw new Error(`${name} must use HTTPS in production`);
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new Error(`${name} must use HTTP or HTTPS`);
    }
    return url.origin;
  } catch (error) {
    throw new Error(`Invalid ${name}: ${(error as Error).message}`);
  }
};

const parseOriginList = (raw: string): string[] => {
  return raw
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
    .map((origin) => {
      const parsed = new URL(origin);
      return parsed.origin;
    });
};

const frontendUrl = parseOrigin(process.env.FRONTEND_URL || "http://localhost:8080", "FRONTEND_URL");
const authCookieSameSite = parseSameSite(process.env.AUTH_COOKIE_SAME_SITE);
const authCookieSecure = parseBoolean("AUTH_COOKIE_SECURE", process.env.NODE_ENV === "production");

const rawAllowedOrigins = process.env.ALLOWED_ORIGINS
  ? parseOriginList(process.env.ALLOWED_ORIGINS)
  : [];

// Local dev origins are only trusted outside production, so a page on someone's localhost can
// never make credentialed calls to the live API or become an OAuth return URL.
const developmentOrigins =
  process.env.NODE_ENV === "production"
    ? []
    : ["http://localhost:8080", "http://127.0.0.1:8080", "http://localhost:3000", "http://localhost:8787"];

const allowedOrigins = Array.from(new Set([frontendUrl, ...rawAllowedOrigins, ...developmentOrigins]));

export const authConfig = {
  jwtSecret: process.env.JWT_SECRET || "",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
  cookieOptions: {
    httpOnly: true,
    secure: authCookieSecure,
    sameSite: authCookieSameSite,
    domain: process.env.AUTH_COOKIE_DOMAIN || undefined,
  } satisfies CookieOptions,
  cookieMaxAgeMs: parsePositiveInt("AUTH_COOKIE_MAX_AGE_MS", 7 * 24 * 60 * 60 * 1000),
  oauthStateTtlMs: parsePositiveInt("OAUTH_STATE_TTL_MS", 5 * 60 * 1000),
};

export const appConfig = {
  frontendUrl,
  allowedOrigins,
  jsonBodyLimit: parseSizeLimit("JSON_BODY_LIMIT", "32kb"),
  googleRedirectUri: parseUrl(
    process.env.GOOGLE_REDIRECT_URI || "http://localhost:3000/api/auth/google/callback",
    "GOOGLE_REDIRECT_URI"
  ),
  githubRedirectUri: parseUrl(
    process.env.GITHUB_REDIRECT_URI || "http://localhost:3000/api/auth/github/callback",
    "GITHUB_REDIRECT_URI"
  ),
};

export const recommendationConfig = {
  // How long AI topic suggestions are reused before regenerating (unless search topics change).
  cacheTtlMs: parsePositiveInt("RECOMMENDATION_CACHE_TTL_MS", 12 * 60 * 60 * 1000),
};

export const searchQuotaConfig = {
  dailyQuota: parsePositiveInt(
    "GEMINI_DAILY_SEARCH_QUOTA",
    parsePositiveInt("SEARCH_DAILY_QUOTA", 25)
  ),
};



// Admins are defined only by this server-side allow-list of verified sign-in emails
// (ADMIN_EMAILS, comma-separated, stored as a Cloudflare secret). Unset means no admins.
const adminEmails = new Set(
  (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter((email) => email.includes("@"))
);

export const isAdminEmail = (email: string | null | undefined): boolean =>
  typeof email === "string" && adminEmails.has(email.trim().toLowerCase());
