import { useEffect, useMemo, useState } from "react";
import { useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/react";
import { useInputLock } from "./input-lock";
import { openExternal } from "../open";
import {
  fileMedia,
  fileTitle,
  formatBytes,
  formatTimecode,
  nearestScreenshotIndex,
  screenshotTime,
  screenshotTracks,
  subtitleLinks,
  subtitleLabel,
  truncate,
} from "../feed/format";
import type { FeedApi, FeedFile, FeedRelease } from "../feed/types";
import { theme } from "./theme";
import { EmptyState, ErrorState, Footer, LoadingState, clampWindow } from "./ui";

export interface GalleryScreenProps {
  client: FeedApi;
  active: boolean;
  fileId: number;
  release: FeedRelease;
  onBack: () => void;
}

export function GalleryScreen({ client, active, fileId, release }: GalleryScreenProps) {
  const renderer = useRenderer();
  const { width, height } = useTerminalDimensions();
  const inputLock = useInputLock();
  const [file, setFile] = useState<FeedFile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [trackIndex, setTrackIndex] = useState(0);
  const [shotIndex, setShotIndex] = useState(0);
  const [imageOverride, setImageOverride] = useState<boolean | null>(null);
  const [failed, setFailed] = useState<Set<string>>(new Set());
  const [reloadKey, setReloadKey] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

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
  const track = tracks[Math.min(trackIndex, tracks.length - 1)] ?? null;
  const shots = track?.screenshots ?? [];
  const shot = shots[Math.min(shotIndex, shots.length - 1)] ?? null;
  const supportsImages = Boolean(renderer.capabilities?.kitty_graphics || renderer.capabilities?.sixel);
  const imageMode = imageOverride ?? supportsImages;
  const showImage = Boolean(imageMode && shot && !failed.has(shot.url));
  const subs = media ? subtitleLinks(media) : [];
  const wide = width >= 100 && height >= 28;
  const listWidth = 30;
  const imageWidth = Math.max(20, wide ? width - listWidth - 5 : width - 4);
  const imageHeight = Math.max(5, wide ? height - 14 : height - 17);
  const visibleFrames = Math.max(3, wide ? height - 19 : 4);
  const frameWindow = clampWindow(shotIndex, shots.length, visibleFrames);
  const trackText = track
    ? `Track ${Math.min(trackIndex, tracks.length - 1) + 1}/${tracks.length}: ${track.label}`
    : "No rendered tracks";
  const time = formatTimecode(screenshotTime(shot));

  function changeTrack(delta: number) {
    if (tracks.length < 2) return;
    const nextIndex = (Math.min(trackIndex, tracks.length - 1) + delta + tracks.length) % tracks.length;
    const nextShots = tracks[nextIndex].screenshots;
    const target = screenshotTime(shot);
    const nextShot = nearestScreenshotIndex(nextShots, target);
    setTrackIndex(nextIndex);
    setShotIndex(nextShot);
    setNotice(target === null ? null : "Nearest frame selected in this track.");
  }

  function changeShot(delta: number) {
    if (shots.length === 0) return;
    setShotIndex((value) => (Math.min(value, shots.length - 1) + delta + shots.length) % shots.length);
    setNotice(null);
  }

  useKeyboard((event) => {
    if (!active || inputLock.current) return;
    const name = event.name;
    if (name === "left" || name === "h") changeShot(-1);
    else if (name === "right" || name === "l") changeShot(1);
    else if (name === "up" || name === "k") changeTrack(-1);
    else if (name === "down" || name === "j") changeTrack(1);
    else if (name === "i") {
      setImageOverride(!imageMode);
      setNotice(null);
    } else if (name === "o" && shot) {
      setNotice(openExternal(shot.url) ? "Opening original frame\u2026" : "No openable frame URL.");
    } else if (name === "r") {
      setFailed(new Set());
      setNotice(null);
      setReloadKey((value) => value + 1);
    }
  });

  const hints = [
    ...(shots.length > 1 ? [{ key: "\u2190\u2192", label: "frame" }] : []),
    ...(tracks.length > 1 ? [{ key: "\u2191\u2193", label: "track" }] : []),
    { key: "i", label: imageMode ? "text" : "image" },
    ...(shot ? [{ key: "o", label: "original" }] : []),
    { key: "r", label: "reload" },
    { key: "esc", label: "back" },
    { key: "?", label: "keys" },
  ];
  const status = loading
    ? "loading"
    : error
      ? "error"
      : shot
        ? `${formatTimecode(screenshotTime(shot))} \u00b7 ${shotIndex + 1}/${shots.length}`
        : notice ?? (imageMode ? "image mode" : "text mode");

  return (
    <box flexDirection="column" height="100%" width="100%" paddingLeft={1} paddingRight={1}>
      <text>
        <span fg={theme.accentWarm}>{"Screenshots "}</span>
        <span fg={theme.text}>{media ? truncate(fileTitle(media), Math.max(10, width - 14)) : loading ? "Loading\u2026" : "File"}</span>
      </text>
      <text fg={theme.muted}>
        {media ? `${formatBytes(media.size)} \u00b7 ${media.screenshots?.length ? "base frames" : "track frames"}` : ""}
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
            <text fg={theme.dim}>{`${time} \u00b7 ${Math.min(shotIndex, shots.length - 1) + 1}/${shots.length}`}</text>
          </box>
          {tracks.length > 1 ? (
            <text fg={theme.dim}>
              {"Tracks: "}
              {tracks.map((entry, index) => (
                <span key={`${entry.label}-${index}`}>
                  {index > 0 ? "  " : ""}
                  <span fg={index === trackIndex ? theme.accent : theme.muted}>
                    {`${index + 1} ${truncate(entry.label, 20)}`}
                  </span>
                </span>
              ))}
            </text>
          ) : null}
          <box flexDirection="row" flexGrow={1} overflow="hidden">
            <box flexDirection="column" flexGrow={1} width={imageWidth} overflow="hidden">
              {showImage && shot ? (
                <image
                  source={shot.url}
                  fit="fit"
                  width={imageWidth}
                  height={imageHeight}
                  onError={() => setFailed((value) => new Set(value).add(shot.url))}
                />
              ) : shot ? (
                <box flexDirection="column" flexGrow={1} paddingTop={1}>
                  <text fg={theme.text}>{`Frame ${shotIndex + 1} of ${shots.length}`}</text>
                  <text fg={theme.accent}>{`at ${formatTimecode(screenshotTime(shot))}`}</text>
                  <text fg={theme.muted}>{truncate(shot.title, imageWidth)}</text>
                  <text fg={theme.dim}>{"rendered with the selected subtitle track"}</text>
                  <box paddingTop={1}>
                    <text fg={theme.link}>
                      <a href={shot.url}>{"Open original \u2197"}</a>
                    </text>
                  </box>
                  <text fg={theme.dim}>{imageMode ? "image unavailable for this frame" : "text mode"}</text>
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
                <text fg={theme.accentWarm}>{"Frames"}</text>
                {shots.slice(frameWindow, frameWindow + visibleFrames).map((entry, index) => {
                  const position = frameWindow + index;
                  const isSelected = position === Math.min(shotIndex, shots.length - 1);
                  return (
                    <text key={entry.id} bg={isSelected ? theme.selectedBg : undefined}>
                      <span fg={isSelected ? theme.accent : theme.dim}>{isSelected ? "\u203a" : " "}</span>
                      <span fg={isSelected ? theme.selectedText : theme.muted}>
                        {` ${formatTimecode(screenshotTime(entry))}  ${position + 1}/${shots.length}`}
                      </span>
                    </text>
                  );
                })}
              </box>
            ) : null}
          </box>
          {!wide ? (
            <box flexDirection="column">
              {shots.slice(frameWindow, frameWindow + visibleFrames).map((entry, index) => {
                const position = frameWindow + index;
                const isSelected = position === Math.min(shotIndex, shots.length - 1);
                return (
                  <text key={entry.id} bg={isSelected ? theme.selectedBg : undefined}>
                    <span fg={isSelected ? theme.accent : theme.dim}>{isSelected ? "\u203a" : " "}</span>
                    <span fg={isSelected ? theme.selectedText : theme.muted}>
                      {` ${formatTimecode(screenshotTime(entry))}  ${position + 1}/${shots.length}`}
                    </span>
                  </text>
                );
              })}
            </box>
          ) : null}
        </>
      )}

      {subs.length > 0 ? (
        <text fg={theme.muted}>
          {"Subs: "}
          {subs.map((attachment, index) => (
            <span key={attachment.id}>
              {index > 0 ? "  " : ""}
              <a href={attachment.url}>{truncate(subtitleLabel(attachment.info), 24)}</a>
            </span>
          ))}
        </text>
      ) : null}
      {notice ? <text fg={theme.accentSoft}>{truncate(notice, width - 2)}</text> : null}
      <Footer hints={hints} status={status} width={width} />
    </box>
  );
}
