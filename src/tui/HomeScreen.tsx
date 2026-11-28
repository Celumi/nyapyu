import { useEffect, useRef, useState } from "react";
import { decodePasteBytes } from "@opentui/core";
import { useKeyboard, usePaste, useTerminalDimensions } from "@opentui/react";
import { formatAge, formatBytes, truncate } from "../feed/format";
import type { FeedApi, FeedRelease } from "../feed/types";
import { Logo } from "./Logo";
import { theme } from "./theme";

const LIMIT = 30;

export interface HomeScreenProps {
  client: FeedApi;
  onOpenRelease: (id: number) => void;
  onOpenSeries: (aid: number) => void;
  onQuit: () => void;
}

export function HomeScreen({ client, onOpenRelease, onOpenSeries, onQuit }: HomeScreenProps) {
  const { width, height } = useTerminalDimensions();
  const [items, setItems] = useState<FeedRelease[]>([]);
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [draft, setDraft] = useState("");
  const searchingRef = useRef(false);
  const draftRef = useRef("");
  const queryRef = useRef("");
  const offsetRef = useRef(0);
  const requestId = useRef(0);

  function startSearch() {
    searchingRef.current = true;
    draftRef.current = query;
    setDraft(query);
    setSearching(true);
  }

  function stopSearch() {
    searchingRef.current = false;
    draftRef.current = "";
    setDraft("");
    setSearching(false);
  }

  async function load(nextQuery: string, nextOffset: number) {
    const id = ++requestId.current;
    queryRef.current = nextQuery;
    offsetRef.current = nextOffset;
    setLoading(true);
    setError(null);
    try {
      const data = nextQuery
        ? await client.search(nextQuery, LIMIT, nextOffset)
        : await client.listRecent(LIMIT, nextOffset);
      if (id !== requestId.current) return;
      setItems(data);
      setQuery(nextQuery);
      setOffset(nextOffset);
      setSelected(0);
    } catch (cause) {
      if (id !== requestId.current) return;
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }

  useEffect(() => {
    void load("", 0);
    return () => {
      requestId.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client]);

  function move(delta: number) {
    if (items.length === 0) return;
    setSelected((current) => Math.max(0, Math.min(items.length - 1, current + delta)));
  }

  usePaste((event) => {
    if (!searchingRef.current) return;
    draftRef.current += decodePasteBytes(event.bytes).replace(/\s+/g, " ");
    setDraft(draftRef.current);
  });

  useKeyboard((event) => {
    if (searchingRef.current) {
      if (event.name === "escape") {
        stopSearch();
      } else if (event.name === "return") {
        const value = draftRef.current.trim();
        stopSearch();
        void load(value, 0);
      } else if (event.name === "backspace") {
        draftRef.current = draftRef.current.slice(0, -1);
        setDraft(draftRef.current);
      } else if (event.name === "space") {
        draftRef.current += " ";
        setDraft(draftRef.current);
      } else if (!event.ctrl && !event.meta && event.sequence.length === 1 && event.sequence >= " ") {
        draftRef.current += event.sequence;
        setDraft(draftRef.current);
      }
      return;
    }

    if (event.name === "up" || event.name === "k") move(-1);
    else if (event.name === "down" || event.name === "j") move(1);
    else if (event.name === "return") {
      const item = items[selected];
      if (item) onOpenRelease(item.id);
    } else if (event.name === "t") {
      const aid = items[selected]?.anidb_aid;
      if (aid) onOpenSeries(aid);
    } else if (event.name === "/" || event.sequence === "/") {
      startSearch();
    } else if (event.name === "n") {
      void load(queryRef.current, offsetRef.current + LIMIT);
    } else if (event.name === "p" && offsetRef.current > 0) {
      void load(queryRef.current, Math.max(0, offsetRef.current - LIMIT));
    } else if (event.name === "r") {
      void load(queryRef.current, offsetRef.current);
    } else if (event.name === "q") {
      onQuit();
    }
  });

  const compact = height < 29 || width < 72;
  const visibleRows = Math.max(3, height - (compact ? 10 : 15));
  const windowStart = Math.max(0, Math.min(selected - Math.floor(visibleRows / 2), items.length - visibleRows));
  const visible = items.slice(windowStart, windowStart + visibleRows);
  const contentWidth = Math.max(20, width - 4);
  const searchLine = searching ? draft : query;
  const title = query ? `Results: ${query}` : "Recent releases";

  return (
    <box flexDirection="column" paddingLeft={1} paddingRight={1} flexGrow={1}>
      <Logo compact={compact} />
      <text fg={searching ? theme.accent : theme.muted}>
        {`/ ${searchLine || "search releases"}${searching ? "▏" : ""}`}
      </text>
      <box flexDirection="row" justifyContent="space-between">
        <text fg={theme.accent}>{title}</text>
        <text fg={theme.muted}>{loading ? "loading…" : items.length ? `page ${Math.floor(offset / LIMIT) + 1}` : ""}</text>
      </box>
      <box flexDirection="column" flexGrow={1} paddingTop={1}>
        {error ? (
          <text fg={theme.error}>{truncate(error, contentWidth)}</text>
        ) : items.length === 0 && !loading ? (
          <text fg={theme.muted}>{query ? "No releases found." : "No recent releases."}</text>
        ) : (
          visible.map((item, index) => {
            const position = windowStart + index;
            const active = position === selected;
            const meta = `${formatAge(item.timestamp)} · ${formatBytes(item.total_size)} · ↑${item.seeders ?? 0} ↓${item.leechers ?? 0}`;
            const nameWidth = Math.max(12, contentWidth - meta.length - 3);
            const line = `${active ? "›" : " "} ${truncate(item.title, nameWidth).padEnd(nameWidth)} ${meta}`;
            return (
              <text key={`${item.id}-${position}`} fg={active ? theme.text : theme.muted} bg={active ? theme.selectedBg : undefined}>
                {line}
              </text>
            );
          })
        )}
      </box>
      <text fg={theme.muted}>
        {truncate(
          "↑↓ move  enter open  / search  t title  n/p page  r reload  q quit",
          contentWidth,
        )}
      </text>
    </box>
  );
}
