import { test } from "node:test";
import assert from "node:assert/strict";
import {
  extractJsonArray,
  normalizeResourceType,
  parseGeneratedResources,
  toSafeHttpUrl,
} from "../src/services/aiResources.ts";

test("extractJsonArray tolerates fences and surrounding prose", () => {
  assert.deepEqual(extractJsonArray('```json\n[{"a":1}]\n```'), [{ a: 1 }]);
  assert.deepEqual(extractJsonArray('```JSON\n[1,2]\n```'), [1, 2]);
  assert.deepEqual(extractJsonArray('Here you go:\n[1]\nEnjoy!'), [1]);
  assert.equal(extractJsonArray("no array here"), null);
  assert.equal(extractJsonArray('[{"broken": }]'), null);
  assert.equal(extractJsonArray(undefined), null);
});

test("toSafeHttpUrl only allows absolute http(s) URLs", () => {
  assert.equal(toSafeHttpUrl("https://react.dev/learn"), "https://react.dev/learn");
  assert.equal(toSafeHttpUrl("javascript:alert(1)"), null);
  assert.equal(toSafeHttpUrl("data:text/html,hi"), null);
  assert.equal(toSafeHttpUrl("/relative/path"), null);
  assert.equal(toSafeHttpUrl("https://user:pw@example.com"), null);
  assert.equal(toSafeHttpUrl("http://localhost:3000"), null);
});

test("normalizeResourceType maps model labels onto the UI's five types", () => {
  assert.equal(normalizeResourceType("Podcast"), "podcast");
  assert.equal(normalizeResourceType("audio"), "podcast");
  assert.equal(normalizeResourceType("YouTube"), "video");
  assert.equal(normalizeResourceType("docs"), "documentation");
  assert.equal(normalizeResourceType("something odd"), "article");
  assert.equal(normalizeResourceType(42), "article");
});

test("parseGeneratedResources drops unsafe and duplicate entries", () => {
  const text = JSON.stringify([
    { title: "Docs", url: "https://react.dev", type: "documentation" },
    { title: "Dup", url: "https://react.dev", type: "video" },
    { title: "Evil", url: "javascript:alert(1)", type: "video" },
    { title: "Pod", url: "https://example.com/ep1", type: "podcast" },
    "not an object",
  ]);
  const parsed = parseGeneratedResources(text)!;
  assert.deepEqual(parsed.map((r) => [r.title, r.type]), [["Docs", "documentation"], ["Pod", "podcast"]]);
  assert.equal(parseGeneratedResources("garbage"), null);
});
