import { NextRequest, NextResponse } from "next/server";
import { canViewProjectId } from "@/lib/auth/team-member";
import { prisma } from "@/lib/db";
import { buildProjectText } from "@/lib/export/asset-text";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Team spaces: someone else's project stays out of reach, even by its link.
  if (!(await canViewProjectId(id))) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const project = await prisma.project.findUnique({
    where: { id },
    include: {
      assets: {
        orderBy: { uploadedAt: "desc" },
        include: { transcript: true, flaggedQuotes: true, socialPosts: true },
      },
    },
  });

  if (!project) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const text = buildProjectText(project, project.assets);
  const safeName = project.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase();

  return new NextResponse(text, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="${safeName}-full-project.txt"`,
    },
  });
}
