import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/react";
import { useInputLock } from "./input-lock";
import { coverUrl } from "../feed/client";
import { dayLabel, feedDate, padEnd, padStart, relativeTime, truncate } from "../feed/format";
import type { EpisodeDetail, EpisodeRow, FeedApi, SeriesDetail, SeriesRow } from "../feed/types";
import { theme } from "./theme";
import {
  DaySeparator,
  EmptyState,
  ErrorState,
  Footer,
  LoadingState,
  SectionTitle,
  clampWindow,
} from "./ui";

const LIMIT = 50;
const PREVIEW_WIDTH = 31;

function useSupportsImages(): boolean {
  const renderer = useRenderer();
  return Boolean(renderer.capabilities?.kitty_graphics || renderer.capabilities?.sixel);
}

function Cover({
  aid,
  picurl,
  width,
  supportsImages,
  failed,
  onFail,
}: {
  aid: number;
  picurl: string;
  width: number;
  supportsImages: boolean;
  failed: boolean;
  onFail: (aid: number) => void;
}) {
  if (supportsImages && !failed) {
    return (
      <image
        source={coverUrl(picurl)}
        fit="cover"
        width={Math.min(width, 24)}
        height={14}
        onError={() => onFail(aid)}
      />
    );
  }
  return (
    <text fg={theme.link}>
      <a href={coverUrl(picurl)}>{"Cover \u2197"}</a>
    </text>
  );
}

function PreviewFrame({ children }: { children: ReactNode }) {
  return (
    <box
      flexDirection="column"
      width={PREVIEW_WIDTH}
      border={["left"]}
      borderColor={theme.border}
      paddingLeft={2}
      overflow="hidden"
    >
      {children}
    </box>
  );
}

export interface SeriesUpdatesScreenProps {
  client: FeedApi;
  active: boolean;
  onOpenSeries: (aid: number) => void;
  onOpenEpisode: (eid: number) => void;
}

