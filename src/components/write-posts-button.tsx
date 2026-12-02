"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** For a recording whose strongest moments (70+) have no post drafts: writes them now. */
export function WritePostsButton({ assetId, missing }: { assetId: string; missing: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/assets/${assetId}/posts`, { method: "POST" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Couldn't write the posts");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't write the posts");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-2 rounded-2xl bg-surface-2 px-3 py-2">
      <p className="text-xs leading-5 text-butter">
        {missing === 1 ? "One of the strongest moments has" : `${missing} of the strongest moments have`} no post drafts yet.
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void start()} disabled={busy} className="btn-secondary">
          {busy ? "Writing posts…" : "Write posts"}
        </button>
        {error && <span className="text-xs text-danger">{error}</span>}
      </div>
    </div>
  );
}
