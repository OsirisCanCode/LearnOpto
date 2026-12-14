import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import prisma from "../lib/prisma";
import { authConfig, isAdminEmail } from "../config/security";
import { clearAuthCookie } from "../utils/authSession";

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
  isAdmin: boolean;
}

export interface AuthenticatedRequest extends Request {
  userId?: string;
  authUser?: SessionUser;
  /** Set by optionalAuth when a cookie was present but its account is suspended. */
  sessionSuspended?: boolean;
}

type TokenClaims = { userId: string; tokenVersion: number };

/** Reads a valid session cookie. Only HS256 tokens signed with our secret are accepted. */
const readTokenClaims = (req: Request): TokenClaims | null => {
  const token = req.cookies?.token;
  if (typeof token !== "string" || !token) return null;
  try {
    const decoded = jwt.verify(token, authConfig.jwtSecret, { algorithms: ["HS256"] }) as {
      userId?: unknown;
      tv?: unknown;
    };
    if (typeof decoded.userId !== "string") return null;
    const tokenVersion = decoded.tv === undefined ? 0 : decoded.tv;
    if (typeof tokenVersion !== "number" || !Number.isInteger(tokenVersion)) return null;
    return { userId: decoded.userId, tokenVersion };
  } catch {
    return null;
  }
};

type SessionResult =
  | { status: "none" }
  | { status: "invalid" }
  | { status: "suspended" }
  | { status: "ok"; user: SessionUser };

/**
 * Validates the cookie against the database on every request, so deleted accounts, revoked
 * sessions (tokenVersion bumped) and suspended accounts are rejected immediately, and admin
 * rights always come from the current email + server allow-list, never from the token.
 */
const resolveSession = async (req: Request): Promise<SessionResult> => {
  const claims = readTokenClaims(req);
  if (!claims) return req.cookies?.token ? { status: "invalid" } : { status: "none" };

  const user = await prisma.user.findUnique({
    where: { id: claims.userId },
    select: { id: true, email: true, name: true, image: true, tokenVersion: true, blockedAt: true },
  });
  if (!user || user.tokenVersion !== claims.tokenVersion) return { status: "invalid" };
  if (user.blockedAt) return { status: "suspended" };

  return {
    status: "ok",
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      image: user.image,
      isAdmin: isAdminEmail(user.email),
    },
  };
};

export const requireAuth = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const session = await resolveSession(req);
  if (session.status === "suspended") {
    clearAuthCookie(res);
    res.status(403).json({ error: "This account has been suspended.", code: "ACCOUNT_SUSPENDED" });
    return;
  }
  if (session.status !== "ok") {
    if (session.status === "invalid") clearAuthCookie(res);
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  req.userId = session.user.id;
  req.authUser = session.user;
  next();
};

/** Attaches the session user when one is valid, but never rejects the request. */
export const optionalAuth = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const session = await resolveSession(req);
  if (session.status === "ok") {
    req.userId = session.user.id;
    req.authUser = session.user;
  } else if (session.status !== "none") {
    clearAuthCookie(res);
    req.sessionSuspended = session.status === "suspended";
  }
  next();
};

/**
 * Must run after requireAuth. Non-admins get the same 404 as an unknown API route, so the admin
 * API does not reveal that it exists.
 */
export const requireAdmin = (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
  if (!req.authUser?.isAdmin) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.setHeader("Cache-Control", "no-store");
  next();
};
