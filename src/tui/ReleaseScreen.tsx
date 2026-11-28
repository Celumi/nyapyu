import { useEffect, useState } from "react";
import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import { formatBytes, formatDate, truncate } from "../feed/format";
import type { FeedApi, FeedRelease } from "../feed/types";
import { theme } from "./theme";

export interface ReleaseScreenProps {
  client: FeedApi;
  id: number;
  onBack: () => void;
  onOpenViewer: (fileId: number, release: FeedRelease) => void;
  onOpenSeries: (aid: number) => void;
  onQuit: () => void;
}

const FILE_WINDOW = 12;

export function ReleaseScreen({ client, id, onBack, onOpenViewer, onOpenSeries, onQuit }: ReleaseScreenProps) {
  const { width, height } = useTerminalDimensions();
  const [release, setRelease] = useState<FeedRelease | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selected, setSelected] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    client.release(id).then(
      (data) => {
        if (cancelled) return;
        setRelease(data);
        setSelected(0);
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

  function move(delta: number) {
    if (files.length === 0) return;
    setSelected(Math.max(0, Math.min(files.length - 1, selection + delta)));
  }

  useKeyboard((key) => {
    const name = key.name ?? "";
    if (name === "up" || name === "k") move(-1);
    else if (name === "down" || name === "j") move(1);
    else if (name === "return" || name === "enter") {
      const file = files[selection];
      if (file?.id != null && release) onOpenViewer(file.id, release);
    } else if (name === "t") {
      if (release?.anidb_aid != null) onOpenSeries(release.anidb_aid);
    } else if (name === "r") {
      setReloadKey((count) => count + 1);
    } else if (name === "escape") {
      onBack();
    } else if (name === "q") {
      onQuit();
    }
  });

  const bodyWidth = Math.max(24, width - 2);
  const visibleRows = Math.max(4, height - 13);
  const windowSize = Math.min(FILE_WINDOW, visibleRows);
  const windowStart = Math.max(0, Math.min(selection - Math.floor(windowSize / 2), files.length - windowSize));
  const visibleFiles = files.slice(windowStart, windowStart + windowSize);

  const metaParts: string[] = [];
  if (release) {
    if (release.timestamp) metaParts.push(formatDate(release.timestamp));
    metaParts.push(formatBytes(release.total_size));
    metaParts.push(`S↑ ${release.seeders ?? 0}  L↓ ${release.leechers ?? 0}`);
    if (release.is_batch) metaParts.push("batch");
    if (release.anidb_aid != null) metaParts.push(`series #${release.anidb_aid} · t`);
  }

  const urlWidth = Math.max(24, bodyWidth - 14);
  const hint = "↑/k ↓/j move · Enter open · t series · Esc back · r refetch · q quit";

  return (
    <box flexDirection="column" flexGrow={1} width="100%" paddingLeft={1} paddingRight={1}>
      <text fg={theme.accent}>{truncate(release?.title ?? `Release #${id}`, bodyWidth)}</text>
      {release ? <text fg={theme.muted}>{truncate(metaParts.join("  ·  "), bodyWidth)}</text> : null}

      {release ? (
        <box flexDirection="column">
          {release.torrent_url ? (
            <text fg={theme.muted}>
              {"torrent: "}
              <a href={release.torrent_url}>{truncate(release.torrent_url, urlWidth)}</a>
            </text>
          ) : null}
          {release.magnet_uri ? (
            <text fg={theme.muted}>
              {"magnet: "}
              <a href={release.magnet_uri}>magnet</a>
            </text>
          ) : null}
          {release.nzb_url ? (
            <text fg={theme.muted}>
              {"nzb: "}
              <a href={release.nzb_url}>{truncate(release.nzb_url, urlWidth)}</a>
            </text>
          ) : null}
          {release.link ? (
            <text fg={theme.muted}>
              {"source: "}
              <a href={release.link}>view page</a>
            </text>
          ) : null}
        </box>
      ) : null}

      {loading ? <text fg={theme.warning}>Loading release…</text> : null}
      {!loading && error ? <text fg={theme.error}>{truncate(`Failed to load release: ${error}`, bodyWidth)}</text> : null}

      <text fg={theme.muted}>{"Files"}</text>
      <box flexDirection="column" flexGrow={1} border borderStyle="single" borderColor={theme.border} paddingLeft={1} paddingRight={1}>
        {!loading && !error && files.length === 0 ? (
          <text fg={theme.muted}>No file records for this release.</text>
        ) : null}
        {!loading && !error
          ? visibleFiles.map((file, index) => {
              const row = windowStart + index;
              const active = row === selection;
              const openable = file.id != null;
              const sizeLabel = formatBytes(file.size);
              const nameWidth = Math.max(12, bodyWidth - sizeLabel.length - 6);
              const marker = active ? (openable ? "›" : "·") : " ";
              return (
                <box key={`${file.id ?? "synthetic"}-${row}`} flexDirection="row" width="100%" justifyContent="space-between">
                  <text fg={openable ? (active ? theme.accent : theme.text) : theme.muted} bg={active ? theme.selectedBg : undefined}>
                    {`${marker} ${truncate(file.name, nameWidth)}`}
                  </text>
                  <text fg={openable ? theme.muted : theme.muted}>{sizeLabel}</text>
                </box>
              );
            })
          : null}
        <text fg={theme.muted}>{truncate(hint, bodyWidth - 2)}</text>
      </box>
    </box>
  );
}
