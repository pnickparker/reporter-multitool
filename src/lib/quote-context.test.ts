import { test } from "node:test";
import assert from "node:assert/strict";
import { quoteContext, speakerOfQuote } from "./quote-context.ts";
import type { Utterance } from "./transcript-format.ts";

/** A turn with one word per second, so timings are easy to read. */
function turn(text: string, speaker = "A", startAt = 0): Utterance {
  const words = text.split(" ").map((w, i) => ({ text: w, start: (startAt + i) * 1000, end: (startAt + i + 1) * 1000 }));
  return { speaker, text, words };
}

const coach = turn("We knew it would be close. The kids never quit on each other tonight. That is who they are. Proud of them.");

test("adds the sentence before and the sentence after, from the same turn, with times", () => {
  const ctx = quoteContext("The kids never quit on each other tonight.", [coach]);
  assert.deepEqual(ctx, {
    before: { text: "We knew it would be close.", seconds: 0 },
    after: { text: "That is who they are.", seconds: 19 },
  });
});

test("a filler sentence at the end of a turn rides with the sentence before it", () => {
  const t = turn("We played our best game. Defense was great all night long. Yeah.");
  const ctx = quoteContext("We played our best game.", [t]);
  assert.equal(ctx?.after?.text, "Defense was great all night long. Yeah.");
});

test("a 1-2 word sentence is folded into its neighbor, not shown alone", () => {
  // "Yeah." is filler and rides with the next real sentence.
  const t = turn("Yeah. We played our best game. Defense was great all night long.");
  const ctx = quoteContext("Defense was great all night long.", [t]);
  assert.equal(ctx?.before?.text, "Yeah. We played our best game.");
  assert.equal(ctx?.after, null);
});

test("a pick that stops mid-sentence gets the rest of that sentence, then the next", () => {
  const ctx = quoteContext("The kids never quit", [coach]);
  assert.equal(ctx?.after?.text, "on each other tonight. That is who they are.");
  assert.equal(ctx?.before?.text, "We knew it would be close.");
});

test("at the start of a turn only the after side shows; at the end only the before side", () => {
  const first = quoteContext("We knew it would be close.", [coach]);
  assert.equal(first?.before, null);
  assert.equal(first?.after?.text, "The kids never quit on each other tonight.");
  const last = quoteContext("That is who they are. Proud of them.", [coach]);
  assert.equal(last?.after, null);
  assert.equal(last?.before?.text, "The kids never quit on each other tonight.");
});

test("the whole turn picked means nothing more to show", () => {
  const t = turn("It was a great night for everyone here.");
  assert.equal(quoteContext("It was a great night for everyone here.", [t]), null);
});

test("never borrows from another speaker's turn", () => {
  const q = turn("What did you tell them at halftime?", "B");
  const a = turn("Keep your heads up and play hard.", "A", 10);
  assert.equal(quoteContext("Keep your heads up and play hard.", [q, a]), null);
});

test("works on turns without word timings (times are then unknown)", () => {
  const t: Utterance = { speaker: "A", text: "First thing here. Second thing here. Third thing here." };
  const ctx = quoteContext("Second thing here.", [t]);
  assert.deepEqual(ctx, {
    before: { text: "First thing here.", seconds: null },
    after: { text: "Third thing here.", seconds: null },
  });
});

test("curly apostrophes and dashes match the stored quote", () => {
  const t = turn("It’s been a long road. We’re back—and we’re hungry. Nobody saw this coming.");
  const ctx = quoteContext("We're back — and we're hungry.", [t]);
  assert.equal(ctx?.before?.text, "It’s been a long road.");
  assert.equal(ctx?.after?.text, "Nobody saw this coming.");
});

test("speakerOfQuote: finds who said a quote by its words", () => {
  const reporter = turn("How did the kids handle the pressure tonight?", "A", 0);
  assert.equal(speakerOfQuote("The kids never quit on each other tonight.", 3, [reporter, { ...coach, speaker: "B", start: 20_000, end: 40_000 }]), "B");
  assert.equal(speakerOfQuote("How did the kids handle the pressure tonight?", 0, [reporter, coach]), "A");
});

test("speakerOfQuote: the same words in two turns go to the turn holding the start time", () => {
  const first = { ...turn("I think so.", "A", 0), start: 0, end: 3000 };
  const second = { ...turn("I think so.", "B", 50), start: 50_000, end: 53_000 };
  assert.equal(speakerOfQuote("I think so.", 51, [first, second]), "B");
  assert.equal(speakerOfQuote("I think so.", 1, [first, second]), "A");
  // A start time inside neither turn picks the nearest one.
  assert.equal(speakerOfQuote("I think so.", 45, [first, second]), "B");
});

test("speakerOfQuote: falls back to the turn holding the time, and gives null when nothing fits", () => {
  const t = { ...turn("Totally different words here.", "B", 10), start: 10_000, end: 14_000 };
  assert.equal(speakerOfQuote("Words that are not there at all", 11, [t]), "B");
  assert.equal(speakerOfQuote("Words that are not there at all", 99, [t]), null);
  assert.equal(speakerOfQuote("anything", 1, []), null);
});
