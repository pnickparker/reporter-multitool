/**
 * Which best moments still need post drafts, and the retry loop that fills the gaps.
 * Kept free of database and AI imports so it can be tested on its own.
 */

import { SOCIAL_POST_SCORE_THRESHOLD } from "./scoring.ts";

export const POST_PLATFORMS = ["Twitter/X", "Instagram", "Facebook"] as const;

/** How many times the AI is asked to fill in drafts a first pass left out. */
export const POST_RETRY_ATTEMPTS = 2;

export interface CoverageQuote {
  id: string;
  engagementScore: number;
}

export interface CoveragePost {
  quoteId: string | null;
  platform: string;
}

/**
 * The post-worthy quotes (score at or above the threshold) that don't yet have a draft for every platform —
 * whatever recording they came from. Order follows the quotes given.
 */
export function quotesNeedingPosts<Q extends CoverageQuote>(quotes: Q[], posts: CoveragePost[]): Q[] {
  const have = new Map<string, Set<string>>();
  for (const p of posts) {
    if (!p.quoteId) continue;
    if (!have.has(p.quoteId)) have.set(p.quoteId, new Set());
    have.get(p.quoteId)!.add(p.platform);
  }
  return quotes.filter(
    (q) => q.engagementScore >= SOCIAL_POST_SCORE_THRESHOLD && POST_PLATFORMS.some((platform) => !have.get(q.id)?.has(platform)),
  );
}

/**
 * Keeps only drafts that belong to a known quote and a known platform, one per quote and platform — the
 * AI occasionally returns a bad index, an invented platform or a repeat, none of which should be saved.
 */
export function usableDrafts<T extends CoveragePost>(drafts: T[], knownQuoteIds: string[]): T[] {
  const known = new Set(knownQuoteIds);
  const seen = new Set<string>();
  return drafts.filter((d) => {
    if (!d.quoteId || !known.has(d.quoteId)) return false;
    if (!(POST_PLATFORMS as readonly string[]).includes(d.platform)) return false;
    const key = `${d.quoteId}|${d.platform}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Asks `generate` for drafts for every quote that needs them, then asks again (for just the leftovers)
 * up to `attempts` times in all. A failed attempt counts as an attempt, not a failure of the whole
 * recording. Returns the usable new drafts, and the quotes that still have gaps afterwards.
 */
export async function fillMissingPosts<Q extends CoverageQuote, D extends CoveragePost>(args: {
  quotes: Q[];
  existing: CoveragePost[];
  generate: (quotes: Q[]) => Promise<D[]>;
  attempts?: number;
  /** Called with each pass's new usable drafts, so they can be saved before the next pass. */
  save?: (drafts: D[]) => Promise<void>;
  onError?: (err: unknown) => void;
}): Promise<{ drafts: D[]; stillMissing: Q[] }> {
  const attempts = args.attempts ?? POST_RETRY_ATTEMPTS;
  const drafts: D[] = [];
  let missing = quotesNeedingPosts(args.quotes, args.existing);

  for (let attempt = 0; attempt < attempts && missing.length > 0; attempt++) {
    try {
      const fresh = usableDrafts(
        await args.generate(missing),
        missing.map((q) => q.id),
      );
      // Don't double up on a platform a quote already has from an earlier pass.
      const have = new Set([...args.existing, ...drafts].map((d) => `${d.quoteId}|${d.platform}`));
      const added = fresh.filter((d) => !have.has(`${d.quoteId}|${d.platform}`));
      await args.save?.(added);
      drafts.push(...added);
    } catch (err) {
      args.onError?.(err);
    }
    missing = quotesNeedingPosts(args.quotes, [...args.existing, ...drafts]);
  }
  return { drafts, stillMissing: missing };
}
