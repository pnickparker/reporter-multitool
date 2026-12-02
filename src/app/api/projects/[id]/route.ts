import { NextRequest, NextResponse } from "next/server";
import { canViewProjectId } from "@/lib/auth/team-member";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getTeamMember } from "@/lib/auth/team-member";
import { canDeleteProject } from "@/lib/auth/team";

/**
 * Pre-event/contextual project details (title/notes/date/venue) — all
 * optional, fillable whenever, per the Product Plan's "capture must never
 * wait on organization" principle.
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Team spaces: someone else's project stays out of reach, even by its link.
  if (!(await canViewProjectId(id))) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const user = await getCurrentUser();

  const project = await prisma.project.findUnique({ where: { id } });
  if (!project || project.ownerId !== user.id) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const data: {
    name?: string;
    notes?: string | null;
    venue?: string | null;
    eventDate?: Date | null;
    tags?: string[];
  } = {};

  if (body.name !== undefined) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name) return NextResponse.json({ error: "Project name cannot be empty" }, { status: 400 });
    data.name = name;
  }
  if (body.notes !== undefined) {
    data.notes = typeof body.notes === "string" && body.notes.trim() ? body.notes.trim() : null;
  }
  if (body.venue !== undefined) {
    data.venue = typeof body.venue === "string" && body.venue.trim() ? body.venue.trim() : null;
  }
  if (body.eventDate !== undefined) {
    data.eventDate = typeof body.eventDate === "string" && body.eventDate ? new Date(body.eventDate) : null;
  }
  if (body.tags !== undefined) {
    if (!Array.isArray(body.tags) || !body.tags.every((t: unknown) => typeof t === "string")) {
      return NextResponse.json({ error: "tags must be an array of strings" }, { status: 400 });
    }
    data.tags = body.tags.map((t: string) => t.trim()).filter(Boolean);
  }

  const updated = await prisma.project.update({ where: { id }, data });
  return NextResponse.json(updated);
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Team spaces: someone else's project stays out of reach, even by its link.
  if (!(await canViewProjectId(id))) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const user = await getCurrentUser();

  const project = await prisma.project.findUnique({ where: { id } });
  if (!project || project.ownerId !== user.id) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }
  // Team spaces: only the person who started a project (or Nick) can delete it.
  if (!canDeleteProject(await getTeamMember(), project.createdBy)) {
    return NextResponse.json(
      { error: project.createdBy ? `Only ${project.createdBy} or Nick can delete this project` : "Only Nick can delete this project" },
      { status: 403 },
    );
  }

  const assets = await prisma.asset.findMany({ where: { projectId: id }, select: { id: true } });
  const assetIds = assets.map((a) => a.id);

  await prisma.$transaction([
    prisma.generatedSocialPost.deleteMany({ where: { assetId: { in: assetIds } } }),
    prisma.flaggedQuote.deleteMany({ where: { assetId: { in: assetIds } } }),
    prisma.transcript.deleteMany({ where: { assetId: { in: assetIds } } }),
    prisma.asset.deleteMany({ where: { projectId: id } }),
    prisma.project.delete({ where: { id } }),
  ]);

  return new NextResponse(null, { status: 204 });
}
