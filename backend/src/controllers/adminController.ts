import { Response } from "express";
import prisma from "../lib/prisma";
import type { Prisma } from "../generated/prisma/client";
import { AuthenticatedRequest } from "../middleware/authMiddleware";
import { getClientIp } from "../middleware/rateLimiters";
import { isAdminEmail, searchQuotaConfig, recommendationConfig } from "../config/security";
import { geminiKeyManager } from "../lib/geminiKeyManager";
import { describeDailyQuota, startOfUtcDay } from "../utils/searchQuota";
import { runInBackground } from "../lib/background";
import { schemas, sendValidationError, validateBody } from "../utils/requestValidation";
import {
  sendAccountDeletedEmail,
  sendAccountSuspendedEmail,
  sendPolicyUpdateBatch,
  sendSessionsRevokedEmail,
} from "../services/emailService";

// Every handler here runs behind requireAuth + requireAdmin (see routes/adminRoutes.ts).

const DAY_MS = 24 * 60 * 60 * 1000;
const SERIES_DAYS = 30;
const USER_PAGE_SIZE = 20;
const ID_PATTERN = /^[A-Za-z0-9-]{1,64}$/;

const daysAgo = (days: number) => new Date(Date.now() - days * DAY_MS);

const readPage = (value: unknown): number => {
  const parsed = Number.parseInt(String(value ?? "1"), 10);
  return Number.isFinite(parsed) && parsed >= 1 && parsed <= 10_000 ? parsed : 1;
};

const readTargetId = (req: AuthenticatedRequest, res: Response): string | null => {
  const id = req.params.id;
  if (typeof id !== "string" || !ID_PATTERN.test(id)) {
    res.status(400).json({ error: "Invalid user id" });
    return null;
  }
  return id;
};

const writeAudit = (
  req: AuthenticatedRequest,
  action: string,
  target: { id: string; email: string } | null,
  details?: Prisma.InputJsonValue
) =>
  prisma.adminAuditLog.create({
    data: {
      adminEmail: req.authUser!.email,
      action,
      targetUserId: target?.id ?? null,
      targetEmail: target?.email ?? null,
      details: details ?? undefined,
      ipAddress: getClientIp(req),
    },
  });

/**
 * Loads the user an action targets. Admin accounts (including your own) can't be suspended,
 * signed out or deleted from the panel, so one compromised admin session can't lock out the rest.
 */
const loadMutableTarget = async (req: AuthenticatedRequest, res: Response) => {
  const id = readTargetId(req, res);
  if (!id) return null;
  const user = await prisma.user.findUnique({ where: { id }, select: { id: true, email: true, name: true, blockedAt: true } });
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return null;
  }
  if (isAdminEmail(user.email)) {
    res.status(400).json({ error: "Admin accounts can't be changed from the admin panel." });
    return null;
  }
  return user;
};

/** Fills the days with no rows so charts get one point per day, oldest first. */
const toDailySeries = (rows: { day: string; count: number }[], days: number) => {
  const counts = new Map(rows.map((row) => [row.day, Number(row.count)]));
  const today = startOfUtcDay(new Date());
  return Array.from({ length: days }, (_, index) => {
    const day = new Date(today.getTime() - (days - 1 - index) * DAY_MS).toISOString().slice(0, 10);
    return { day, count: counts.get(day) ?? 0 };
  });
};

