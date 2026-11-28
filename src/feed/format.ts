import type { Attachment, FeedFile, FeedRelease, Screenshot, SubtitleInfo } from "./types";

const grapheme = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const WIDE =
  /[\u1100-\u115f\u2329\u232a\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe10-\ufe19\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{1f300}-\u{1faff}\u{20000}-\u{3fffd}]/u;
const ZERO = /^[\p{Mark}\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufe00-\ufe0f]+$/u;

function clusterWidth(value: string): number {
  if (ZERO.test(value)) return 0;
  if (WIDE.test(value)) return 2;
  if (/\p{Control}/u.test(value)) return 0;
  return 1;
}

export function displayWidth(value: string): number {
  let width = 0;
  for (const part of grapheme.segment(value)) width += clusterWidth(part.segment);
  return width;
}

/** Trim to terminal cells, adding an ellipsis only when something was cut. */
export function truncate(value: string, width: number): string {
  if (width <= 0) return "";
  if (displayWidth(value) <= width) return value;
  if (width === 1) return "…";
  const limit = width - 1;
  let result = "";
  let used = 0;
  for (const part of grapheme.segment(value)) {
    const partWidth = clusterWidth(part.segment);
    if (used + partWidth > limit) break;
    result += part.segment;
    used += partWidth;
  }
  return `${result}…`;
}

/** Keep the end of a live input visible while trimming its start. */
export function truncateStart(value: string, width: number): string {
  if (width <= 0) return "";
  if (displayWidth(value) <= width) return value;
  if (width === 1) return "\u2026";
  const limit = width - 1;
  let result = "";
  let used = 0;
  const parts = [...grapheme.segment(value)].map((part) => part.segment);
  for (let index = parts.length - 1; index >= 0; index -= 1) {
    const part = parts[index];
    const partWidth = clusterWidth(part);
    if (used + partWidth > limit) break;
    result = part + result;
    used += partWidth;
  }
  return `\u2026${result}`;
}

export function padEnd(value: string, width: number): string {
  const clipped = truncate(value, width);
  return clipped + " ".repeat(Math.max(0, width - displayWidth(clipped)));
}

export function padStart(value: string, width: number): string {
  const clipped = truncate(value, width);
  return " ".repeat(Math.max(0, width - displayWidth(clipped))) + clipped;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return "?";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KiB", "MiB", "GiB", "TiB"];
  let value = bytes;
  let unit = -1;
  do {
    value /= 1024;
    unit += 1;
  } while (value >= 1024 && unit < units.length - 1);
  return `${value.toFixed(value >= 100 ? 0 : 1)} ${units[unit]}`;
}

const SOURCE_LABELS: Record<string, string> = {
  tokyotosho: "TokyoTosho",
  nyaa: "Nyaa",
  anidex: "AniDex",
  animebytes: "AnimeBytes",
  anirena: "AniRena",
  anitracker: "AniTracker",
  neko: "NekoBT",
  nekobt: "NekoBT",
};

