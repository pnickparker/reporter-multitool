"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** On an Unassigned project: moves it into the projects of the person using this phone. */
export function ClaimProjectButton({ projectId, projectName }: { projectId: string; projectName: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function claim(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!window.confirm(`Move "${projectName}" to your projects? Others won't see it after this.`)) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/claim`, { method: "POST" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Couldn't move it");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't move it");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" onClick={(e) => void claim(e)} disabled={busy} className="link-action text-mint">
        {busy ? "Moving…" : "Move to my projects"}
      </button>
      {error && <span className="text-xs text-danger">{error}</span>}
    </>
  );
}