export const getOverview = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  const since30 = daysAgo(30);
  const since7 = daysAgo(7);
  const seriesStart = new Date(startOfUtcDay(new Date()).getTime() - (SERIES_DAYS - 1) * DAY_MS);
  const today = startOfUtcDay(new Date());

  const [
    totalUsers,
    newUsers7,
    newUsers30,
    activeUsers7,
    suspendedUsers,
    providerGroups,
    lifetime,
    searchesToday,
    searches7,
    searchers7,
    savedTotal,
    clicksTotal,
    signupRows,
    searchRows,
    topicRows,
    savedGroups,
    recentUsers,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { createdAt: { gte: since7 } } }),
    prisma.user.count({ where: { createdAt: { gte: since30 } } }),
    prisma.user.count({ where: { lastLoginAt: { gte: since7 } } }),
    prisma.user.count({ where: { blockedAt: { not: null } } }),
    prisma.user.groupBy({ by: ["provider"], _count: { _all: true } }),
    prisma.user.aggregate({ _sum: { searchCount: true, totalGeminiRequests: true } }),
    // Same source as the 7-day figure, so "today" can never exceed it.
    prisma.searchHistory.count({ where: { createdAt: { gte: today } } }),
    prisma.searchHistory.count({ where: { createdAt: { gte: since7 } } }),
    prisma.searchHistory.groupBy({ by: ["userId"], where: { createdAt: { gte: since7 } } }),
    prisma.savedResource.count(),
    prisma.resourceInteraction.count({ where: { clicked: true } }),
    prisma.$queryRaw<{ day: string; count: number }[]>`
      SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS day, count(*)::int AS count
      FROM "User" WHERE "createdAt" >= ${seriesStart} GROUP BY 1`,
    prisma.$queryRaw<{ day: string; count: number }[]>`
      SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS day, count(*)::int AS count
      FROM "SearchHistory" WHERE "createdAt" >= ${seriesStart} GROUP BY 1`,
    prisma.$queryRaw<{ topic: string; searches: number; users: number }[]>`
      SELECT lower(trim(query)) AS topic, count(*)::int AS searches, count(DISTINCT "userId")::int AS users
      FROM "SearchHistory" WHERE "createdAt" >= ${since30}
      GROUP BY 1 ORDER BY searches DESC, users DESC LIMIT 10`,
    prisma.savedResource.groupBy({
      by: ["url"],
      _count: { _all: true },
      orderBy: { _count: { url: "desc" } },
      take: 8,
    }),
    prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, email: true, name: true, image: true, provider: true, createdAt: true },
    }),
  ]);

  const savedTitles = savedGroups.length
    ? await prisma.savedResource.findMany({
        where: { url: { in: savedGroups.map((group) => group.url) } },
        distinct: ["url"],
        select: { url: true, title: true, type: true },
      })
    : [];
  const titleByUrl = new Map(savedTitles.map((row) => [row.url, row]));

  res.status(200).json({
    users: {
      total: totalUsers,
      new7d: newUsers7,
      new30d: newUsers30,
      active7d: activeUsers7,
      suspended: suspendedUsers,
      byProvider: providerGroups.map((group) => ({ provider: group.provider, count: group._count._all })),
    },
    searches: {
      lifetime: lifetime._sum.searchCount ?? 0,
      today: searchesToday,
      last7d: searches7,
      searchers7d: searchers7.length,
      geminiRequests: lifetime._sum.totalGeminiRequests ?? 0,
    },
    library: { saved: savedTotal, clicks: clicksTotal },
    series: {
      signups: toDailySeries(signupRows, SERIES_DAYS),
      searches: toDailySeries(searchRows, SERIES_DAYS),
    },
    topTopics: topicRows.map((row) => ({ topic: row.topic, searches: Number(row.searches), users: Number(row.users) })),
    topSaved: savedGroups.map((group) => ({
      url: group.url,
      saves: group._count._all,
      title: titleByUrl.get(group.url)?.title ?? group.url,
      type: titleByUrl.get(group.url)?.type ?? "article",
    })),
    recentUsers,
  });
};

const USER_SORTS = {
  recent: { createdAt: "desc" },
  lastLogin: { lastLoginAt: { sort: "desc", nulls: "last" } },
  searches: { searchCount: "desc" },
} satisfies Record<string, Prisma.UserOrderByWithRelationInput>;

