import { Request, Response } from "express";
import prisma from "../lib/prisma";
import crypto from "crypto";
import { appConfig, authConfig, searchQuotaConfig } from "../config/security";
import { clearAuthCookie, setAuthCookie, signAuthToken } from "../utils/authSession";
import { TemporaryStore } from "../utils/temporaryStore";
import { sendLoginAlertEmail, sendSessionsRevokedEmail, sendWelcomeEmail } from "../services/emailService";
import { runInBackground } from "../lib/background";
import { getClientIp } from "../middleware/rateLimiters";
import type { AuthenticatedRequest } from "../middleware/authMiddleware";

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || "";
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || "";
type OAuthStatePayload = { provider: "google" | "github"; returnUrl: string | null };
const oauthStateStore = new TemporaryStore<OAuthStatePayload>("oauth");


const createOAuthState = async (provider: "google" | "github", returnUrl?: string): Promise<string> => {
  const state = `${provider}.${crypto.randomBytes(32).toString("hex")}`;
  await oauthStateStore.set(state, { provider, returnUrl: returnUrl ?? null }, authConfig.oauthStateTtlMs);
  return state;
};

const setOAuthStateCookie = (res: Response, state: string): void => {
  res.cookie("oauth_state", state, {
    ...authConfig.cookieOptions,
    maxAge: authConfig.oauthStateTtlMs,
  });
};

const clearOAuthStateCookie = (res: Response): void => {
  res.clearCookie("oauth_state", authConfig.cookieOptions);
};

const consumeOAuthState = async (
  queryState: unknown,
  cookieState: unknown,
  provider: "google" | "github"
): Promise<{ valid: boolean; returnUrl?: string }> => {
  if (typeof queryState !== "string") {
    return { valid: false };
  }

  const stored = await oauthStateStore.consume(queryState);
  if (!stored || stored.provider !== provider) {
    return { valid: false };
  }

  // The state cookie binds the flow to the browser that started it (blocks login CSRF).
  // The API and frontend share an origin, so the cookie is always first-party.
  if (cookieState !== queryState) {
    return { valid: false };
  }

  return { valid: true, returnUrl: stored.returnUrl ?? undefined };
};

const getReturnUrlFromRequest = (req: Request): string => {
  const referer = req.headers.referer;
  if (referer) {
    try {
      const parsed = new URL(referer);
      const origin = parsed.origin;
      if (appConfig.allowedOrigins.includes(origin)) {
        return origin;
      }
    } catch {
      // Ignore URL parsing errors
    }
  }
  return appConfig.frontendUrl;
};

const redirectToLogin = (res: Response, error: string, returnUrl?: string): void => {
  const target = returnUrl || appConfig.frontendUrl;
  res.redirect(`${target}/login?error=${encodeURIComponent(error)}`);
};

export const logout = (_req: Request, res: Response): void => {
  clearAuthCookie(res);
  res.status(200).json({ success: true, message: "Logged out successfully" });
};

type OAuthProfile = {
  provider: "google" | "github";
  providerId: string;
  email: string;
  name: string | null;
  image: string | null;
};

/**
 * Find the user for an OAuth sign-in: first by (provider, providerId), which survives email
 * changes at the provider, then by email (links Google and GitHub for the same verified
 * address), otherwise create a new user. Callers must only pass verified emails.
 */
const findOrCreateOAuthUser = async (profile: OAuthProfile) => {
  const now = new Date();
  const byProvider = await prisma.user.findUnique({
    where: { provider_providerId: { provider: profile.provider, providerId: profile.providerId } },
  });
  const existing = byProvider ?? (await prisma.user.findUnique({ where: { email: profile.email } }));

  if (!existing) {
    const user = await prisma.user.create({
      data: {
        email: profile.email,
        name: profile.name,
        image: profile.image,
        provider: profile.provider,
        providerId: profile.providerId,
        lastLoginAt: now,
      },
    });
    return { user, isNewUser: true };
  }

  const user = await prisma.user.update({
    where: { id: existing.id },
    data: {
      provider: profile.provider,
      providerId: profile.providerId,
      name: existing.name || profile.name,
      image: existing.image || profile.image,
      lastLoginAt: now,
    },
  });
  return { user, isNewUser: false };
};

