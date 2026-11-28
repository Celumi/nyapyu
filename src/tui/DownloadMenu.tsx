import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { basename } from "node:path";
import { useKeyboard, useRenderer } from "@opentui/react";
import { saveDownload } from "../download";
import type { DownloadOption } from "../feed/downloads";
import { formatBytes, truncate } from "../feed/format";
import { openExternal } from "../open";
import { theme } from "./theme";
import { ActionButton, clampWindow } from "./ui";

export interface DownloadMenuProps {
  options: DownloadOption[];
  directory: string;
  width: number;
  height: number;
  inputLock: RefObject<boolean>;
  onClose: () => void;
}

export function DownloadMenu({ options, directory, width, height, inputLock, onClose }: DownloadMenuProps) {
  const renderer = useRenderer();
  const [selected, setSelected] = useState(0);
  const [hovered, setHovered] = useState(-1);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState<{ received: number; total: number | null } | null>(null);
  const controller = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const lastClick = useRef<{ key: string; time: number } | null>(null);
  const current = options[Math.min(selected, Math.max(0, options.length - 1))];
  const visible = Math.max(3, Math.min(options.length, height - 12));
  const windowStart = clampWindow(selected, options.length, visible);
  const rows = options.slice(windowStart, windowStart + visible);
  const panelWidth = Math.min(94, Math.max(28, width - 4));
  const panelHeight = Math.min(height - 2, Math.max(10, visible + 10));
  const progressText = progress
    ? progress.total
      ? `${formatBytes(progress.received)} / ${formatBytes(progress.total)}`
      : formatBytes(progress.received)
    : "";

  useEffect(() => {
    mounted.current = true;
    inputLock.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
      inputLock.current = false;
    };
  }, [inputLock]);

  function move(delta: number) {
    if (options.length === 0) return;
    setSelected((value) => Math.max(0, Math.min(options.length - 1, value + delta)));
    setNotice(null);
  }

  function openSelected() {
    if (!current) return;
    setNotice(openExternal(current.url) ? `Opening ${current.label}\u2026` : "This link cannot be opened.");
  }

  function copySelected() {
    if (!current) return;
    const copied = renderer.copyToClipboardOSC52(current.url);
    setNotice(copied ? "Link copied to the clipboard." : "Clipboard is not available in this terminal.");
  }

  async function saveSelected() {
    if (!current || !current.direct || saving) {
      setNotice(current ? "This mirror is a page; use Open or Copy." : "Nothing selected.");
      return;
    }
    const request = new AbortController();
    controller.current = request;
    setSaving(true);
    setProgress({ received: 0, total: null });
    setNotice(`Saving ${current.label}\u2026`);
    try {
      const path = await saveDownload({
        url: current.url,
        directory,
        filename: current.filename,
        signal: request.signal,
        onProgress: (value) => {
          if (mounted.current) setProgress(value);
        },
      });
      if (mounted.current) setNotice(`Saved ${basename(path)}`);
    } catch (cause) {
      if (!mounted.current) return;
      if (request.signal.aborted) setNotice("Save canceled.");
      else setNotice(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (controller.current === request) controller.current = null;
      if (mounted.current) {
        setSaving(false);
        setProgress(null);
      }
    }
  }

  function close() {
    if (saving) {
      controller.current?.abort();
    }
    onClose();
  }

  useKeyboard((event) => {
    const name = event.name;
    if (name === "q") renderer.destroy();
    else if (name === "escape") close();
    else if (name === "up" || name === "k") move(-1);
    else if (name === "down" || name === "j") move(1);
    else if (name === "pageup") move(-visible);
    else if (name === "pagedown") move(visible);
    else if (name === "return" || name === "enter" || name === "o") openSelected();
    else if (name === "c") copySelected();
    else if (name === "s") void saveSelected();
  });

  return (
    <box position="absolute" top={0} left={0} width="100%" height="100%" justifyContent="center" alignItems="center" backgroundColor="#120f18">
      <box flexDirection="column" width={panelWidth} height={panelHeight} border borderColor={theme.accent} paddingLeft={1} paddingRight={1} overflow="hidden">
        <box flexDirection="row" justifyContent="space-between">
          <text fg={theme.accentWarm}>{"Downloads"}</text>
          <text fg={theme.dim}>{`${options.length} source${options.length === 1 ? "" : "s"}`}</text>
        </box>
        <text fg={theme.muted} wrapMode="none">{truncate(current ? current.detail : "No public downloads for this item.", panelWidth - 4)}</text>
        <box
          flexDirection="column"
          flexGrow={1}
          paddingTop={1}
          overflow="hidden"
          onMouseScroll={(event) => {
            if (event.scroll?.direction === "up") move(-3);
            else if (event.scroll?.direction === "down") move(3);
          }}
        >
          {rows.map((option, index) => {
            const position = windowStart + index;
            const focused = position === selected;
            const hover = position === hovered;
            return (
              <box
                key={option.key}
                backgroundColor={focused ? theme.selectedBg : hover ? theme.hoverBg : undefined}
                onMouseDown={(event) => {
                  if (event.button !== 0) return;
                  setSelected(position);
                  setNotice(null);
                  const now = Date.now();
                  if (lastClick.current?.key === option.key && now - lastClick.current.time < 450) {
                    lastClick.current = null;
                    if (openExternal(option.url)) setNotice(`Opening ${option.label}\u2026`);
                    else setNotice("This link cannot be opened.");
                  } else {
                    lastClick.current = { key: option.key, time: now };
                  }
                }}
                onMouseOver={() => setHovered(position)}
                onMouseOut={() => setHovered((value) => (value === position ? -1 : value))}
              >
                <text wrapMode="none">
                  <span fg={focused ? theme.accent : theme.dim}>{focused ? "\u203a" : " "}</span>
                  <span fg={focused ? theme.selectedText : theme.text}>{` ${truncate(option.label, Math.max(12, panelWidth - 16))}`}</span>
                  <span fg={focused ? theme.text : theme.dim}>{`  ${option.direct ? "file" : "page"}`}</span>
                </text>
              </box>
            );
          })}
        </box>
        {notice ? <text fg={theme.accentSoft} wrapMode="none">{truncate(notice, panelWidth - 4)}</text> : null}
        {saving ? <text fg={theme.warning} wrapMode="none">{truncate(`Saving\u2026 ${progressText}  esc cancel`, panelWidth - 4)}</text> : null}
        <box flexDirection="row" gap={1} paddingTop={1}>
          <ActionButton label="Open" hint="enter" onPress={openSelected} disabled={!current} />
          <ActionButton label="Copy" hint="c" onPress={copySelected} disabled={!current} />
          <ActionButton label="Save" hint={current?.direct ? "s" : "page only"} onPress={() => void saveSelected()} disabled={!current?.direct || saving} />
          <ActionButton label="Close" hint="esc" onPress={close} />
        </box>
        <text fg={theme.dim}>{"A DDL mirror opens in the browser; Save is offered only for direct public files."}</text>
      </box>
    </box>
  );
}
