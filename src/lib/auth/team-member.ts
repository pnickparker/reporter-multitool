import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { ADMIN_NAME, TEAM_MEMBER_COOKIE, readMember, sameName, teamSecret } from "./team";

/** The person using the app on this phone, or null if they haven't said yet. */
export async function getTeamMember(): Promise<string | null> {
  const store = await cookies();
  return readMember(store.get(TEAM_MEMBER_COOKIE)?.value, teamSecret());
}

/** Names to offer on the "Who are you?" page: Nick plus everyone who has started a project. */
export async function knownTeamNames(): Promise<string[]> {
  const rows = await prisma.project.findMany({
    where: { createdBy: { not: null } },
    distinct: ["createdBy"],
    select: { createdBy: true },
  });
  const names: string[] = [ADMIN_NAME];
  for (const r of rows) {
    if (r.createdBy && !names.some((n) => sameName(n, r.createdBy))) names.push(r.createdBy);
  }
  return [names[0], ...names.slice(1).sort((a, b) => a.localeCompare(b))];
}