type SignedInUser = { id: string; email: string; name: string | null; tokenVersion: number; blockedAt: Date | null };

/** Issues the session for a verified OAuth user, unless an admin has suspended the account. */
const completeOAuthSignIn = (req: Request, res: Response, user: SignedInUser, returnUrl: string, isNewUser: boolean): void => {
  if (user.blockedAt) {
    clearAuthCookie(res);
    redirectToLogin(res, "AccountSuspended", returnUrl);
    return;
  }

  setAuthCookie(res, signAuthToken(user.id, user.tokenVersion));

  if (isNewUser) {
    runInBackground("welcome-email", sendWelcomeEmail({
      toEmail: user.email,
      userName: user.name || undefined,
      dailyQuota: searchQuotaConfig.dailyQuota,
      dashboardUrl: `${returnUrl}/dashboard`,
    }));
  } else {
    runInBackground("login-email", sendLoginAlertEmail({
      toEmail: user.email,
      userName: user.name || undefined,
      userAgent: req.headers["user-agent"],
      ipAddress: getClientIp(req),
    }));
  }

  // The login page refetches the session and sends admins to /admin, everyone else to /dashboard.
  res.redirect(`${returnUrl}/login?success=true`);
};

export const me = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  // optionalAuth already validated the cookie against the database (and cleared a stale one).
  res.setHeader("Cache-Control", "no-store");
  if (!req.authUser) {
    res.status(200).json(req.sessionSuspended ? { user: null, suspended: true } : { user: null });
    return;
  }
  res.status(200).json({ user: req.authUser });
};

/** Revokes every session of the signed-in user (all devices), including this one. */
export const logoutEverywhere = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  await prisma.user.update({
    where: { id: req.userId },
    data: { tokenVersion: { increment: 1 } },
  });
  if (req.authUser?.email) {
    runInBackground("sessions-revoked-email", sendSessionsRevokedEmail({
      toEmail: req.authUser.email,
      userName: req.authUser.name || undefined,
      initiatedBy: "self",
      ipAddress: getClientIp(req),
      userAgent: req.headers["user-agent"],
    }));
  }
  clearAuthCookie(res);
  res.status(200).json({ success: true });
};

export const googleLoginRedirect = async (req: Request, res: Response): Promise<void> => {
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
    console.error("Google OAuth credentials not configured.");
    redirectToLogin(res, "OAuthNotConfigured");
    return;
  }

  const returnUrl = getReturnUrlFromRequest(req);
  const state = await createOAuthState("google", returnUrl);
  setOAuthStateCookie(res, state);

  const scope = "https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/userinfo.profile";
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.search = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: appConfig.googleRedirectUri,
    response_type: "code",
    scope,
    state,
  }).toString();
  
  res.redirect(authUrl.toString());
};

export const googleCallback = async (req: Request, res: Response): Promise<void> => {
  let returnUrl = appConfig.frontendUrl;
  try {
    const { code, state } = req.query;
    const savedState = req.cookies.oauth_state;

    const stateResult = await consumeOAuthState(state, savedState, "google");
    if (!stateResult.valid) {
      clearOAuthStateCookie(res);
      redirectToLogin(res, "InvalidOAuthState");
      return;
    }
    clearOAuthStateCookie(res);

    if (stateResult.returnUrl) {
      returnUrl = stateResult.returnUrl;
    }

    if (!code || typeof code !== "string") {
      redirectToLogin(res, "InvalidGoogleCode", returnUrl);
      return;
    }

    // Exchange code for tokens
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        redirect_uri: appConfig.googleRedirectUri,
        grant_type: "authorization_code",
      }),
    });

    const tokenData = (await tokenResponse.json()) as any;
    if (!tokenResponse.ok || !tokenData.access_token) {
      console.error("Token Exchange Error:", tokenData);
      redirectToLogin(res, "GoogleTokenExchangeFailed", returnUrl);
      return;
    }

    // Fetch user profile using the access token
    const profileResponse = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    const profileData = (await profileResponse.json()) as any;
    if (!profileResponse.ok || !profileData.email) {
      redirectToLogin(res, "GoogleProfileFetchFailed", returnUrl);
      return;
    }

    // Only accept addresses Google has verified; accounts are linked by email.
    if (profileData.verified_email !== true) {
      redirectToLogin(res, "GoogleEmailNotVerified", returnUrl);
      return;
    }

    const { user, isNewUser } = await findOrCreateOAuthUser({
      provider: "google",
      providerId: String(profileData.id),
      email: String(profileData.email),
      name: profileData.name || null,
      image: profileData.picture || null,
    });

    completeOAuthSignIn(req, res, user, returnUrl, isNewUser);
  } catch (error) {
    console.error("Google Callback Error:", error);
    redirectToLogin(res, "InternalServerError", returnUrl);
  }
};

