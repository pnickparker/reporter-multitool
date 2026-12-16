import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canClaimProject,
  canDeleteProject,
  canViewProject,
  groupProjects,
  matchExistingName,
  mergeTeamNames,
  normalizeName,
  readMember,
  signMember,
} from "./team.ts";

const SECRET = "test-secret";

test("a signed name reads back; a hand-edited or foreign cookie doesn't", () => {
  const value = signMember("Fred", SECRET);
  assert.equal(readMember(value, SECRET), "Fred");
  assert.equal(readMember(value.replace("Fred", "Nick"), SECRET), null);
  assert.equal(readMember(signMember("Fred", "other-secret"), SECRET), null);
  assert.equal(readMember(undefined, SECRET), null);
  assert.equal(readMember("garbage", SECRET), null);
  assert.equal(readMember("%E0%A4%A.abc", SECRET), null);
});

test("names with spaces and accents survive the cookie", () => {
  assert.equal(readMember(signMember("José Ruiz", SECRET), SECRET), "José Ruiz");
});

test("typed names are tidied, and an existing spelling wins", () => {
  assert.equal(normalizeName("  Fred   Liggett "), "Fred Liggett");
  assert.equal(normalizeName("   "), null);
  assert.equal(normalizeName(42), null);
  assert.equal(matchExistingName("nick", ["Cody", "Nick"]), "Nick");
  assert.equal(matchExistingName("Fred", ["Cody", "Nick"]), "Fred");
});

test("you can delete only your own projects; Nick can delete any, including Unassigned", () => {
  assert.equal(canDeleteProject("Fred", "Fred"), true);
  assert.equal(canDeleteProject("fred", "Fred"), true);
  assert.equal(canDeleteProject("Fred", "Cody"), false);
  assert.equal(canDeleteProject("Fred", null), false);
  assert.equal(canDeleteProject("Nick", "Cody"), true);
  assert.equal(canDeleteProject("Nick", null), true);
  assert.equal(canDeleteProject(null, "Fred"), false);
});

test("home page groups: mine, everyone else's, unassigned (order kept within each)", () => {
  const projects = [
    { id: "1", createdBy: "Cody" },
    { id: "2", createdBy: null },
    { id: "3", createdBy: "fred" },
    { id: "4", createdBy: "Fred" },
  ];
  const g = groupProjects(projects, "Fred");
  assert.deepEqual(g.mine.map((p) => p.id), ["3", "4"]);
  assert.deepEqual(g.others.map((p) => p.id), ["1"]);
  assert.deepEqual(g.unassigned.map((p) => p.id), ["2"]);
});

test("you can open only your own projects and Unassigned ones; Nick can open any", () => {
  assert.equal(canViewProject("Fred", "Fred"), true);
  assert.equal(canViewProject("Fred", "Cody"), false);
  assert.equal(canViewProject("Fred", null), true);
  assert.equal(canViewProject(null, "Fred"), false);
  assert.equal(canViewProject(null, null), true);
  assert.equal(canViewProject("nick", "Cody"), true);
});

test("only an Unassigned project can be moved, and only by someone who has picked a name", () => {
  assert.equal(canClaimProject("Fred", null), true);
  assert.equal(canClaimProject("Fred", "Cody"), false);
  assert.equal(canClaimProject(null, null), false);
});

test("the picker always lists Nick, Cody, Fred, Michael and Babir, then any other project starters", () => {
  assert.deepEqual(mergeTeamNames([]), ["Nick", "Cody", "Fred", "Michael", "Babir"]);
  assert.deepEqual(mergeTeamNames(["michael", "Zed", "cody", "Abe"]), ["Nick", "Cody", "Fred", "Michael", "Babir", "Abe", "Zed"]);
});
