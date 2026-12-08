import { TextActions } from "@/components/text-actions";

export interface Post {
  id: string;
  platform: string;
  copy: string;
  /** "check" when wording inside quotation marks isn't in the transcript. */
  quoteCheck?: string | null;
}

/**
 * One drafted post. `source` says where it came from, shown after the platform ("Facebook · 20:18"), so a draft is
 * never separated from the moment it was written for. `className` sets the background, so a card sits clearly
 * against whatever it's placed on.
 */
export function PostCard({ post, source, className = "bg-surface-2" }: { post: Post; source?: string; className?: string }) {
  return (
    <li className={`rounded-3xl p-4 ${className}`}>
      <p className="text-xs font-bold uppercase tracking-wide text-violet-soft">
        {post.platform}
        {source && <span className="font-semibold normal-case tracking-normal text-muted"> · {source}</span>}
      </p>
      <p className="mt-1.5 whitespace-pre-wrap text-[15px] leading-relaxed">{post.copy}</p>
      {post.quoteCheck === "check" && (
        <p className="mt-2 rounded-xl bg-butter/15 px-3 py-2 text-[12px] leading-4 text-butter">
          Check before posting: some wording in quotation marks isn&apos;t in the transcript word for word.
        </p>
      )}
      <TextActions text={post.copy} label={`${post.platform} post`} />
    </li>
  );
}
