import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { ADMIN_NAME, TEAM_MEMBER_COOKIE, canViewProject, readMember, sameName, teamSecret } from "./team";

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

/** Team spaces: whether the person on this phone may open this project (see canViewProject). False if it doesn't exist. */
export async function canViewProjectId(projectId: string): Promise<boolean> {
  const project = await prisma.project.findUnique({ where: { id: projectId }, select: { createdBy: true } });
  return project !== null && canViewProject(await getTeamMember(), project.createdBy);
}

/** The same check for a recording or file, by the project it belongs to. */
export async function canViewAssetId(assetId: string): Promise<boolean> {
  const asset = await prisma.asset.findUnique({ where: { id: assetId }, select: { project: { select: { createdBy: true } } } });
  return asset !== null && canViewProject(await getTeamMember(), asset.project.createdBy);
}
