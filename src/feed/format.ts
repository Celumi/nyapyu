import type { Attachment, FeedFile, SubtitleInfo } from "./types";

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

export function formatDate(unixSeconds: number | null | undefined): string {
  if (!unixSeconds) return "?";
  const date = new Date(unixSeconds * 1000);
  if (Number.isNaN(date.getTime())) return "?";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatAge(unixSeconds: number | null | undefined, now = Date.now()): string {
  if (!unixSeconds) return "";
  const seconds = Math.max(0, Math.floor(now / 1000) - unixSeconds);
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  if (seconds < 86400 * 30) return `${Math.floor(seconds / 86400)}d`;
  if (seconds < 86400 * 365) return `${Math.floor(seconds / (86400 * 30))}mo`;
  return `${Math.floor(seconds / (86400 * 365))}y`;
}

export function truncate(value: string, width: number): string {
  if (width <= 0) return "";
  if (value.length <= width) return value;
  if (width === 1) return "…";
  return value.slice(0, width - 1) + "…";
}

export function subtitleLabel(info: SubtitleInfo | undefined, formatFallback = ""): string {
  if (!info) return formatFallback || "subtitle";
  const lang = info.language ?? info.language_code ?? "und";
  const bits = [lang];
  if (info.name) bits.push(info.name);
  else if (info.forced) bits.push("forced");
  if (info.format) bits.push(info.format);
  if (info.tracknum !== undefined) bits.push(`track ${info.tracknum}`);
  return bits.join(" · ");
}

export interface ScreenshotTrack {
  label: string;
  screenshots: NonNullable<FeedFile["screenshots"]>;
}

/** Base frames plus the per-subtitle renders the Feed links under `attachments[].screenshots`. */
export function screenshotTracks(file: FeedFile): ScreenshotTrack[] {
  const tracks: ScreenshotTrack[] = [];
  if (file.screenshots?.length) {
    tracks.push({ label: "No subtitles", screenshots: file.screenshots });
  }
  for (const attachment of file.attachments ?? []) {
    if (attachment.type !== "subtitle" || !attachment.screenshots?.length) continue;
    tracks.push({
      label: subtitleLabel(attachment.info, `subtitle ${attachment.id}`),
      screenshots: attachment.screenshots,
    });
  }
  return tracks;
}

export function subtitleAttachments(file: FeedFile): Attachment[] {
  return (file.attachments ?? []).filter((attachment) => attachment.type === "subtitle");
}

export function fileTitle(file: FeedFile): string {
  return file.name ?? file.filename ?? "file";
}
