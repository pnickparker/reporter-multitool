import { canDeleteProject } from "../auth/team.ts";
import { isStuckProcessing } from "./processing-limits.ts";

/** What the delete route needs to know about a file to decide whether it may go. */
export type DeletableAsset = {
  status: string;
  uploadedAt: Date;
  processingStartedAt: Date | null;
};

export type DeleteVerdict =
  | { ok: true; /** An upload that never finished has no transcript or posts to remove; anyone who can open the project may clear it. */ unfinished: boolean }
  | { ok: false; status: 403 | 409; error: string };

/**
 * Whether this person may delete this file from a project.
 *
 * - An unfinished upload (UPLOADING) is just a leftover placeholder; it keeps its old rule.
 * - A finished or failed file can be deleted only by the person who started the project, or Nick
 *   (the same rule as deleting a whole project).
 * - A file that is still being processed can't be deleted, because the server is about to write
 *   its transcript and posts into it. One that has been "processing" far too long (stuck) can.
 */
export function deleteVerdict(
  asset: DeletableAsset,
  member: string | null,
  projectCreatedBy: string | null,
): DeleteVerdict {
  if (asset.status === "UPLOADING") return { ok: true, unfinished: true };

  if (!canDeleteProject(member, projectCreatedBy)) {
    return {
      ok: false,
      status: 403,
      error: projectCreatedBy ? `Only ${projectCreatedBy} or Nick can delete files from this project` : "Only Nick can delete files from this project",
    };
  }

  const processing = asset.status === "TRANSCRIBING" || asset.status === "GENERATING";
  if (processing && !isStuckProcessing(asset)) {
    return { ok: false, status: 409, error: "This file is still being processed. Wait until it finishes, then delete it." };
  }

  return { ok: true, unfinished: false };
}