export const githubLoginRedirect = async (req: Request, res: Response): Promise<void> => {
  const client_id = process.env.GITHUB_CLIENT_ID || "";
  if (!client_id) {
    console.error("GitHub OAuth credentials not configured.");
    redirectToLogin(res, "OAuthNotConfigured");
    return;
  }

  const returnUrl = getReturnUrlFromRequest(req);
  const state = await createOAuthState("github", returnUrl);
  setOAuthStateCookie(res, state);

  const authUrl = new URL("https://github.com/login/oauth/authorize");
  authUrl.search = new URLSearchParams({
    client_id,
    redirect_uri: appConfig.githubRedirectUri,
    scope: "user:email",
    state,
  }).toString();

  res.redirect(authUrl.toString());
};

export const githubCallback = async (req: Request, res: Response): Promise<void> => {
  let returnUrl = appConfig.frontendUrl;
  try {
    const { code, state } = req.query;
    const savedState = req.cookies.oauth_state;

    const stateResult = await consumeOAuthState(state, savedState, "github");
    if (!stateResult.valid) {
      clearOAuthStateCookie(res);
      redirectToLogin(res, "InvalidOAuthState");
      return;
    }
    clearOAuthStateCookie(res);

    if (stateResult.returnUrl) {
      returnUrl = stateResult.returnUrl;
    }

    if (!code || typeof code !== "string") {
      redirectToLogin(res, "InvalidGithubCode", returnUrl);
      return;
    }

    const client_id = process.env.GITHUB_CLIENT_ID || "";
    const client_secret = process.env.GITHUB_CLIENT_SECRET || "";

    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        client_id,
        client_secret,
        code,
        redirect_uri: appConfig.githubRedirectUri,
      }),
    });

    const tokenData = (await tokenRes.json()) as any;
    if (!tokenRes.ok || !tokenData.access_token) {
      console.error("GitHub Token Exchange Failed:", tokenData);
      redirectToLogin(res, "GithubTokenExchangeFailed", returnUrl);
      return;
    }

    // Fetch GitHub user details
    const userRes = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        "User-Agent": "LearnOpto",
      },
    });
    const userData = (await userRes.json()) as any;

    if (!userRes.ok || !userData?.id) {
      redirectToLogin(res, "GithubProfileFetchFailed", returnUrl);
      return;
    }

    // Use only a *verified* address from /user/emails (primary first). The profile's public
    // email and unverified addresses are never trusted, because accounts are linked by email.
    const emailsRes = await fetch("https://api.github.com/user/emails", {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        "User-Agent": "LearnOpto",
        Accept: "application/vnd.github+json",
      },
    });
    const emailsData = emailsRes.ok ? ((await emailsRes.json()) as unknown) : [];
    const verified = Array.isArray(emailsData)
      ? (emailsData as { email?: string; primary?: boolean; verified?: boolean }[]).filter(
          (entry) => entry.verified === true && typeof entry.email === "string"
        )
      : [];
    const chosen = verified.find((entry) => entry.primary) ?? verified[0];

    if (!chosen?.email) {
      redirectToLogin(res, "GithubEmailNotVerified", returnUrl);
      return;
    }

    const { user, isNewUser } = await findOrCreateOAuthUser({
      provider: "github",
      providerId: String(userData.id),
      email: chosen.email,
      name: userData.name || userData.login || null,
      image: userData.avatar_url || null,
    });

    completeOAuthSignIn(req, res, user, returnUrl, isNewUser);
  } catch (error) {
    console.error("Github Callback Error:", error);
    redirectToLogin(res, "InternalServerError", returnUrl);
  }
};
