import { useEffect, useRef, useState } from "react";
import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import { useInputLock } from "./input-lock";
import {
  dayLabel,
  feedDate,
  formatBytes,
  padEnd,
  padStart,
  truncate,
} from "../feed/format";
import type { FeedApi, FeedRelease, SortOrder } from "../feed/types";
import { theme } from "./theme";
import { DaySeparator, EmptyState, ErrorState, Footer, LoadingState, SectionTitle, Wordmark, clampWindow } from "./ui";

const LIMIT = 40;
const SORT_LABEL: Record<SortOrder, string> = {
  date_desc: "newest",
  date_asc: "oldest",
  size_desc: "largest",
  size_asc: "smallest",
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

function CatalogLine({ item, active, width }: { item: FeedRelease; active: boolean; width: number }) {
  const size = formatBytes(item.total_size);
  const seeds = item.seeders ?? 0;
  const leeches = item.leechers ?? 0;
  const files = item.num_files && item.num_files > 1 ? `${item.num_files}f` : "";
  const extra = width >= 108 ? [item.status, files].filter(Boolean).join(" ") : "";
  const time = feedDate(item.timestamp)?.time ?? "--:--";
  const fixed = 1 + 1 + 5 + 2 + 8 + 2 + 10 + (extra ? extra.length + 2 : 0);
  const titleWidth = Math.max(12, width - fixed);
  const swarm = `\u2191${seeds} \u2193${leeches}`;
  return (
    <text bg={active ? theme.selectedBg : undefined} wrapMode="none">
      <span fg={active ? theme.accent : theme.dim}>{active ? "\u203a" : " "}</span>
      <span fg={theme.dim}>{` ${time} `}</span>
      <span fg={active ? theme.selectedText : theme.text}>{padEnd(item.title, titleWidth)}</span>
      <span fg={active ? theme.text : theme.muted}>{` ${padStart(size, 8)}  `}</span>
      <span fg={seeds > 0 ? theme.success : theme.dim}>{padEnd(swarm, 10)}</span>
      {extra ? <span fg={theme.dim}>{`  ${extra}`}</span> : null}
    </text>
  );
}

function rowsFor(items: FeedRelease[], windowStart: number, count: number): BrowseRow[] {
  const rows: BrowseRow[] = [];
  for (let index = windowStart; index < Math.min(items.length, windowStart + count); index += 1) {
    rows.push({ item: items[index], index });
  }
  return rows;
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
  const requestId = useRef(0);
  const offsetRef = useRef(0);
  const itemsRef = useRef<FeedRelease[]>([]);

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
      setSelected(replacing ? 0 : Math.min(selected, Math.max(0, data.length - 1)));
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
    offsetRef.current = 0;
    void load(0, true);
    return () => {
      requestId.current += 1;
    };
    // The query version is the explicit refetch trigger for an unchanged query.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, query, queryVersion, sort, hq]);

  const hasMore = items.length === LIMIT;
  const compact = height < 30 || width < 76;
  const visibleRows = Math.max(4, height - (query || compact ? 10 : 15));
  const windowStart = clampWindow(selected, items.length, visibleRows);
  const rows = rowsFor(items, windowStart, visibleRows);
  const current = items[selected];
  const listWidth = Math.max(20, width - 2);
  const title = query ? "Search Results" : "Latest Releases";
  const meta = query ? `"${query}"` : "most recent updates";
  const showMark = !query && !compact;

  function move(delta: number) {
    if (items.length === 0) return;
    setSelected((value) => Math.max(0, Math.min(items.length - 1, value + delta)));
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
      <box flexDirection="row" justifyContent="space-between">
        <text>
          <span fg={theme.dim}>{"sort "}</span>
          <span fg={theme.accentSoft}>{SORT_LABEL[sort]}</span>
          <span fg={theme.dim}>{"  \u00b7  "}</span>
          <span fg={theme.dim}>{"hq "}</span>
          <span fg={hq ? theme.success : theme.muted}>{hq ? "only" : "all"}</span>
          <span fg={theme.dim}>{"  \u00b7  "}</span>
          <span fg={theme.dim}>{"hentai "}</span>
          <span fg={theme.muted}>{"excluded"}</span>
        </text>
      </box>
      <box flexDirection="column" flexGrow={1} overflow="hidden">
        {error && items.length === 0 ? (
          <ErrorState message={error} width={listWidth} />
        ) : loading && items.length === 0 ? (
          <LoadingState label={query ? "Searching the Feed" : "Fetching recent releases"} />
        ) : items.length === 0 ? (
          <EmptyState message={query ? `No releases match "${query}".` : "No recent releases."} />
        ) : (
          rows.map(({ item, index }) => {
            const before = items[index - 1];
            const day = feedDate(item.timestamp)?.day ?? "";
            const priorDay = feedDate(before?.timestamp)?.day ?? "";
            return (
              <box key={item.id} flexDirection="column">
                {day && (index === 0 || day !== priorDay) ? <DaySeparator label={dayLabel(day)} width={listWidth} /> : null}
                <CatalogLine item={item} active={index === selected} width={listWidth} />
              </box>
            );
          })
        )}
        {error && items.length > 0 ? (
          <text fg={theme.error}>{truncate(`! ${error}`, listWidth)}</text>
        ) : null}
      </box>
      <Footer hints={hints} status={status} width={width} />
    </box>
  );
}