export const listUsers = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const search = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
  const page = readPage(req.query.page);
  const sortKey = typeof req.query.sort === "string" && req.query.sort in USER_SORTS ? req.query.sort : "recent";
  const status = req.query.status === "suspended" ? "suspended" : "all";

  const where: Prisma.UserWhereInput = {
    ...(search
      ? {
          OR: [
            { email: { contains: search, mode: "insensitive" } },
            { name: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
    ...(status === "suspended" ? { blockedAt: { not: null } } : {}),
  };

  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: USER_SORTS[sortKey as keyof typeof USER_SORTS],
      skip: (page - 1) * USER_PAGE_SIZE,
      take: USER_PAGE_SIZE,
      select: {
        id: true,
        email: true,
        name: true,
        image: true,
        provider: true,
        createdAt: true,
        lastLoginAt: true,
        searchCount: true,
        dailySearchCount: true,
        dailySearchDate: true,
        blockedAt: true,
        _count: { select: { savedResources: true, searches: true } },
      },
    }),
  ]);

  res.status(200).json({
    page,
    pageSize: USER_PAGE_SIZE,
    total,
    users: users.map(({ dailySearchCount, dailySearchDate, _count, ...user }) => ({
      ...user,
      isAdmin: isAdminEmail(user.email),
      savedCount: _count.savedResources,
      historyCount: _count.searches,
      quota: describeDailyQuota({ dailySearchCount, dailySearchDate }, searchQuotaConfig.dailyQuota),
    })),
  });
};

export const getUserDetail = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const id = readTargetId(req, res);
  if (!id) return;

  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      name: true,
      image: true,
      provider: true,
      createdAt: true,
      lastLoginAt: true,
      searchCount: true,
      totalGeminiRequests: true,
      dailySearchCount: true,
      dailySearchDate: true,
      blockedAt: true,
      preferences: { select: { preferredSources: true } },
      analytics: { select: { totalResourcesViewed: true, lastActivity: true } },
      searches: {
        orderBy: { createdAt: "desc" },
        take: 20,
        select: { id: true, query: true, createdAt: true, _count: { select: { resources: true } } },
      },
      savedResources: {
        orderBy: { createdAt: "desc" },
        take: 10,
        select: { id: true, title: true, url: true, type: true, createdAt: true },
      },
    },
  });

  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  const { dailySearchCount, dailySearchDate, searches, ...rest } = user;
  res.status(200).json({
    user: {
      ...rest,
      isAdmin: isAdminEmail(user.email),
      quota: describeDailyQuota({ dailySearchCount, dailySearchDate }, searchQuotaConfig.dailyQuota),
      recentSearches: searches.map(({ _count, ...search }) => ({ ...search, resourceCount: _count.resources })),
    },
  });
};

export const setUserSuspended = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const suspend = req.body?.suspend;
  const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 200) : "";
  if (typeof suspend !== "boolean") {
    res.status(400).json({ error: '"suspend" must be true or false' });
    return;
  }

  const target = await loadMutableTarget(req, res);
  if (!target) return;

  await prisma.user.update({
    where: { id: target.id },
    // Suspending also revokes every session the user has open.
    data: suspend
      ? { blockedAt: target.blockedAt ?? new Date(), tokenVersion: { increment: 1 } }
      : { blockedAt: null },
  });
  if (suspend && !target.blockedAt) {
    runInBackground("admin-suspend-email", sendAccountSuspendedEmail({
      toEmail: target.email,
      userName: target.name || undefined,
      reason: reason || undefined,
    }));
  }
  await writeAudit(req, suspend ? "user.suspend" : "user.unsuspend", target, reason ? { reason } : undefined);

  res.status(200).json({ success: true, suspended: suspend });
};

export const signOutUser = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const target = await loadMutableTarget(req, res);
  if (!target) return;

  await prisma.user.update({ where: { id: target.id }, data: { tokenVersion: { increment: 1 } } });
  runInBackground("admin-signout-email", sendSessionsRevokedEmail({
    toEmail: target.email,
    userName: target.name || undefined,
    initiatedBy: "admin",
  }));
  await writeAudit(req, "user.sign_out_everywhere", target);

  res.status(200).json({ success: true });
};

