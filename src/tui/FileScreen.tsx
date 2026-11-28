import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import { useInputLock } from "./input-lock";
import {
  fileMedia,
  fileTitle,
  firstLink,
  formatBytes,
  screenshotTracks,
  subtitleAttachments,
  subtitleLabel,
  truncate,
} from "../feed/format";
import type { FeedApi, FeedFile, FeedRelease } from "../feed/types";
import { openExternal } from "../open";
import { theme } from "./theme";
import { ErrorState, Footer, LoadingState } from "./ui";

export interface FileScreenProps {
  client: FeedApi;
  fileId: number;
  release: FeedRelease;
  active: boolean;
  onOpenGallery: (fileId: number) => void;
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

export function FileScreen({ client, fileId, release, active, onOpenGallery }: FileScreenProps) {
  const { width, height } = useTerminalDimensions();
  const inputLock = useInputLock();
  const [activeFileId, setActiveFileId] = useState(fileId);
  const [file, setFile] = useState<FeedFile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [infoScroll, setInfoScroll] = useState(0);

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
  const frameCount = tracks.reduce((count, track) => count + track.screenshots.length, 0);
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
  const summaryHashes = hashLines.filter((line) => !line.startsWith("SHA256"));
  const detailLines = [...hashLines, ...(hashLines.length && infoLines.length ? [""] : []), ...infoLines];
  const download = media ? firstLink(media.links) : null;
  const audio = media?.links_audio;
  const infoHeight = Math.max(4, height - 8);
  const infoMaxScroll = Math.max(0, detailLines.length - infoHeight);
  const wide = width >= 100;

  function moveSibling(delta: number) {
    if (siblings.length < 2) return;
    const base = siblingIndex >= 0 ? siblingIndex : 0;
    const next = (base + delta + siblings.length) % siblings.length;
    setActiveFileId(siblings[next].id);
    setInfoOpen(false);
    setInfoScroll(0);
    setNotice(null);
  }

  function openDownload() {
    setNotice(openExternal(download) ? "Opening download\u2026" : "No download link for this file.");
  }

  function openGallery() {
    if (frameCount > 0) onOpenGallery(activeFileId);
    else setNotice("No rendered screenshots for this file.");
  }

  useKeyboard((event) => {
    if (!active || inputLock.current) return;
    const name = event.name;
    if (infoOpen) {
      if (name === "v" || name === "return" || name === "enter") {
        setInfoOpen(false);
      } else if (name === "up" || name === "k") {
        setInfoScroll((value) => Math.max(0, value - 1));
      } else if (name === "down" || name === "j") {
        setInfoScroll((value) => Math.min(infoMaxScroll, value + 1));
      } else if (name === "pageup") {
        setInfoScroll((value) => Math.max(0, value - infoHeight));
      } else if (name === "pagedown") {
        setInfoScroll((value) => Math.min(infoMaxScroll, value + infoHeight));
      }
      return;
    }
    if (name === "s") openGallery();
    else if (name === "d") openDownload();
    else if (name === "v" && detailLines.length > 0) {
      setInfoScroll(0);
      setInfoOpen(true);
    } else if (name === "[" || name === "h") moveSibling(-1);
    else if (name === "]" || name === "l") moveSibling(1);
    else if (name === "r") setReloadKey((value) => value + 1);
  });

  const hints = [
    ...(frameCount > 0 ? [{ key: "s", label: "screenshots" }] : []),
    ...(download ? [{ key: "d", label: "download" }] : []),
    ...(siblings.length > 1 ? [{ key: "[ ]", label: "sibling" }] : []),
    ...(detailLines.length > 0 ? [{ key: "v", label: "details" }] : []),
    { key: "r", label: "reload" },
    { key: "esc", label: "back" },
    { key: "?", label: "keys" },
  ];
  const status = infoOpen
    ? `details ${Math.min(detailLines.length, infoScroll + 1)}-${Math.min(detailLines.length, infoScroll + infoHeight)}/${detailLines.length}`
    : loading
      ? "loading"
      : error
        ? "error"
        : siblings.length > 1 && siblingIndex >= 0
          ? `file ${siblingIndex + 1}/${siblings.length}`
          : "";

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
          hints={[{ key: "\u2191\u2193", label: "scroll" }, { key: "v", label: "close details" }, { key: "esc", label: "back" }, { key: "?", label: "keys" }]}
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
          <LabelRow label="Download">
            {media.links && Object.keys(media.links).length > 0 ? (
              <text>
                {Object.entries(media.links).map(([name, url], index) => (
                  <span key={name}>
                    {index > 0 ? <span fg={theme.dim}>{" \u00b7 "}</span> : null}
                    <a href={url}>{truncate(name, 18)}</a>
                  </span>
                ))}
              </text>
            ) : (
              <text fg={theme.muted}>{"No file mirrors"}</text>
            )}
          </LabelRow>
          {audio && Object.keys(audio).length > 0 ? (
            <LabelRow label="Audio">
              <text>
                {Object.entries(audio).map(([name, url], index) => (
                  <span key={name}>
                    {index > 0 ? <span fg={theme.dim}>{" \u00b7 "}</span> : null}
                    <a href={url}>{truncate(name, 18)}</a>
                  </span>
                ))}
              </text>
            </LabelRow>
          ) : null}
          <LabelRow label="Hashes">
            {summaryHashes.length ? (
              <box flexDirection="column">
                {summaryHashes.map((line) => (
                  <text key={line} fg={theme.muted} wrapMode="none">{line}</text>
                ))}
              </box>
            ) : (
              <text fg={theme.muted}>{"Not provided"}</text>
            )}
          </LabelRow>
          <LabelRow label="Screenshots">
            <text>
              {frameCount > 0 ? (
                <span fg={theme.muted}>{`${frameCount} frames \u00b7 ${tracks.length} track${tracks.length === 1 ? "" : "s"}`}</span>
              ) : (
                <span fg={theme.muted}>{"No rendered frames"}</span>
              )}
            </text>
          </LabelRow>
          {tracks.length > 1 ? (
            <LabelRow label="Tracks">
              <text fg={theme.muted}>
                {truncate(tracks.map((track) => track.label).join("  "), Math.max(20, width - LABEL_WIDTH - 2))}
              </text>
            </LabelRow>
          ) : null}
          {subtitles.length > 0 ? (
            <LabelRow label="Extractions">
              <text>
                {subtitles.map((attachment, index) => (
                  <span key={attachment.id}>
                    {index > 0 ? <span fg={theme.dim}>{" \u00b7 "}</span> : null}
                    <a href={attachment.url}>{truncate(subtitleLabel(attachment.info), 24)}</a>
                  </span>
                ))}
              </text>
            </LabelRow>
          ) : null}
          <LabelRow label="MediaInfo">
            {detailLines.length > 0 ? (
              <text fg={theme.muted}>{"Available"}</text>
            ) : (
              <text fg={theme.muted}>{"Not provided"}</text>
            )}
          </LabelRow>
          {infoLines.length > 0 ? (
            <box flexDirection="column" paddingTop={1} overflow="hidden">
              {infoLines.slice(0, wide ? Math.max(3, height - 15) : 4).map((line, index) => (
                <text key={`${index}-${line.slice(0, 10)}`} fg={theme.dim}>{truncate(line, width - 2)}</text>
              ))}
            </box>
          ) : null}
          {notice ? <text fg={theme.accentSoft}>{truncate(notice, width - 2)}</text> : null}
        </box>
      ) : null}
      <Footer hints={hints} status={status} width={width} />
    </box>
  );
}
