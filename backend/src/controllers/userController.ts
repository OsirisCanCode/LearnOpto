import { Response } from "express";
import prisma from "../lib/prisma";
import { AuthenticatedRequest } from "../middleware/authMiddleware";
import { schemas, sendValidationError, validateBody } from "../utils/requestValidation";
import { describeDailyQuota } from "../utils/searchQuota";
import { searchQuotaConfig } from "../config/security";
import { clearAuthCookie } from "../utils/authSession";

type PreferencesRequest = {
  preferredSources: string[];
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
    const { preferredSources } = validation.value;

    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const preferences = await prisma.userPreference.upsert({
      where: { userId },
      update: { preferredSources },
      create: {
        userId,
        preferredSources,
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
    await prisma.user.delete({ where: { id: req.userId } });
    clearAuthCookie(res);
    res.status(200).json({ success: true });
  } catch (error) {
    console.error("Error deleting account:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};
