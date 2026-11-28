import { useEffect, useMemo, useState } from "react";
import { useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/react";
import { useInputLock } from "./input-lock";
import { useImagesEnabled } from "./config-context";
import { openExternal } from "../open";
import { downloadOptions } from "../feed/downloads";
import {
  fileMedia,
  fileTitle,
  formatBytes,
  formatTimecode,
  mediaSummary,
  nearestScreenshotIndex,
  screenshotSource,
  screenshotTime,
  screenshotTracks,
  subtitleAttachments,
  truncate,
} from "../feed/format";
import type { FeedApi, FeedFile, FeedRelease } from "../feed/types";
import { CachedImage } from "./CachedImage";
import { DownloadMenu } from "./DownloadMenu";
import { ScreenshotStrip } from "./ScreenshotStrip";
import { theme } from "./theme";
import { ActionButton, EmptyState, ErrorState, Footer, LoadingState, clampWindow } from "./ui";

export interface GalleryScreenProps {
  client: FeedApi;
  active: boolean;
  fileId: number;
  release: FeedRelease;
  downloadDirectory: string;
  initialShot?: number;
  initialTrack?: number;
}

function MenuRow({ children, selected, onPress }: { children: React.ReactNode; selected: boolean; onPress: () => void }) {
  const [hover, setHover] = useState(false);
  return (
    <box
      backgroundColor={selected ? theme.selectedBg : hover ? theme.hoverBg : undefined}
      onMouseDown={(event) => {
        if (event.button === 0) onPress();
      }}
      onMouseOver={() => setHover(true)}
      onMouseOut={() => setHover(false)}
    >
      <text fg={selected ? theme.selectedText : hover ? theme.hoverText : theme.muted} wrapMode="none">{children}</text>
    </box>
  );
}

export function GalleryScreen({ client, active, fileId, release, downloadDirectory, initialShot = 0, initialTrack = 0 }: GalleryScreenProps) {
  const renderer = useRenderer();
  const { width, height } = useTerminalDimensions();
  const inputLock = useInputLock();
  const nativeImages = Boolean(renderer.capabilities?.kitty_graphics || renderer.capabilities?.sixel);
  const supportsImages = useImagesEnabled(nativeImages);
  const [file, setFile] = useState<FeedFile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [trackIndex, setTrackIndex] = useState(initialTrack);
  const [shotIndex, setShotIndex] = useState(initialShot);
  const [imageOverride, setImageOverride] = useState<boolean | null>(null);
  const [failed, setFailed] = useState<Set<string>>(new Set());
  const [reloadKey, setReloadKey] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [trackMenuOpen, setTrackMenuOpen] = useState(false);
  const [trackFocus, setTrackFocus] = useState(initialTrack);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    client.file(fileId).then(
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
  }, [client, fileId, reloadKey]);

  const media = useMemo(() => (file ? fileMedia(file, release) : null), [file, release]);
  const tracks = useMemo(() => (media ? screenshotTracks(media) : []), [media]);
  const summary = media ? mediaSummary(media) : { shots: 0, tracks: 0, subtitleTracks: 0 };
  const safeTrackIndex = Math.min(trackIndex, Math.max(0, tracks.length - 1));
  const track = tracks[safeTrackIndex] ?? null;
  const shots = track?.screenshots ?? [];
  const safeShotIndex = Math.min(shotIndex, Math.max(0, shots.length - 1));
  const shot = shots[safeShotIndex] ?? null;
  const source = shot ? screenshotSource(shot) : null;
  const imageMode = supportsImages ? imageOverride ?? true : false;
  const isFailed = Boolean(source && failed.has(source.original));
  const showImage = Boolean(imageMode && shot && source && !isFailed);
  const downloads = downloadOptions(release, media, shot);
  const subtitleCount = media ? subtitleAttachments(media).length : 0;
  const wide = width >= 100 && height >= 28;
  const listWidth = 30;
  const imageWidth = Math.max(20, wide ? width - listWidth - 5 : width - 4);
  const imageHeight = Math.max(5, wide ? height - 16 : height - 18);
  const visibleFrames = Math.max(3, wide ? height - 20 : 4);
  const frameWindow = clampWindow(safeShotIndex, shots.length, visibleFrames);
  const time = formatTimecode(screenshotTime(shot));
  const trackText = track ? `Track ${safeTrackIndex + 1}/${tracks.length} \u00b7 ${track.label}` : "No rendered tracks";
  const originalLabel = source?.known ? "Open original" : "Open image";
  const visibleTracks = Math.max(5, Math.min(8, height - 10));
  const trackWindow = clampWindow(trackFocus, tracks.length, visibleTracks);
  const trackRows = tracks.slice(trackWindow, trackWindow + visibleTracks);

  useEffect(() => {
    setTrackIndex((value) => Math.min(value, Math.max(0, tracks.length - 1)));
    setShotIndex((value) => Math.min(value, Math.max(0, (tracks[Math.min(trackIndex, tracks.length - 1)]?.screenshots.length ?? 1) - 1)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracks.length]);

  function selectTrack(index: number) {
    const next = tracks[index];
    if (!next) return;
    const target = screenshotTime(shot);
    const nextShot = nearestScreenshotIndex(next.screenshots, target);
    setTrackIndex(index);
    setShotIndex(nextShot);
    setNotice(target === null ? null : "Nearest frame selected in this track.");
  }

  function changeTrack(delta: number) {
    if (tracks.length < 2) return;
    selectTrack((safeTrackIndex + delta + tracks.length) % tracks.length);
  }

  function changeShot(delta: number) {
    if (shots.length === 0) return;
    setShotIndex((value) => (Math.min(value, shots.length - 1) + delta + shots.length) % shots.length);
    setNotice(null);
  }

  function openTrackMenu() {
    if (tracks.length === 0) return;
    setTrackFocus(safeTrackIndex);
    inputLock.current = true;
    setTrackMenuOpen(true);
  }

  function closeTrackMenu() {
    inputLock.current = false;
    setTrackMenuOpen(false);
  }

  function applyTrackMenu() {
    selectTrack(trackFocus);
    closeTrackMenu();
  }

  function openDownloadMenu() {
    if (downloads.length === 0) {
      setNotice("No public downloads for this screenshot.");
      return;
    }
    inputLock.current = true;
    setDownloadMenuOpen(true);
  }

  function closeDownloadMenu() {
    inputLock.current = false;
    setDownloadMenuOpen(false);
  }

  function openOriginal() {
    if (!source) return;
    setNotice(openExternal(source.original) ? `Opening ${source.known ? "original" : "image"}\u2026` : "No openable image URL.");
  }

  function copyOriginal() {
    if (!source) return;
    const copied = renderer.copyToClipboardOSC52(source.original);
    setNotice(copied ? "Image link copied." : "Clipboard is not available in this terminal.");
  }

  useKeyboard((event) => {
    const name = event.name;
    if (trackMenuOpen) {
      if (name === "escape") closeTrackMenu();
      else if (name === "up" || name === "k") setTrackFocus((value) => Math.max(0, value - 1));
      else if (name === "down" || name === "j") setTrackFocus((value) => Math.min(tracks.length - 1, value + 1));
      else if (name === "pageup") setTrackFocus((value) => Math.max(0, value - visibleTracks));
      else if (name === "pagedown") setTrackFocus((value) => Math.min(tracks.length - 1, value + visibleTracks));
      else if (name === "return" || name === "enter") applyTrackMenu();
      return;
    }
    if (downloadMenuOpen) return;
    if (!active || inputLock.current) return;
    if (name === "left" || name === "h") changeShot(-1);
    else if (name === "right" || name === "l") changeShot(1);
    else if (name === "up" || name === "k") changeTrack(-1);
    else if (name === "down" || name === "j") changeTrack(1);
    else if (name === "t") openTrackMenu();
    else if (name === "d") openDownloadMenu();
    else if (name === "i") {
      if (!supportsImages) {
        setNotice(nativeImages ? "Images are off in Settings (,)." : "This terminal does not support inline images.");
        return;
      }
      setImageOverride(!imageMode);
      setNotice(null);
    } else if (name === "o") openOriginal();
    else if (name === "c") copyOriginal();
    else if (name === "r") {
      setFailed(new Set());
      setNotice(null);
      setReloadKey((value) => value + 1);
    }
  });

  const hints = [
    ...(shots.length > 1 ? [{ key: "\u2190\u2192", label: "frame" }] : []),
    ...(tracks.length > 1 ? [{ key: "\u2191\u2193", label: "track" }] : []),
    ...(tracks.length > 1 ? [{ key: "t", label: "tracks" }] : []),
    ...(subtitleCount ? [{ key: "d", label: "downloads" }] : []),
    { key: "esc", label: "back" },
    ...(shot ? [{ key: "o", label: originalLabel.toLowerCase() }, { key: "c", label: "copy link" }] : []),
    ...(supportsImages && shot ? [{ key: "i", label: imageMode ? "text" : "image" }] : []),
    { key: "r", label: "reload" },
  ];
  const status = loading
    ? "loading"
    : error
      ? "error"
      : shot
        ? `${time} \u00b7 ${safeShotIndex + 1}/${shots.length}`
        : notice ?? (imageMode ? "image mode" : "text mode");

  return (
    <box flexDirection="column" height="100%" width="100%" paddingLeft={1} paddingRight={1}>
      <text>
        <span fg={theme.accentWarm}>{"Screenshots "}</span>
        <span fg={theme.text}>{media ? truncate(fileTitle(media), Math.max(10, width - 14)) : loading ? "Loading\u2026" : "File"}</span>
      </text>
      <text fg={theme.muted}>
        {media ? `${formatBytes(media.size)} \u00b7 ${summaryLabel(summary)}` : ""}
      </text>

      {error ? (
        <ErrorState message={error} width={width - 2} />
      ) : loading && !media ? (
        <LoadingState label="Loading screenshots" />
      ) : shots.length === 0 ? (
        <EmptyState message="No rendered screenshots for this file." />
      ) : (
        <>
          <box flexDirection="row" justifyContent="space-between">
            <text fg={theme.accentSoft}>{truncate(trackText, Math.max(20, width - 22))}</text>
            <text fg={theme.dim}>{`${time} \u00b7 ${safeShotIndex + 1}/${shots.length}`}</text>
          </box>
          <box flexDirection="row" flexGrow={1} overflow="hidden">
            <box flexDirection="column" flexGrow={1} width={imageWidth} overflow="hidden">
              {showImage && shot && source ? (
                <CachedImage
                  url={source.original}
                  placeholder={source.preview}
                  fit="fit"
                  width={imageWidth}
                  height={imageHeight}
                  retryKey={reloadKey}
                  onError={() => setFailed((value) => new Set(value).add(source.original))}
                />
              ) : shot ? (
                <box flexDirection="column" flexGrow={1} paddingTop={1}>
                  <text fg={theme.text}>{`Frame ${safeShotIndex + 1} of ${shots.length}`}</text>
                  <text fg={theme.accent}>{`at ${formatTimecode(screenshotTime(shot))}`}</text>
                  <text fg={theme.muted}>{truncate(shot.title, imageWidth)}</text>
                  <text fg={theme.dim}>
                    {track?.subtitle ? `subtitle overlay: ${track.label}` : "base frame without subtitles"}
                  </text>
                  <text fg={theme.dim}>{imageMode ? "image unavailable for this frame" : "text mode: image preview is not available here"}</text>
                  <box paddingTop={1} flexDirection="row" gap={1}>
                    <ActionButton label={originalLabel} onPress={openOriginal} />
                    <ActionButton label="Copy link" onPress={copyOriginal} />
                  </box>
                </box>
              ) : null}
            </box>
            {wide ? (
              <box
                flexDirection="column"
                width={listWidth}
                border={["left"]}
                borderColor={theme.border}
                paddingLeft={2}
                overflow="hidden"
              >
                <text fg={theme.accentWarm} onMouseDown={(event) => { if (event.button === 0 && tracks.length > 1) openTrackMenu(); }}>
                  {"Tracks"}
                </text>
                <text fg={theme.muted}>{truncate(trackText, listWidth - 4)}</text>
                {tracks.length > 1 ? (
                  <box paddingBottom={1} onMouseDown={(event) => { if (event.button === 0) openTrackMenu(); }}>
                    <text fg={theme.link}>{`Choose from ${tracks.length} tracks`}</text>
                  </box>
                ) : null}
                {showImage ? (
                  <box paddingTop={1} paddingBottom={1}>
                    <ScreenshotStrip
                      shots={shots}
                      width={listWidth - 4}
                      supportsImages
                      onOpen={(index: number) => { setShotIndex(index); setNotice(null); }}
                      max={2}
                    />
                  </box>
                ) : null}
                <text fg={theme.accentWarm}>{"Frames"}</text>
                <box flexDirection="column" onMouseScroll={(event) => {
                  if (event.scroll?.direction === "up") changeShot(-3);
                  else if (event.scroll?.direction === "down") changeShot(3);
                }}>
                  {shots.slice(frameWindow, frameWindow + visibleFrames).map((entry, index) => {
                    const position = frameWindow + index;
                    const selected = position === safeShotIndex;
                    return (
                      <MenuRow
                        key={entry.id}
                        selected={selected}
                        onPress={() => {
                          setShotIndex(position);
                          setNotice(null);
                        }}
                      >
                        <span fg={selected ? theme.accent : theme.dim}>{selected ? "\u203a" : " "}</span>
                        <span fg={selected ? theme.selectedText : theme.muted}>{` ${formatTimecode(screenshotTime(entry))}  ${position + 1}/${shots.length}`}</span>
                      </MenuRow>
                    );
                  })}
                </box>
              </box>
            ) : null}
          </box>
          {!wide ? (
            <box flexDirection="column" onMouseScroll={(event) => {
              if (event.scroll?.direction === "up") changeShot(-1);
              else if (event.scroll?.direction === "down") changeShot(1);
            }}>
              {shots.slice(frameWindow, frameWindow + visibleFrames).map((entry, index) => {
                const position = frameWindow + index;
                const selected = position === safeShotIndex;
                return (
                  <MenuRow
                    key={entry.id}
                    selected={selected}
                    onPress={() => {
                      setShotIndex(position);
                      setNotice(null);
                    }}
                  >
                    <span fg={selected ? theme.accent : theme.dim}>{selected ? "\u203a" : " "}</span>
                    <span fg={selected ? theme.selectedText : theme.muted}>{` ${formatTimecode(screenshotTime(entry))}  ${position + 1}/${shots.length}`}</span>
                  </MenuRow>
                );
              })}
            </box>
          ) : null}
        </>
      )}

      {subtitleCount > 0 ? <text fg={theme.dim}>{`${subtitleCount} subtitle track${subtitleCount === 1 ? "" : "s"}`}</text> : null}
      {notice ? <text fg={theme.accentSoft}>{truncate(notice, width - 2)}</text> : null}
      <Footer hints={hints} status={status} width={width} />

      {trackMenuOpen ? (
        <box position="absolute" top={0} left={0} width="100%" height="100%" justifyContent="center" alignItems="center" backgroundColor="#120f18">
          <box flexDirection="column" width={Math.min(76, width - 4)} height={Math.min(height - 2, visibleTracks + 7)} border borderColor={theme.accent} paddingLeft={1} paddingRight={1} overflow="hidden">
            <box flexDirection="row" justifyContent="space-between">
              <text fg={theme.accentWarm}>{"Subtitle tracks"}</text>
              <text fg={theme.dim}>{`${tracks.length} available`}</text>
            </box>
            <text fg={theme.dim}>{`The frame keeps its timecode. Esc keeps the current track. Rows ${trackWindow + 1}-${Math.min(tracks.length, trackWindow + visibleTracks)}/${tracks.length}.`}</text>
            <box flexDirection="column" flexGrow={1} paddingTop={1} overflow="hidden">
              {trackRows.map((entry, index) => {
                const position = trackWindow + index;
                const selected = position === trackFocus;
                return (
                  <MenuRow
                    key={entry.key}
                    selected={selected}
                    onPress={() => setTrackFocus(position)}
                  >
                    <span fg={selected ? theme.accent : theme.dim}>{selected ? "\u203a" : " "}</span>
                    <span fg={selected ? theme.selectedText : theme.muted}>
                      {truncate(` ${position + 1}. ${entry.subtitle ? entry.label : "No subtitles"}`, Math.min(72, width - 10))}
                    </span>
                  </MenuRow>
                );
              })}
            </box>
            <box flexDirection="row" gap={1}>
              <ActionButton label="Apply" onPress={applyTrackMenu} />
              <ActionButton label="Cancel" onPress={closeTrackMenu} />
            </box>
            <text fg={theme.dim}>{"Click a track to focus it; Enter or Apply switches."}</text>
          </box>
        </box>
      ) : null}

      {downloadMenuOpen ? (
        <DownloadMenu
          options={downloads}
          directory={downloadDirectory}
          width={width}
          height={height}
          inputLock={inputLock}
          onClose={closeDownloadMenu}
        />
      ) : null}
    </box>
  );
}

function summaryLabel(summary: { shots: number; subtitleTracks: number }): string {
  if (!summary.shots) return "No rendered frames";
  const shots = `${summary.shots} screenshot${summary.shots === 1 ? "" : "s"}`;
  return summary.subtitleTracks ? `${shots} \u00b7 ${summary.subtitleTracks} subtitle track${summary.subtitleTracks === 1 ? "" : "s"}` : shots;
}
