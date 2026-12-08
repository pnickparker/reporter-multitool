"use client";

import { useEffect, useState, type ReactNode } from "react";

/** Fallback for browsers that refuse the async clipboard API: select a throwaway textarea and use the older copy command. */
function legacyCopy(text: string): boolean {
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(area);
  return ok;
}

/** Full 44px thumb-sized on touch screens; slimmer when the pointer is a mouse (see .tile-btn). */
const BUTTON_CLASS = "tile-btn";

/** Copy — and, where the phone supports it, Share — a piece of text like a flagged quote or a drafted post. */
export function TextActions({
  text,
  label,
  className = "mt-3",
  children,
}: {
  text: string;
  label: string;
  className?: string;
  /** More tiles for the same row (for example "See social posts" on a quote). */
  children?: ReactNode;
}) {
  const [feedback, setFeedback] = useState<string | null>(null);
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    // Post-mount so the server-rendered HTML (no `navigator`) matches the first client render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCanShare(!!navigator.share);
  }, []);

  async function copy() {
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      ok = legacyCopy(text);
    }
    setFeedback(ok ? "Copied" : "Couldn't copy");
    setTimeout(() => setFeedback(null), 1500);
  }

  function share() {
    // Called synchronously from the click so Safari still treats it as a user gesture.
    navigator.share({ text }).catch(() => {});
  }

  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      <button type="button" onClick={copy} aria-label={`Copy ${label}`} className={BUTTON_CLASS}>
        {feedback ?? "Copy"}
      </button>
      {canShare && (
        <button type="button" onClick={share} aria-label={`Share ${label}`} className={BUTTON_CLASS}>
          Share
        </button>
      )}
      {children}
    </div>
  );
}
