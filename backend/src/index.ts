import { httpServerHandler } from "cloudflare:node";

if (!process.env.JWT_SECRET) {
  throw new Error("FATAL: JWT_SECRET is not configured. Startup aborted.");
}

if (process.env.NODE_ENV === "production" && process.env.JWT_SECRET.length < 32) {
  throw new Error("FATAL: JWT_SECRET must be at least 32 characters in production.");
}

import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import authRoutes from "./routes/authRoutes";
import searchRoutes from "./routes/searchRoutes";
import resourceRoutes from "./routes/resourceRoutes";
import userRoutes from "./routes/userRoutes";
import recommendationRoutes from "./routes/recommendationRoutes";
import adminRoutes from "./routes/adminRoutes";
import { globalApiLimiter } from "./middleware/rateLimiters";
import { appConfig } from "./config/security";
import { prismaRequestScope } from "./lib/prisma";

const app = express();
const PORT = 3000;

// The frontend and API share one origin on Cloudflare; the client IP comes from CF-Connecting-IP.
app.disable("x-powered-by");
app.use(helmet());

app.get("/health", (_req, res) => {
  res.status(200).send("ok");
});

app.use("/api/", globalApiLimiter);

app.use(
  cors({
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean | string) => void) => {
      if (!origin) return callback(null, true);
      const cleaned = origin.replace(/\/+$/, "");
      if (appConfig.allowedOrigins.includes(cleaned)) {
        return callback(null, cleaned);
      }
      // Unknown origin: send no CORS headers so the browser blocks the response
      callback(null, false);
    },
    credentials: true,
  })
);

// CSRF defence in depth (the SameSite=Lax cookie already blocks most cross-site writes): a
// browser request that changes data must come from one of our own origins.
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
app.use("/api/", (req, res, next) => {
  if (SAFE_METHODS.has(req.method)) return next();
  const origin = req.headers.origin;
  if (origin && !appConfig.allowedOrigins.includes(origin.replace(/\/+$/, ""))) {
    res.status(403).json({ error: "Cross-site request blocked" });
    return;
  }
  next();
});

app.use(express.json({ limit: appConfig.jsonBodyLimit, strict: true }));
app.use(cookieParser());
// After body parsing, so every route handler runs inside the per-request database scope.
app.use(prismaRequestScope);

app.use("/api/auth", authRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/resources", resourceRoutes);
app.use("/api/user", userRoutes);
app.use("/api/recommendations", recommendationRoutes);
app.use("/api/admin", adminRoutes);

app.use("/api/", (_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// JSON errors for the API (body-parser failures would otherwise produce HTML error pages).
app.use((error: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  const err = error as { type?: string; status?: number; statusCode?: number };
  if (err?.type === "entity.parse.failed") {
    res.status(400).json({ error: "Request body must be valid JSON" });
    return;
  }
  if (err?.type === "entity.too.large") {
    res.status(413).json({ error: "Request body is too large" });
    return;
  }
  const status = err?.status ?? err?.statusCode;
  if (typeof status === "number" && status >= 400 && status < 500) {
    res.status(status).json({ error: "Bad request" });
    return;
  }
  console.error("Unhandled API error:", error);
  res.status(500).json({ error: "Internal server error" });
});

app.listen(PORT);

const apiHandler = httpServerHandler({ port: PORT });

type AssetEnv = { ASSETS: { fetch: (request: Request) => Promise<Response> } };

// Real page paths, written by the frontend build (scripts/prerender-seo.mjs). Loaded once per isolate.
let knownPages: Set<string> | null = null;
const loadKnownPages = async (env: AssetEnv, origin: string): Promise<Set<string>> => {
  if (knownPages) return knownPages;
  const res = await env.ASSETS.fetch(new Request(`${origin}/routes.json`));
  knownPages = new Set(res.ok ? ((await res.json()) as string[]) : []);
  return knownPages;
};

const appShell = async (url: URL, request: Request, env: AssetEnv): Promise<Response> =>
  env.ASSETS.fetch(new Request(`${url.origin}/`, { headers: request.headers }));

/**
 * Pages are static assets; this only decides the status. A real page without its own pre-rendered file
 * (the signed-in pages) gets the app shell. A path that isn't a real page still gets the app (which shows
 * "Page not found") but with HTTP 404, so search engines don't index it as a page.
 */
const servePage = async (request: Request, env: AssetEnv): Promise<Response> => {
  const url = new URL(request.url);
  // One address per page: /dashboard/ and //faq redirect to /dashboard and /faq.
  const path = url.pathname.replace(/\/+/g, "/").replace(/(.)\/$/, "$1");
  if (path !== url.pathname) {
    return Response.redirect(`${url.origin}${path}${url.search}`, 301);
  }

  const pages = await loadKnownPages(env, url.origin);
  if (pages.size === 0 || pages.has(path)) {
    const page = await env.ASSETS.fetch(request);
    if (page.status !== 404) return page;
    const shell = await appShell(url, request, env);
    const headers = new Headers(shell.headers);
    headers.set("Cache-Control", "no-cache");
    // Only the signed-in pages (/dashboard, /settings, /admin, /signup) have no pre-rendered file.
    headers.set("X-Robots-Tag", "noindex, nofollow");
    return new Response(request.method === "HEAD" ? null : shell.body, { status: 200, headers });
  }

  const shell = await appShell(url, request, env);
  const headers = new Headers(shell.headers);
  headers.set("Cache-Control", "no-store");
  headers.set("X-Robots-Tag", "noindex");
  return new Response(request.method === "HEAD" ? null : shell.body, { status: 404, headers });
};

export default {
  async fetch(request: Request, env: AssetEnv, ctx: ExecutionContext): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === "/health" || pathname.startsWith("/api/")) {
      return (apiHandler as unknown as ExportedHandler<AssetEnv>).fetch!(request as never, env, ctx);
    }
    return servePage(request, env);
  },
};
