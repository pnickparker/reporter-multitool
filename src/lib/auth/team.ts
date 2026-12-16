import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Team spaces: who's using the app on this phone, chosen after the shared passphrase.
 * Soft separation, not security — anyone with the passphrase can pick any name. It decides
 * which projects show as "mine" and who may delete a project. When real accounts arrive,
 * the name on each project becomes its real owner.
 *
 * Free of Next.js and database imports so it can be tested on its own.
 */

export const TEAM_MEMBER_COOKIE = "team_member";

/** Can delete any project, including older ones that have no creator ("Unassigned"). */
export const ADMIN_NAME = "Nick";

/** Everyone on the team always gets a space and a spot on the "Who are you?" list, even before their first project. */
export const TEAM_ROSTER = ["Nick", "Cody", "Fred", "Michael", "Babir"] as const;

const MAX_NAME_LENGTH = 40;

/** Signs the team-member cookie; the passphrase is already the one secret the app's gate depends on. */
export function teamSecret(): string {
  return `team:${process.env.SITE_PASSPHRASE ?? ""}`;
}

/** Trims and tidies a typed name; null when nothing usable is left. */
export function normalizeName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.replace(/\s+/g, " ").trim().slice(0, MAX_NAME_LENGTH).trim();
  return name.length > 0 ? name : null;
}

/** Names match whatever the capitals: "nick" and "Nick" are the same person. */
export function sameName(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  return a.toLocaleLowerCase("en-US") === b.toLocaleLowerCase("en-US");
}

/** An existing spelling of the name if there is one, so "nick" typed on a new phone becomes "Nick". */
export function matchExistingName(name: string, existing: string[]): string {
  return existing.find((e) => sameName(e, name)) ?? name;
}

/** The picker list: the roster first (Nick on top), then anyone else who has started a project, A to Z. Roster spelling wins. */
export function mergeTeamNames(fromProjects: string[]): string[] {
  const names: string[] = [...TEAM_ROSTER];
  const extras: string[] = [];
  for (const n of fromProjects) {
    if (![...names, ...extras].some((e) => sameName(e, n))) extras.push(n);
  }
  return [...names, ...extras.sort((a, b) => a.localeCompare(b))];
}

function signature(name: string, secret: string): string {
  return createHmac("sha256", secret).update(`team-member:${name}`).digest("hex");
}

/** The cookie value: the name plus a signature, so the cookie can't be hand-edited to another name. */
export function signMember(name: string, secret: string): string {
  return `${encodeURIComponent(name)}.${signature(name, secret)}`;
}

/** The name in a cookie value, or null if it's missing, malformed or not signed by us. */
export function readMember(value: string | undefined, secret: string): string | null {
  if (!value) return null;
  const dot = value.lastIndexOf(".");
  if (dot <= 0) return null;
  let name: string;
  try {
    name = decodeURIComponent(value.slice(0, dot));
  } catch {
    return null;
  }
  const given = Buffer.from(value.slice(dot + 1));
  const expected = Buffer.from(signature(name, secret));
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return normalizeName(name);
}

export function isAdmin(member: string | null): boolean {
  return sameName(member, ADMIN_NAME);
}

/**
 * Who can open a project: its creator, and Nick. Unassigned projects (from before team spaces) are a shared
 * space everyone can open, so each person can find theirs and move it into their own projects.
 */
export function canViewProject(member: string | null, createdBy: string | null): boolean {
  if (!createdBy) return true;
  return isAdmin(member) || sameName(member, createdBy);
}

/** Anyone can move an Unassigned project into their own; a project that already has a person stays put. */
export function canClaimProject(member: string | null, createdBy: string | null): boolean {
  return Boolean(member) && !createdBy;
}

/** You can delete your own projects; Nick can delete any, including Unassigned ones. */
export function canDeleteProject(member: string | null, createdBy: string | null): boolean {
  if (!member) return false;
  if (isAdmin(member)) return true;
  return sameName(member, createdBy);
}

/** Home page order: mine first, then everyone else's, then the older projects nobody is stamped on. */
export function groupProjects<P extends { createdBy: string | null }>(
  projects: P[],
  member: string | null,
): { mine: P[]; others: P[]; unassigned: P[] } {
  const mine: P[] = [];
  const others: P[] = [];
  const unassigned: P[] = [];
  for (const p of projects) {
    if (!p.createdBy) unassigned.push(p);
    else if (sameName(p.createdBy, member)) mine.push(p);
    else others.push(p);
  }
  return { mine, others, unassigned };
}
