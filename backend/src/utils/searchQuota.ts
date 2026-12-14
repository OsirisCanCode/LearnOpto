export const startOfUtcDay = (date: Date): Date =>
  new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));

export const nextUtcDay = (date: Date): Date => {
  const next = startOfUtcDay(date);
  next.setUTCDate(next.getUTCDate() + 1);
  return next;
};

/** Today's search usage. The stored counter belongs to `dailySearchDate`, so an older date means 0. */
export const describeDailyQuota = (
  user: { dailySearchCount: number; dailySearchDate: Date | null },
  limit: number,
  now = new Date()
) => {
  const countsToday = user.dailySearchDate !== null && user.dailySearchDate >= startOfUtcDay(now);
  const used = countsToday ? user.dailySearchCount : 0;
  return { used, limit, remaining: Math.max(0, limit - used), resetAt: nextUtcDay(now).toISOString() };
};
