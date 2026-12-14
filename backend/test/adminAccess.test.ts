import { test } from "node:test";
import assert from "node:assert/strict";
import { describeDailyQuota } from "../src/utils/searchQuota.ts";

// security.ts reads ADMIN_EMAILS once at load, so set it before importing.
process.env.ADMIN_EMAILS = " Owner@Example.com , second@example.com,not-an-email ";
const { isAdminEmail } = await import("../src/config/security.ts");

test("isAdminEmail matches the allow-list exactly, ignoring case and spaces", () => {
  assert.equal(isAdminEmail("owner@example.com"), true);
  assert.equal(isAdminEmail("  OWNER@example.COM "), true);
  assert.equal(isAdminEmail("second@example.com"), true);
});

test("isAdminEmail rejects look-alikes and junk", () => {
  for (const email of [
    "owner@example.com.evil.test",
    "xowner@example.com",
    "owner+admin@example.com",
    "o.wner@example.com",
    "not-an-email",
    "",
    null,
    undefined,
  ]) {
    assert.equal(isAdminEmail(email as string | null | undefined), false, String(email));
  }
});

test("describeDailyQuota counts only today's searches (UTC)", () => {
  const now = new Date("2026-12-14T10:00:00Z");
  assert.deepEqual(describeDailyQuota({ dailySearchCount: 7, dailySearchDate: new Date("2026-12-14T00:00:00Z") }, 25, now), {
    used: 7,
    limit: 25,
    remaining: 18,
    resetAt: "2026-12-15T00:00:00.000Z",
  });
  assert.equal(describeDailyQuota({ dailySearchCount: 7, dailySearchDate: new Date("2026-12-13T00:00:00Z") }, 25, now).used, 0);
  assert.equal(describeDailyQuota({ dailySearchCount: 0, dailySearchDate: null }, 25, now).remaining, 25);
  assert.equal(describeDailyQuota({ dailySearchCount: 30, dailySearchDate: now }, 25, now).remaining, 0);
});
