import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { authConfig } from "../config/security";

export interface AuthenticatedRequest extends Request {
  userId?: string;
}

/** Returns the user id from a valid session cookie, or null. Only HS256 tokens are accepted. */
const readUserId = (req: Request): string | null => {
  const token = req.cookies?.token;
  if (typeof token !== "string" || !token) return null;
  try {
    const decoded = jwt.verify(token, authConfig.jwtSecret, { algorithms: ["HS256"] }) as { userId?: unknown };
    return typeof decoded.userId === "string" ? decoded.userId : null;
  } catch {
    return null;
  }
};

export const requireAuth = (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
  const userId = readUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  req.userId = userId;
  next();
};

/** Attaches req.userId when a valid session exists, but never rejects the request. */
export const optionalAuth = (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
  req.userId = readUserId(req) ?? undefined;
  next();
};
