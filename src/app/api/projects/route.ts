import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getTeamMember } from "@/lib/auth/team-member";
import { canViewProject } from "@/lib/auth/team";

export async function GET() {
  const user = await getCurrentUser();
  const projects = await prisma.project.findMany({
    where: { ownerId: user.id },
    include: { _count: { select: { assets: true } } },
    orderBy: { createdAt: "desc" },
  });
  const member = await getTeamMember();
  return NextResponse.json(projects.filter((p) => canViewProject(member, p.createdBy)));
}

export async function POST(req: NextRequest) {
  const user = await getCurrentUser();
  const body = await req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";

  if (!name) {
    return NextResponse.json({ error: "Project name is required" }, { status: 400 });
  }

  const project = await prisma.project.create({
    data: { name, tags: [], ownerId: user.id, createdBy: await getTeamMember() },
  });

  return NextResponse.json(project, { status: 201 });
}
