"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Removes one file from a project: its transcript, quotes and social posts go from the app.
 * The recording itself stays in Drive, so it can be re-uploaded or opened from there.
 */
export function DeleteFileButton({
  assetId,
  fileLabel,
  isLastFile,
}: {
  assetId: string;
  /** What to call the file in the confirmation, e.g. "this video". */
  fileLabel: string;
  /** True when this is the project's only file: the project stays, empty, unless it is an auto-named Quick Capture. */
  isLastFile: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    const sure = window.confirm(
      `Delete ${fileLabel}?\n\nIts transcript, best moments and social posts will be removed from the app, and this can't be undone here. The original recording stays in Drive.${
        isLastFile ? "\n\nThis is the only file in the project, so the project will be empty afterwards." : ""
      }`,
    );
    if (!sure) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/assets/${assetId}`, { method: "DELETE" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Couldn't delete it");
      const result = await res.json();
      if (result.projectRemoved) router.push("/");
      else router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't delete it");
      setBusy(false);
    }
  }

  return (
    <div className="mt-2">
      <button type="button" onClick={() => void handleDelete()} disabled={busy} className="link-action text-danger">
        {busy ? "Deleting…" : "Delete this file"}
      </button>
      {error && <span className="ml-2 text-xs text-danger">{error}</span>}
    </div>
  );
}
