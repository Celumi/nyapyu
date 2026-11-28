import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/react";
import { useInputLock } from "./input-lock";
import { useImagesEnabled } from "./config-context";
import { SITE_BASE_URL } from "../feed/client";
import { downloadOptions } from "../feed/downloads";
import {
  fileMedia,
  fileTitle,
  formatBytes,
  formatDate,
  mediaSummary,
  padEnd,
  padStart,
  releaseStatusLabel,
  screenshotTracks,
  sourceSiteLabel,
  subtitleAttachments,
  subtitleLabel,
  truncate,
  type MediaSummary,
} from "../feed/format";
import type { EpisodeDetail, FeedApi, FeedFile, FeedRelease, SeriesDetail } from "../feed/types";
import { openExternal } from "../open";
import { DownloadMenu } from "./DownloadMenu";
import { ScreenshotStrip } from "./ScreenshotStrip";
import { theme } from "./theme";
import { ActionButton, EmptyState, ErrorState, Footer, LoadingState, SectionTitle, clampWindow, useDoubleClick } from "./ui";

export interface ViewScreenProps {
  client: FeedApi;
  id: number;
  active: boolean;
  downloadDirectory: string;
  onOpenFile: (fileId: number, release: FeedRelease) => void;
  onOpenGallery: (fileId: number, release: FeedRelease, shotIndex?: number, trackIndex?: number) => void;
  onOpenSeries: (aid: number) => void;
  onOpenEpisode: (eid: number) => void;
}

const LABEL_WIDTH = 13;
const PANEL_WIDTH = 38;

