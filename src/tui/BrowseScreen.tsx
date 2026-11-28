import { useEffect, useRef, useState } from "react";
import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import { useInputLock } from "./input-lock";
import {
  dayLabel,
  feedDate,
  fileCountLabel,
  formatBytes,
  padEnd,
  padStart,
  releaseStatusLabel,
  sourceSiteLabel,
  truncate,
} from "../feed/format";
import type { FeedApi, FeedRelease, SortOrder } from "../feed/types";
import { theme } from "./theme";
import { DaySeparator, EmptyState, ErrorState, Footer, LoadingState, SectionTitle, Wordmark, clampWindow, useDoubleClick } from "./ui";

const LIMIT = 40;
const PREVIEW_WIDTH = 32;
const SORT_LABEL: Record<SortOrder, string> = {
  date_desc: "Newest",
  date_asc: "Oldest",
  size_desc: "Largest",
  size_asc: "Smallest",
};
const SORT_CYCLE: SortOrder[] = ["date_desc", "date_asc", "size_desc", "size_asc"];

export interface BrowseScreenProps {
  client: FeedApi;
  active: boolean;
  query: string;
  queryVersion: number;
  onOpenRelease: (id: number) => void;
  onOpenSeries: (aid: number) => void;
  onOpenEpisode: (eid: number) => void;
}

interface BrowseRow {
  item: FeedRelease;
  index: number;
}

interface Columns {
  width: number;
  title: number;
  files: boolean;
  status: boolean;
}

function columns(width: number): Columns {
  const files = width >= 84;
  const status = width >= 84;
  const fixed = 1 + 1 + 5 + 2 + 8 + 2 + 10 + (files ? 2 + 8 : 0) + (status ? 2 + 10 : 0);
  return { width, title: Math.max(12, width - fixed), files, status };
}

function CatalogLine({ item, active, hover, width }: {
  item: FeedRelease;
  active: boolean;
  hover: boolean;
  width: number;
}) {
  const layout = columns(width);
  const size = formatBytes(item.total_size);
  const seeds = item.seeders ?? 0;
  const leeches = item.leechers ?? 0;
  const status = releaseStatusLabel(item.status);
  const files = fileCountLabel(item.num_files);
  const time = feedDate(item.timestamp)?.time ?? "--:--";
  const rowBg = active ? theme.selectedBg : hover ? theme.hoverBg : undefined;
  return (
    <text bg={rowBg} wrapMode="none">
      <span fg={active ? theme.accent : theme.dim}>{active ? "\u203a" : " "}</span>
      <span fg={active ? theme.selectedText : theme.dim}>{` ${time} `}</span>
      <span fg={active ? theme.selectedText : hover ? theme.hoverText : theme.text}>{padEnd(item.title, layout.title)}</span>
      <span fg={active ? theme.text : theme.muted}>{` ${padStart(size, 8)}`}</span>
      <span fg={seeds > 0 ? theme.success : theme.dim}>{` ${padStart(`\u2191${seeds} \u2193${leeches}`, 10)}`}</span>
      {layout.files ? <span fg={active ? theme.text : theme.dim}>{`  ${padStart(files || "\u2014", 8)}`}</span> : null}
      {layout.status ? <span fg={active ? theme.accentSoft : theme.muted}>{`  ${padStart(status ?? "\u2014", 10)}`}</span> : null}
    </text>
  );
}

function ColumnHeader({ width }: { width: number }) {
  const layout = columns(width);
  return (
    <text fg={theme.dim} wrapMode="none">
      <span>{"   Time "}</span>
      <span>{padEnd("Release", layout.title)}</span>
      <span>{` ${padStart("Size", 8)}`}</span>
      <span>{` ${padStart("Swarm", 10)}`}</span>
      {layout.files ? <span>{`  ${padStart("Files", 8)}`}</span> : null}
      {layout.status ? <span>{`  ${padStart("Status", 10)}`}</span> : null}
    </text>
  );
}

