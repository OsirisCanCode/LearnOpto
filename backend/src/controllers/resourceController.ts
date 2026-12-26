import { Response } from "express";
import prisma from "../lib/prisma";
import { runInBackground } from "../lib/background";
import { AuthenticatedRequest } from "../middleware/authMiddleware";
import { schemas, sendValidationError, validateBody } from "../utils/requestValidation";
import { sendResourceListEmail } from "../services/emailService";

type SaveResourceRequest = {
  title: string;
  description?: string;
  url: string;
  source?: string;
  type?: string;
  thumbnail?: string;
};

type ResourceInteractionRequest = {
  url?: string;
  resourceUrl?: string;
};

type EmailResourcesRequest = {
  kind: "search" | "saved";
  searchId?: string;
};

/**
 * POST /api/resources/save
 * Create a SavedResource for req.userId.
 * Idempotent via upsert on composite unique key [userId, url].
 */
export const saveResource = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const validation = validateBody<SaveResourceRequest>(req.body, schemas.savedResource);
    if (!validation.ok) {
      sendValidationError(res, validation.errors);
      return;
    }

    const userId = req.userId;
    const { title, description, url, source, type, thumbnail } = validation.value;

    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const savedResource = await prisma.savedResource.upsert({
      where: {
        userId_url: {
          userId,
          url,
        },
      },
      update: {
        title,
        description: description || null,
        source: source || "unknown",
        type: type || "article",
        thumbnail: thumbnail || null,
      },
      create: {
        userId,
        url,
        title,
        description: description || null,
        source: source || "unknown",
        type: type || "article",
        thumbnail: thumbnail || null,
      },
    });

    // Update analytics non-blockingly
    runInBackground(
      "analytics:save",
      prisma.userAnalytics.upsert({
        where: { userId },
        update: { lastActivity: new Date() },
        create: { userId, lastActivity: new Date() },
      })
    );

    res.status(200).json({ resource: savedResource });
  } catch (error) {
    console.error("Error saving resource:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * DELETE /api/resources/save/:id
 * Delete a SavedResource, strictly checking ownership against req.userId.
 */
export const deleteSavedResource = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.userId;
    const id = req.params.id as string;

    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const deleted = await prisma.savedResource.deleteMany({
      where: { id, userId },
    });

    if (deleted.count === 0) {
      res.status(404).json({ error: "Saved resource not found or unauthorized" });
      return;
    }

    // Decrement analytics non-blockingly
    res.status(200).json({ success: true, message: "Deleted successfully" });
  } catch (error) {
    console.error("Error deleting saved resource:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * GET /api/resources/saved
 * Return the current user's saved resources, most recent first.
 */
export const getSavedResources = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.userId;

    if (!userId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const savedResources = await prisma.savedResource.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
    });

    res.status(200).json({ resources: savedResources });
  } catch (error) {
    console.error("Error fetching saved resources:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

/**
 * POST /api/resources/interaction
 * Log a ResourceInteraction (type: CLICK / background non-blocking).
 */
export const logInteraction = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const validation = validateBody<ResourceInteractionRequest>(req.body, schemas.resourceInteraction);
  if (!validation.ok) {
    sendValidationError(res, validation.errors);
    return;
  }

  const userId = req.userId;
  const { url, resourceUrl } = validation.value;
  const targetUrl = url || resourceUrl;

  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  if (!targetUrl) {
    res.status(400).json({ error: "Resource URL is required" });
    return;
  }

  // Fast response so user interaction is non-blocking
  res.status(200).json({ success: true });

  // Fire background db record creation and analytics update
  runInBackground("interaction", Promise.all([
    prisma.resourceInteraction.create({
      data: {
        userId,
        resourceUrl: targetUrl,
        clicked: true,
      },
    }),
    prisma.userAnalytics.upsert({
      where: { userId },
      update: { totalResourcesViewed: { increment: 1 }, lastActivity: new Date() },
      create: { userId, totalResourcesViewed: 1, lastActivity: new Date() },
    }),
  ]));
};

/**
 * POST /api/resources/email
 * Emails either a past search result set or the signed-in user's saved library to their inbox.
 */
export const emailResources = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const validation = validateBody<EmailResourcesRequest>(req.body, schemas.emailResources);
  if (!validation.ok) {
    sendValidationError(res, validation.errors);
    return;
  }

  const userId = req.userId;
  const email = req.authUser?.email;
  if (!userId || !email) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const { kind, searchId } = validation.value;

  try {
    let topic: string | undefined;
    let items: {
      title: string;
      url: string;
      type: string;
      description: string | null;
      popularity?: string | null;
      author?: string | null;
    }[] = [];

    if (kind === "search") {
      if (!searchId) {
        res.status(400).json({ error: "searchId is required when emailing search results" });
        return;
      }
      const search = await prisma.searchHistory.findFirst({
        where: { id: searchId, userId },
        select: {
          query: true,
          resources: {
            orderBy: [{ rank: "asc" }, { createdAt: "asc" }],
            select: { title: true, url: true, type: true, description: true, popularity: true, author: true },
          },
        },
      });
      if (!search) {
        res.status(404).json({ error: "Search results not found" });
        return;
      }
      topic = search.query;
      items = search.resources;
    } else {
      items = await prisma.savedResource.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 50,
        select: { title: true, url: true, type: true, description: true },
      });
    }

    if (items.length === 0) {
      res.status(400).json({
        error: kind === "saved" ? "Your saved library is empty." : "This search has no resources to email.",
      });
      return;
    }

    const dryRun = !process.env.RESEND_API_KEY;
    const sent = await sendResourceListEmail({
      toEmail: email,
      userName: req.authUser?.name || undefined,
      kind,
      topic,
      resources: items,
    });
    if (!sent && !dryRun) {
      res.status(502).json({ error: "Could not send email right now. Please try again shortly." });
      return;
    }

    res.status(200).json({ success: true, count: items.length, dryRun });
  } catch (error) {
    console.error("Error emailing resources:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};
