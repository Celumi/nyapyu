import { useEffect, useRef, useState } from "react";
import { useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/react";
import { useInputLock } from "./input-lock";
import { useImagesEnabled } from "./config-context";
import { coverUrl } from "../feed/client";
import { formatBytes, padEnd, padStart, truncate } from "../feed/format";
import type { EpisodeDetail, FeedApi, SeriesDetail } from "../feed/types";
import { CachedImage } from "./CachedImage";
import { theme } from "./theme";
import { EmptyState, ErrorState, Footer, LoadingState, SectionTitle, clampWindow, useDoubleClick } from "./ui";

export interface EpisodeScreenProps {
  client: FeedApi;
  eid: number;
  active: boolean;
  onOpenRelease: (id: number) => void;
  onOpenSeries: (aid: number) => void;
}

const LIMIT = 50;
const COVER_WIDTH = 24;

export function EpisodeScreen({ client, eid, active, onOpenRelease, onOpenSeries }: EpisodeScreenProps) {
  const renderer = useRenderer();
  const { width, height } = useTerminalDimensions();
  const inputLock = useInputLock();
  const [data, setData] = useState<EpisodeDetail | null>(null);
  const [series, setSeries] = useState<SeriesDetail | null>(null);
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [coverFailed, setCoverFailed] = useState(false);
  const [hovered, setHovered] = useState(-1);
  const doubleClick = useDoubleClick();
  const preserveSelection = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    client.episode(eid, offset).then(
      (detail) => {
        if (cancelled) return;
        setData(detail);
        setSelected((value) => (preserveSelection.current ? Math.min(value, Math.max(0, (detail.releases?.length ?? 0) - 1)) : 0));
        preserveSelection.current = false;
        setLoading(false);
      },
      (cause: unknown) => {
        if (cancelled) return;
        setError(cause instanceof Error ? cause.message : String(cause));
        preserveSelection.current = false;
        setLoading(false);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [client, eid, offset, reloadKey]);

  const aid = data?.anidb_aid;
  useEffect(() => {
    if (!aid) return;
    let cancelled = false;
    client.series(aid, 0).then(
      (detail) => {
        if (!cancelled) setSeries(detail);
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [client, aid]);

  const releases = data?.releases ?? [];
  const total = data?.release_total;
  const current = releases[Math.min(selected, releases.length - 1)];
  const canNext = total === undefined ? releases.length === LIMIT : offset + LIMIT < total;
  const canPrev = offset > 0;
  const wide = width >= 96;
  const listWidth = Math.max(24, width - 2 - (wide ? COVER_WIDTH + 2 : 0));
  const visibleRows = Math.max(4, height - 9);
  const windowStart = clampWindow(selected, releases.length, visibleRows);
  const supportsImages = useImagesEnabled(Boolean(renderer.capabilities?.kitty_graphics || renderer.capabilities?.sixel));
  const picurl = series?.picurl ?? data?.series?.picurl;
  const showCover = wide && picurl && supportsImages && !coverFailed;
  const seriesTitle = series?.title ?? data?.series?.title ?? "Series";
  const episodeTitle = data?.title && data.episode_number !== null && data.title !== `Episode ${data.episode_number}` ? data.title : null;

  function move(delta: number) {
    if (releases.length === 0) return;
    setSelected((value) => Math.max(0, Math.min(releases.length - 1, value + delta)));
  }

  function page(delta: number) {
    if (delta > 0 && !canNext) return;
    if (delta < 0 && !canPrev) return;
    setOffset((value) => Math.max(0, value + delta * LIMIT));
  }

  useKeyboard((event) => {
    if (!active || inputLock.current) return;
    const name = event.name;
    if (name === "up" || name === "k") move(-1);
    else if (name === "down" || name === "j") move(1);
    else if (name === "pageup") move(-visibleRows);
    else if (name === "pagedown") move(visibleRows);
    else if (name === "return" || name === "enter") {
      if (current) onOpenRelease(current.id);
    } else if (name === "t" && aid) {
      onOpenSeries(aid);
    } else if (name === "n") page(1);
    else if (name === "p") page(-1);
    else if (name === "r") {
      preserveSelection.current = true;
      setReloadKey((value) => value + 1);
    }
  });

  const rows = releases.slice(windowStart, windowStart + visibleRows);
  const meta = data
    ? [
        seriesTitle,
        data.airdate && Number.isFinite(data.airdate) ? new Date(data.airdate * 1000).toISOString().slice(0, 10) : null,
        total === undefined ? `${releases.length} releases` : `${offset + 1}-${offset + releases.length} of ${total} releases`,
      ]
        .filter(Boolean)
        .join("  \u00b7  ")
    : "";
  const hints = [
    { key: "\u2191\u2193", label: "move" },
    { key: "enter", label: "release" },
    ...(aid ? [{ key: "t", label: "series" }] : []),
    ...(canNext || canPrev ? [{ key: "n/p", label: "page" }] : []),
    { key: "r", label: "reload" },
    { key: "esc", label: "back" },
    { key: "?", label: "keys" },
  ];
  const status = loading ? "loading" : error ? "error" : data ? `${releases.length} shown` : "";

  return (
    <box flexDirection="column" height="100%" width="100%" paddingLeft={1} paddingRight={1}>
      <text fg={theme.accentWarm} wrapMode="word">
        {data?.episode_number ? `Episode ${data.episode_number}${episodeTitle ? `: ${episodeTitle}` : ""}` : data?.title ?? "Episode"}
      </text>
      <text fg={theme.muted}>{truncate(meta, width - 2)}</text>
      {error && !data ? (
        <ErrorState message={error} width={width - 2} />
      ) : loading && !data ? (
        <LoadingState label="Loading episode" />
      ) : data ? (
        <box flexDirection="row" flexGrow={1} overflow="hidden">
          <box
            flexDirection="column"
            flexGrow={1}
            width={listWidth}
            overflow="hidden"
            onMouseScroll={(event) => {
              if (event.scroll?.direction === "up") move(-3);
              else if (event.scroll?.direction === "down") move(3);
            }}
          >
            <SectionTitle title="Releases" meta={total !== undefined ? `${total} total` : ""} width={listWidth} />
            {releases.length === 0 ? (
              <EmptyState message="No releases for this episode." />
            ) : (
              rows.map((release, index) => {
                const position = windowStart + index;
                const isSelected = position === selected;
                const size = formatBytes(release.size_bytes);
                const swarm = `\u2191${release.seeders ?? 0} \u2193${release.leechers ?? 0}`;
                const titleWidth = Math.max(12, listWidth - 2 - 8 - 12);
                return (
                  <text
                    key={`${release.id}-${position}`}
                    bg={isSelected ? theme.selectedBg : hovered === position ? theme.hoverBg : undefined}
                    wrapMode="none"
                    onMouseDown={(event) => {
                      if (event.button !== 0) return;
                      setSelected(position);
                      if (doubleClick(release.id)) onOpenRelease(release.id);
                    }}
                    onMouseOver={() => setHovered(position)}
                    onMouseOut={() => setHovered((value) => (value === position ? -1 : value))}
                  >
                    <span fg={isSelected ? theme.accent : theme.dim}>{isSelected ? "\u203a" : " "}</span>
                    <span fg={isSelected ? theme.selectedText : hovered === position ? theme.hoverText : theme.text}>{` ${padEnd(release.title, titleWidth)}`}</span>
                    <span fg={isSelected ? theme.text : theme.muted}>{` ${padStart(size, 8)} `}</span>
                    <span fg={(release.seeders ?? 0) > 0 ? theme.success : theme.dim}>{padEnd(swarm, 10)}</span>
                  </text>
                );
              })
            )}
            {error && data ? <text fg={theme.error}>{truncate(`! ${error}`, listWidth)}</text> : null}
          </box>
          {wide ? (
            <box
              flexDirection="column"
              width={COVER_WIDTH + 2}
              border={["left"]}
              borderColor={theme.border}
              paddingLeft={2}
              overflow="hidden"
            >
              <text fg={theme.accentWarm}>{data.episode_number ? `Episode ${data.episode_number}` : "Episode"}</text>
              {picurl ? (
                showCover ? (
                  <CachedImage
                    url={coverUrl(picurl)}
                    fit="cover"
                    width={COVER_WIDTH}
                    height={14}
                    onError={() => setCoverFailed(true)}
                  />
                ) : (
                  <text fg={theme.link}>
                    <a href={coverUrl(picurl)}>{"Cover \u2197"}</a>
                  </text>
                )
              ) : (
                <text fg={theme.dim}>{"No cover"}</text>
              )}
              <text fg={theme.muted} wrapMode="word" height={3}>{truncate(seriesTitle, COVER_WIDTH)}</text>
              {current ? (
                <box flexDirection="column" paddingTop={1}>
                  <text fg={theme.dim}>{"Selected"}</text>
                  <text fg={theme.muted} wrapMode="word" height={3}>{truncate(current.title, COVER_WIDTH)}</text>
                  <text fg={theme.dim}>{`${formatBytes(current.size_bytes)} \u00b7 ${current.release_group ?? "unknown group"}`}</text>
                </box>
              ) : null}
            </box>
          ) : null}
        </box>
      ) : null}
      <Footer hints={hints} status={status} width={width} />
    </box>
  );
}