function FilterChip({ label, value, onPress }: { label: string; value: string; onPress?: () => void }) {
  const [hover, setHover] = useState(false);
  return (
    <box
      flexDirection="row"
      onMouseDown={(event) => {
        if (event.button === 0) onPress?.();
      }}
      onMouseOver={() => setHover(true)}
      onMouseOut={() => setHover(false)}
      backgroundColor={hover && onPress ? theme.hoverBg : undefined}
    >
      <text fg={theme.dim}>{`${label} `}</text>
      <text fg={hover && onPress ? theme.hoverText : theme.accentSoft}>{value}</text>
    </box>
  );
}

function Preview({ selected, detail, loading, width, onOpen }: { selected: FeedRelease | null; detail: FeedRelease | null; loading: boolean; width: number; onOpen: () => void }) {
  const release = detail ?? selected;
  const status = releaseStatusLabel(release?.status);
  const files = detail?.files ?? [];
  return (
    <box
      flexDirection="column"
      width={PREVIEW_WIDTH}
      border={["left"]}
      borderColor={theme.border}
      paddingLeft={2}
      overflow="hidden"
      onMouseDown={(event) => {
        if (event.button === 0 && release) onOpen();
      }}
    >
      <text fg={theme.accentWarm}>{"Selected"}</text>
      {release ? (
        <>
          <text fg={theme.text} wrapMode="word" height={3}>{release.title}</text>
          <text fg={theme.muted}>{`${feedDate(release.timestamp)?.time ?? "--:--"} \u00b7 ${formatBytes(release.total_size)}`}</text>
          <text fg={theme.muted}>{[fileCountLabel(release.num_files ?? files.length), status].filter(Boolean).join(" \u00b7 ") || "release"}</text>
          <text fg={(release.seeders ?? 0) > 0 ? theme.success : theme.dim}>
            {`\u2191${release.seeders ?? 0}  \u2193${release.leechers ?? 0}  \u00b7  ${release.completed ?? release.torrent_downloaded_count ?? 0} done`}
          </text>
          {release.source ? <text fg={theme.muted}>{`Source  ${sourceSiteLabel(release.source)}`}</text> : null}
          {files.length ? (
            <box flexDirection="column" paddingTop={1}>
              <text fg={theme.dim}>{`Files (${files.length})`}</text>
              {files.slice(0, 3).map((file) => (
                <text key={`${file.id ?? "synthetic"}-${file.name}`} fg={theme.muted}>{`\u00b7 ${truncate(file.name, width - 6)}`}</text>
              ))}
              {files.length > 3 ? <text fg={theme.dim}>{`  +${files.length - 3} more`}</text> : null}
            </box>
          ) : null}
          {loading && !detail ? <text fg={theme.dim}>{"Loading file details\u2026"}</text> : null}
          <box paddingTop={1}>
            <text fg={theme.accentSoft}>{"Enter opens the release"}</text>
          </box>
        </>
      ) : (
        <text fg={theme.dim}>{"Select a release to preview it."}</text>
      )}
    </box>
  );
}

