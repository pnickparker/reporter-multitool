import { SOCIAL_POST_SCORE_THRESHOLD } from "@/lib/ai/scoring";
import { asUtterances } from "@/lib/transcript-format";
import { quoteContext } from "@/lib/quote-context";
import { QuoteCard, type Quote } from "@/components/quote-card";

export function QuotesView({ quotes, segments }: { quotes: Quote[]; segments?: unknown }) {
  if (quotes.length === 0) return null;

  const ranked = [...quotes].sort((a, b) => b.engagementScore - a.engagementScore);
  // "Show more" text comes from the transcript the page already has; worked out here so the card stays light.
  const utterances = asUtterances(segments);

  return (
    <div className="mt-5">
      <h3 className="font-display text-xl font-extrabold">Best moments</h3>
      <p className="mt-1 text-[13px] leading-[19px] text-muted">
        Ranked by predicted engagement. Green is {SOCIAL_POST_SCORE_THRESHOLD} or higher and comes with post drafts.
      </p>
      <ul className="mt-3 flex flex-col gap-3">
        {ranked.map((q) => (
          <QuoteCard key={q.id} q={q} context={quoteContext(q.text, utterances)} />
        ))}
      </ul>
    </div>
  );
}
