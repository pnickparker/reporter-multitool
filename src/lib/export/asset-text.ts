import type {
  Asset,
  AssetType,
  FlaggedQuote,
  GeneratedSocialPost,
  Transcript,
  Project,
} from "@prisma/client";
import { asUtterances, paragraphsOf, showQuoteSpeakers, speakerLabel, speakerNamesOf } from "../transcript-format.ts";
import { speakerOfQuote } from "../quote-context.ts";
import { formatRange } from "../quote-time.ts";
import { resolveSpeakerTokens } from "../speaker-tokens.ts";

/**
 * The text export: plain text a reporter can paste into a story, an email or a notes app. No Markdown marks
 * (no ** or #), so nothing has to be cleaned up after pasting. Headings are capital letters on their own line.
 */

export type AssetForExport = Asset & {
  project: Project;
  transcript: Transcript | null;
  flaggedQuotes: FlaggedQuote[];
  socialPosts: GeneratedSocialPost[];
};

export type AssetWithContent = Asset & {
  transcript: Transcript | null;
  flaggedQuotes: FlaggedQuote[];
  socialPosts: GeneratedSocialPost[];
};

const RULE = "=".repeat(40);

function transcriptSection(transcript: Transcript | null, speakerNames: unknown): string[] {
  const lines = ["TRANSCRIPT", ""];
  if (!transcript) return [...lines, "No transcript yet.", ""];
  const utterances = asUtterances(transcript.segments);
  const names = speakerNamesOf(speakerNames);
  if (utterances.length > 0) {
    for (const u of utterances) {
      const [first, ...rest] = paragraphsOf(u);
      lines.push(`${speakerLabel(u.speaker, names)}: ${first}`, "");
      for (const p of rest) lines.push(p, "");
    }
  } else {
    lines.push(transcript.text, "");
  }
  return lines;
}

function quotesSection(quotes: FlaggedQuote[], transcript: Transcript | null, speakerNames: unknown): string[] {
  const lines = ["TOP QUOTES", ""];
  if (quotes.length === 0) return [...lines, "No quotes flagged yet.", ""];

  const utterances = asUtterances(transcript?.segments);
  const names = speakerNamesOf(speakerNames);
  const labelled = showQuoteSpeakers(utterances, names);
  const ranked = [...quotes].sort((a, b) => b.engagementScore - a.engagementScore);

  for (const q of ranked) {
    const speaker = labelled ? speakerOfQuote(q.text, q.timestamp, utterances) : null;
    lines.push(`"${q.text}"`);
    lines.push(
      [speaker ? speakerLabel(speaker, names) : null, formatRange(q.timestamp, q.endTimestamp), `engagement ${q.engagementScore}/100`]
        .filter(Boolean)
        .join(" · "),
    );
    lines.push(`Why: ${q.reason}`, "");
  }
  return lines;
}

function postsSection(posts: GeneratedSocialPost[], speakerNames: unknown): string[] {
  const names = speakerNamesOf(speakerNames);
  const lines = ["SOCIAL POST DRAFTS", ""];
  if (posts.length === 0) return [...lines, "No social posts generated yet.", ""];

  const byPlatform = new Map<string, GeneratedSocialPost[]>();
  for (const p of posts) {
    byPlatform.set(p.platform, [...(byPlatform.get(p.platform) ?? []), p]);
  }
  for (const [platform, platformPosts] of byPlatform) {
    lines.push(platform.toUpperCase(), "");
    for (const p of platformPosts) lines.push(resolveSpeakerTokens(p.copy, names), "");
  }
  return lines;
}

function noteSection(transcript: Transcript | null): string[] {
  return ["NOTE", "", transcript?.text ?? "Empty note.", ""];
}

/**
 * AUDIO/VIDEO get the full pipeline output; NOTE just shows its text; DOCUMENT
 * is reference material only (photo/PDF), nothing to render but the header —
 * see the Drive link on the asset itself.
 */
function contentSections(type: AssetType, asset: AssetWithContent): string[] {
  if (type === "NOTE") return noteSection(asset.transcript);
  if (type === "DOCUMENT") {
    const kind = asset.mimeType?.startsWith("image/") ? "Photo" : "Reference document";
    return [`${kind}: https://drive.google.com/file/d/${asset.sourceFile}/view`, ""];
  }
  return [
    ...transcriptSection(asset.transcript, asset.speakerNames),
    ...quotesSection(asset.flaggedQuotes, asset.transcript, asset.speakerNames),
    ...postsSection(asset.socialPosts, asset.speakerNames),
  ];
}

export function buildAssetText(asset: AssetForExport): string {
  const lines = [
    `${asset.project.name} — ${asset.type} (${asset.uploadedAt.toISOString().slice(0, 10)})`,
    RULE,
    "",
    ...contentSections(asset.type, asset),
  ];
  return lines.join("\n");
}

export function buildProjectText(project: Project, assets: AssetWithContent[]): string {
  const lines = [project.name, RULE, ""];

  for (const asset of assets) {
    lines.push(`${asset.type} (${asset.uploadedAt.toISOString().slice(0, 10)})`, RULE, "");
    lines.push(...contentSections(asset.type, asset));
  }

  if (assets.length === 0) lines.push("No assets in this project yet.", "");

  return lines.join("\n");
}
