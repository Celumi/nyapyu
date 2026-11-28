import { isDirectDownload, safeFilename } from "../download";
import { formatTimecode, screenshotSource, screenshotTime, subtitleLabel } from "./format";
import type { FeedFile, FeedRelease, Screenshot } from "./types";

export type DownloadKind = "torrent" | "magnet" | "nzb" | "mirror" | "audio" | "subtitle" | "attachment" | "image";

export interface DownloadOption {
  key: string;
  label: string;
  detail: string;
  url: string;
  kind: DownloadKind;
  direct: boolean;
  filename?: string;
}

const HOST_LABELS: Record<string, string> = {
  akirabox: "AkiraBox",
  buzzheavier: "BuzzHeavier",
  gofile: "GoFile",
  multiup: "MultiUp",
  "1fichier": "1fichier",
  pixeldrain: "Pixeldrain",
  mega: "MEGA",
  mediafire: "MediaFire",
  katfile: "KatFile",
  rapidgator: "Rapidgator",
  torrent: "Torrent",
};

export function hostLabel(value: string): string {
  const key = value.toLowerCase().replace(/^www\./, "");
  if (HOST_LABELS[key]) return HOST_LABELS[key];
  let host = key;
  try {
    host = new URL(value).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    // The Feed mirror maps usually use the host name as the key.
  }
  const first = host.split(".")[0];
  return HOST_LABELS[first] ?? first.replace(/[-_]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function basename(url: string): string | null {
  try {
    const parsed = new URL(url);
    const named = parsed.searchParams.get("filename");
    if (named) return safeFilename(named);
    const last = parsed.pathname.split("/").filter(Boolean).pop();
    return last ? safeFilename(last) : null;
  } catch {
    return null;
  }
}

function artifact(title: string, extension: string): string {
  const clean = safeFilename(title.replace(/\.[a-z0-9]{2,4}$/i, ""), "release");
  return `${clean}${extension}`;
}

function validUrl(value: string | null | undefined): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" || url.protocol === "magnet:";
  } catch {
    return false;
  }
}

/**
 * One menu for release-level downloads and the selected file's mirrors/attachments.
 * A page that hosts a mirror is never treated as a direct file just because it has a URL.
 */
export function downloadOptions(release: FeedRelease | null, media: FeedFile | null, screenshot?: Screenshot | null): DownloadOption[] {
  const options: DownloadOption[] = [];
  const seen = new Set<string>();
  function add(option: DownloadOption) {
    if (seen.has(option.url) || !validUrl(option.url)) return;
    seen.add(option.url);
    options.push(option);
  }

  if (release?.torrent_url) {
    add({
      key: "release-torrent",
      label: "Torrent",
      detail: "Release torrent",
      url: release.torrent_url,
      kind: "torrent",
      direct: true,
      filename: artifact(release.title, ".torrent"),
    });
  }
  if (release?.magnet_uri) {
    add({
      key: "release-magnet",
      label: "Magnet",
      detail: "Open in the system torrent handler",
      url: release.magnet_uri,
      kind: "magnet",
      direct: false,
    });
  }
  if (release?.nzb_url) {
    add({
      key: "release-nzb",
      label: "NZB",
      detail: "Release NZB",
      url: release.nzb_url,
      kind: "nzb",
      direct: true,
      filename: basename(release.nzb_url) ?? artifact(release.title, ".nzb"),
    });
  }
  for (const [name, url] of Object.entries(media?.links ?? {})) {
    add({
      key: `mirror-${name}`,
      label: hostLabel(name),
      detail: isDirectDownload(url) ? "Direct file" : "DDL mirror page",
      url,
      kind: "mirror",
      direct: isDirectDownload(url),
      filename: basename(url) ?? undefined,
    });
  }
  for (const [name, url] of Object.entries(media?.links_audio ?? {})) {
    add({
      key: `audio-${name}`,
      label: `Audio · ${hostLabel(name)}`,
      detail: isDirectDownload(url) ? "Direct audio file" : "Audio mirror page",
      url,
      kind: "audio",
      direct: isDirectDownload(url),
      filename: basename(url) ?? undefined,
    });
  }
  for (const attachment of media?.attachments ?? []) {
    const label = attachment.type === "subtitle" ? subtitleLabel(attachment.info) : "Attachment";
    add({
      key: `attachment-${attachment.id}`,
      label: attachment.type === "subtitle" ? `Subtitle · ${label}` : `Attachment · ${label}`,
      detail: attachment.size ? `${(attachment.size / 1024).toFixed(0)} KiB` : "Attachment",
      url: attachment.url,
      kind: attachment.type === "subtitle" ? "subtitle" : "attachment",
      direct: attachment.type === "subtitle" || isDirectDownload(attachment.url),
      filename: basename(attachment.url) ?? undefined,
    });
  }
  if (screenshot) {
    const source = screenshotSource(screenshot);
    add({
      key: `image-${screenshot.id}`,
      label: `Screenshot · ${formatTimecode(screenshotTime(screenshot))}`,
      detail: source.known ? "Original PNG" : "Source image",
      url: source.original,
      kind: "image",
      direct: isDirectDownload(source.original),
      filename: basename(source.original) ?? "screenshot.png",
    });
  }
  return options;
}
