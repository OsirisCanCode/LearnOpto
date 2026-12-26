import type { NextFunction, Request, Response } from "express";
import { env } from "cloudflare:workers";
import { AuthenticatedRequest } from "./authMiddleware";

// Cloudflare's Rate Limiting binding counts requests across all isolates in a location,
// unlike an in-memory counter, which each Worker isolate would keep separately.
// Limits and periods are set in wrangler.jsonc.
type LimiterName = "RL_GLOBAL" | "RL_SEARCH" | "RL_RECOMMEND" | "RL_EMAIL";

export const getClientIp = (req: Request): string => {
  const header = req.headers["cf-connecting-ip"];
  if (typeof header === "string" && header) return header;
  return req.ip || req.socket?.remoteAddress || "unknown";
};

const createLimiter =
  (name: LimiterName, message: string, keyFor: (req: Request) => string = getClientIp) =>
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const binding = (env as unknown as Cloudflare.Env)[name];
    if (!binding) {
      next();
      return;
    }

    try {
      const { success } = await binding.limit({ key: `${name}:${keyFor(req)}` });
      if (!success) {
        res.status(429).json({ error: message });
        return;
      }
    } catch (error) {
      // Fail open: a limiter outage must not take the API down.
      console.error(`Rate limiter ${name} failed:`, error);
    }
    next();
  };

const userOrIp = (req: Request): string => {
  const userId = (req as AuthenticatedRequest).userId;
  return userId ? `user:${userId}` : `ip:${getClientIp(req)}`;
};

export const globalApiLimiter = createLimiter("RL_GLOBAL", "Too many requests, please try again later");
export const geminiSearchRateLimiter = createLimiter("RL_SEARCH", "Too many search requests, please try again later", userOrIp);
export const recommendationRateLimiter = createLimiter(
  "RL_RECOMMEND",
  "Too many recommendation requests, please try again later",
  userOrIp
);
export const emailRateLimiter = createLimiter(
  "RL_EMAIL",
  "Too many email requests, please wait a minute before trying again",
  userOrIp
);
