import { SOCIAL_POST_SCORE_THRESHOLD } from "@/lib/ai/scoring";
import { asUtterances, showQuoteSpeakers, speakerLabel, speakerNamesOf } from "@/lib/transcript-format";
import { quoteContext, speakerOfQuote } from "@/lib/quote-context";
import { resolveSpeakerTokens } from "@/lib/speaker-tokens";
import { QuoteCard, type Quote } from "@/components/quote-card";
import { SocialPostsView } from "@/components/social-posts-view";
import type { Post } from "@/components/post-card";

/** Each post draft arrives with the quote it was written for (`quoteId`); drafts tied to no quote are listed after the quotes. */
type QuotePost = Post & { quoteId: string | null };

export function QuotesView({
  quotes,
  segments,
  speakerNames,
  posts: rawPosts = [],
}: {
  quotes: Quote[];
  segments?: unknown;
  speakerNames?: unknown;
  posts?: QuotePost[];
}) {
  if (quotes.length === 0) return null;

  const ranked = [...quotes].sort((a, b) => b.engagementScore - a.engagementScore);
  // "Show more" text comes from the transcript the page already has; worked out here so the card stays light.
  const utterances = asUtterances(segments);
  // Who said each quote follows the reporter's names, the same way the transcript does.
  const names = speakerNamesOf(speakerNames);
  const labelSpeakers = showQuoteSpeakers(utterances, names);

  // Drafts name their speakers with markers; swap in the reporter's names (or the plain wording when unnamed).
  const posts = rawPosts.map((p) => ({ ...p, copy: resolveSpeakerTokens(p.copy, names) }));
  const postsByQuote = new Map<string, QuotePost[]>();
  for (const p of posts) {
    if (p.quoteId) postsByQuote.set(p.quoteId, [...(postsByQuote.get(p.quoteId) ?? []), p]);
  }
  const quoteIds = new Set(quotes.map((q) => q.id));
  const loose = posts.filter((p) => !p.quoteId || !quoteIds.has(p.quoteId));

  return (
    <div>
      <p className="text-[13px] leading-[19px] text-muted">
        Ranked by predicted engagement. Green is {SOCIAL_POST_SCORE_THRESHOLD} or higher and comes with social posts. Tap See social
        posts on a quote to read them.
      </p>
      <ul className="mt-3 flex flex-col gap-3">
        {ranked.map((q) => {
          const speaker = labelSpeakers ? speakerOfQuote(q.text, q.timestamp, utterances) : null;
          return (
            <QuoteCard
              key={q.id}
              q={q}
              context={quoteContext(q.text, utterances)}
              speaker={speaker ? speakerLabel(speaker, names) : null}
              posts={postsByQuote.get(q.id) ?? []}
            />
          );
        })}
      </ul>
      <SocialPostsView posts={loose} heading="Other post drafts" />
    </div>
  );
}
