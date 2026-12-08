import { test } from "node:test";
import assert from "node:assert/strict";
import { paragraphsOf, transcriptPlainText, type Utterance } from "./transcript-format.ts";

/** `count` ten-word sentences, one word per second, with an optional pause (ms) after the sentence at index `pauseAfter`. */
function monologue(count: number, pauseAfter?: number, pauseMs = 2000): Utterance {
  const words: { text: string; start: number; end: number }[] = [];
  let t = 0;
  for (let s = 0; s < count; s++) {
    for (let w = 0; w < 10; w++) {
      const text = w === 9 ? `s${s}end.` : `s${s}w${w}`;
      words.push({ text, start: t, end: t + 1000 });
      t += 1000;
    }
    if (s === pauseAfter) t += pauseMs;
  }
  return { speaker: "A", text: words.map((w) => w.text).join(" "), words };
}

test("a short turn comes back unchanged, as one paragraph", () => {
  const u: Utterance = { speaker: "A", text: "We played hard tonight. Proud of them." };
  assert.deepEqual(paragraphsOf(u), ["We played hard tonight. Proud of them."]);
});

test("a long monologue is broken at sentence ends, and no words are lost", () => {
  const u = monologue(30); // 300 words, no pauses
  const paragraphs = paragraphsOf(u);
  assert.ok(paragraphs.length >= 3, `expected several paragraphs, got ${paragraphs.length}`);
  for (const p of paragraphs) assert.match(p, /end\.$/, "every paragraph ends at a sentence end");
  assert.equal(paragraphs.join(" "), u.text);
});

test("a pause after a sentence starts a new paragraph sooner", () => {
  const u = monologue(20, 4); // pause after the 5th sentence (50 words)
  const [first] = paragraphsOf(u);
  assert.equal(first.split(" ").length, 50);
});

test("no tiny scrap of a paragraph is left at the end", () => {
  const u = monologue(10); // 100 words: one break at 90 would leave 10
  const paragraphs = paragraphsOf(u);
  for (const p of paragraphs) assert.ok(p.split(" ").length >= 20, "no short leftover paragraph");
});

test("text without word timings or punctuation is still capped", () => {
  const text = Array.from({ length: 600 }, (_, i) => `w${i}`).join(" ");
  const paragraphs = paragraphsOf({ speaker: "A", text });
  assert.ok(paragraphs.length >= 2);
  assert.equal(paragraphs.join(" "), text);
});

test("copied text keeps the speaker label on the first paragraph only", () => {
  const u = monologue(30);
  const plain = transcriptPlainText(u.text!, [u], { A: "Coach Smith" });
  assert.ok(plain.startsWith("Coach Smith: s0w0"));
  assert.equal(plain.match(/Coach Smith:/g)?.length, 1);
  assert.ok(plain.includes("\n\n"));
});
