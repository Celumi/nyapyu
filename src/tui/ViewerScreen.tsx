import { useEffect, useState } from "react";
import { useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/react";
import { fileTitle, formatBytes, screenshotTracks, subtitleAttachments, subtitleLabel, truncate } from "../feed/format";
import type { FeedApi, FeedFile, FeedRelease } from "../feed/types";
import { theme } from "./theme";

export interface ViewerScreenProps {
  client: FeedApi;
  fileId: number;
  release: FeedRelease;
  onBack: () => void;
  onQuit: () => void;
}

export function ViewerScreen({ client, fileId, release, onBack, onQuit }: ViewerScreenProps) {
  const renderer = useRenderer();
  const { width, height } = useTerminalDimensions();
  const [file, setFile] = useState<FeedFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [trackIndex, setTrackIndex] = useState(0);
  const [shotIndex, setShotIndex] = useState(0);
  const [imageOverride, setImageOverride] = useState<boolean | null>(null);
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setFile(null);
    setTrackIndex(0);
    setShotIndex(0);
    client
      .file(fileId)
      .then((detail) => {
        if (cancelled) return;
        setFile(detail);
        setLoading(false);
      })
      .catch((cause) => {
        if (cancelled) return;
        setError(cause instanceof Error ? cause.message : String(cause));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [client, fileId, reloadCount]);

  const attachmentsById = new Map(
    [...(file?.attachments ?? []), ...(release.attachments ?? [])].map((attachment) => [attachment.id, attachment]),
  );
  const trackSource = file
    ? {
        ...file,
        screenshots: file.screenshots?.length ? file.screenshots : release.screenshots,
        attachments: [...attachmentsById.values()],
      }
    : null;
  const tracks = trackSource ? screenshotTracks(trackSource) : [];
  const track = tracks[Math.min(trackIndex, tracks.length - 1)] ?? null;
  const shots = track?.screenshots ?? [];
  const shot = shots[Math.min(shotIndex, shots.length - 1)] ?? null;
  const shotUrl = shot?.url ?? "";
  const supportsImages = Boolean(renderer.capabilities?.kitty_graphics || renderer.capabilities?.sixel);
  const showImage = imageOverride ?? supportsImages;
  const attachments = trackSource ? subtitleAttachments(trackSource) : [];

  function changeTrack(delta: number) {
    if (tracks.length === 0) return;
    setTrackIndex((current) => (current + delta + tracks.length) % tracks.length);
    setShotIndex(0);
  }

  function changeShot(delta: number) {
    if (shots.length === 0) return;
    setShotIndex((current) => (current + delta + shots.length) % shots.length);
  }

  useKeyboard((event) => {
    if (event.name === "left" || event.name === "h") changeShot(-1);
    else if (event.name === "right" || event.name === "l") changeShot(1);
    else if (event.name === "up" || event.name === "k") changeTrack(-1);
    else if (event.name === "down" || event.name === "j") changeTrack(1);
    else if (event.name === "i") setImageOverride(!showImage);
    else if (event.name === "r") setReloadCount((count) => count + 1);
    else if (event.name === "escape") onBack();
    else if (event.name === "q") onQuit();
  });

  const contentWidth = Math.max(20, width - 4);
  const imageWidth = Math.max(20, width - 8);
  const imageHeight = Math.max(6, height - 15);
  const visibleShots = 6;
  const shotWindow = Math.max(0, Math.min(shotIndex - Math.floor(visibleShots / 2), shots.length - visibleShots));
  const trackLine = track
    ? `Track ${Math.min(trackIndex, tracks.length - 1) + 1}/${tracks.length}: ${track.label} · frame ${shots.length ? shotIndex + 1 : 0}/${shots.length}`
    : "Track: no frames";

  return (
    <box flexDirection="column" paddingLeft={1} paddingRight={1} flexGrow={1}>
      <text fg={theme.accent}>{"Screenshots"}</text>
      <text fg={theme.text}>{file ? truncate(fileTitle(file), contentWidth) : loading ? "Loading…" : "File"}</text>
      <text fg={theme.muted}>
        {file ? `${formatBytes(file.size)} · ${showImage ? "image mode" : "text mode"} · ${supportsImages ? "kitty/sixel detected" : "terminal has no kitty/sixel"}` : ""}
      </text>

      {error ? (
        <text fg={theme.error}>{truncate(error, contentWidth)}</text>
      ) : (
        <>
          <text fg={theme.muted}>{truncate(trackLine, contentWidth)}</text>
          <box flexDirection="column" flexGrow={1} border borderStyle="single" borderColor={theme.border} paddingLeft={1} paddingRight={1}>
            {shot && showImage && shotUrl ? (
              <image source={shotUrl} fit="fit" width={imageWidth} height={imageHeight} onError={() => setImageOverride(false)} />
            ) : shot ? (
              <box flexDirection="column">
                <text fg={theme.text}>{shot.title}</text>
                {shotUrl ? (
                  <text fg={theme.link}>
                    <a href={shotUrl}>{truncate(shotUrl, contentWidth)}</a>
                  </text>
                ) : (
                  <text fg={theme.warning}>Screenshot URL missing.</text>
                )}
                <text fg={theme.muted}>{`frame ${shotIndex + 1}/${shots.length} · press i to try images`}</text>
                <box flexDirection="column" paddingTop={1}>
                  {shots
                    .slice(shotWindow, shotWindow + visibleShots)
                    .map((entry, index) => {
                      const position = shotWindow + index;
                      return (
                        <text key={`${entry.id}-${position}`} fg={position === shotIndex ? theme.accent : theme.muted}>
                          {`${position === shotIndex ? "›" : " "} ${entry.title}`}
                        </text>
                      );
                    })}
                </box>
              </box>
            ) : (
              <text fg={theme.muted}>{loading ? "Loading screenshots…" : "No screenshots for this file."}</text>
            )}
          </box>
        </>
      )}

      <box flexDirection="column" paddingTop={1}>
        {attachments.length > 0 ? (
          <text fg={theme.muted}>
            {"subtitles: "}
            {attachments.map((attachment, index) => (
              <span key={attachment.id}>
                {index > 0 ? "  " : ""}
                <a href={attachment.url}>{truncate(subtitleLabel(attachment.info), 28)}</a>
              </span>
            ))}
          </text>
        ) : null}
        {file?.links ? (
          <text fg={theme.muted}>
            {"download: "}
            {Object.entries(file.links).map(([host, url], index) => (
              <span key={host}>
                {index > 0 ? "  " : ""}
                <a href={url}>{host}</a>
              </span>
            ))}
          </text>
        ) : null}
        <text fg={theme.muted}>
          {truncate("←→ frame  ↑↓ track  i image/text  esc back  q quit", contentWidth)}
        </text>
      </box>
    </box>
  );
}
