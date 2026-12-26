import { API_BASE_URL } from "@/lib/api";

// Client for /api/admin/*. The server authorises every call (session + admin allow-list), so
// nothing here grants access; it only shapes requests and errors for the admin panel.

export class AdminApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

export const adminFetch = async <T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> => {
  const res = await fetch(`${API_BASE_URL}/api/admin${path}`, {
    method: init?.method ?? "GET",
    credentials: "include",
    headers: init?.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new AdminApiError(data?.error || `Request failed (${res.status})`, res.status);
  }
  return data as T;
};

export interface DailyPoint {
  day: string;
  count: number;
}

export interface AdminOverview {
  users: {
    total: number;
    new7d: number;
    new30d: number;
    active7d: number;
    suspended: number;
    byProvider: { provider: string; count: number }[];
  };
  searches: { lifetime: number; today: number; last7d: number; searchers7d: number; geminiRequests: number };
  library: { saved: number; clicks: number };
  series: { signups: DailyPoint[]; searches: DailyPoint[] };
  topTopics: { topic: string; searches: number; users: number }[];
  topSaved: { url: string; saves: number; title: string; type: string }[];
  recentUsers: { id: string; email: string; name: string | null; image: string | null; provider: string; createdAt: string }[];
}

export interface DailyQuota {
  used: number;
  limit: number;
  remaining: number;
  resetAt: string;
}

export interface AdminUserRow {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
  provider: string;
  createdAt: string;
  lastLoginAt: string | null;
  searchCount: number;
  blockedAt: string | null;
  isAdmin: boolean;
  savedCount: number;
  historyCount: number;
  quota: DailyQuota;
}

export interface AdminUserList {
  page: number;
  pageSize: number;
  total: number;
  users: AdminUserRow[];
}

export interface AdminUserDetail {
  id: string;
  email: string;
  name: string | null;
  image: string | null;
  provider: string;
  createdAt: string;
  lastLoginAt: string | null;
  searchCount: number;
  totalGeminiRequests: number;
  blockedAt: string | null;
  isAdmin: boolean;
  quota: DailyQuota;
  preferences: { preferredSources: string[] | null } | null;
  analytics: { totalResourcesViewed: number; lastActivity: string | null } | null;
  recentSearches: { id: string; query: string; createdAt: string; resourceCount: number }[];
  savedResources: { id: string; title: string; url: string; type: string; createdAt: string }[];
}

export interface AuditEntry {
  id: string;
  adminEmail: string;
  action: string;
  targetUserId: string | null;
  targetEmail: string | null;
  details: { reason?: string } | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface AdminSystemStatus {
  environment: string;
  database: { ok: boolean; latencyMs: number };
  integrations: { geminiKeys: number; googleOAuth: boolean; githubOAuth: boolean; loginAlertEmails: boolean; emailService?: boolean };
  limits: { dailySearchQuota: number; recommendationCacheHours: number };
  serverTime: string;
}
