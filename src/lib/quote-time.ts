/** "1:05" for a time in seconds. */
export function formatTimestamp(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60)
    .toString()
    .padStart(2, "0");
  return `${m}:${s}`;
}

/** "1:00–1:14" for a quote with a known end (the end rounded up so the range covers the whole quote); just the start for older quotes without one. */
export function formatRange(start: number, end?: number | null): string {
  if (typeof end !== "number" || end <= start) return formatTimestamp(start);
  return `${formatTimestamp(start)}–${formatTimestamp(Math.ceil(end))}`;
}