export function SeriesUpdatesScreen({ client, active, onOpenSeries, onOpenEpisode }: SeriesUpdatesScreenProps) {
  const { width, height } = useTerminalDimensions();
  const inputLock = useInputLock();
  const supportsImages = useSupportsImages();
  const [items, setItems] = useState<SeriesRow[]>([]);
  const [total, setTotal] = useState<number | undefined>();
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [preview, setPreview] = useState<SeriesDetail | null>(null);
  const [failed, setFailed] = useState<Record<number, boolean>>({});
  const requestId = useRef(0);
  const cache = useRef(new Map<number, SeriesDetail>());
  const selectedAid = useRef<number | null>(null);

  async function load(nextOffset: number, replace: boolean) {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const page = await client.seriesUpdates(LIMIT, nextOffset);
      if (id !== requestId.current) return;
      if (page.items.length === 0 && nextOffset > 0) {
        setNotice("End of list.");
        setLoading(false);
        return;
      }
      setItems(page.items);
      setTotal(page.total);
      setOffset(nextOffset);
      setSelected(replace ? 0 : Math.min(selected, Math.max(0, page.items.length - 1)));
      setLoading(false);
    } catch (cause) {
      if (id !== requestId.current) return;
      setError(cause instanceof Error ? cause.message : String(cause));
      setLoading(false);
    }
  }

  useEffect(() => {
    setItems([]);
    setSelected(0);
    setOffset(0);
    void load(0, true);
    return () => {
      requestId.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client]);

  const current = items[selected];
  const wide = width >= 96;
  const listWidth = Math.max(24, width - 2 - (wide ? PREVIEW_WIDTH + 1 : 0));
  const visibleRows = Math.max(4, height - 7);
  const windowStart = clampWindow(selected, items.length, visibleRows);
  const canNext = total === undefined ? items.length === LIMIT : offset + LIMIT < total;
  const canPrev = offset > 0;
  const latestEid = preview?.anidb_aid === current?.anidb_aid ? preview?.releases?.find((release) => release.series?.anidb_eid)?.series?.anidb_eid : null;

  useEffect(() => {
    selectedAid.current = current?.anidb_aid ?? null;
    if (!wide || !current) {
      setPreview(null);
      return;
    }
    const aid = current.anidb_aid;
    const cached = cache.current.get(aid);
    setPreview(cached ?? null);
    if (cached) return;
    const timer = setTimeout(() => {
      client.series(aid, 0).then(
        (detail) => {
          cache.current.set(aid, detail);
          if (selectedAid.current === aid) setPreview(detail);
        },
        () => undefined,
      );
    }, 160);
    return () => clearTimeout(timer);
  }, [client, current?.anidb_aid, wide]);

  function move(delta: number) {
    if (items.length === 0) return;
    setSelected((value) => Math.max(0, Math.min(items.length - 1, value + delta)));
  }

  useKeyboard((event) => {
    if (!active || inputLock.current) return;
    const name = event.name;
    if (name === "up" || name === "k") move(-1);
    else if (name === "down" || name === "j") move(1);
    else if (name === "pageup") move(-visibleRows);
    else if (name === "pagedown") move(visibleRows);
    else if (name === "return" || name === "enter") {
      if (current) onOpenSeries(current.anidb_aid);
    } else if (name === "e" && latestEid) {
      onOpenEpisode(latestEid);
    } else if (name === "n" && canNext) {
      void load(offset + LIMIT, true);
    } else if (name === "p" && canPrev) {
      void load(Math.max(0, offset - LIMIT), true);
    } else if (name === "r") void load(offset, false);
  });

  const rows = items.slice(windowStart, windowStart + visibleRows);
  const meta = loading && items.length === 0 ? "loading" : total === undefined ? `${items.length} series` : `${offset + 1}-${offset + items.length} of ${total}`;
  const hints = [
    { key: "\u2191\u2193", label: "move" },
    { key: "enter", label: "series" },
    ...(latestEid ? [{ key: "e", label: "episode" }] : []),
    ...(canNext || canPrev ? [{ key: "n/p", label: "page" }] : []),
    { key: "r", label: "reload" },
    { key: "?", label: "keys" },
  ];

  return (
    <box flexDirection="column" height="100%" width="100%" paddingLeft={1} paddingRight={1}>
      <SectionTitle title="Series Updates" meta={meta} width={width - 2} />
      <text fg={theme.dim}>{"The latest releases grouped by anime."}</text>
      <box flexDirection="row" flexGrow={1} overflow="hidden">
        <box flexDirection="column" flexGrow={1} width={listWidth} overflow="hidden">
          {error && items.length === 0 ? (
            <ErrorState message={error} width={listWidth} />
          ) : loading && items.length === 0 ? (
            <LoadingState label="Fetching series updates" />
          ) : items.length === 0 ? (
            <EmptyState message="No series updates found." />
          ) : (
            rows.map((item, index) => {
              const position = windowStart + index;
              const before = items[position - 1];
              const day = feedDate(item.latest_release)?.day ?? "";
              const prior = feedDate(before?.latest_release)?.day ?? "";
              const time = feedDate(item.latest_release)?.time ?? "--:--";
              const isSelected = position === selected;
              const count = `${item.torrent_count ?? 0} rel`;
              const titleWidth = Math.max(8, listWidth - 16);
              return (
                <box key={item.anidb_aid} flexDirection="column">
                  {day && (position === 0 || day !== prior) ? <DaySeparator label={dayLabel(day)} width={listWidth} /> : null}
                  <text bg={isSelected ? theme.selectedBg : undefined} wrapMode="none">
                    <span fg={isSelected ? theme.accent : theme.dim}>{isSelected ? "\u203a" : " "}</span>
                    <span fg={theme.dim}>{` ${time} `}</span>
                    <span fg={isSelected ? theme.selectedText : theme.text}>{padEnd(item.title, titleWidth)}</span>
                    <span fg={theme.dim}>{` ${padStart(count, 7)}`}</span>
                  </text>
                </box>
              );
            })
          )}
          {error && items.length > 0 ? <text fg={theme.error}>{truncate(`! ${error}`, listWidth)}</text> : null}
        </box>
        {wide ? (
          <PreviewFrame>
            {current ? (
              <>
                <text fg={theme.accentWarm} width={PREVIEW_WIDTH - 2} wrapMode="word">{current.title}</text>
                {!preview ? (
                  <text fg={theme.dim}>{"loading preview\u2026"}</text>
                ) : (
                  <>
                    {preview.picurl ? (
                      <Cover
                        aid={preview.anidb_aid}
                        picurl={preview.picurl}
                        width={PREVIEW_WIDTH - 3}
                        supportsImages={supportsImages}
                        failed={Boolean(failed[preview.anidb_aid])}
                        onFail={(aid) => setFailed((value) => ({ ...value, [aid]: true }))}
                      />
                    ) : null}
                    <text fg={theme.muted}>
                      {[preview.year ? String(preview.year) : null, preview.episode_count ? `${preview.episode_count} eps` : null]
                        .filter(Boolean)
                        .join(" \u00b7 ") || "series"}
                    </text>
                    <text fg={theme.dim}>{`updated ${relativeTime(current.latest_release)} \u00b7 ${current.torrent_count ?? 0} releases`}</text>
                    {preview.releases?.[0] ? (
                      <box flexDirection="column" paddingTop={1}>
                        <text fg={theme.dim}>{"Latest release"}</text>
                        <text fg={theme.muted}>{truncate(preview.releases[0].title, PREVIEW_WIDTH - 2)}</text>
                      </box>
                    ) : null}
                  </>
                )}
              </>
            ) : (
              <text fg={theme.dim}>{"Loading series update\u2026"}</text>
            )}
          </PreviewFrame>
        ) : null}
      </box>
      <Footer
        hints={hints}
        status={loading && items.length > 0 ? "loading page" : notice ?? ""}
        width={width}
      />
    </box>
  );
}

