import { NextResponse } from "next/server";
import { canViewAssetId } from "@/lib/auth/team-member";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/current-user";
import { writeMissingPosts } from "@/lib/ai/write-posts";

/** One or two AI calls, run while the reporter waits. */
export const maxDuration = 300;

/**
 * "Write posts": drafts posts for any best moment scoring 70+ that has none (or not all three platforms).
 * Moments that already have their drafts are left alone, so pressing it twice never duplicates anything.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Team spaces: someone else's project stays out of reach, even by its link.
  if (!(await canViewAssetId(id))) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const user = await getCurrentUser();

  const asset = await prisma.asset.findUnique({ where: { id }, include: { project: true, transcript: true } });
  if (!asset || asset.project.ownerId !== user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!asset.transcript) return NextResponse.json({ error: "There's no transcript to write posts from" }, { status: 409 });
  if (asset.status === "TRANSCRIBING" || asset.status === "GENERATING" || asset.status === "UPLOADING") {
    return NextResponse.json({ error: "This recording is still being processed" }, { status: 409 });
  }

  const { stillMissing, written } = await writeMissingPosts(id);
  if (stillMissing > 0 && written === 0) {
    return NextResponse.json({ error: "The posts couldn't be written just now. Please try again in a minute." }, { status: 502 });
  }
  return NextResponse.json({ written, stillMissing });
}
