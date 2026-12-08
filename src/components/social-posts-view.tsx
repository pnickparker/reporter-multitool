import { PostCard, type Post } from "@/components/post-card";

/**
 * Post drafts shown as a plain list. Each draft normally sits under the quote it was written for (see the quote
 * card); this list is for any draft that isn't tied to a quote, so no draft can ever be hidden.
 */
export function SocialPostsView({ posts, heading = "Social post drafts" }: { posts: Post[]; heading?: string }) {
  if (posts.length === 0) return null;

  return (
    <div className="mt-6">
      <h3 className="font-display text-xl font-extrabold">{heading}</h3>
      <ul className="mt-3 flex flex-col gap-3">
        {posts.map((p) => (
          <PostCard key={p.id} post={p} />
        ))}
      </ul>
    </div>
  );
}
