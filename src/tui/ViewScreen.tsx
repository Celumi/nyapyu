import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import { useInputLock } from "./input-lock";
import { SITE_BASE_URL } from "../feed/client";
import {
  fileMedia,
  fileTitle,
  firstLink,
  formatBytes,
  formatDate,
  padEnd,
  padStart,
  screenshotTracks,
  subtitleAttachments,
  subtitleLabel,
  truncate,
} from "../feed/format";
import type { FeedApi, FeedFile, FeedRelease } from "../feed/types";
import { openExternal } from "../open";
import { theme } from "./theme";
import { EmptyState, ErrorState, Footer, LoadingState, SectionTitle, clampWindow } from "./ui";

export interface ViewScreenProps {
  client: FeedApi;
  id: number;
  active: boolean;
  onOpenFile: (fileId: number, release: FeedRelease) => void;
  onOpenGallery: (fileId: number, release: FeedRelease) => void;
  onOpenSeries: (aid: number) => void;
  onOpenEpisode: (eid: number) => void;
}

const LABEL_WIDTH = 13;

function MetaRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <box flexDirection="row">
      <text fg={theme.dim} width={LABEL_WIDTH}>{label}</text>
      <box flexGrow={1}>{children}</box>
    </box>
  );
}

export function ViewScreen({
  client,
  id,
  active,
  onOpenFile,
  onOpenGallery,
  onOpenSeries,
  onOpenEpisode,
}: ViewScreenProps) {
  const { width, height } = useTerminalDimensions();
  const inputLock = useInputLock();
  const [release, setRelease] = useState<FeedRelease | null>(null);
  const [selected, setSelected] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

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

  const files = release?.files ?? [];
  const selection = files.length === 0 ? 0 : Math.min(selected, files.length - 1);
  const current = files[selection];
  const media = current && release ? fileMedia(current, release) : null;
  const tracks = media ? screenshotTracks(media) : [];
  const subtitles = media ? subtitleAttachments(media) : [];
  const audioEntries = Object.entries(current?.links_audio ?? {});
  const wide = width >= 100;
  const panelWidth = wide ? 34 : 0;
  const listWidth = Math.max(24, width - 2 - panelWidth - 1);
  const visibleRows = Math.max(4, height - (wide ? 13 : 14));
  const windowStart = clampWindow(selection, files.length, visibleRows);
  const hasFrames = tracks.some((track) => track.screenshots.length > 0);
  const download = current ? firstLink(current.links) ?? release?.torrent_url ?? null : release?.torrent_url ?? null;
  const source = release?.link ?? release?.article_url ?? release?.website_url ?? null;
  const sourceLabel = release?.source ?? (release?.link || release?.article_url ? "Source page" : "Source");

  function move(delta: number) {
    if (files.length === 0) return;
    setSelected((value) => Math.max(0, Math.min(files.length - 1, value + delta)));
  }

  function openSelectedFile() {
    if (current?.id != null && release) onOpenFile(current.id, release);
    else setNotice(current ? "This file has no public file record." : "No file selected.");
  }

  function openSelectedGallery() {
    if (current?.id != null && release && hasFrames) onOpenGallery(current.id, release);
    else setNotice("No rendered screenshots for this file.");
  }

  function openDownload() {
    setNotice(openExternal(download) ? "Opening download\u2026" : "No download link for this file.");
  }

  function openSource() {
    setNotice(openExternal(source) ? "Opening source page\u2026" : "No source link.");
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
    else if (name === "d") openDownload();
    else if (name === "o") openSource();
    else if (name === "t" && release?.anidb_aid) onOpenSeries(release.anidb_aid);
    else if (name === "e" && release?.anidb_eid) onOpenEpisode(release.anidb_eid);
    else if (name === "r") setReloadKey((value) => value + 1);
  });

  const hints = [
    { key: "\u2191\u2193", label: "file" },
    { key: "enter", label: "open" },
    ...(hasFrames ? [{ key: "s", label: "shots" }] : []),
    ...(download ? [{ key: "d", label: "download" }] : []),
    ...(source ? [{ key: "o", label: "source" }] : []),
    ...(release?.anidb_aid ? [{ key: "t", label: "series" }] : []),
    ...(release?.anidb_eid ? [{ key: "e", label: "episode" }] : []),
    { key: "r", label: "reload" },
    { key: "esc", label: "back" },
    { key: "?", label: "keys" },
  ];
  const status = loading ? "loading" : error ? "error" : notice ?? (release ? `${files.length} file${files.length === 1 ? "" : "s"}` : "");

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
                {release.torrent_url ? <span>{source ? <span fg={theme.dim}>{" \u00b7 "}</span> : null}<a href={release.torrent_url}>{"Torrent"}</a></span> : null}
                {release.magnet_uri ? <span><span fg={theme.dim}>{" \u00b7 "}</span><a href={release.magnet_uri}>{"Magnet"}</a></span> : null}
                {release.nzb_url ? <span><span fg={theme.dim}>{" \u00b7 "}</span><a href={release.nzb_url}>{"NZB"}</a></span> : null}
              </text>
            </MetaRow>
            <MetaRow label="Date">
              <text fg={theme.muted}>{`${formatDate(release.timestamp)} \u00b7 ${formatBytes(release.total_size)}`}</text>
            </MetaRow>
            {release.anidb_aid || release.anidb_eid ? (
              <MetaRow label="Series">
                <text>
                  {release.anidb_aid ? (
                    <span fg={theme.link}><a href={`${SITE_BASE_URL}/series/${release.anidb_aid}`}>{`Series #${release.anidb_aid}`}</a></span>
                  ) : null}
                  {release.anidb_eid ? (
                    <span>
                      {release.anidb_aid ? <span fg={theme.dim}>{" \u00b7 "}</span> : null}
                      <span fg={theme.link}><a href={`${SITE_BASE_URL}/episode/${release.anidb_eid}`}>{`Episode #${release.anidb_eid}`}</a></span>
                    </span>
                  ) : null}
                </text>
              </MetaRow>
            ) : null}
            {release.info_hash ? (
              <MetaRow label="Info hash">
                <text fg={theme.muted}>{release.info_hash}</text>
              </MetaRow>
            ) : null}
            <MetaRow label="Tracker">
              <text fg={theme.muted}>
                {`\u2191${release.seeders ?? 0}  \u2193${release.leechers ?? 0}  \u2713${release.torrent_downloaded_count ?? release.completed ?? 0}`}
                {release.is_batch ? "  \u00b7 batch" : ""}
                {release.status ? `  \u00b7 ${release.status}` : ""}
              </text>
            </MetaRow>

            <box flexDirection="row" flexGrow={1} paddingTop={1} overflow="hidden">
              <box flexDirection="column" flexGrow={1} width={listWidth} overflow="hidden">
                <SectionTitle title="Files" meta={`${files.length ? `${selection + 1}/${files.length}` : "0"}`} width={listWidth} />
                {files.length === 0 ? (
                  <EmptyState message="No file records for this release." />
                ) : (
                  files.slice(windowStart, windowStart + visibleRows).map((file, index) => {
                    const position = windowStart + index;
                    const isSelected = position === selection;
                    const fileTracks = screenshotTracks(fileMedia(file, release));
                    const frameCount = fileTracks.reduce((count, track) => count + track.screenshots.length, 0);
                    const subs = subtitleAttachments(fileMedia(file, release)).length;
                    const badges = [frameCount ? `${frameCount} shot${frameCount === 1 ? "" : "s"}` : "", subs ? `${subs} sub${subs === 1 ? "" : "s"}` : ""].filter(Boolean).join(" \u00b7 ");
                    const size = formatBytes(file.size);
                    const nameWidth = Math.max(14, listWidth - 13 - (badges ? badges.length + 2 : 0));
                    return (
                      <text key={`${file.id ?? "synthetic"}-${position}`} bg={isSelected ? theme.selectedBg : undefined} wrapMode="none">
                        <span fg={isSelected ? theme.accent : theme.dim}>{isSelected ? "\u203a" : " "}</span>
                        <span fg={isSelected ? theme.selectedText : theme.text}>{` ${padEnd(fileTitle(file), nameWidth)}`}</span>
                        <span fg={isSelected ? theme.text : theme.muted}>{` ${padStart(size, 8)}`}</span>
                        {badges ? <span fg={theme.dim}>{`  ${badges}`}</span> : null}
                      </text>
                    );
                  })
                )}
                {!wide && current ? (
                  <box flexDirection="column" paddingTop={1}>
                    <text fg={theme.dim}>{truncate(`selected: ${fileTitle(current)}`, listWidth)}</text>
                    {subtitles.length ? (
                      <text>
                        <span fg={theme.dim}>{"subs: "}</span>
                        {subtitles.slice(0, 2).map((attachment, index) => (
                          <span key={attachment.id}>
                            {index > 0 ? <span fg={theme.dim}>{" \u00b7 "}</span> : null}
                            <a href={attachment.url}>{truncate(subtitleLabel(attachment.info), 24)}</a>
                          </span>
                        ))}
                      </text>
                    ) : null}
                    {audioEntries.length ? (
                      <text fg={theme.dim}>{`audio: ${audioEntries.map(([host]) => host).join(" \u00b7 ")}`}</text>
                    ) : null}
                  </box>
                ) : null}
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
                  {hasFrames ? <text fg={theme.dim}>{`${tracks.reduce((count, track) => count + track.screenshots.length, 0)} rendered frames`}</text> : null}
                  {tracks.length > 1 ? <text fg={theme.dim}>{`${tracks.length - (media?.screenshots?.length ? 1 : 0)} subtitle ${tracks.length - (media?.screenshots?.length ? 1 : 0) === 1 ? "track" : "tracks"}`}</text> : null}
                  {subtitles.length ? (
                    <box flexDirection="column" paddingTop={1}>
                      <text fg={theme.dim}>{"Subtitles"}</text>
                      {subtitles.slice(0, 3).map((attachment) => (
                        <text key={attachment.id} fg={theme.link}>
                          <a href={attachment.url}>{truncate(subtitleLabel(attachment.info), panelWidth - 3)}</a>
                        </text>
                      ))}
                    </box>
                  ) : null}
                  {audioEntries.length ? (
                    <box flexDirection="column" paddingTop={1}>
                      <text fg={theme.dim}>{"Audio"}</text>
                      {audioEntries.slice(0, 2).map(([host, url]) => (
                        <text key={host} fg={theme.link}>
                          <a href={url}>{truncate(host, panelWidth - 3)}</a>
                        </text>
                      ))}
                    </box>
                  ) : null}
                </box>
              ) : null}
            </box>
          </box>
          {notice ? <text fg={theme.accentSoft}>{truncate(notice, width - 2)}</text> : null}
        </>
      ) : null}
      <Footer hints={hints} status={status} width={width} />
    </box>
  );
}
