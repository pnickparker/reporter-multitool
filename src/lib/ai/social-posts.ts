import { z } from "zod";
import { parseStructured } from "./run";
import type { AiUsage } from "@/lib/usage/record";
import { AP_STYLE_INSTRUCTION } from "./style";
import { POST_PLATFORMS as PLATFORMS } from "./post-coverage";

const PostsSchema = z.object({
  posts: z.array(
    z.object({
      quoteIndex: z.number().int(),
      platform: z.string(),
      copy: z.string(),
    }),
  ),
});

export interface QuoteForGeneration {
  id: string;
  text: string;
  reason: string;
  /** The speaker's letter ("A") when it can be told who said the quote, else null. */
  speaker?: string | null;
}

export interface GeneratedPostResult {
  quoteId: string | null;
  platform: string;
  copy: string;
}

/**
 * Where a draft would refer to the person who said the quote, the AI writes a marker instead: [[A|the senior sprinter]]
 * is speaker A, with the plain wording to use when the reporter hasn't named them. The page swaps in the name later.
 */
const SPEAKER_MARKER_INSTRUCTION =
  " Some quotes say who spoke them (\"said by speaker A\"). Whenever a draft refers to that person outside quotation marks — by name, role or description — write it as a marker, [[A|plain wording]]: the speaker's letter, a vertical bar, then the wording you would use if you didn't know their name (for example [[A|the senior sprinter]] or [[B|a local parent]]), capitalized as it should read where it sits in the sentence. A real name will be swapped in later; the plain wording is used when none is. Never use a marker inside quotation marks, never guess or invent a name, and only mark the person who said that quote, not other people mentioned.";

export async function generateSocialPosts(
  transcriptText: string,
  quotes: QuoteForGeneration[],
): Promise<{ posts: GeneratedPostResult[]; usage: AiUsage | null }> {
  if (quotes.length === 0) return { posts: [], usage: null };

  const quoteList = quotes
    .map((q, i) => `${i}. "${q.text}" — ${q.reason}${q.speaker ? ` (said by speaker ${q.speaker})` : ""}`)
    .join("\n");
  const anySpeaker = quotes.some((q) => q.speaker);

  const { parsed, usage } = await parseStructured({
    system: `You are a social media editor for a local news outlet, turning flagged interview quotes into ready-to-post drafts. ${AP_STYLE_INSTRUCTION}`,
    prompt: `Full transcript for context:\n${transcriptText}\n\nFlagged quotes:\n${quoteList}\n\nFor each flagged quote above, write one post draft per platform (${PLATFORMS.join(", ")}) — that's ${PLATFORMS.length} drafts per quote. Match each platform's typical tone and length. Reference each quote by its index number (quoteIndex) from the list above. Whenever a draft puts words in quotation marks, they must be the quote's exact words (you may use "…" to skip words); never reword text inside quotation marks.${anySpeaker ? SPEAKER_MARKER_INSTRUCTION : ""}`,
    schema: PostsSchema,
  });

  const posts = parsed.posts;
  return {
    posts: posts.map((p) => ({
      quoteId: quotes[p.quoteIndex]?.id ?? null,
      platform: p.platform,
      copy: p.copy,
    })),
    usage,
  };
}
