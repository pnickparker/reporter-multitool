import { test } from "node:test";
import assert from "node:assert/strict";
import { POST_PLATFORMS, fillMissingPosts, quotesNeedingPosts, usableDrafts } from "./post-coverage.ts";

const allPlatforms = (quoteId: string) => POST_PLATFORMS.map((platform) => ({ quoteId, platform }));

// The Nov. 12 report: the top moment (82) in a clip had no posts.
test("a 70+ quote with no posts is reported, whatever else got posts", () => {
  const quotes = [
    { id: "top", engagementScore: 82 },
    { id: "other", engagementScore: 74 },
    { id: "weak", engagementScore: 55 },
  ];
  const missing = quotesNeedingPosts(quotes, allPlatforms("other"));
  assert.deepEqual(missing.map((q) => q.id), ["top"]);
});

test("below 70 is never reported; exactly 70 is", () => {
  const quotes = [
    { id: "a", engagementScore: 69 },
    { id: "b", engagementScore: 70 },
  ];
  assert.deepEqual(quotesNeedingPosts(quotes, []).map((q) => q.id), ["b"]);
});

test("a quote with only some platforms still needs posts", () => {
  const quotes = [{ id: "a", engagementScore: 80 }];
  assert.equal(quotesNeedingPosts(quotes, [{ quoteId: "a", platform: "Facebook" }]).length, 1);
  assert.equal(quotesNeedingPosts(quotes, allPlatforms("a")).length, 0);
});

test("drafts with a bad index, an invented platform or a repeat are dropped", () => {
  const drafts = [
    { quoteId: "a", platform: "Facebook" },
    { quoteId: "a", platform: "Facebook" },
    { quoteId: "a", platform: "MySpace" },
    { quoteId: null, platform: "Instagram" },
    { quoteId: "zzz", platform: "Instagram" },
  ];
  assert.deepEqual(usableDrafts(drafts, ["a"]), [{ quoteId: "a", platform: "Facebook" }]);
});

test("a quote the AI skipped on the first pass is asked for again, and only that quote", async () => {
  const quotes = [
    { id: "top", engagementScore: 82 },
    { id: "other", engagementScore: 74 },
  ];
  const asked: string[][] = [];
  const result = await fillMissingPosts({
    quotes,
    existing: [],
    generate: async (qs) => {
      asked.push(qs.map((q) => q.id));
      // First pass forgets the top quote; the retry gets it right.
      return asked.length === 1 ? allPlatforms("other") : qs.flatMap((q) => allPlatforms(q.id));
    },
  });
  assert.deepEqual(asked, [["top", "other"], ["top"]]);
  assert.equal(result.stillMissing.length, 0);
  assert.equal(result.drafts.length, 6);
});

test("a failed attempt doesn't lose the recording: it's retried, and still-missing quotes are reported", async () => {
  const quotes = [{ id: "top", engagementScore: 82 }];
  let calls = 0;
  const errors: unknown[] = [];
  const result = await fillMissingPosts({
    quotes,
    existing: [],
    generate: async () => {
      calls++;
      throw new Error("model said no");
    },
    onError: (e) => errors.push(e),
  });
  assert.equal(calls, 2);
  assert.equal(errors.length, 2);
  assert.deepEqual(result.stillMissing.map((q) => q.id), ["top"]);
});

test("nothing to do when every 70+ quote already has all its drafts", async () => {
  let calls = 0;
  const result = await fillMissingPosts({
    quotes: [{ id: "a", engagementScore: 90 }],
    existing: allPlatforms("a"),
    generate: async () => {
      calls++;
      return [];
    },
  });
  assert.equal(calls, 0);
  assert.equal(result.stillMissing.length, 0);
});

test("each pass's drafts are saved before the next pass, and a pass that fails to save doesn't count", async () => {
  const quotes = [{ id: "a", engagementScore: 80 }];
  const saved: number[] = [];
  let saveCalls = 0;
  const result = await fillMissingPosts({
    quotes,
    existing: [],
    generate: async () => allPlatforms("a"),
    save: async (drafts) => {
      saveCalls++;
      if (saveCalls === 1) throw new Error("db hiccup");
      saved.push(drafts.length);
    },
  });
  assert.deepEqual(saved, [3]);
  assert.equal(result.stillMissing.length, 0);
});
