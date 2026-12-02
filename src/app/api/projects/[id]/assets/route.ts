import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/current-user";
import { canViewProjectId } from "@/lib/auth/team-member";
import { createAssetFromFormData, AssetUploadError } from "@/lib/assets/create-asset";

/** POST here can still trigger transcription via after() for AUDIO/VIDEO — see the same note in /api/assets/[id]/finalize/route.ts. */
export const maxDuration = 300;

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Team spaces: someone else's project stays out of reach, even by its link.
  if (!(await canViewProjectId(id))) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const assets = await prisma.asset.findMany({
    where: { projectId: id },
    orderBy: { uploadedAt: "desc" },
  });
  return NextResponse.json(assets);
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: projectId } = await params;
  const user = await getCurrentUser();

  const project = await prisma.project.findUnique({ where: { id: projectId } });
  if (!project || project.ownerId !== user.id) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const formData = await req.formData();

  try {
    const asset = await createAssetFromFormData(projectId, formData, user);
    return NextResponse.json(asset, { status: 201 });
  } catch (err) {
    if (err instanceof AssetUploadError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
