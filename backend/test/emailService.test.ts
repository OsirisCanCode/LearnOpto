import assert from "node:assert/strict";
import test from "node:test";
import {
  escapeHtml,
  sendAccountDeletedEmail,
  sendAccountSuspendedEmail,
  sendLoginAlertEmail,
  sendPolicyUpdateBatch,
  sendResourceListEmail,
  sendSessionsRevokedEmail,
  sendWeeklyDigestBatch,
  sendWeeklyDigestEmail,
  sendWelcomeEmail,
  toSafeLink,
  type FetchLike,
} from "../src/services/emailService.ts";
import { buildDigestContent } from "../src/services/digestContent.ts";
import { computeInterests, fallbackSuggestions } from "../src/services/recommendationEngine.ts";
import { schemas, validateBody } from "../src/utils/requestValidation.ts";

type CapturedCall = {
  url: string;
  headers: Record<string, string>;
  body: unknown;
};

const createMockFetch = (
  responses: { ok: boolean; status?: number; text?: string }[] = [{ ok: true, status: 200, text: "{}" }]
): { fetchImpl: FetchLike; calls: CapturedCall[] } => {
  const calls: CapturedCall[] = [];
  let idx = 0;

  const fetchImpl: FetchLike = async (url, init) => {
    const spec = responses[Math.min(idx, responses.length - 1)];
    idx += 1;
    calls.push({
      url,
      headers: (init?.headers as Record<string, string>) ?? {},
      body: init?.body ? JSON.parse(String(init.body)) : null,
    });
    return {
      ok: spec.ok,
      status: spec.status ?? (spec.ok ? 200 : 500),
      text: async () => spec.text ?? "",
    } as Response;
  };

  return { fetchImpl, calls };
};

test("escapeHtml & toSafeLink sanitize unsafe content and URLs", () => {
  assert.equal(escapeHtml(`<script>alert("x") & 'y'</script>`), "&lt;script&gt;alert(&quot;x&quot;) &amp; &#39;y&#39;&lt;/script&gt;");
  assert.equal(toSafeLink("https://learnopto.site/dashboard?q=react"), "https://learnopto.site/dashboard?q=react");
  assert.equal(toSafeLink("javascript:alert(1)"), "https://learnopto.site");
  assert.equal(toSafeLink("data:text/html,hi", "https://learnopto.site/settings"), "https://learnopto.site/settings");
});

