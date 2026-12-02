import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getTeamMember } from "@/lib/auth/team-member";

/**
 * "Move to my projects": puts an Unassigned project (from before team spaces) into the projects of the person
 * on this phone. Only Unassigned projects can move this way; one that already has a person stays put.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const member = await getTeamMember();
  if (!member) return NextResponse.json({ error: "Choose who you are first" }, { status: 403 });

  // Only while still Unassigned, in one step, so two people pressing at once can't both get it.
  const { count } = await prisma.project.updateMany({ where: { id, createdBy: null }, data: { createdBy: member } });
  if (count === 0) {
    return NextResponse.json({ error: "Someone has already moved this project" }, { status: 409 });
  }
  return NextResponse.json({ createdBy: member });
}
