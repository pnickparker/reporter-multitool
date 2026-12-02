import { prisma } from "@/lib/db";
import { flagQuotes } from "./quotes";
import { writeMissingPosts } from "./write-posts";
import { errorMessage } from "@/lib/error-message";
import { SOCIAL_POST_SCORE_THRESHOLD } from "./scoring";
import { recordUsage } from "@/lib/usage/record";
import { alertAssetProblem } from "@/lib/alerts";

/**
 * Runs after transcription completes (see transcription/process.ts) — quote
 * flagging and social post generation both need the finished transcript.
 */
export async function processAiPipeline(assetId: string) {
  try {
    const asset = await prisma.asset.findUniqueOrThrow({
      where: { id: assetId },
      include: { transcript: true },
    });
    if (!asset.transcript) throw new Error("No transcript to process");

    const { quotes: flagged, usage: quotesUsage } = await flagQuotes(asset.transcript.text, asset.transcript.segments);
    await recordUsage(assetId, { kind: "quotes", usage: quotesUsage });

    await Promise.all(
      flagged.map((q) =>
        prisma.flaggedQuote.create({
          data: {
            assetId,
            text: q.text,
            timestamp: q.timestampSeconds,
            reason: q.reason,
            engagementScore: q.engagementScore,
            verification: q.verification,
            endTimestamp: q.endSeconds,
          },
        }),
      ),
    );

    // Every flagged quote is saved above regardless of score, so reporters can still see the full list — only the
    // strongest quotes (70+) get posts drafted. A quote the AI leaves out is asked for again; if it still has no
    // drafts, the recording finishes anyway (the page shows a note and a "Write posts" button) and an alert goes out.
    const { stillMissing } = await writeMissingPosts(assetId);
    if (stillMissing > 0) {
      await alertAssetProblem(
        assetId,
        "Post drafts are missing for some best moments",
        `${stillMissing} best moment(s) scoring ${SOCIAL_POST_SCORE_THRESHOLD}+ still have no post drafts after retrying.`,
      );
    }

    await prisma.asset.update({ where: { id: assetId }, data: { status: "READY" } });
  } catch (err) {
    console.error(`AI pipeline failed for asset ${assetId}:`, err);
    await prisma.asset.update({
      where: { id: assetId },
      data: { status: "ERROR", errorMessage: errorMessage(err) },
    });
    await alertAssetProblem(assetId, "The AI steps failed for a recording", errorMessage(err));
  }
}
