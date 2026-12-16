import { NextRequest, NextResponse } from "next/server";
import { canViewAssetId, getTeamMember } from "@/lib/auth/team-member";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/current-user";
import { deleteVerdict } from "@/lib/assets/delete-rules";

/**
 * Removes a file from a project.
 *
 * - An upload that never finished (UPLOADING) is a leftover placeholder: it is simply cleared.
 *   An auto-named "Quick Capture" project that ends up empty goes with it, so a failed quick
 *   capture leaves nothing behind.
 * - A finished or failed file is removed together with its transcript, quotes and social posts,
 *   but only by the person who started the project or Nick (see deleteVerdict). A file that is
 *   still being processed is refused.
 *
 * The recording itself stays in Drive, and the cost log (UsageRecord) is kept, so spending
 * totals stay accurate. Nothing here touches Drive.
 */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Team spaces: someone else's project stays out of reach, even by its link.
  if (!(await canViewAssetId(id))) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const user = await getCurrentUser();

  const asset = await prisma.asset.findUnique({ where: { id }, include: { project: true } });
  if (!asset || asset.project.ownerId !== user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const verdict = deleteVerdict(asset, await getTeamMember(), asset.project.createdBy);
  if (!verdict.ok) return NextResponse.json({ error: verdict.error }, { status: verdict.status });

  if (verdict.unfinished) {
    await prisma.asset.delete({ where: { id } });
  } else {
    await prisma.$transaction([
      prisma.generatedSocialPost.deleteMany({ where: { assetId: id } }),
      prisma.flaggedQuote.deleteMany({ where: { assetId: id } }),
      prisma.transcript.deleteMany({ where: { assetId: id } }),
      prisma.asset.delete({ where: { id } }),
    ]);
  }

  const remaining = await prisma.asset.count({ where: { projectId: asset.projectId } });
  const autoNamed = asset.project.name.startsWith("Quick Capture — ");
  if (remaining === 0 && autoNamed) {
    await prisma.project.delete({ where: { id: asset.projectId } });
    return NextResponse.json({ removed: true, projectRemoved: true });
  }
  return NextResponse.json({ removed: true, projectRemoved: false });
}
