import { useEffect, useState } from "react";
import { useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/react";
import { coverUrl } from "../feed/client";
import { formatBytes, truncate } from "../feed/format";
import type { EpisodeDetail, FeedApi, SeriesDetail } from "../feed/types";
import { theme } from "./theme";

export interface EpisodeScreenProps {
  client: FeedApi;
  eid: number;
  onBack: () => void;
  onOpenRelease: (id: number) => void;
  onOpenSeries: (aid: number) => void;
  onQuit: () => void;
}

export function EpisodeScreen({ client, eid, onBack, onOpenRelease, onOpenSeries, onQuit }: EpisodeScreenProps) {
  const renderer = useRenderer();
  const { width, height } = useTerminalDimensions();
  const [data, setData] = useState<EpisodeDetail | null>(null);
  const [series, setSeries] = useState<SeriesDetail | null>(null);
  const [selected, setSelected] = useState(0);
  const [offset, setOffset] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [imageOverride, setImageOverride] = useState<boolean | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setData(null);
    setSeries(null);
    setSelected(0);
    client
      .episode(eid, offset)
      .then((detail) => {
        if (cancelled) return;
        setData(detail);
        setLoading(false);
        client.series(detail.anidb_aid).then(
          (detailSeries) => {
            if (!cancelled) setSeries(detailSeries);
          },
          () => undefined,
        );
      })
      .catch((cause) => {
        if (cancelled) return;
        setError(cause instanceof Error ? cause.message : String(cause));
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [eid, client, offset, reloadKey]);

  const releases = data?.releases ?? [];
  const total = data?.release_total;
  const canNextPage = total === undefined || offset + 50 < total;
  const seriesTitle = series?.title ?? data?.title ?? "Episode";
  const aid = data?.anidb_aid;
  const supportsImages = Boolean(renderer.capabilities?.kitty_graphics || renderer.capabilities?.sixel);
  const showImage = imageOverride ?? supportsImages;
  const picurl = series?.picurl;

  function move(delta: number) {
    if (releases.length === 0) return;
    setSelected((current) => Math.max(0, Math.min(releases.length - 1, current + delta)));
  }

  useKeyboard((event) => {
    if (event.name === "up" || event.name === "k") move(-1);
    else if (event.name === "down" || event.name === "j") move(1);
    else if (event.name === "return" && releases[selected]) onOpenRelease(releases[selected].id);
    else if (event.name === "t" && aid) onOpenSeries(aid);
    else if (event.name === "i") setImageOverride(!showImage);
    else if (event.name === "n" && canNextPage) setOffset((current) => current + 50);
    else if (event.name === "p" && offset > 0) setOffset((current) => Math.max(0, current - 50));
    else if (event.name === "r") setReloadKey((count) => count + 1);
    else if (event.name === "escape") onBack();
    else if (event.name === "q") onQuit();
  });

  const contentWidth = Math.max(20, width - 4);
  const coverWidth = Math.min(30, Math.max(16, Math.floor(width / 3)));
  const listWidth = picurl ? Math.max(20, contentWidth - coverWidth - 2) : contentWidth;
  const visibleRows = Math.max(3, height - 11);
  const windowStart = Math.max(0, Math.min(selected - Math.floor(visibleRows / 2), releases.length - visibleRows));
  const visible = releases.slice(windowStart, windowStart + visibleRows);

  return (
    <box flexDirection="column" paddingLeft={1} paddingRight={1} flexGrow={1}>
      <text fg={theme.accent}>{`Episode ${data?.episode_number ?? "?"}`}</text>
      <text fg={theme.text}>{truncate(seriesTitle, contentWidth)}</text>
      <text fg={theme.muted}>
        {data
          ? `eid ${data.anidb_eid} · ${total !== undefined ? `${offset + 1}-${offset + releases.length} of ${total}` : releases.length} releases`
          : loading
            ? "Loading…"
            : ""}
      </text>
      <box flexDirection="row" gap={2} paddingTop={1} flexGrow={1}>
        <box flexDirection="column" flexGrow={1}>
          {error ? (
            <text fg={theme.error}>{truncate(error, listWidth)}</text>
          ) : releases.length === 0 && !loading ? (
            <text fg={theme.muted}>No releases for this episode.</text>
          ) : (
            visible.map((release, index) => {
              const position = windowStart + index;
              const active = position === selected;
              const meta = `${formatBytes(release.size_bytes)} · ↑${release.seeders ?? 0} ↓${release.leechers ?? 0}`;
              const nameWidth = Math.max(10, listWidth - meta.length - 3);
              return (
                <text key={`${release.id}-${position}`} fg={active ? theme.text : theme.muted} bg={active ? theme.selectedBg : undefined}>
                  {`${active ? "›" : " "} ${truncate(release.title, nameWidth).padEnd(nameWidth)} ${meta}`}
                </text>
              );
            })
          )}
        </box>
        {picurl ? (
          <box flexDirection="column" width={coverWidth}>
            <text fg={theme.muted}>Cover</text>
            {showImage ? (
              <image source={coverUrl(picurl)} fit="cover" width={coverWidth} height={16} onError={() => setImageOverride(false)} />
            ) : (
              <text fg={theme.link}>
                <a href={coverUrl(picurl)}>{truncate(coverUrl(picurl), coverWidth)}</a>
              </text>
            )}
          </box>
        ) : null}
      </box>
      <text fg={theme.muted}>{truncate("↑↓ move  enter release  t series  n/p page  i image/text  r reload  esc back  q quit", contentWidth)}</text>
    </box>
  );
}
