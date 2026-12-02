import { NextRequest, NextResponse } from "next/server";
import { canViewAssetId } from "@/lib/auth/team-member";
import { prisma } from "@/lib/db";
import { buildAssetMarkdown } from "@/lib/export/asset-markdown";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Team spaces: someone else's project stays out of reach, even by its link.
  if (!(await canViewAssetId(id))) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const asset = await prisma.asset.findUnique({
    where: { id },
    include: { project: true, transcript: true, flaggedQuotes: true, socialPosts: true },
  });

  if (!asset) {
    return NextResponse.json({ error: "Asset not found" }, { status: 404 });
  }

  const markdown = buildAssetMarkdown(asset);
  const safeName = asset.project.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase();
  const filename = `${safeName}-${asset.type.toLowerCase()}-${asset.id.slice(0, 8)}.md`;

  return new NextResponse(markdown, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
