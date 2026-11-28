import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/react";
import { useInputLock } from "./input-lock";
import { useImagesEnabled } from "./config-context";
import { downloadOptions, hostLabel } from "../feed/downloads";
import {
  fileMedia,
  fileTitle,
  formatBytes,
  mediaSummary,
  screenshotTracks,
  subtitleAttachments,
  truncate,
  type MediaSummary,
} from "../feed/format";
import type { FeedApi, FeedFile, FeedRelease } from "../feed/types";
import { DownloadMenu } from "./DownloadMenu";
import { ScreenshotStrip } from "./ScreenshotStrip";
import { theme } from "./theme";
import { ActionButton, ErrorState, Footer, LoadingState } from "./ui";

export interface FileScreenProps {
  client: FeedApi;
  fileId: number;
  release: FeedRelease;
  active: boolean;
  downloadDirectory: string;
  onOpenGallery: (fileId: number, shotIndex?: number, trackIndex?: number) => void;
}

const LABEL_WIDTH = 15;

function LabelRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <box flexDirection="row">
      <text fg={theme.dim} width={LABEL_WIDTH}>{label}</text>
      <box flexGrow={1}>{children}</box>
    </box>
  );
}

function summaryLabel(summary: MediaSummary): string {
  if (!summary.shots) return "No rendered frames";
  const shots = `${summary.shots} screenshot${summary.shots === 1 ? "" : "s"}`;
  return summary.subtitleTracks ? `${shots} \u00b7 ${summary.subtitleTracks} subtitle track${summary.subtitleTracks === 1 ? "" : "s"}` : shots;
}