test("sendWelcomeEmail renders welcome copy with quota and escapes user name", async () => {
  const { fetchImpl, calls } = createMockFetch();
  const ok = await sendWelcomeEmail({
    apiKey: "re_test_key",
    fetchImpl,
    toEmail: "ada@example.com",
    userName: "Ada <Lovelace>",
    dailyQuota: 25,
  });

  assert.equal(ok, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.resend.com/emails");
  const payload = calls[0].body as { to: string[]; subject: string; html: string };
  assert.deepEqual(payload.to, ["ada@example.com"]);
  assert.match(payload.subject, /Welcome to LearnOpto/);
  assert.match(payload.html, /Ada &lt;Lovelace&gt;/);
  assert.match(payload.html, /25 free searches per day/);
});

test("transactional security templates render deletion, revocation, suspension, and login alerts", async () => {
  const { fetchImpl, calls } = createMockFetch();

  assert.equal(
    await sendLoginAlertEmail({
      apiKey: "re_test_key",
      fetchImpl,
      toEmail: "user@example.com",
      userName: "User",
      userAgent: "Mozilla/5.0 <Test>",
      ipAddress: "203.0.113.10",
    }),
    true
  );
  assert.equal(
    await sendAccountDeletedEmail({
      apiKey: "re_test_key",
      fetchImpl,
      toEmail: "user@example.com",
      initiatedBy: "self",
    }),
    true
  );
  assert.equal(
    await sendSessionsRevokedEmail({
      apiKey: "re_test_key",
      fetchImpl,
      toEmail: "user@example.com",
      initiatedBy: "admin",
      ipAddress: "203.0.113.11",
    }),
    true
  );
  assert.equal(
    await sendAccountSuspendedEmail({
      apiKey: "re_test_key",
      fetchImpl,
      toEmail: "user@example.com",
      reason: "Automated abuse <blocked>",
      supportEmail: "support@learnopto.site",
    }),
    true
  );

  assert.equal(calls.length, 4);
  const loginPayload = calls[0].body as { subject: string; html: string };
  assert.match(loginPayload.subject, /New Sign-In/);
  assert.match(loginPayload.html, /Mozilla\/5\.0 &lt;Test&gt;/);
  assert.match(loginPayload.html, /203\.0\.113\.10/);

  const deletedPayload = calls[1].body as { subject: string; html: string };
  assert.match(deletedPayload.subject, /Deleted/);
  assert.match(deletedPayload.html, /permanently deleted/);

  const revokedPayload = calls[2].body as { subject: string; html: string };
  assert.match(revokedPayload.subject, /Sessions Signed Out/);
  assert.match(revokedPayload.html, /An administrator signed out/);

  const suspendedPayload = calls[3].body as { subject: string; html: string };
  assert.match(suspendedPayload.subject, /Suspended/);
  assert.match(suspendedPayload.html, /Automated abuse &lt;blocked&gt;/);
  assert.match(suspendedPayload.html, /support@learnopto\.site/);
});

test("sendWeeklyDigestEmail includes one-click unsubscribe headers and escaped content", async () => {
  const { fetchImpl, calls } = createMockFetch();
  const ok = await sendWeeklyDigestEmail(
    {
      toEmail: "learner@example.com",
      userName: "Learner",
      unsubscribeUrl: "https://learnopto.site/unsubscribe?token=abc.123",
      apiUnsubscribeUrl: "https://learnopto.site/api/user/digest/unsubscribe?token=abc.123",
      suggestedTopics: [{ topic: "React Server Components", reason: "Based on React Hooks" }],
      savedResources: [{ title: "React Docs", url: "javascript:bad()", type: "documentation" }],
    },
    { apiKey: "re_test_key", fetchImpl }
  );

  assert.equal(ok, true);
  assert.equal(calls.length, 1);
  const payload = calls[0].body as { html: string; headers: Record<string, string> };
  assert.equal(payload.headers["List-Unsubscribe"], "<https://learnopto.site/api/user/digest/unsubscribe?token=abc.123>");
  assert.equal(payload.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  assert.match(payload.html, /React Server Components/);
  assert.match(payload.html, /Unsubscribe in one click/);
  assert.doesNotMatch(payload.html, /javascript:bad/);
});

test("sendPolicyUpdateBatch & sendWeeklyDigestBatch chunk batches over 100 and respect dryRun", async () => {
  const recipients = Array.from({ length: 105 }, (_, i) => ({
    toEmail: `user${i}@example.com`,
    userName: `User ${i}`,
  }));

  const dry = await sendPolicyUpdateBatch(recipients, {
    apiKey: "",
    subject: "Privacy Policy Update",
    summary: "Details of our change.",
    effectiveDate: "15 January 2027",
  });
  assert.deepEqual(dry, { sent: 0, failed: 0, dryRun: true });

  const { fetchImpl, calls } = createMockFetch([
    { ok: true, status: 200 },
    { ok: false, status: 500, text: "upstream error" },
  ]);
  const partial = await sendPolicyUpdateBatch(recipients, {
    apiKey: "re_test_key",
    fetchImpl,
    subject: "Privacy Policy Update",
    summary: "Details of our <update>.",
    effectiveDate: "15 January 2027",
  });

  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, "https://api.resend.com/emails/batch");
  assert.equal((calls[0].body as unknown[]).length, 100);
  assert.equal((calls[1].body as unknown[]).length, 5);
  assert.deepEqual(partial, { sent: 100, failed: 5, dryRun: false });

  const digestMock = createMockFetch();
  const digestBatch = await sendWeeklyDigestBatch(
    [
      {
        toEmail: "a@example.com",
        unsubscribeUrl: "https://learnopto.site/unsubscribe?token=a",
        suggestedTopics: [{ topic: "Rust Lifetimes" }],
        savedResources: [],
      },
    ],
    { apiKey: "re_test_key", fetchImpl: digestMock.fetchImpl }
  );
  assert.deepEqual(digestBatch, { sent: 1, failed: 0, dryRun: false });
});

test("sendResourceListEmail formats search results and saved lists cleanly", async () => {
  const { fetchImpl, calls } = createMockFetch();
  const ok = await sendResourceListEmail({
    apiKey: "re_test_key",
    fetchImpl,
    toEmail: "learner@example.com",
    kind: "search",
    topic: "TypeScript Generics",
    resources: [
      {
        title: "TypeScript Handbook <Generics>",
        url: "https://www.typescriptlang.org/docs/handbook/2/generics.html",
        type: "documentation",
        description: "Official docs",
      },
      {
        title: "Bad link",
        url: "javascript:alert(1)",
        type: "course",
      },
    ],
  });

  assert.equal(ok, true);
  assert.equal(calls.length, 1);
  const payload = calls[0].body as { subject: string; html: string };
  assert.equal(payload.subject, "Your LearnOpto Resources: TypeScript Generics");
  assert.match(payload.html, /TypeScript Handbook &lt;Generics&gt;/);
  assert.doesNotMatch(payload.html, /javascript:alert/);
});

test("requestValidation schemas accept valid email payloads and reject malformed ones", () => {
  assert.equal(validateBody({ weeklyDigestEnabled: true }, schemas.preferences).ok, true);
  assert.equal(validateBody({ preferredSources: ["video", "course"] }, schemas.preferences).ok, true);
  assert.equal(validateBody({ weeklyDigestEnabled: "yes" }, schemas.preferences).ok, false);

  assert.equal(validateBody({ kind: "saved" }, schemas.emailResources).ok, true);
  assert.equal(validateBody({ kind: "search", searchId: "abc" }, schemas.emailResources).ok, true);
  assert.equal(validateBody({ kind: "other" }, schemas.emailResources).ok, false);

  assert.equal(
    validateBody(
      {
        subject: "Policy update",
        summary: "Updated details about email notifications.",
        effectiveDate: "15 January 2027",
        confirm: "SEND_POLICY_UPDATE",
      },
      schemas.policyUpdateEmail
    ).ok,
    true
  );
  assert.equal(
    validateBody(
      {
        subject: "Policy update",
        summary: "Updated details about email notifications.",
        effectiveDate: "15 January 2027",
        confirm: "WRONG",
      },
      schemas.policyUpdateEmail
    ).ok,
    false
  );
});

test("buildDigestContent uses cached recommendations first and falls back to search history heuristics", () => {
  const cachedResult = buildDigestContent({
    cachedTopics: [
      { topic: "Async Rust", reason: "Next after Ownership" },
      { topic: "Tokio Runtime", reason: "Pair with async" },
      { topic: "Pin & Unpin", reason: "Deep dive" },
      { topic: "Extra ignored" },
    ],
    recentSearches: [{ query: "Rust ownership", createdAt: new Date() }],
    savedResources: [
      { title: "R1", url: "https://a.example/1", type: "video" },
      { title: "R2", url: "https://a.example/2", type: "podcast" },
      { title: "R3", url: "https://a.example/3", type: "documentation" },
      { title: "R4", url: "https://a.example/4", type: "course" },
      { title: "R5", url: "https://a.example/5", type: "video" },
    ],
  });

  assert.equal(cachedResult.suggestedTopics.length, 3);
  assert.equal(cachedResult.suggestedTopics[0].topic, "Async Rust");
  assert.equal(cachedResult.savedResources.length, 4);

  const fallbackResult = buildDigestContent(
    {
      cachedTopics: null,
      recentSearches: [{ query: "React Hooks", createdAt: new Date() }],
      savedResources: [],
    },
    (searches) => {
      const interests = computeInterests(searches);
      return fallbackSuggestions(interests, ["React Hooks"]).map((t) => ({ topic: t.topic, reason: t.reason }));
    }
  );
  assert.ok(fallbackResult.suggestedTopics.length >= 1);
  assert.ok(fallbackResult.suggestedTopics.every((t) => t.topic !== "React Hooks"));
});
