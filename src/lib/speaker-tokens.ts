/**
 * Speaker names inside post drafts. When a draft is written, the AI marks every place it would name a person as
 * [[A|the senior sprinter]]: the speaker's letter, then the plain wording it would use with no name known.
 * The marker is what's saved. On screen, in Copy and in the text export it becomes the reporter's name for that
 * speaker when there is one ("Coach Smith"), else the plain wording, so renaming a speaker updates every draft and
 * an unnamed speaker reads just as drafts always have. Free of database and AI imports so it can be tested alone.
 */

const TOKEN = /\[\[\s*([^\]|]+?)\s*(?:\|([^\]]*))?\]\]/g;

/** Used only when the AI left out the plain wording and no name is set — rare, and still readable. */
const LAST_RESORT = "the speaker";

/** Swaps every speaker marker in a draft for the speaker's name, or for the marker's plain wording when unnamed. */
export function resolveSpeakerTokens(copy: string, names: Record<string, string>): string {
  return copy.replace(TOKEN, (_all, speaker: string, plain?: string) => {
    const name = names[speaker]?.trim();
    if (name) return name;
    return plain?.trim() || LAST_RESORT;
  });
}

/** True when the draft has at least one speaker marker. */
export function hasSpeakerTokens(copy: string): boolean {
  return new RegExp(TOKEN.source).test(copy);
}