export function BrowseScreen({
  client,
  active,
  query,
  queryVersion,
  onOpenRelease,
  onOpenSeries,
  onOpenEpisode,
}: BrowseScreenProps) {
  const { width, height } = useTerminalDimensions();
  const inputLock = useInputLock();
  const [items, setItems] = useState<FeedRelease[]>([]);
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sort, setSort] = useState<SortOrder>("date_desc");
  const [hq, setHq] = useState(false);
  const [preview, setPreview] = useState<FeedRelease | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [hovered, setHovered] = useState(-1);
  const requestId = useRef(0);
  const offsetRef = useRef(0);
  const itemsRef = useRef<FeedRelease[]>([]);
  const previewCache = useRef(new Map<number, FeedRelease>());
  const selectedRef = useRef(0);
  const doubleClick = useDoubleClick();

  async function load(nextOffset: number, replacing: boolean) {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const options = { sort, hq };
      const data = query
        ? await client.search(query, LIMIT, nextOffset, options)
        : await client.listRecent(LIMIT, nextOffset, options);
      if (id !== requestId.current) return;
      if (data.length === 0 && nextOffset > 0) {
        setNotice("End of list.");
        setLoading(false);
        return;
      }
      itemsRef.current = data;
      setItems(data);
      offsetRef.current = nextOffset;
      setOffset(nextOffset);
      setSelected(replacing ? 0 : Math.min(selectedRef.current, Math.max(0, data.length - 1)));
      setLoading(false);
    } catch (cause) {
      if (id !== requestId.current) return;
      setError(cause instanceof Error ? cause.message : String(cause));
      setLoading(false);
    }
  }

  useEffect(() => {
    itemsRef.current = [];
    setItems([]);
    setSelected(0);
    selectedRef.current = 0;
    offsetRef.current = 0;
    void load(0, true);
    return () => {
      requestId.current += 1;
    };
    // The query version is the explicit refetch trigger for an unchanged query.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, query, queryVersion, sort, hq]);

  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  const wide = width >= 112;
  const listWidth = Math.max(20, width - 2 - (wide ? PREVIEW_WIDTH + 1 : 0));
  const compact = height < 30 || width < 76;
  const showMark = !query && !compact && height >= 32;
  const visibleRows = Math.max(4, height - (showMark ? 16 : 10));
  const windowStart = clampWindow(selected, items.length, visibleRows);
  const rows = items.slice(windowStart, windowStart + visibleRows);
  const current = items[Math.min(selected, Math.max(0, items.length - 1))];
  const title = query ? "Search Results" : "Latest Releases";
  const meta = query ? `"${query}"` : "newest public releases";
  const hasMore = items.length === LIMIT;

  useEffect(() => {
    const previewsAvailable = process.env.NODE_ENV !== "test" || process.env.NYAPYU_PREVIEWS === "1";
    if (!wide || !active || !current || !previewsAvailable) {
      setPreview(null);
      setPreviewLoading(false);
      return;
    }
    const id = current.id;
    const cached = previewCache.current.get(id);
    setPreview(cached ?? null);
    if (cached) return;
    let cancelled = false;
    setPreviewLoading(true);
    const timer = setTimeout(() => {
      client.release(id).then(
        (detail) => {
          if (cancelled) return;
          previewCache.current.set(id, detail);
          if (previewCache.current.size > 24) {
            const oldest = previewCache.current.keys().next().value;
            if (oldest !== undefined) previewCache.current.delete(oldest);
          }
          setPreview(detail);
          setPreviewLoading(false);
        },
        () => {
          if (!cancelled) setPreviewLoading(false);
        },
      );
    }, process.env.NODE_ENV === "test" ? 0 : 130);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [client, current?.id, wide, active]);

  function move(delta: number) {
    if (items.length === 0) return;
    setSelected((value) => Math.max(0, Math.min(items.length - 1, value + delta)));
    setHovered(-1);
  }

  function page(delta: number) {
    const next = Math.max(0, offsetRef.current + delta * LIMIT);
    if (next === offsetRef.current) return;
    void load(next, false);
  }

  function cycleSort() {
    const index = SORT_CYCLE.indexOf(sort);
    setSort(SORT_CYCLE[(index + 1) % SORT_CYCLE.length]);
  }

  function open(index: number) {
    const item = items[index];
    if (item) onOpenRelease(item.id);
  }

  useKeyboard((event) => {
    if (!active || inputLock.current) return;
    const name = event.name;
    if (name === "up" || name === "k") move(-1);
    else if (name === "down" || name === "j") move(1);
    else if (name === "home" || name === "g") setSelected(0);
    else if (name === "end" || name === "G") setSelected(Math.max(0, items.length - 1));
    else if (name === "pageup") move(-visibleRows);
    else if (name === "pagedown") move(visibleRows);
    else if (name === "return" || name === "enter") {
      if (current) onOpenRelease(current.id);
    } else if (name === "t" && current?.anidb_aid) {
      onOpenSeries(current.anidb_aid);
    } else if (name === "e" && current?.anidb_eid) {
      onOpenEpisode(current.anidb_eid);
    } else if (name === "n" && hasMore) page(1);
    else if (name === "p" && offsetRef.current > 0) page(-1);
    else if (name === "f") cycleSort();
    else if (name === "h") setHq((value) => !value);
    else if (name === "r") void load(offsetRef.current, false);
  });

  const hints = [
    { key: "\u2191\u2193", label: "move" },
    { key: "enter", label: "release" },
    { key: "/", label: "search" },
    ...(hasMore || offset > 0 ? [{ key: "n/p", label: "page" }] : []),
    { key: "f", label: "sort" },
    { key: "h", label: "hq" },
    ...(current?.anidb_aid ? [{ key: "t", label: "series" }] : []),
    { key: "?", label: "keys" },
  ];
  const status = loading
    ? "loading"
    : error
      ? "error"
      : notice
        ? notice
        : items.length === 0
          ? "0 results"
          : `${offset + 1}-${offset + items.length}${hasMore ? "+" : ""} \u00b7 p${Math.floor(offset / LIMIT) + 1}`;

  return (
    <box flexDirection="column" height="100%" width="100%" paddingLeft={1} paddingRight={1}>
      {showMark ? <Wordmark width={width} height={height} /> : null}
      <SectionTitle title={title} meta={truncate(meta, Math.max(8, width - title.length - 8))} width={width} />
      <box flexDirection="row" gap={2} paddingBottom={0}>
        <FilterChip label="Sort" value={SORT_LABEL[sort]} onPress={cycleSort} />
        <FilterChip label="HQ" value={hq ? "only" : "all"} onPress={() => setHq((value) => !value)} />
        <FilterChip label="Hentai" value="excluded" />
      </box>
      <box flexDirection="row" flexGrow={1} overflow="hidden">
        <box flexDirection="column" flexGrow={1} width={listWidth} overflow="hidden" onMouseScroll={(event) => {
            if (event.scroll?.direction === "up") move(-3);
            else if (event.scroll?.direction === "down") move(3);
          }}>
          <ColumnHeader width={listWidth} />
          {error && items.length === 0 ? (
            <ErrorState message={error} width={listWidth} />
          ) : loading && items.length === 0 ? (
            <LoadingState label={query ? "Searching the Feed" : "Fetching recent releases"} />
          ) : items.length === 0 ? (
            <EmptyState message={query ? `No releases match "${query}".` : "No recent releases."} />
          ) : (
            rows.map((item, index) => {
              const position = windowStart + index;
              const before = items[position - 1];
              const day = feedDate(item.timestamp)?.day ?? "";
              const priorDay = feedDate(before?.timestamp)?.day ?? "";
              const isSelected = position === selected;
              return (
                <box key={item.id} flexDirection="column">
                  {day && (position === 0 || day !== priorDay) ? <DaySeparator label={dayLabel(day)} width={listWidth} /> : null}
                  <box
                    onMouseDown={(event) => {
                      if (event.button !== 0) return;
                      setSelected(position);
                      if (doubleClick(item.id)) open(position);
                    }}
                    onMouseScroll={(event) => {
                      if (event.scroll?.direction === "up") move(-3);
                      else if (event.scroll?.direction === "down") move(3);
                    }}
                    onMouseMove={() => setHovered(position)}
                    onMouseOver={() => setHovered(position)}
                    onMouseOut={() => setHovered((value) => (value === position ? -1 : value))}
                  >
                    <CatalogLine
                      item={item}
                      active={isSelected}
                      hover={hovered === position && !isSelected}
                      width={listWidth}
                    />
                  </box>
                </box>
              );
            })
          )}
          {error && items.length > 0 ? <text fg={theme.error}>{truncate(`! ${error}`, listWidth)}</text> : null}
        </box>
        {wide ? <Preview selected={current ?? null} detail={preview} loading={previewLoading} width={PREVIEW_WIDTH} onOpen={() => current && onOpenRelease(current.id)} /> : null}
      </box>
      <Footer hints={hints} status={status} width={width} />
    </box>
  );
}
