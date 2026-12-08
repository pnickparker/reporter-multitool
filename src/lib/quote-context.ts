import type { Utterance } from "./transcript-format.ts";

/**
 * "Show more" on a best moment: the sentence before and the sentence after the AI's pick, taken from the same
 * speaker's turn. If the pick starts or ends mid-sentence, the rest of that sentence comes along too, so the
 * expanded text reads as whole thoughts. Nothing is saved and no AI is involved: it's worked out from the
 * transcript the page already has.
 */

export interface QuoteSide {
  text: string;
  /** Seconds into the recording: where "before" starts, or where "after" ends. Null without word timings. */
  seconds: number | null;
}

export interface QuoteContext {
  before: QuoteSide | null;
  after: QuoteSide | null;
}

interface Word {
  text: string;
  start: number | null;
  end: number | null;
}

/** A sentence this short ("Yeah.", "Oh, sure.") is filler: it's read together with the sentence that follows it. */
const FILLER_MAX_WORDS = 2;

function normalize(word: string): string {
  return word.toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9']/g, "");
}

/** Matches how the quote checker splits words: spaces and dashes both separate words. */
function pieces(text: string): string[] {
  return (text.match(/[^\s—–-]+/g) ?? []).map(normalize).filter(Boolean);
}

function wordsOfTurn(turn: Utterance): Word[] {
  if (Array.isArray(turn.words) && turn.words.length > 0) {
    return turn.words
      .filter((w) => typeof w.text === "string" && w.text.length > 0)
      .map((w) => ({
        text: w.text as string,
        start: typeof w.start === "number" ? w.start / 1000 : null,
        end: typeof w.end === "number" ? w.end / 1000 : null,
      }));
  }
  return (turn.text ?? "").split(/\s+/).filter(Boolean).map((text) => ({ text, start: null, end: null }));
}

function endsSentence(word: string): boolean {
  return /[.?!]["'”’)]*$/.test(word);
}

/** Sentence index for each word, with filler sentences folded into the next real one (or the previous, at a turn's end). */
function sentenceOf(words: Word[]): number[] {
  const sentences: number[][] = [];
  let current: number[] = [];
  words.forEach((w, i) => {
    current.push(i);
    if (endsSentence(w.text)) {
      sentences.push(current);
      current = [];
    }
  });
  if (current.length > 0) sentences.push(current);

  const merged: number[][] = [];
  let carry: number[] = [];
  for (const s of sentences) {
    const joined = [...carry, ...s];
    if (s.length <= FILLER_MAX_WORDS) carry = joined;
    else {
      merged.push(joined);
      carry = [];
    }
  }
  if (carry.length > 0) {
    if (merged.length > 0) merged[merged.length - 1].push(...carry);
    else merged.push(carry);
  }

  const index = new Array<number>(words.length);
  merged.forEach((s, si) => s.forEach((wi) => (index[wi] = si)));
  return index;
}

/** Where the quote sits in the turn, as first and last word positions; null if it isn't there word for word. */
function locate(words: Word[], quote: string[]): { first: number; last: number } | null {
  const flat: { norm: string; word: number }[] = [];
  words.forEach((w, i) => pieces(w.text).forEach((norm) => flat.push({ norm, word: i })));
  for (let i = 0; i + quote.length <= flat.length; i++) {
    let match = true;
    for (let j = 0; j < quote.length; j++) {
      if (flat[i + j].norm !== quote[j]) {
        match = false;
        break;
      }
    }
    if (match) return { first: flat[i].word, last: flat[i + quote.length - 1].word };
  }
  return null;
}

function joinWords(words: Word[]): string {
  return words.map((w) => w.text).join(" ");
}

/** The context for one quote, or null when it can't be found or there's nothing more to show on either side. */
export function quoteContext(quoteText: string, utterances: Utterance[]): QuoteContext | null {
  const quote = pieces(quoteText);
  if (quote.length === 0) return null;

  for (const turn of utterances) {
    const words = wordsOfTurn(turn);
    const at = locate(words, quote);
    if (!at) continue;

    const sentence = sentenceOf(words);
    // Before: the rest of the sentence the quote starts in, plus the whole sentence before it.
    const startSentence = sentence[at.first];
    const beforeFrom = words.findIndex((_, i) => sentence[i] === startSentence - 1 || sentence[i] === startSentence);
    // After: the rest of the sentence the quote ends in, plus the whole sentence after it.
    const endSentence = sentence[at.last];
    let afterTo = at.last;
    for (let i = at.last + 1; i < words.length && sentence[i] <= endSentence + 1; i++) afterTo = i;

    const beforeWords = beforeFrom >= 0 && beforeFrom < at.first ? words.slice(beforeFrom, at.first) : [];
    const afterWords = afterTo > at.last ? words.slice(at.last + 1, afterTo + 1) : [];
    if (beforeWords.length === 0 && afterWords.length === 0) return null;

    return {
      before: beforeWords.length > 0 ? { text: joinWords(beforeWords), seconds: beforeWords[0].start } : null,
      after: afterWords.length > 0 ? { text: joinWords(afterWords), seconds: afterWords[afterWords.length - 1].end } : null,
    };
  }
  return null;
}

/**
 * Who said a quote: the speaker's letter ("A"), or null when it can't be told. Found by the quote's words, which is
 * reliable for every quote (older ones have start times that can be a few seconds off); when the same words appear
 * in more than one turn ("I think so"), the turn whose time range holds the quote's start wins, else the nearest.
 * Nothing is saved: like "Show more", it's worked out from the transcript the page already has.
 */
export function speakerOfQuote(quoteText: string, startSeconds: number, utterances: Utterance[]): string | null {
  const quote = pieces(quoteText);
  const startMs = startSeconds * 1000;
  const matches = quote.length === 0 ? [] : utterances.filter((turn) => turn.speaker && locate(wordsOfTurn(turn), quote));

  if (matches.length === 1) return matches[0].speaker ?? null;
  if (matches.length > 1) {
    const holding = matches.find((t) => typeof t.start === "number" && typeof t.end === "number" && startMs >= t.start && startMs <= t.end);
    if (holding) return holding.speaker ?? null;
    const distance = (t: Utterance) => (typeof t.start === "number" ? Math.abs(t.start - startMs) : Infinity);
    return [...matches].sort((a, b) => distance(a) - distance(b))[0].speaker ?? null;
  }

  // Words not found (shouldn't happen for a checked quote): fall back to the turn the start time falls in.
  const holding = utterances.find(
    (t) => t.speaker && typeof t.start === "number" && typeof t.end === "number" && startMs >= t.start && startMs <= t.end,
  );
  return holding?.speaker ?? null;
}
