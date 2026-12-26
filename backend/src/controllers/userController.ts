import { Request, Response } from "express";
import prisma from "../lib/prisma";
import { runInBackground } from "../lib/background";
import { AuthenticatedRequest } from "../middleware/authMiddleware";
import { schemas, sendValidationError, validateBody } from "../utils/requestValidation";
import { describeDailyQuota } from "../utils/searchQuota";
import { appConfig, authConfig, searchQuotaConfig } from "../config/security";
import { clearAuthCookie } from "../utils/authSession";
import { sendAccountDeletedEmail, sendWeeklyDigestEmail } from "../services/emailService";
import { buildDigestRecipient } from "../services/digestService";
import { verifyDigestUnsubscribeToken } from "../utils/unsubscribeToken";

type PreferencesRequest = {
  preferredSources?: string[];
  weeklyDigestEnabled?: boolean;
};

export const getPreferences = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.userId;
    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    let preferences = await prisma.userPreference.findUnique({
      where: { userId },
    });

    if (!preferences) {
      preferences = await prisma.userPreference.create({
        data: {
          userId,
          preferredSources: ["video", "podcast", "documentation", "course"],
        },
      });
    }

    res.status(200).json({ preferences });
  } catch (error) {
    console.error("Error fetching preferences:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const updatePreferences = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const validation = validateBody<PreferencesRequest>(req.body, schemas.preferences);
    if (!validation.ok) {
      sendValidationError(res, validation.errors);
      return;
    }

    const userId = req.userId;
    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const { preferredSources, weeklyDigestEnabled } = validation.value;
    if (preferredSources === undefined && weeklyDigestEnabled === undefined) {
      res.status(400).json({ error: "Provide at least one preference to update" });
      return;
    }

    const preferences = await prisma.userPreference.upsert({
      where: { userId },
      update: {
        ...(preferredSources !== undefined ? { preferredSources } : {}),
        ...(weeklyDigestEnabled !== undefined ? { weeklyDigestEnabled } : {}),
      },
      create: {
        userId,
        preferredSources: preferredSources ?? ["video", "podcast", "documentation", "course"],
        weeklyDigestEnabled: weeklyDigestEnabled ?? false,
      },
    });

    res.status(200).json({ preferences });
  } catch (error) {
    console.error("Error updating preferences:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const getAnalytics = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.userId;
    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    // "Saved" is counted from the saved library itself, so re-saving a link or a failed
    // background update can never make the number drift.
    const [stored, savedCount, quotaUser] = await Promise.all([
      prisma.userAnalytics.findUnique({ where: { userId } }),
      prisma.savedResource.count({ where: { userId } }),
      prisma.user.findUnique({ where: { id: userId }, select: { dailySearchCount: true, dailySearchDate: true } }),
    ]);

    const analytics = {
      totalSearches: stored?.totalSearches ?? 0,
      totalResourcesViewed: stored?.totalResourcesViewed ?? 0,
      totalResourcesSaved: savedCount,
      lastActivity: stored?.lastActivity ?? null,
    };
    const searchQuota = describeDailyQuota(quotaUser ?? { dailySearchCount: 0, dailySearchDate: null }, searchQuotaConfig.dailyQuota);

    res.status(200).json({ analytics, searchQuota });
  } catch (error) {
    console.error("Error fetching analytics:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * Permanently deletes the signed-in user's account and everything linked to it (searches, saved
 * library, preferences, analytics, recommendations). The body must be {"confirm": "DELETE"}.
 */
export const deleteAccount = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  if (req.body?.confirm !== "DELETE") {
    res.status(400).json({ error: 'Send {"confirm": "DELETE"} to delete your account.' });
    return;
  }
  try {
    const email = req.authUser?.email;
    const name = req.authUser?.name ?? undefined;
    await prisma.user.delete({ where: { id: req.userId } });
    if (email) {
      runInBackground("account-deleted-email", sendAccountDeletedEmail({
        toEmail: email,
        userName: name,
        initiatedBy: "self",
      }));
    }
    clearAuthCookie(res);
    res.status(200).json({ success: true });
  } catch (error) {
    console.error("Error deleting account:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/** One-click unsubscribe for weekly digest emails (GET link in email footer). */
export const unsubscribeDigestGet = async (req: Request, res: Response): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  const userId = verifyDigestUnsubscribeToken(req.query.token, authConfig.jwtSecret);
  if (!userId) {
    res.redirect(`${appConfig.frontendUrl}/unsubscribe?status=invalid`);
    return;
  }
  try {
    await prisma.userPreference.updateMany({
      where: { userId },
      data: { weeklyDigestEnabled: false },
    });
    res.redirect(`${appConfig.frontendUrl}/unsubscribe?status=success`);
  } catch (error) {
    console.error("Error unsubscribing from digest:", error);
    res.redirect(`${appConfig.frontendUrl}/unsubscribe?status=error`);
  }
};

/** RFC 8058 one-click unsubscribe (POST) used by email clients and the /unsubscribe page. */
export const unsubscribeDigestPost = async (req: Request, res: Response): Promise<void> => {
  res.setHeader("Cache-Control", "no-store");
  const token = req.query.token ?? (req.body && typeof req.body === "object" ? (req.body as { token?: unknown }).token : undefined);
  const userId = verifyDigestUnsubscribeToken(token, authConfig.jwtSecret);
  if (!userId) {
    res.status(400).json({ error: "Invalid or malformed unsubscribe link" });
    return;
  }
  try {
    await prisma.userPreference.updateMany({
      where: { userId },
      data: { weeklyDigestEnabled: false },
    });
    res.status(200).json({ success: true });
  } catch (error) {
    console.error("Error unsubscribing from digest:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/** Lets an opted-in user send a preview of their weekly "Learn Next" digest right away. */
export const sendDigestPreview = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const userId = req.userId;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        recommendation: { select: { topics: true } },
        searches: { orderBy: { createdAt: "desc" }, take: 25, select: { query: true, createdAt: true } },
        savedResources: { orderBy: { createdAt: "desc" }, take: 4, select: { title: true, url: true, type: true } },
      },
    });
    if (!user) {
      res.status(404).json({ error: "Account not found" });
      return;
    }
    const recipient = buildDigestRecipient(user);
    if (!recipient) {
      res.status(400).json({ error: "Search a topic or save a resource first so we have picks to include." });
      return;
    }
    const dryRun = !process.env.RESEND_API_KEY;
    const sent = await sendWeeklyDigestEmail(recipient);
    if (!sent && !dryRun) {
      res.status(502).json({ error: "Could not send digest email right now. Please try again shortly." });
      return;
    }
    res.status(200).json({ success: true, dryRun });
  } catch (error) {
    console.error("Error sending digest preview:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/** Account facts for the Settings page: how they sign in, since when, and how much is stored. */
export const getProfile = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const userId = req.userId;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  try {
    const [user, searches, saved, interactions] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { provider: true, createdAt: true, lastLoginAt: true } }),
      prisma.searchHistory.count({ where: { userId } }),
      prisma.savedResource.count({ where: { userId } }),
      prisma.resourceInteraction.count({ where: { userId } }),
    ]);
    if (!user) {
      res.status(404).json({ error: "Account not found" });
      return;
    }
    res.status(200).json({ profile: { ...user, stored: { searches, saved, interactions } } });
  } catch (error) {
    console.error("Error fetching profile:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * Everything LearnOpto stores about the signed-in user, as a JSON download ("Download my data").
 * Internal security fields (token version) are left out; everything else is included.
 */
export const exportMyData = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const userId = req.userId;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  try {
    const [user, preferences, analytics, searches, saved, interactions, recommendations, adminActions] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          email: true,
          name: true,
          image: true,
          provider: true,
          providerId: true,
          role: true,
          blockedAt: true,
          searchCount: true,
          dailySearchCount: true,
          dailySearchDate: true,
          createdAt: true,
          updatedAt: true,
          lastLoginAt: true,
        },
      }),
      prisma.userPreference.findUnique({ where: { userId }, omit: { id: true, userId: true } }),
      prisma.userAnalytics.findUnique({ where: { userId }, omit: { id: true, userId: true } }),
      prisma.searchHistory.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        omit: { userId: true },
        include: {
          resources: {
            orderBy: [{ rank: "asc" }, { createdAt: "asc" }],
            omit: { searchId: true },
          },
        },
      }),
      prisma.savedResource.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, omit: { userId: true } }),
      prisma.resourceInteraction.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, omit: { userId: true } }),
      prisma.userRecommendation.findUnique({ where: { userId }, select: { topics: true, generatedAt: true } }),
      prisma.adminAuditLog.findMany({
        where: { targetUserId: userId },
        orderBy: { createdAt: "desc" },
        select: { action: true, createdAt: true },
      }),
    ]);
    if (!user) {
      res.status(404).json({ error: "Account not found" });
      return;
    }

    const exportedAt = new Date();
    const body = {
      about:
        "Everything LearnOpto stores about your account, as of exportedAt. See https://learnopto.site/privacy for what each part is used for.",
      exportedAt: exportedAt.toISOString(),
      account: user,
      preferences,
      activitySummary: analytics,
      searches,
      savedResources: saved,
      resourceInteractions: interactions,
      cachedRecommendations: recommendations,
      adminActionsOnYourAccount: adminActions,
    };
    const date = exportedAt.toISOString().slice(0, 10);
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Disposition", `attachment; filename="learnopto-data-${date}.json"`);
    res.type("application/json").send(JSON.stringify(body, null, 2));
  } catch (error) {
    console.error("Error exporting user data:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