function MetaRow({ label, children }: { label: string; children: ReactNode }) {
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

function FileRow({ file, release, selected, hover, width, onSelect, onOpen }: {
  file: FeedFile;
  release: FeedRelease;
  selected: boolean;
  hover: boolean;
  width: number;
  onSelect: () => void;
  onOpen: () => void;
}) {
  const doubleClick = useDoubleClick();
  const summary = mediaSummary(fileMedia(file, release));
  const badge = summary.shots ? `${summary.shots} shots${summary.subtitleTracks ? ` \u00b7 ${summary.subtitleTracks} tracks` : ""}` : "";
  const size = formatBytes(file.size);
  const nameWidth = Math.max(14, width - 3 - 8 - (badge ? badge.length + 2 : 0));
  return (
    <box
      flexDirection="column"
      backgroundColor={selected ? theme.selectedBg : hover ? theme.hoverBg : undefined}
      onMouseDown={(event) => {
        if (event.button !== 0) return;
        onSelect();
        if (doubleClick(file.id ?? file.name)) onOpen();
      }}
    >
      <text wrapMode="none">
        <span fg={selected ? theme.accent : theme.dim}>{selected ? "\u203a" : " "}</span>
        <span fg={selected ? theme.selectedText : hover ? theme.hoverText : theme.text}>{` ${padEnd(fileTitle(file), nameWidth)}`}</span>
        <span fg={selected ? theme.text : theme.muted}>{` ${padStart(size, 8)}`}</span>
        {badge ? <span fg={selected ? theme.accentSoft : theme.dim}>{`  ${badge}`}</span> : null}
      </text>
    </box>
  );
}

export function ViewScreen({
  client,
  id,
  active,
  downloadDirectory,
  onOpenFile,
  onOpenGallery,
  onOpenSeries,
  onOpenEpisode,
}: ViewScreenProps) {
  const renderer = useRenderer();
  const { width, height } = useTerminalDimensions();
  const inputLock = useInputLock();
  const supportsImages = useImagesEnabled(Boolean(renderer.capabilities?.kitty_graphics || renderer.capabilities?.sixel));
  const [release, setRelease] = useState<FeedRelease | null>(null);
  const [selected, setSelected] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [hovered, setHovered] = useState(-1);
  const [menuOpen, setMenuOpen] = useState(false);
  const [episodeInfo, setEpisodeInfo] = useState<EpisodeDetail | null>(null);
  const [seriesInfo, setSeriesInfo] = useState<SeriesDetail | null>(null);
  const [metadataLoading, setMetadataLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    client.release(id).then(
      (detail) => {
        if (cancelled) return;
        setRelease(detail);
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
  }, [client, id, reloadKey]);

  useEffect(() => {
    if (!release) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    setMetadataLoading(true);
    async function load(attempt: number) {
      const [seriesResult, episodeResult] = await Promise.allSettled([
        release?.anidb_aid ? client.series(release.anidb_aid, 0) : Promise.resolve(null),
        release?.anidb_eid ? client.episode(release.anidb_eid, 0) : Promise.resolve(null),
      ]);
      if (cancelled) return;
      let failed = false;
      if (seriesResult.status === "fulfilled" && seriesResult.value) setSeriesInfo(seriesResult.value);
      else if (seriesResult.status === "rejected") failed = true;
      if (episodeResult.status === "fulfilled" && episodeResult.value) setEpisodeInfo(episodeResult.value);
      else if (episodeResult.status === "rejected") failed = true;
      if (attempt === 0 && failed) {
        timer = setTimeout(() => void load(1), 450);
        return;
      }
      setMetadataLoading(false);
    }
    void load(0);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [client, release?.anidb_aid, release?.anidb_eid]);

  const files = release?.files ?? [];
  const selection = files.length === 0 ? 0 : Math.min(selected, files.length - 1);
  const current = files[selection];
  const media = current && release ? fileMedia(current, release) : null;
  const summary = media ? mediaSummary(media) : { shots: 0, tracks: 0, subtitleTracks: 0 };
  const tracks = media ? screenshotTracks(media) : [];
  const subtitles = media ? subtitleAttachments(media) : [];
  const wide = width >= 104;
  const panelWidth = wide ? PANEL_WIDTH : 0;
  const listWidth = Math.max(24, width - 2 - panelWidth - 1);
  const visibleRows = Math.max(3, height - (wide ? 14 : 17));
  const windowStart = clampWindow(selection, files.length, visibleRows);
  const hasFrames = summary.shots > 0 && current?.id != null;
  const downloads = downloadOptions(release, media);
  const source = release?.article_url ?? release?.website_url ?? release?.link ?? null;
  const sourceLabel = sourceSiteLabel(release?.source) || "Source page";
  const animeToshoUrl = release ? (release.link && /animetosho\.net\/view\//i.test(release.link) ? release.link : `${SITE_BASE_URL}/view/${release.id}`) : null;
  const status = releaseStatusLabel(release?.status);
  const seriesTitle = seriesInfo?.title ?? episodeInfo?.series?.title ?? null;
  const episodeNumber = episodeInfo?.episode_number ?? null;
  const episodeTitle = episodeInfo?.title && episodeInfo.title !== `Episode ${episodeNumber}` ? episodeInfo.title : null;

  function move(delta: number) {
    if (files.length === 0) return;
    setSelected((value) => Math.max(0, Math.min(files.length - 1, value + delta)));
    setHovered(-1);
  }

  function openSelectedFile() {
    if (current?.id != null && release) onOpenFile(current.id, release);
    else setNotice(current ? "This file has no public file record." : "No file selected.");
  }

  function openSelectedGallery(shotIndex = 0, trackIndex = 0) {
    if (current?.id != null && release && hasFrames) onOpenGallery(current.id, release, shotIndex, trackIndex);
    else setNotice("No rendered screenshots for this file.");
  }

  function openMenu() {
    if (downloads.length === 0) {
      setNotice("No public downloads for this release.");
      return;
    }
    inputLock.current = true;
    setMenuOpen(true);
  }

  function closeMenu() {
    inputLock.current = false;
    setMenuOpen(false);
  }

  function copyHash() {
    if (!release?.info_hash) {
      setNotice("No info hash for this release.");
      return;
    }
    const copied = renderer.copyToClipboardOSC52(release.info_hash);
    setNotice(copied ? "Info hash copied." : "Clipboard is not available in this terminal.");
  }

  useKeyboard((event) => {
    if (!active || inputLock.current) return;
    const name = event.name;
    if (name === "up" || name === "k") move(-1);
    else if (name === "down" || name === "j") move(1);
    else if (name === "pageup") move(-visibleRows);
    else if (name === "pagedown") move(visibleRows);
    else if (name === "return" || name === "enter") openSelectedFile();
    else if (name === "s") openSelectedGallery();
    else if (name === "d") openMenu();
    else if (name === "c") copyHash();
    else if (name === "o") setNotice(openExternal(source) ? "Opening source page\u2026" : "No source link.");
    else if (name === "t" && release?.anidb_aid) onOpenSeries(release.anidb_aid);
    else if (name === "e" && release?.anidb_eid) onOpenEpisode(release.anidb_eid);
    else if (name === "r") setReloadKey((value) => value + 1);
  });

  const hints = [
    { key: "\u2191\u2193", label: "file" },
    { key: "enter", label: "open" },
    ...(hasFrames ? [{ key: "s", label: "screenshots" }] : []),
    ...(downloads.length ? [{ key: "d", label: "downloads" }] : []),
    { key: "esc", label: "back" },
    ...(release?.info_hash ? [{ key: "c", label: "copy hash" }] : []),
    ...(source ? [{ key: "o", label: "source" }] : []),
    ...(release?.anidb_aid ? [{ key: "t", label: "series" }] : []),
    { key: "r", label: "reload" },
  ];
  const footerStatus = loading ? "loading" : error ? "error" : notice ?? (release ? `${files.length} file${files.length === 1 ? "" : "s"}` : "");

  return (
    <box flexDirection="column" height="100%" width="100%" paddingLeft={1} paddingRight={1}>
      <text fg={theme.accentWarm} wrapMode="word">
        {release?.title ?? (loading ? `Release #${id}` : "Release")}
      </text>
      {error ? (
        <ErrorState message={error} width={width - 2} />
      ) : loading && !release ? (
        <LoadingState label="Loading release" />
      ) : release ? (
        <>
          <box flexDirection="column" flexGrow={1} overflow="hidden">
            <MetaRow label="Source links">
              <text>
                {source ? <a href={source}>{sourceLabel}</a> : null}
                {animeToshoUrl ? <span>{source ? <span fg={theme.dim}>{" \u00b7 "}</span> : null}<a href={animeToshoUrl}>{"Anime Tosho"}</a></span> : null}
                {release.torrent_url ? <span>{source ? <span fg={theme.dim}>{" \u00b7 "}</span> : null}<a href={release.torrent_url}>{"Torrent"}</a></span> : null}
                {release.magnet_uri ? <span><span fg={theme.dim}>{" \u00b7 "}</span><a href={release.magnet_uri}>{"Magnet"}</a></span> : null}
                {release.nzb_url ? <span><span fg={theme.dim}>{" \u00b7 "}</span><a href={release.nzb_url}>{"NZB"}</a></span> : null}
              </text>
            </MetaRow>
            <MetaRow label="Date">
              <text fg={theme.muted}>{`${formatDate(release.timestamp)} \u00b7 ${formatBytes(release.total_size)}`}</text>
            </MetaRow>
            {release.anidb_aid || release.anidb_eid ? (
              <box flexDirection="column">
                {release.anidb_aid ? (
                  <MetaRow label="Series">
                    <text
                      fg={theme.link}
                      onMouseDown={(event) => {
                        if (event.button === 0) onOpenSeries(release.anidb_aid!);
                      }}
                    >
                      {seriesTitle ?? `Series #${release.anidb_aid}`}
                    </text>
                  </MetaRow>
                ) : null}
                {release.anidb_eid ? (
                  <MetaRow label="Episode">
                    <text
                      fg={theme.link}
                      onMouseDown={(event) => {
                        if (event.button === 0) onOpenEpisode(release.anidb_eid!);
                      }}
                    >
                      {episodeNumber ? `E${String(episodeNumber).padStart(2, "0")}` : metadataLoading ? "Loading episode…" : `Episode #${release.anidb_eid}`}
                      {episodeTitle ? <span fg={theme.muted}>{` \u00b7 ${episodeTitle}`}</span> : null}
                    </text>
                  </MetaRow>
                ) : null}
              </box>
            ) : null}
            {release.info_hash ? (
              <MetaRow label="Info hash">
                <text fg={theme.muted} onMouseDown={(event) => { if (event.button === 0) copyHash(); }}>{release.info_hash}</text>
              </MetaRow>
            ) : null}
            <MetaRow label="Tracker">
              <text fg={theme.muted}>
                {`\u2191${release.seeders ?? 0}  \u2193${release.leechers ?? 0}  \u2713${release.torrent_downloaded_count ?? release.completed ?? 0}`}
                {release.is_batch ? "  \u00b7 batch" : ""}
                {status ? `  \u00b7 ${status}` : ""}
              </text>
            </MetaRow>

            <box flexDirection="row" flexGrow={wide ? 1 : 0} paddingTop={1} overflow="hidden">
              <box flexDirection="column" flexGrow={wide ? 1 : 0} width={listWidth} overflow="hidden" onMouseScroll={(event) => {
                if (event.scroll?.direction === "up") move(-3);
                else if (event.scroll?.direction === "down") move(3);
              }}>
                <SectionTitle title="Files" meta={`${files.length ? `${selection + 1}/${files.length}` : "0"}`} width={listWidth} />
                {files.length === 0 ? (
                  <EmptyState message="No file records for this release." />
                ) : (
                  files.slice(windowStart, windowStart + visibleRows).map((file, index) => {
                    const position = windowStart + index;
                    return (
                      <FileRow
                        key={`${file.id ?? "synthetic"}-${position}`}
                        file={file}
                        release={release}
                        selected={position === selection}
                        hover={position === hovered && position !== selection}
                        width={listWidth}
                        onSelect={() => setSelected(position)}
                        onOpen={() => openSelectedFile()}
                      />
                    );
                  })
                )}
              </box>
              {wide && current ? (
                <box
                  flexDirection="column"
                  width={panelWidth}
                  border={["left"]}
                  borderColor={theme.border}
                  paddingLeft={2}
                  overflow="hidden"
                >
                  <text fg={theme.accentWarm}>{"Selected file"}</text>
                  <text fg={theme.text} wrapMode="word" height={3}>{fileTitle(current)}</text>
                  <text fg={theme.muted}>{`${formatBytes(current.size)}${current.processed ? " \u00b7 processed" : ""}`}</text>
                  <box flexDirection="row" gap={1} paddingTop={1}>
                    <ActionButton label="Download" onPress={openMenu} disabled={downloads.length === 0} />
                    <ActionButton label="Screenshots" onPress={() => openSelectedGallery()} disabled={!hasFrames} />
                  </box>
                  <text fg={theme.dim}>{summaryLabel(summary)}</text>
                  {hasFrames ? (
                    <box paddingTop={1}>
                      <ScreenshotStrip
                        shots={tracks[0]?.screenshots ?? []}
                        width={panelWidth - 4}
                        supportsImages={supportsImages}
                        onOpen={(index) => openSelectedGallery(index, 0)}
                        max={2}
                      />
                    </box>
                  ) : null}
                  {subtitles.length ? (
                    <box flexDirection="column" paddingTop={1}>
                      <text fg={theme.dim}>{`Subtitles (${subtitles.length})`}</text>
                      {subtitles.slice(0, 2).map((attachment) => (
                        <text key={attachment.id} fg={theme.link}>
                          <a href={attachment.url}>{truncate(subtitleLabel(attachment.info), panelWidth - 4)}</a>
                        </text>
                      ))}
                      {subtitles.length > 2 ? <text fg={theme.dim}>{`+${subtitles.length - 2} more in Downloads`}</text> : null}
                    </box>
                  ) : null}
                </box>
              ) : null}
            </box>
            {!wide && current ? (
              <box flexDirection="column" paddingTop={1}>
                <text fg={theme.text} wrapMode="word" height={2}>{fileTitle(current)}</text>
                <box flexDirection="row" gap={1}>
                  <ActionButton label="Download" onPress={openMenu} disabled={downloads.length === 0} />
                  <ActionButton label="Screenshots" onPress={() => openSelectedGallery()} disabled={!hasFrames} />
                  <ActionButton label="Open file" onPress={openSelectedFile} />
                </box>
                <text fg={theme.dim}>{summaryLabel(summary)}</text>
                {hasFrames ? (
                  <ScreenshotStrip shots={tracks[0]?.screenshots ?? []} width={width - 4} supportsImages={supportsImages} onOpen={(index) => openSelectedGallery(index, 0)} />
                ) : null}
                {subtitles.length ? <text fg={theme.dim}>{`${subtitles.length} subtitle attachments in Downloads`}</text> : null}
              </box>
            ) : null}
          </box>
          {notice ? <text fg={theme.accentSoft}>{truncate(notice, width - 2)}</text> : null}
        </>
      ) : null}
      <Footer hints={hints} status={footerStatus} width={width} />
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
