import { prisma } from "@/lib/db";
import { recordUsage } from "@/lib/usage/record";
import { generateSocialPosts } from "./social-posts";
import { fillMissingPosts } from "./post-coverage";
import { checkPostQuotes, turnsFrom } from "./verify";

/**
 * Writes post drafts for every best moment scoring 70+ that doesn't have all its drafts yet — in any
 * recording, whether it's the first run or a "Write posts" retry. Drafts are saved as they arrive, so a
 * later failure never loses earlier ones. Never throws for an AI problem: returns how many moments are
 * still without drafts so the caller can tell the reporter.
 */
export async function writeMissingPosts(assetId: string): Promise<{ stillMissing: number; written: number }> {
  const asset = await prisma.asset.findUniqueOrThrow({
    where: { id: assetId },
    include: { transcript: true, flaggedQuotes: true, socialPosts: { select: { quoteId: true, platform: true } } },
  });
  if (!asset.transcript) return { stillMissing: 0, written: 0 };
  const transcript = asset.transcript;
  const turns = turnsFrom(transcript.segments, transcript.text);

  let written = 0;
  const { stillMissing } = await fillMissingPosts({
    quotes: asset.flaggedQuotes,
    existing: asset.socialPosts,
    onError: (err) => console.error(`Writing posts failed for asset ${assetId}:`, err),
    generate: async (quotes) => {
      const { posts, usage } = await generateSocialPosts(
        transcript.text,
        quotes.map((q) => ({ id: q.id, text: q.text, reason: q.reason })),
      );
      if (usage) await recordUsage(assetId, { kind: "posts", usage });
      return posts;
    },
    // Save each pass's usable drafts right away.
    save: async (drafts) => {
      if (drafts.length === 0) return;
      await prisma.generatedSocialPost.createMany({
        data: drafts.map((p) => ({
          assetId,
          quoteId: p.quoteId,
          platform: p.platform,
          copy: p.copy,
          quoteCheck: checkPostQuotes(p.copy, turns),
        })),
      });
      written += drafts.length;
    },
  });
  return { stillMissing: stillMissing.length, written };
}
