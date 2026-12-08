import { test } from "node:test";
import assert from "node:assert/strict";
import { buildAssetText, buildProjectText, type AssetForExport } from "./asset-text.ts";

function word(text: string, i: number, base = 0) {
  return { text, start: (base + i) * 1000, end: (base + i + 1) * 1000 };
}
function turn(speaker: string, text: string, base: number) {
  return { speaker, text, start: base * 1000, end: (base + text.split(" ").length) * 1000, words: text.split(" ").map((w, i) => word(w, i, base)) };
}

const segments = [
  turn("A", "How did the kids handle the pressure tonight?", 0),
  turn("B", "The kids never quit on each other tonight. That is who they are.", 20),
];

function asset(overrides: Record<string, unknown> = {}): AssetForExport {
  return {
    id: "asset1",
    type: "AUDIO",
    uploadedAt: new Date("2026-12-08T15:00:00Z"),
    sourceFile: "drive1",
    mimeType: null,
    speakerNames: null,
    project: { id: "p1", name: "Coach interview" },
    transcript: { id: "t1", assetId: "asset1", text: "x", segments },
    flaggedQuotes: [
      { id: "q1", assetId: "asset1", timestamp: 20, endTimestamp: 26.2, text: "The kids never quit on each other tonight.", reason: "Shows team spirit.", engagementScore: 82, verification: "exact" },
      { id: "q2", assetId: "asset1", timestamp: 0, endTimestamp: null, text: "How did the kids handle the pressure tonight?", reason: "Sets up the answer.", engagementScore: 40, verification: null },
    ],
    socialPosts: [
      { id: "s1", assetId: "asset1", quoteId: "q1", platform: "Facebook", copy: "\"The kids never quit,\" the coach said.", quoteCheck: "ok" },
      { id: "s2", assetId: "asset1", quoteId: "q1", platform: "Twitter/X", copy: "Never quit.", quoteCheck: null },
    ],
    ...overrides,
  } as unknown as AssetForExport;
}

test("the text export has no Markdown marks", () => {
  const text = buildAssetText(asset());
  assert.doesNotMatch(text, /\*\*/);
  assert.doesNotMatch(text, /^#/m);
  assert.doesNotMatch(text, /^_.*_$/m);
  assert.match(text, /^Coach interview — AUDIO \(2026-12-08\)/);
  assert.match(text, /TRANSCRIPT\n\nSpeaker A: How did the kids/);
  assert.match(text, /SOCIAL POST DRAFTS/);
  assert.match(text, /FACEBOOK\n\n"The kids never quit,"/);
});

test("quotes are ranked, carry their time range, and name who said them", () => {
  const text = buildAssetText(asset({ speakerNames: { B: "Coach Smith" } }));
  const quotes = text.slice(text.indexOf("TOP QUOTES"), text.indexOf("SOCIAL POST DRAFTS"));
  assert.ok(quotes.indexOf("never quit") < quotes.indexOf("How did the kids"), "strongest quote first");
  assert.match(quotes, /Coach Smith · 0:20–0:27 · engagement 82\/100/);
  assert.match(quotes, /Speaker A · 0:00 · engagement 40\/100/);
});

test("with one unnamed speaker the quotes carry no speaker label", () => {
  const solo = [turn("A", "The kids never quit on each other tonight.", 20)];
  const text = buildAssetText(asset({ transcript: { id: "t1", assetId: "asset1", text: "x", segments: solo }, flaggedQuotes: [asset().flaggedQuotes[0]] }));
  assert.match(text, /^0:20–0:27 · engagement 82\/100$/m);
  assert.doesNotMatch(text, /Speaker A · 0:20/);
});

test("a whole-project export has one block per recording and no Markdown marks", () => {
  const a = asset();
  const text = buildProjectText(a.project, [a]);
  assert.match(text, /^Coach interview\n=+\n/);
  assert.doesNotMatch(text, /\*\*|^#/m);
  assert.match(buildProjectText(a.project, []), /No assets in this project yet\./);
});

test("speaker markers in post drafts become the speaker's name, or the plain wording when unnamed", () => {
  const posts = [{ id: "s3", assetId: "asset1", quoteId: "q1", platform: "Facebook", copy: "[[A|The coach]] says the kids never quit.", quoteCheck: null }];
  const named = buildAssetText(asset({ speakerNames: { A: "Coach Smith" }, socialPosts: posts }));
  assert.match(named, /FACEBOOK\n\nCoach Smith says the kids never quit\./);
  const unnamed = buildAssetText(asset({ socialPosts: posts }));
  assert.match(unnamed, /FACEBOOK\n\nThe coach says the kids never quit\./);
  assert.doesNotMatch(unnamed, /\[\[/);
});
