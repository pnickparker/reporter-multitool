import { test } from "node:test";
import assert from "node:assert/strict";
import { hasSpeakerTokens, resolveSpeakerTokens } from "./speaker-tokens.ts";

const copy = "[[A|The senior sprinter]] says \"my dad will tell you I didn't lose a race.\" [[A|The senior sprinter]]'s coach agrees.";

test("a named speaker replaces the marker, every time it appears", () => {
  assert.equal(
    resolveSpeakerTokens(copy, { A: "Jake Miller" }),
    "Jake Miller says \"my dad will tell you I didn't lose a race.\" Jake Miller's coach agrees.",
  );
});

test("an unnamed speaker reads as the plain wording, as drafts always have", () => {
  assert.equal(
    resolveSpeakerTokens(copy, {}),
    "The senior sprinter says \"my dad will tell you I didn't lose a race.\" The senior sprinter's coach agrees.",
  );
  assert.equal(resolveSpeakerTokens(copy, { B: "Someone Else" }), resolveSpeakerTokens(copy, {}));
});

test("only the named speaker is swapped when a draft marks two people", () => {
  const two = "[[A|the coach]] praised [[B|a senior]].";
  assert.equal(resolveSpeakerTokens(two, { B: "Jake Miller" }), "the coach praised Jake Miller.");
});

test("a marker with no plain wording and no name still reads", () => {
  assert.equal(resolveSpeakerTokens("[[A]] spoke.", {}), "the speaker spoke.");
  assert.equal(resolveSpeakerTokens("[[A]] spoke.", { A: "Jake Miller" }), "Jake Miller spoke.");
});

test("drafts written before markers existed pass through untouched", () => {
  const old = "The senior sprinter says \"hello\" [see below] and #swimming.";
  assert.equal(resolveSpeakerTokens(old, { A: "Jake Miller" }), old);
  assert.equal(hasSpeakerTokens(old), false);
  assert.equal(hasSpeakerTokens(copy), true);
});
