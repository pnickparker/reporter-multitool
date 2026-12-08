export interface Utterance {
  speaker?: string;
  text?: string;
  /** Milliseconds from the start of the recording. */
  start?: number;
  end?: number;
  /** Per-word timings, when the transcription service gave them. */
  words?: { text?: string; start?: number; end?: number }[];
}

/** Shared by the transcript UI and export — narrows AssemblyAI's stored JSON segments to speaker turns. */
export function asUtterances(segments: unknown): Utterance[] {
  if (!Array.isArray(segments)) return [];
  return segments.filter(
    (s): s is Utterance => typeof s === "object" && s !== null && "text" in s,
  );
}

/** Names the reporter gave speakers, as stored on the asset ({"A": "Coach Smith"}); anything malformed is ignored. */
export function speakerNamesOf(value: unknown): Record<string, string> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  const names: Record<string, string> = {};
  for (const [key, name] of Object.entries(value)) {
    if (typeof name === "string" && name.trim().length > 0) names[key] = name.trim();
  }
  return names;
}

/** What to call a speaker: the reporter's name for them, or the service's own "Speaker A". */
export function speakerLabel(speaker: string | undefined, names: Record<string, string>): string {
  const key = speaker ?? "?";
  return names[key] ?? `Speaker ${key}`;
}

/** A paragraph may end at a sentence end once it has this many words, if the speaker pauses there... */
const PARAGRAPH_MIN_WORDS = 40;
/** ...and does end at the first sentence end after this many words, pause or not. */
const PARAGRAPH_TARGET_WORDS = 90;
/** A silence this long after a sentence counts as a pause. */
const PARAGRAPH_PAUSE_MS = 1200;
/** Safety net for text with no punctuation at all: never let a paragraph run past this. */
const PARAGRAPH_MAX_WORDS = 250;

const endsSentence = (word: string) => /[.!?]["')\]]*$/.test(word);

/**
 * One speaker's turn as readable paragraphs. A long monologue (a speech, a dictated note, or any recording re-run
 * as "1 person") comes back from the transcription service as a single turn, which would otherwise be one wall of
 * text. Breaks fall only at sentence ends, preferring a pause. A turn too short to split comes back unchanged.
 */
export function paragraphsOf(u: Utterance): string[] {
  const text = u.text ?? "";
  const timed = Array.isArray(u.words) && u.words.length > 0 && u.words.every((w) => typeof w.text === "string");
  const words = timed
    ? u.words!.map((w) => ({ text: w.text as string, start: w.start, end: w.end }))
    : text.split(/\s+/).filter(Boolean).map((t) => ({ text: t, start: undefined, end: undefined }));
  if (words.length < PARAGRAPH_MIN_WORDS * 2) return [text];

  const paragraphs: string[] = [];
  let current: string[] = [];
  words.forEach((w, i) => {
    current.push(w.text);
    const next = words[i + 1];
    if (!next) return;
    const pause =
      typeof w.end === "number" && typeof next.start === "number" && next.start - w.end >= PARAGRAPH_PAUSE_MS;
    const atSentenceEnd = endsSentence(w.text);
    const breakHere =
      (atSentenceEnd && current.length >= PARAGRAPH_TARGET_WORDS) ||
      (atSentenceEnd && pause && current.length >= PARAGRAPH_MIN_WORDS) ||
      current.length >= PARAGRAPH_MAX_WORDS;
    // Don't leave a scrap of a paragraph at the end of the turn.
    if (breakHere && words.length - (i + 1) >= PARAGRAPH_MIN_WORDS / 2) {
      paragraphs.push(current.join(" "));
      current = [];
    }
  });
  if (current.length > 0) paragraphs.push(current.join(" "));
  return paragraphs.length > 1 ? paragraphs : [text];
}

/** The transcript as plain text for pasting elsewhere: "Name: words" per turn with a blank line between, or the flat text when there are no speaker turns. */
export function transcriptPlainText(text: string, utterances: Utterance[], names: Record<string, string>): string {
  if (utterances.length === 0) return text;
  return utterances
    .map((u) => {
      const [first, ...rest] = paragraphsOf(u);
      return [`${speakerLabel(u.speaker, names)}: ${first}`, ...rest].join("\n\n");
    })
    .join("\n\n");
}

/** The distinct speakers in a transcript, in the order they first speak. */
export function speakersIn(utterances: Utterance[]): string[] {
  const seen: string[] = [];
  for (const u of utterances) if (u.speaker && !seen.includes(u.speaker)) seen.push(u.speaker);
  return seen;
}


/**
 * Whether quotes should carry a speaker label: when more than one person speaks, or the reporter has named the
 * speaker. With one unnamed speaker, "Speaker A" on every quote would only be clutter.
 */
export function showQuoteSpeakers(utterances: Utterance[], names: Record<string, string>): boolean {
  return speakersIn(utterances).length > 1 || Object.keys(names).length > 0;
}