export function FileScreen({ client, fileId, release, active, downloadDirectory, onOpenGallery }: FileScreenProps) {
  const renderer = useRenderer();
  const { width, height } = useTerminalDimensions();
  const inputLock = useInputLock();
  const supportsImages = useImagesEnabled(Boolean(renderer.capabilities?.kitty_graphics || renderer.capabilities?.sixel));
  const [activeFileId, setActiveFileId] = useState(fileId);
  const [file, setFile] = useState<FeedFile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [infoScroll, setInfoScroll] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setFile(null);
    client.file(activeFileId).then(
      (detail) => {
        if (cancelled) return;
        setFile(detail);
        setLoading(false);
      },
      (cause: unknown) => {
        if (cancelled) return;
        setError(cause instanceof Error ? cause.message : String(cause));
        setLoading(false);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [client, activeFileId, reloadKey]);

  const siblings = useMemo(
    () => (release.files ?? []).filter((entry): entry is FeedFile & { id: number } => entry.id !== null),
    [release.files],
  );
  const siblingIndex = siblings.findIndex((entry) => entry.id === activeFileId);
  const media = file ? fileMedia(file, release) : null;
  const tracks = media ? screenshotTracks(media) : [];
  const summary = media ? mediaSummary(media) : { shots: 0, tracks: 0, subtitleTracks: 0 };
  const subtitles = media ? subtitleAttachments(media) : [];
  const infoLines = media?.info?.mediainfo?.split(/\r?\n/) ?? [];
  const hashLines = media
    ? [
        media.crc32 ? `CRC32   ${media.crc32}` : null,
        media.md5 ? `MD5     ${media.md5}` : null,
        media.ed2k ? `ED2K    ${media.ed2k}` : null,
        media.sha1 ? `SHA1    ${media.sha1}` : null,
        media.sha256 ? `SHA256  ${media.sha256}` : null,
      ].filter((line): line is string => Boolean(line))
    : [];
  const detailLines = [...hashLines, ...(hashLines.length && infoLines.length ? [""] : []), ...infoLines];
  const infoHeight = Math.max(4, height - 8);
  const infoMaxScroll = Math.max(0, detailLines.length - infoHeight);
  const downloads = downloadOptions(release, media);
  const mirrors = Object.entries(media?.links ?? {});
  const audio = Object.entries(media?.links_audio ?? {});
  const hasFrames = summary.shots > 0 && media !== null;

  function moveSibling(delta: number) {
    if (siblings.length < 2) return;
    const base = siblingIndex >= 0 ? siblingIndex : 0;
    const next = (base + delta + siblings.length) % siblings.length;
    setActiveFileId(siblings[next].id);
    setInfoOpen(false);
    setInfoScroll(0);
    setNotice(null);
  }

  function openGallery(shotIndex = 0, trackIndex = 0) {
    if (hasFrames) onOpenGallery(activeFileId, shotIndex, trackIndex);
    else setNotice("No rendered screenshots for this file.");
  }

  function openMenu() {
    if (downloads.length === 0) {
      setNotice("No public downloads for this file.");
      return;
    }
    inputLock.current = true;
    setMenuOpen(true);
  }

  function closeMenu() {
    inputLock.current = false;
    setMenuOpen(false);
  }

  useKeyboard((event) => {
    if (!active || inputLock.current) return;
    const name = event.name;
    if (infoOpen) {
      if (name === "v" || name === "return" || name === "enter") setInfoOpen(false);
      else if (name === "up" || name === "k") setInfoScroll((value) => Math.max(0, value - 1));
      else if (name === "down" || name === "j") setInfoScroll((value) => Math.min(infoMaxScroll, value + 1));
      else if (name === "pageup") setInfoScroll((value) => Math.max(0, value - infoHeight));
      else if (name === "pagedown") setInfoScroll((value) => Math.min(infoMaxScroll, value + infoHeight));
      return;
    }
    if (name === "s") openGallery();
    else if (name === "d") openMenu();
    else if (name === "v" && detailLines.length > 0) {
      setInfoScroll(0);
      setInfoOpen(true);
    } else if (name === "[" || name === "h") moveSibling(-1);
    else if (name === "]" || name === "l") moveSibling(1);
    else if (name === "r") setReloadKey((value) => value + 1);
  });

  const hints = [
    ...(hasFrames ? [{ key: "s", label: "screenshots" }] : []),
    ...(downloads.length ? [{ key: "d", label: "downloads" }] : []),
    ...(siblings.length > 1 ? [{ key: "[ ]", label: "sibling" }] : []),
    ...(detailLines.length > 0 ? [{ key: "v", label: "details" }] : []),
    { key: "r", label: "reload" },
    { key: "esc", label: "back" },
  ];
  const status = infoOpen
    ? `details ${Math.min(detailLines.length, infoScroll + 1)}-${Math.min(detailLines.length, infoScroll + infoHeight)}/${detailLines.length}`
    : loading
      ? "loading"
      : error
        ? "error"
        : notice ?? (siblings.length > 1 && siblingIndex >= 0 ? `file ${siblingIndex + 1}/${siblings.length}` : "");

  if (infoOpen) {
    return (
      <box flexDirection="column" height="100%" width="100%" paddingLeft={1} paddingRight={1}>
        <text>
          <span fg={theme.accentWarm}>{"Details "}</span>
          <span fg={theme.muted}>{media ? truncate(fileTitle(media), Math.max(10, width - 12)) : ""}</span>
        </text>
        <box flexDirection="column" flexGrow={1} overflow="hidden">
          {detailLines.slice(infoScroll, infoScroll + infoHeight).map((line, index) => (
            <text key={`${infoScroll + index}-${line.slice(0, 12)}`} fg={theme.muted}>
              {truncate(line, width - 2)}
            </text>
          ))}
        </box>
        <Footer
          hints={[{ key: "\u2191\u2193", label: "scroll" }, { key: "v", label: "close details" }, { key: "esc", label: "back" }]}
          status={status}
          width={width}
        />
      </box>
    );
  }

  return (
    <box flexDirection="column" height="100%" width="100%" paddingLeft={1} paddingRight={1}>
      <text fg={theme.accentWarm} wrapMode="word">
        {media ? fileTitle(media) : loading ? "File" : `File #${activeFileId}`}
      </text>
      {error ? (
        <ErrorState message={error} width={width - 2} />
      ) : loading && !media ? (
        <LoadingState label="Loading file details" />
      ) : media ? (
        <box flexDirection="column" flexGrow={1} overflow="hidden">
          <LabelRow label="File size">
            <text fg={theme.muted}>{`${formatBytes(media.size)}${media.processed ? " \u00b7 processed" : ""}`}</text>
          </LabelRow>
          <LabelRow label="Actions">
            <box flexDirection="row" gap={1}>
              <ActionButton label="Download" onPress={openMenu} disabled={downloads.length === 0} />
              <ActionButton label="Screenshots" onPress={() => openGallery()} disabled={!hasFrames} />
              {detailLines.length > 0 ? <ActionButton label="Details" onPress={() => { setInfoScroll(0); setInfoOpen(true); }} /> : null}
            </box>
          </LabelRow>
          {mirrors.length ? (
            <LabelRow label="Mirrors">
              <text>
                {mirrors.map(([name, url], index) => (
                  <span key={name}>
                    {index > 0 ? <span fg={theme.dim}>{" \u00b7 "}</span> : null}
                    <a href={url}>{truncate(hostLabel(name), 18)}</a>
                  </span>
                ))}
              </text>
            </LabelRow>
          ) : null}
          {audio.length ? (
            <LabelRow label="Audio">
              <text>
                {audio.map(([name, url], index) => (
                  <span key={name}>
                    {index > 0 ? <span fg={theme.dim}>{" \u00b7 "}</span> : null}
                    <a href={url}>{truncate(hostLabel(name), 18)}</a>
                  </span>
                ))}
              </text>
            </LabelRow>
          ) : null}
          {hashLines.length ? (
            <LabelRow label="Hashes">
              <text fg={theme.muted}>{hashLines.filter((line) => !line.startsWith("SHA256")).map((line) => line.split(/\s+/)[0]).join(" \u00b7 ")}</text>
            </LabelRow>
          ) : null}
          {summary.shots ? (
            <LabelRow label="Screenshots">
              <text fg={theme.muted}>{summaryLabel(summary)}</text>
            </LabelRow>
          ) : null}
          {hasFrames ? (
            <box paddingLeft={LABEL_WIDTH} paddingBottom={1}>
              <ScreenshotStrip
                shots={tracks[0]?.screenshots ?? []}
                width={Math.max(20, width - LABEL_WIDTH - 2)}
                supportsImages={supportsImages}
                onOpen={(index) => openGallery(index, 0)}
                max={width >= 100 ? 6 : 4}
              />
            </box>
          ) : null}
          {subtitles.length ? (
            <LabelRow label="Subtitles">
              <text fg={theme.muted}>{`${subtitles.length} subtitle file${subtitles.length === 1 ? "" : "s"}`}</text>
            </LabelRow>
          ) : null}
          {infoLines.length > 0 ? (
            <box flexDirection="column" paddingTop={1} overflow="hidden">
              {infoLines.slice(0, width >= 100 ? Math.max(3, height - 17) : 3).map((line, index) => (
                <text key={`${index}-${line.slice(0, 10)}`} fg={theme.dim}>{truncate(line, width - 2)}</text>
              ))}
            </box>
          ) : null}
          {notice ? <text fg={theme.accentSoft}>{truncate(notice, width - 2)}</text> : null}
        </box>
      ) : null}
      <Footer hints={hints} status={status} width={width} />
      {menuOpen ? (
        <DownloadMenu
          options={downloads}
          directory={downloadDirectory}
          width={width}
          height={height}
          inputLock={inputLock}
          onClose={closeMenu}
        />
      ) : null}
    </box>
  );
}
