"use client";

import { useId, useState, type ReactNode } from "react";

type PanelKey = "transcript" | "quotes";

/**
 * The two boxes under a recording: Transcript on the left, Top quotes on the right. Tapping one opens its contents
 * full width right underneath (one at a time, so opening one closes the other); tapping it again closes it. Top quotes
 * starts open because it's what people come for. A closed panel is hidden, not removed, so anything typed or expanded
 * inside it (a speaker name, a "Show more") is still there when it's reopened.
 */
export function AssetPanels({
  transcript,
  quotes,
  transcriptHint,
  quotesHint,
}: {
  transcript: ReactNode;
  /** Null when no quotes were found; then only the Transcript box is shown. */
  quotes: ReactNode | null;
  transcriptHint: string;
  quotesHint: string;
}) {
  const [open, setOpen] = useState<PanelKey | null>(quotes ? "quotes" : "transcript");
  const id = useId();

  const tiles: { key: PanelKey; title: string; hint: string; content: ReactNode }[] = [
    { key: "transcript", title: "Transcript", hint: transcriptHint, content: transcript },
    ...(quotes ? [{ key: "quotes" as const, title: "Top quotes", hint: quotesHint, content: quotes }] : []),
  ];

  return (
    <div className="mt-4">
      <div className={`grid gap-3 ${tiles.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
        {tiles.map((t) => {
          const isOpen = open === t.key;
          return (
            <button
              key={t.key}
              type="button"
              id={`${id}-${t.key}-tile`}
              aria-expanded={isOpen}
              aria-controls={`${id}-${t.key}-panel`}
              onClick={() => setOpen(isOpen ? null : t.key)}
              className={`flex min-h-20 flex-col justify-between gap-1 rounded-3xl p-4 text-left transition hover:brightness-110 ${
                isOpen ? "bg-violet text-white" : "bg-surface-2 text-ink"
              }`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-display text-lg font-extrabold leading-tight">{t.title}</span>
                <span aria-hidden="true" className={isOpen ? "text-white/80" : "text-violet-soft"}>
                  {isOpen ? "▴" : "▾"}
                </span>
              </span>
              <span className={`text-xs leading-4 ${isOpen ? "text-white/80" : "text-muted"}`}>{t.hint}</span>
            </button>
          );
        })}
      </div>
      {tiles.map((t) => (
        <div
          key={t.key}
          id={`${id}-${t.key}-panel`}
          role="region"
          aria-labelledby={`${id}-${t.key}-tile`}
          hidden={open !== t.key}
          className="mt-3"
        >
          {t.content}
        </div>
      ))}
    </div>
  );
}