export interface EpisodesUpdatesScreenProps {
  client: FeedApi;
  active: boolean;
  onOpenEpisode: (eid: number) => void;
  onOpenSeries: (aid: number) => void;
}

interface EpisodePreview {
  episode: EpisodeDetail | null;
  series: SeriesDetail | null;
}

export function EpisodesUpdatesScreen({ client, active, onOpenEpisode, onOpenSeries }: EpisodesUpdatesScreenProps) {
  const { width, height } = useTerminalDimensions();
  const inputLock = useInputLock();
  const supportsImages = useSupportsImages();
  const [items, setItems] = useState<EpisodeRow[]>([]);
  const [total, setTotal] = useState<number | undefined>();
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [preview, setPreview] = useState<EpisodePreview | null>(null);
  const [failed, setFailed] = useState<Record<number, boolean>>({});
  const requestId = useRef(0);
  const cache = useRef(new Map<number, EpisodePreview>());
  const selectedEid = useRef<number | null>(null);

  async function load(nextOffset: number, replace: boolean) {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const page = await client.episodeUpdates(LIMIT, nextOffset);
      if (id !== requestId.current) return;
      if (page.items.length === 0 && nextOffset > 0) {
        setNotice("End of list.");
        setLoading(false);
        return;
      }
      setItems(page.items);
      setTotal(page.total);
      setOffset(nextOffset);
      setSelected(replace ? 0 : Math.min(selected, Math.max(0, page.items.length - 1)));
      setLoading(false);
    } catch (cause) {
      if (id !== requestId.current) return;
      setError(cause instanceof Error ? cause.message : String(cause));
      setLoading(false);
    }
  }

  useEffect(() => {
    setItems([]);
    setSelected(0);
    setOffset(0);
    void load(0, true);
    return () => {
      requestId.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client]);

  const current = items[selected];
  const wide = width >= 96;
  const listWidth = Math.max(24, width - 2 - (wide ? PREVIEW_WIDTH + 1 : 0));
  const visibleRows = Math.max(4, height - 7);
  const windowStart = clampWindow(selected, items.length, visibleRows);
  const canNext = total === undefined ? items.length === LIMIT : offset + LIMIT < total;
  const canPrev = offset > 0;

  useEffect(() => {
    selectedEid.current = current?.anidb_eid ?? null;
    if (!wide || !current) {
      setPreview(null);
      return;
    }
    const eid = current.anidb_eid;
    const cached = cache.current.get(eid);
    setPreview(cached ?? null);
    if (cached) return;
    const timer = setTimeout(() => {
      Promise.allSettled([client.episode(eid, 0), client.series(current.anidb_aid, 0)]).then(([episode, series]) => {
        const next: EpisodePreview = {
          episode: episode.status === "fulfilled" ? episode.value : null,
          series: series.status === "fulfilled" ? series.value : null,
        };
        cache.current.set(eid, next);
        if (selectedEid.current === eid) setPreview(next);
      });
    }, 160);
    return () => clearTimeout(timer);
  }, [client, current?.anidb_eid, current?.anidb_aid, wide]);

  function move(delta: number) {
    if (items.length === 0) return;
    setSelected((value) => Math.max(0, Math.min(items.length - 1, value + delta)));
  }

  useKeyboard((event) => {
    if (!active || inputLock.current) return;
    const name = event.name;
    if (name === "up" || name === "k") move(-1);
    else if (name === "down" || name === "j") move(1);
    else if (name === "pageup") move(-visibleRows);
    else if (name === "pagedown") move(visibleRows);
    else if (name === "return" || name === "enter") {
      if (current) onOpenEpisode(current.anidb_eid);
    } else if (name === "t" && current) {
      onOpenSeries(current.anidb_aid);
    } else if (name === "n" && canNext) {
      void load(offset + LIMIT, true);
    } else if (name === "p" && canPrev) {
      void load(Math.max(0, offset - LIMIT), true);
    } else if (name === "r") void load(offset, false);
  });

  const rows = items.slice(windowStart, windowStart + visibleRows);
  const meta = loading && items.length === 0 ? "loading" : total === undefined ? `${items.length} episodes` : `${offset + 1}-${offset + items.length} of ${total}`;
  const hints = [
    { key: "\u2191\u2193", label: "move" },
    { key: "enter", label: "episode" },
    { key: "t", label: "series" },
    ...(canNext || canPrev ? [{ key: "n/p", label: "page" }] : []),
    { key: "r", label: "reload" },
    { key: "?", label: "keys" },
  ];
  const seriesTitle = preview?.series?.title ?? preview?.episode?.series?.title ?? current?.series_title ?? "";
  const episodeTitle = preview?.episode?.title && preview.episode.title !== `Episode ${preview.episode.episode_number}` ? preview.episode.title : null;
  const picurl = preview?.series?.picurl ?? preview?.episode?.series?.picurl ?? null;

  return (
    <box flexDirection="column" height="100%" width="100%" paddingLeft={1} paddingRight={1}>
      <SectionTitle title="Episode Updates" meta={meta} width={width - 2} />
      <text fg={theme.dim}>{"The latest releases grouped by episode."}</text>
      <box flexDirection="row" flexGrow={1} overflow="hidden">
        <box flexDirection="column" flexGrow={1} width={listWidth} overflow="hidden">
          {error && items.length === 0 ? (
            <ErrorState message={error} width={listWidth} />
          ) : loading && items.length === 0 ? (
            <LoadingState label="Fetching episode updates" />
          ) : items.length === 0 ? (
            <EmptyState message="No episode updates found." />
          ) : (
            rows.map((item, index) => {
              const position = windowStart + index;
              const before = items[position - 1];
              const day = feedDate(item.latest_release)?.day ?? "";
              const prior = feedDate(before?.latest_release)?.day ?? "";
              const time = feedDate(item.latest_release)?.time ?? "--:--";
              const isSelected = position === selected;
              const label = `${item.series_title} \u00b7 E${item.episode_number}`;
              const count = `${item.torrent_count ?? 0} rel`;
              const titleWidth = Math.max(8, listWidth - 16);
              return (
                <box key={item.anidb_eid} flexDirection="column">
                  {day && (position === 0 || day !== prior) ? <DaySeparator label={dayLabel(day)} width={listWidth} /> : null}
                  <text bg={isSelected ? theme.selectedBg : undefined} wrapMode="none">
                    <span fg={isSelected ? theme.accent : theme.dim}>{isSelected ? "\u203a" : " "}</span>
                    <span fg={theme.dim}>{` ${time} `}</span>
                    <span fg={isSelected ? theme.selectedText : theme.text}>{padEnd(label, titleWidth)}</span>
                    <span fg={theme.dim}>{` ${padStart(count, 7)}`}</span>
                  </text>
                </box>
              );
            })
          )}
          {error && items.length > 0 ? <text fg={theme.error}>{truncate(`! ${error}`, listWidth)}</text> : null}
        </box>
        {wide ? (
          <PreviewFrame>
            {current ? (
              <>
                <text fg={theme.accentWarm} width={PREVIEW_WIDTH - 2}>{`Episode ${current.episode_number}`}</text>
                <text fg={theme.text}>{truncate(seriesTitle, PREVIEW_WIDTH - 2)}</text>
                {!preview ? (
                  <text fg={theme.dim}>{"loading preview\u2026"}</text>
                ) : (
                  <>
                    {picurl ? (
                      <Cover
                        aid={current.anidb_aid}
                        picurl={picurl}
                        width={PREVIEW_WIDTH - 3}
                        supportsImages={supportsImages}
                        failed={Boolean(failed[current.anidb_aid])}
                        onFail={(aid) => setFailed((value) => ({ ...value, [aid]: true }))}
                      />
                    ) : null}
                    {episodeTitle ? <text fg={theme.muted}>{truncate(episodeTitle, PREVIEW_WIDTH - 2)}</text> : null}
                    <text fg={theme.dim}>{`updated ${relativeTime(current.latest_release)} \u00b7 ${current.torrent_count ?? 0} releases`}</text>
                  </>
                )}
              </>
            ) : (
              <text fg={theme.dim}>{"Loading episode update\u2026"}</text>
            )}
          </PreviewFrame>
        ) : null}
      </box>
      <Footer
        hints={hints}
        status={loading && items.length > 0 ? "loading page" : notice ?? ""}
        width={width}
      />
    </box>
  );
}