export const resetUserQuota = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const id = readTargetId(req, res);
  if (!id) return;
  const target = await prisma.user.findUnique({ where: { id }, select: { id: true, email: true } });
  if (!target) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  await prisma.user.update({ where: { id }, data: { dailySearchCount: 0 } });
  await writeAudit(req, "user.reset_daily_quota", target);

  res.status(200).json({ success: true });
};

export const deleteUser = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const target = await loadMutableTarget(req, res);
  if (!target) return;

  // Typing the email is the confirmation, so a mis-click or replayed request can't delete someone.
  const confirmEmail = typeof req.body?.confirmEmail === "string" ? req.body.confirmEmail.trim().toLowerCase() : "";
  if (confirmEmail !== target.email.toLowerCase()) {
    res.status(400).json({ error: "Type the user's email exactly to confirm deletion." });
    return;
  }

  await prisma.user.delete({ where: { id: target.id } });
  runInBackground("admin-delete-email", sendAccountDeletedEmail({
    toEmail: target.email,
    userName: target.name || undefined,
    initiatedBy: "admin",
  }));
  await writeAudit(req, "user.delete", target);

  res.status(200).json({ success: true });
};

type PolicyUpdateEmailRequest = {
  subject: string;
  summary: string;
  effectiveDate: string;
  confirm: "SEND_POLICY_UPDATE";
};

/** Sends a material Privacy Policy update notice to all active (non-suspended) users. */
export const sendPolicyUpdateEmailBroadcast = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const validation = validateBody<PolicyUpdateEmailRequest>(req.body, schemas.policyUpdateEmail);
  if (!validation.ok) {
    sendValidationError(res, validation.errors);
    return;
  }

  const { subject, summary, effectiveDate } = validation.value;
  try {
    const users = await prisma.user.findMany({
      where: { blockedAt: null },
      select: { email: true, name: true },
    });

    const result = await sendPolicyUpdateBatch(
      users.map((u) => ({ toEmail: u.email, userName: u.name || undefined })),
      { subject, summary, effectiveDate }
    );

    await writeAudit(req, "policy_update.email_sent", null, {
      subject,
      effectiveDate,
      totalUsers: users.length,
      sent: result.sent,
      failed: result.failed,
      dryRun: result.dryRun,
    });

    res.status(200).json({ totalUsers: users.length, ...result });
  } catch (error) {
    console.error("Failed to send policy update emails:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const getAuditLog = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  const page = readPage(req.query.page);
  const pageSize = 30;
  const [total, entries] = await Promise.all([
    prisma.adminAuditLog.count(),
    prisma.adminAuditLog.findMany({
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  res.status(200).json({ page, pageSize, total, entries });
};

export const getSystemStatus = async (_req: AuthenticatedRequest, res: Response): Promise<void> => {
  const started = Date.now();
  let databaseOk = true;
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    console.error("Admin system check: database ping failed", error);
    databaseOk = false;
  }
  const databaseLatencyMs = Date.now() - started;

  // Only whether each integration is configured; secret values never leave the server.
  res.status(200).json({
    environment: process.env.NODE_ENV ?? "development",
    database: { ok: databaseOk, latencyMs: databaseLatencyMs },
    integrations: {
      geminiKeys: geminiKeyManager.getKeyCount(),
      googleOAuth: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
      githubOAuth: Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET),
      loginAlertEmails: Boolean(process.env.RESEND_API_KEY),
      emailService: Boolean(process.env.RESEND_API_KEY),
    },
    limits: {
      dailySearchQuota: searchQuotaConfig.dailyQuota,
      recommendationCacheHours: Math.round(recommendationConfig.cacheTtlMs / 3_600_000),
    },
    serverTime: new Date().toISOString(),
  });
};
