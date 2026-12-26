import crypto from "node:crypto";

const DIGEST_PURPOSE = "digest-unsubscribe";

const signDigestPayload = (userId: string, secret: string): string => {
  const payload = Buffer.from(`${DIGEST_PURPOSE}:${userId}`, "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
};

/**
 * Generates a stateless, non-expiring HMAC-SHA256 token scoped strictly to unsubscribing
 * a single user from the weekly LearnOpto digest.
 */
export const createDigestUnsubscribeToken = (userId: string, secret: string): string => {
  if (!userId || !secret) {
    throw new Error("userId and secret are required to sign an unsubscribe token");
  }
  return signDigestPayload(userId, secret);
};

/** Verifies an unsubscribe token with constant-time comparison and returns the userId or null. */
export const verifyDigestUnsubscribeToken = (token: unknown, secret: string): string | null => {
  if (typeof token !== "string" || !secret) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const expectedSig = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  let decoded: string;
  try {
    decoded = Buffer.from(payload, "base64url").toString("utf8");
  } catch {
    return null;
  }

  const prefix = `${DIGEST_PURPOSE}:`;
  if (!decoded.startsWith(prefix)) return null;
  const userId = decoded.slice(prefix.length).trim();
  return userId.length > 0 && userId.length <= 128 ? userId : null;
};
