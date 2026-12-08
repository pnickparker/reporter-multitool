"use client";

import { useState } from "react";
import { BUTTER_SCORE_THRESHOLD, SOCIAL_POST_SCORE_THRESHOLD } from "@/lib/ai/scoring";
import type { QuoteContext } from "@/lib/quote-context";
import { formatRange } from "@/lib/quote-time";
import { TextActions } from "@/components/text-actions";
import { SeekChip } from "@/components/media-scope";
import { PostCard, type Post } from "@/components/post-card";

export interface Quote {
  id: string;
  text: string;
  timestamp: number;
  /** When the quote ends, in seconds; absent on older quotes (the player then plays on). */
  endTimestamp?: number | null;
  reason: string;
  /** "exact" or "adjusted" (see lib/ai/verify.ts); absent on quotes saved before the check existed. */
  verification?: string | null;
  engagementScore: number;
}

const RING_RADIUS = 20;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/** The engagement score as a ring — mint at or above the post-draft threshold, violet below it. */
function ScoreRing({ score, strong }: { score: number; strong: boolean }) {
  const filled = (Math.max(0, Math.min(100, score)) / 100) * RING_CIRCUMFERENCE;
  return (
    <div
      className="relative h-[52px] w-[52px] shrink-0"
      title={
        strong
          ? "Social posts generated for this quote"
          : `Below the ${SOCIAL_POST_SCORE_THRESHOLD} threshold — no posts generated`
      }
    >
      <svg width="52" height="52" viewBox="0 0 52 52" aria-hidden="true">
        <circle cx="26" cy="26" r={RING_RADIUS} fill="none" strokeWidth="5" className="stroke-line" />
        <circle
          cx="26"
          cy="26"
          r={RING_RADIUS}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${RING_CIRCUMFERENCE}`}
          transform="rotate(-90 26 26)"
          className={strong ? "stroke-mint" : "stroke-violet-soft"}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[15px] font-bold">
        {score}
        <span className="sr-only"> out of 100</span>
      </span>
    </div>
  );
}

/**
 * One best moment. "Show more" adds the sentence before and after from the same speaker's turn (lighter text);
 * the time range, the play button and Copy follow whatever is showing. Not saved: it's back to the pick on reload.
 */
export function QuoteCard({
  q,
  context,
  speaker,
  posts = [],
}: {
  q: Quote;
  context: QuoteContext | null;
  /** Who said it ("Speaker A", or the name the reporter gave them); null when there's nothing worth labelling. */
  speaker?: string | null;
  /** The post drafts written for this quote. */
  posts?: Post[];
}) {
  const [expanded, setExpanded] = useState(false);
  const [showPosts, setShowPosts] = useState(false);
  const strong = q.engagementScore >= SOCIAL_POST_SCORE_THRESHOLD;

  const before = expanded ? context?.before ?? null : null;
  const after = expanded ? context?.after ?? null : null;
  const start = before?.seconds ?? q.timestamp;
  // Only an exact end works for "play just this"; with an unknown end the player plays on, as for older quotes.
  const end = after ? after.seconds : q.endTimestamp;
  const copyText = [before?.text, q.text, after?.text].filter(Boolean).join(" ");

  return (
    <li className="rounded-3xl bg-surface-2 p-4">
      {speaker && <p className="mb-1 text-xs font-bold uppercase tracking-wide text-violet-soft">{speaker}</p>}
      <div className="flex items-start justify-between gap-3">
        <p className="text-[17px] font-medium leading-relaxed">
          &ldquo;
          {before && <span className="font-normal text-muted">{before.text} </span>}
          {q.text}
          {after && <span className="font-normal text-muted"> {after.text}</span>}
          &rdquo;
        </p>
        <ScoreRing score={q.engagementScore} strong={strong} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
        <SeekChip seconds={start} endSeconds={end} label={formatRange(start, end)} />
        {context && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            className="link-action text-violet-soft"
          >
            {expanded ? "Show less" : "Show more"}
          </button>
        )}
        {q.engagementScore >= BUTTER_SCORE_THRESHOLD && (
          <span
            title={`Scored ${BUTTER_SCORE_THRESHOLD} or higher — one of the strongest quotes`}
            className="rounded-full bg-butter px-2.5 py-1 text-xs font-bold text-butter-ink"
          >
            Writes like butter
          </span>
        )}
      </div>
      <p className="mt-2 text-[13px] leading-[19px] text-muted">{q.reason}</p>
      {q.verification === "adjusted" && (
        <p className="mt-2 text-[12px] leading-4 text-butter">
          Adjusted to match the transcript word for word (the AI had skipped some words).
        </p>
      )}
      <TextActions text={copyText} label="quote">
        {posts.length > 0 && (
          <button
            type="button"
            onClick={() => setShowPosts((v) => !v)}
            aria-expanded={showPosts}
            className="tile-btn text-mint"
          >
            {showPosts ? "Hide social posts" : "See social posts"}
          </button>
        )}
      </TextActions>
      {showPosts && posts.length > 0 && (
        <ul className="mt-4 flex flex-col gap-3 border-t border-line pt-4">
          {posts.map((p) => (
            <PostCard key={p.id} post={p} source={formatRange(q.timestamp, q.endTimestamp)} className="bg-surface" />
          ))}
        </ul>
      )}
    </li>
  );
}
