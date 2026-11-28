import { constants } from "node:fs";
import { copyFile, link, mkdir, unlink } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, extname, join } from "node:path";

export interface DownloadProgress {
  received: number;
  total: number | null;
}

export interface SaveDownloadOptions {
  url: string;
  directory: string;
  filename?: string;
  signal?: AbortSignal;
  onProgress?: (progress: DownloadProgress) => void;
}

const DIRECT_EXTENSIONS: Record<string, true> = {
  ".torrent": true,
  ".nzb": true,
  ".gz": true,
  ".xz": true,
  ".zip": true,
  ".7z": true,
  ".rar": true,
  ".ass": true,
  ".srt": true,
  ".ssa": true,
  ".vtt": true,
  ".mks": true,
  ".sup": true,
  ".png": true,
  ".jpg": true,
  ".jpeg": true,
  ".webp": true,
};

const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

export function isDirectDownload(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  const path = url.pathname.toLowerCase();
  if (/\/download\/[^/]+\/torrent\/?$/.test(path)) return true;
  return DIRECT_EXTENSIONS[extname(path)] === true;
}

export function safeFilename(value: string, fallback = "download"): string {
  let name = value;
  try {
    name = decodeURIComponent(name);
  } catch {
    // Keep the raw name when the server sends malformed percent escapes.
  }
  name = basename(name.replace(/\\/g, "/"))
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, "-")
    .replace(/\s+/g, " ")
    .replace(/^[. ]+|[. ]+$/g, "")
    .trim();
  if (!name) return fallback;
  if (name.length > 160) {
    const extension = extname(name).slice(0, 20);
    name = `${name.slice(0, Math.max(1, 160 - extension.length)).replace(/[. ]+$/g, "")}${extension}`;
  }
  if (WINDOWS_RESERVED.test(name)) return `_${name}`;
  return name;
}

function expandHome(value: string): string {
  if (value === "~") return homedir();
  return value.startsWith("~/") || value.startsWith("~\\") ? join(homedir(), value.slice(2)) : value;
}

function headerFilename(header: string | null): string | null {
  if (!header) return null;
  const encoded = header.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (encoded) {
    try {
      return decodeURIComponent(encoded[1].trim());
    } catch {
      return encoded[1].trim();
    }
  }
  const plain = header.match(/filename\s*=\s*"([^"]+)"/i) ?? header.match(/filename\s*=\s*([^;]+)/i);
  return plain ? plain[1].trim() : null;
}

function filenameFromUrl(url: URL): string | null {
  const named = url.searchParams.get("filename");
  if (named) return named;
  const last = basename(url.pathname);
  return last && last !== "/" ? last : null;
}

function numbered(name: string, index: number): string {
  const extension = extname(name);
  const stem = extension ? name.slice(0, -extension.length) : name;
  return `${stem} (${index})${extension}`;
}

async function publishDownload(partPath: string, directory: string, name: string): Promise<string> {
  const clean = safeFilename(name);
  let useHardLink = true;
  for (let index = 1; index < 1000; index += 1) {
    const candidate = join(directory, index === 1 ? clean : numbered(clean, index));
    try {
      if (useHardLink) {
        try {
          await link(partPath, candidate);
        } catch (cause) {
          const code = (cause as NodeJS.ErrnoException).code;
          if (code !== "ENOTSUP" && code !== "EOPNOTSUPP" && code !== "ENOSYS" && code !== "EPERM") throw cause;
          useHardLink = false;
          await copyFile(partPath, candidate, constants.COPYFILE_EXCL);
        }
      } else {
        await copyFile(partPath, candidate, constants.COPYFILE_EXCL);
      }
      return candidate;
    } catch (cause) {
      if ((cause as NodeJS.ErrnoException).code !== "EEXIST") throw cause;
    }
  }
  throw new Error("Could not find a free download name.");
}

export async function saveDownload(options: SaveDownloadOptions): Promise<string> {
  const url = new URL(options.url);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Only public HTTP downloads can be saved.");
  }
  if (options.signal?.aborted) throw new DOMException("Download canceled.", "AbortError");
  const directory = expandHome(options.directory);
  await mkdir(directory, { recursive: true });

  const response = await fetch(url, { signal: options.signal });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`Download failed with HTTP ${response.status}.`);
  }
  const length = Number(response.headers.get("content-length"));
  let total = Number.isFinite(length) && length > 0 ? length : null;
  const supplied =
    headerFilename(response.headers.get("content-disposition")) ?? options.filename ?? filenameFromUrl(url) ?? "download";
  const partPath = join(directory, `.nyapyu-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.part`);
  const writer = Bun.file(partPath).writer();
  let received = 0;
  try {
    options.onProgress?.({ received, total });
    if (response.body) {
      for await (const chunk of response.body) {
        if (options.signal?.aborted) throw new DOMException("Download canceled.", "AbortError");
        writer.write(chunk);
        received += chunk.byteLength;
        if (total !== null && received > total) total = null;
        options.onProgress?.({ received, total });
      }
    }
    await writer.end();
    if (options.signal?.aborted) throw new DOMException("Download canceled.", "AbortError");
    return await publishDownload(partPath, directory, supplied);
  } catch (cause) {
    try {
      await writer.end();
    } catch {
      // The sink may already be closed by a failed write.
    }
    throw cause;
  } finally {
    await unlink(partPath).catch(() => undefined);
  }
}
