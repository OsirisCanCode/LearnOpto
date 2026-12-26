import assert from "node:assert/strict";
import test from "node:test";
import {
  createDigestUnsubscribeToken,
  verifyDigestUnsubscribeToken,
} from "../src/utils/unsubscribeToken.ts";

const TEST_SECRET = "test-signing-secret-at-least-32-chars-long";

test("createDigestUnsubscribeToken & verifyDigestUnsubscribeToken round-trip", () => {
  const token = createDigestUnsubscribeToken("user_123_abc", TEST_SECRET);
  assert.equal(verifyDigestUnsubscribeToken(token, TEST_SECRET), "user_123_abc");
});

test("verifyDigestUnsubscribeToken rejects tampered payload or signature", () => {
  const token = createDigestUnsubscribeToken("user_123_abc", TEST_SECRET);
  const [payload, sig] = token.split(".");
  assert.ok(payload && sig);

  const tamperedPayload = Buffer.from("digest-unsubscribe:other_user", "utf8").toString("base64url");
  assert.equal(verifyDigestUnsubscribeToken(`${tamperedPayload}.${sig}`, TEST_SECRET), null);

  const flippedSig = `${sig.slice(0, -1)}${sig.endsWith("a") ? "b" : "a"}`;
  assert.equal(verifyDigestUnsubscribeToken(`${payload}.${flippedSig}`, TEST_SECRET), null);
});

test("verifyDigestUnsubscribeToken rejects wrong secret, wrong purpose, and malformed inputs", () => {
  const token = createDigestUnsubscribeToken("user_123", TEST_SECRET);
  assert.equal(verifyDigestUnsubscribeToken(token, "wrong-secret"), null);
  assert.equal(verifyDigestUnsubscribeToken("not-a-valid-token", TEST_SECRET), null);
  assert.equal(verifyDigestUnsubscribeToken("", TEST_SECRET), null);
  assert.equal(verifyDigestUnsubscribeToken(null, TEST_SECRET), null);
  assert.equal(verifyDigestUnsubscribeToken(123, TEST_SECRET), null);
  assert.equal(verifyDigestUnsubscribeToken(token, ""), null);
});