export function sourceSiteLabel(value: string | null | undefined): string {
  if (!value) return "";
  const key = value.toLowerCase();
  if (SOURCE_LABELS[key]) return SOURCE_LABELS[key];
  return value.replace(/[-_]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

const STATUS_LABELS: Record<string, string> = {
  complete: "Complete",
  completed: "Complete",
  processing: "Processing",
  waiting: "Waiting",
  queued: "Queued",
  canceled: "Canceled",
  cancelled: "Canceled",
  skipped: "Skipped",
  failed: "Failed",
  error: "Error",
};

/** The Feed status is an internal enum; only show a human label we can map. */
export function releaseStatusLabel(status: string | null | undefined): string | null {
  return status ? STATUS_LABELS[status.toLowerCase()] ?? null : null;
}

export function fileCountLabel(count: number | null | undefined): string {
  if (!count || count < 1) return "";
  return `${count} file${count === 1 ? "" : "s"}`;
}

export function releaseCountLabel(count: number | null | undefined): string {
  const value = count ?? 0;
  return `${value} release${value === 1 ? "" : "s"}`;
}

export function formatDate(unixSeconds: number | null | undefined): string {
  if (!unixSeconds) return "?";
  const date = new Date(unixSeconds * 1000);
  if (Number.isNaN(date.getTime())) return "?";
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatAge(unixSeconds: number | null | undefined, now = Date.now()): string {
  if (!unixSeconds) return "";
  const seconds = Math.max(0, Math.floor(now / 1000) - unixSeconds);
  if (seconds < 60) return "now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  if (seconds < 86400 * 30) return `${Math.floor(seconds / 86400)}d`;
  if (seconds < 86400 * 365) return `${Math.floor(seconds / (86400 * 30))}mo`;
  return `${Math.floor(seconds / (86400 * 365))}y`;
}

export interface FeedDate {
  date: Date;
  day: string;
  time: string;
}

/** Feed dates arrive either as Unix seconds or as ISO 8601 strings. */
export function feedDate(value: string | number | null | undefined): FeedDate | null {
  if (value === null || value === undefined || value === "") return null;
  const date = typeof value === "number" ? new Date(value * 1000) : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const day = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const time = `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  return { date, day, time };
}

export function dayLabel(day: string, now = new Date()): string {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const prior = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, "0")}-${String(yesterday.getDate()).padStart(2, "0")}`;
  if (day === today) return "Today";
  if (day === prior) return "Yesterday";
  return day;
}

export function relativeTime(value: string | number | null | undefined, now = Date.now()): string {
  const parsed = feedDate(value);
  if (!parsed) return "";
  return formatAge(Math.floor(parsed.date.getTime() / 1000), now);
}

export function subtitleLabel(info: SubtitleInfo | undefined, formatFallback = ""): string {
  if (!info) return formatFallback || "subtitle";
  const lang = info.language ?? info.language_code ?? "und";
  const bits = [lang];
  if (info.format) bits.push(info.format);
  if (info.name && info.name !== lang) bits.push(info.name);
  if (info.forced) bits.push("Forced");
  else if (info.name && /signs/i.test(info.name)) bits.push("Signs");
  if (info.default) bits.push("Default");
  if (info.tracknum !== undefined) bits.push(`track ${info.tracknum}`);
  return bits.join(" · ");
}

export interface ScreenshotTrack {
  key: string;
  label: string;
  screenshots: Screenshot[];
  subtitle: boolean;
}

/** Base frames plus the per-subtitle renders the Feed links under `attachments[].screenshots`. */
export function screenshotTracks(file: FeedFile): ScreenshotTrack[] {
  const tracks: ScreenshotTrack[] = [];
  if (file.screenshots?.length) {
    tracks.push({ key: "base", label: "No subtitles", screenshots: file.screenshots, subtitle: false });
  }
  for (const attachment of file.attachments ?? []) {
    if (attachment.type !== "subtitle" || !attachment.screenshots?.length) continue;
    tracks.push({
      key: `sub-${attachment.id}`,
      label: subtitleLabel(attachment.info, `subtitle ${attachment.id}`),
      screenshots: attachment.screenshots,
      subtitle: true,
    });
  }
  return tracks;
}

export interface MediaSummary {
  /** Frames in the base track, or in the first track when the Feed can only render subtitles. */
  shots: number;
  /** Base track plus subtitle renditions. */
  tracks: number;
  subtitleTracks: number;
}

/** Counts variants as tracks, never as extra screenshots. */
export function mediaSummary(file: FeedFile): MediaSummary {
  const tracks = screenshotTracks(file);
  const base = tracks.find((track) => !track.subtitle);
  const subtitleTracks = tracks.filter((track) => track.subtitle).length;
  return {
    shots: base?.screenshots.length ?? tracks[0]?.screenshots.length ?? 0,
    tracks: (base ? 1 : 0) + subtitleTracks,
    subtitleTracks,
  };
}

export interface ScreenshotSource {
  preview: string;
  original: string;
  /** True only for Anime Tosho's documented /sframes/ paths. */
  known: boolean;
}

/**
 * The Feed may hand out the small /sframes/ JPEG as a screenshot URL.
 * The public gallery uses that JPEG for previews and the same stem as a full PNG.
 */
export function screenshotSource(screenshot: Screenshot): ScreenshotSource {
  let url: URL;
  try {
    url = new URL(screenshot.url);
  } catch {
    return { preview: screenshot.url, original: screenshot.url, known: false };
  }
  const path = url.pathname;
  if (url.protocol !== "https:" || url.hostname !== "storage.animetosho.net" || !/^\/sframes\/[^/]+\.(?:jpe?g|png)$/i.test(path)) {
    return { preview: screenshot.url, original: screenshot.url, known: false };
  }
  const stem = path.replace(/\.(?:jpe?g|png)$/i, "");
  const subtitle = url.searchParams.get("s");
  const preview = new URLSearchParams({ h: "96", w: "128", s: subtitle ?? "0" });
  return {
    preview: `${url.origin}${stem}.jpg?${preview}`,
    original: `${url.origin}${stem}.png${subtitle ? `?s=${encodeURIComponent(subtitle)}` : ""}`,
    known: true,
  };
}

export function subtitleAttachments(file: FeedFile): Attachment[] {
  return (file.attachments ?? []).filter((attachment) => attachment.type === "subtitle");
}

/**
 * Release-level media belongs to the release only when it has a single file.
 * A batch must never show one file's captures for another file.
 */
export function fileMedia(file: FeedFile, release: FeedRelease | null | undefined): FeedFile {
  const singleFile = (release?.files?.length ?? 0) <= 1;
  const releaseAttachments = singleFile ? (release?.attachments ?? []) : [];
  const attachments = new Map<number, Attachment>();
  for (const attachment of releaseAttachments) attachments.set(attachment.id, attachment);
  for (const attachment of file.attachments ?? []) attachments.set(attachment.id, attachment);
  return {
    ...file,
    screenshots: file.screenshots?.length ? file.screenshots : singleFile ? release?.screenshots : undefined,
    attachments: [...attachments.values()],
  };
}

export function fileTitle(file: FeedFile): string {
  return file.filename ?? file.name ?? "file";
}

export function parseTimecode(title: string | null | undefined): number | null {
  if (!title) return null;
  const match = title.match(/(\d{1,3}):(\d{2})(?::(\d{2}))?/);
  if (!match) return null;
  const first = Number(match[1]);
  const second = Number(match[2]);
  const third = match[3] === undefined ? null : Number(match[3]);
  return third === null ? first * 60 + second : first * 3600 + second * 60 + third;
}

export function formatTimecode(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return "--:--";
  const safe = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const rest = safe % 60;
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}` : `${minutes}:${String(rest).padStart(2, "0")}`;
}

export function screenshotTime(screenshot: Screenshot | undefined): number | null {
  if (!screenshot) return null;
  return parseTimecode(screenshot.title);
}

export function nearestScreenshotIndex(shots: Screenshot[], seconds: number | null): number {
  if (shots.length === 0) return 0;
  const target = seconds ?? screenshotTime(shots[0]);
  if (target === null) return 0;
  let best = 0;
  let distance = Number.POSITIVE_INFINITY;
  for (let index = 0; index < shots.length; index += 1) {
    const time = screenshotTime(shots[index]);
    if (time === null) continue;
    const nextDistance = Math.abs(time - target);
    if (nextDistance < distance) {
      distance = nextDistance;
      best = index;
    }
  }
  return best;
}
