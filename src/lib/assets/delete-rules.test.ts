import { test } from "node:test";
import assert from "node:assert/strict";
import { deleteVerdict } from "./delete-rules.ts";

const NOW = Date.now();
const minutesAgo = (m: number) => new Date(NOW - m * 60 * 1000);

const ready = { status: "READY", uploadedAt: minutesAgo(600), processingStartedAt: minutesAgo(590) };
const failed = { status: "ERROR", uploadedAt: minutesAgo(600), processingStartedAt: minutesAgo(590) };
const unfinished = { status: "UPLOADING", uploadedAt: minutesAgo(300), processingStartedAt: null };
const processingNow = { status: "TRANSCRIBING", uploadedAt: minutesAgo(5), processingStartedAt: minutesAgo(2) };
const generatingNow = { status: "GENERATING", uploadedAt: minutesAgo(5), processingStartedAt: minutesAgo(2) };
const stuck = { status: "TRANSCRIBING", uploadedAt: minutesAgo(90), processingStartedAt: minutesAgo(60) };

test("the person who started the project can delete a finished file", () => {
  assert.deepEqual(deleteVerdict(ready, "Fred", "Fred"), { ok: true, unfinished: false });
  assert.deepEqual(deleteVerdict(ready, "fred", "Fred"), { ok: true, unfinished: false });
});

test("Nick can delete a finished file from anyone's project, including an Unassigned one", () => {
  assert.deepEqual(deleteVerdict(ready, "Nick", "Cody"), { ok: true, unfinished: false });
  assert.deepEqual(deleteVerdict(ready, "Nick", null), { ok: true, unfinished: false });
});

test("someone else, or nobody picked yet, can't delete a finished file", () => {
  const other = deleteVerdict(ready, "Cody", "Fred");
  assert.equal(other.ok, false);
  if (!other.ok) {
    assert.equal(other.status, 403);
    assert.match(other.error, /Only Fred or Nick/);
  }
  const unassigned = deleteVerdict(ready, "Cody", null);
  assert.equal(unassigned.ok, false);
  if (!unassigned.ok) assert.match(unassigned.error, /Only Nick/);
  assert.equal(deleteVerdict(ready, null, "Fred").ok, false);
});

test("a failed file can be deleted too", () => {
  assert.deepEqual(deleteVerdict(failed, "Fred", "Fred"), { ok: true, unfinished: false });
});

test("a file still being processed is refused, however it is labelled", () => {
  for (const asset of [processingNow, generatingNow]) {
    const v = deleteVerdict(asset, "Nick", "Fred");
    assert.equal(v.ok, false);
    if (!v.ok) {
      assert.equal(v.status, 409);
      assert.match(v.error, /still being processed/);
    }
  }
});

test("a file stuck in processing for far too long can be deleted", () => {
  assert.deepEqual(deleteVerdict(stuck, "Fred", "Fred"), { ok: true, unfinished: false });
});

test("a refusal for permission comes before the processing message", () => {
  const v = deleteVerdict(processingNow, "Cody", "Fred");
  assert.equal(v.ok, false);
  if (!v.ok) assert.equal(v.status, 403);
});

test("an unfinished upload keeps its old rule: anyone who can open the project may clear it", () => {
  assert.deepEqual(deleteVerdict(unfinished, "Cody", "Fred"), { ok: true, unfinished: true });
  assert.deepEqual(deleteVerdict(unfinished, null, null), { ok: true, unfinished: true });
});
