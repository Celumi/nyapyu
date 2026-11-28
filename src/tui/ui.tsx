import { useEffect, useRef, useState } from "react";
import { truncateStart } from "../feed/format";
import { readableOn, reducedMotion, theme } from "./theme";

export type Tab = "browse" | "series" | "episodes";

const GLYPHS = ["\u280b", "\u2819", "\u2839", "\u2838", "\u283c", "\u2834", "\u2826", "\u2827", "\u2807", "\u280f"];
const WORDMARK = [
  " \u2588\u2588\u2588\u2557   \u2588\u2588\u2557\u2588\u2588\u2557   \u2588\u2588\u2557 \u2588\u2588\u2588\u2588\u2588\u2557 \u2588\u2588\u2588\u2588\u2588\u2588\u2557 \u2588\u2588\u2557   \u2588\u2588\u2557\u2588\u2588\u2557   \u2588\u2588\u2557",
  " \u2588\u2588\u2588\u2588\u2557  \u2588\u2588\u2551\u255a\u2588\u2588\u2557 \u2588\u2588\u2554\u255d\u2588\u2588\u2554\u2550\u2550\u2588\u2588\u2557\u2588\u2588\u2554\u2550\u2550\u2588\u2588\u2557\u255a\u2588\u2588\u2557 \u2588\u2588\u2554\u255d\u2588\u2588\u2551   \u2588\u2588\u2551",
  " \u2588\u2588\u2554\u2588\u2588\u2557 \u2588\u2588\u2551 \u255a\u2588\u2588\u2588\u2588\u2554\u255d \u2588\u2588\u2588\u2588\u2588\u2588\u2588\u2551\u2588\u2588\u2588\u2588\u2588\u2588\u2554\u255d \u255a\u2588\u2588\u2588\u2588\u2554\u255d \u2588\u2588\u2551   \u2588\u2588\u2551",
  " \u2588\u2588\u2551\u255a\u2588\u2588\u2557\u2588\u2588\u2551  \u255a\u2588\u2588\u2554\u255d  \u2588\u2588\u2554\u2550\u2550\u2588\u2588\u2551\u2588\u2588\u2554\u2550\u2550\u2550\u255d   \u255a\u2588\u2588\u2554\u255d  \u2588\u2588\u2551   \u2588\u2588\u2551",
  " \u2588\u2588\u2551 \u255a\u2588\u2588\u2588\u2588\u2551   \u2588\u2588\u2551   \u2588\u2588\u2551  \u2588\u2588\u2551\u2588\u2588\u2551        \u2588\u2588\u2551   \u255a\u2588\u2588\u2588\u2588\u2588\u2588\u2554\u255d",
  " \u255a\u2550\u255d  \u255a\u2550\u2550\u2550\u255d   \u255a\u2550\u255d   \u255a\u2550\u255d  \u255a\u2550\u255d\u255a\u2550\u255d        \u255a\u2550\u255d    \u255a\u2550\u2550\u2550\u2550\u2550\u255d ",
];

export { reducedMotion };

export function useSpinner(active: boolean): string {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!active || reducedMotion()) {
      setTick(0);
      return;
    }
    const timer = setInterval(() => {
      if (reducedMotion()) {
        clearInterval(timer);
        return;
      }
      setTick((value) => value + 1);
    }, 110);
    return () => clearInterval(timer);
  }, [active]);
  return reducedMotion() ? "\u00b7" : GLYPHS[tick % GLYPHS.length];
}

export function Spinner({ label }: { label: string }) {
  const glyph = useSpinner(true);
  return <text fg={theme.accentSoft}>{`${glyph} ${label}`}</text>;
}

export function Wordmark({ width, height, forceLarge = false }: { width: number; height: number; forceLarge?: boolean }) {
  const large = width >= 76 && (forceLarge || height >= 29);
  if (!large) {
    return (
      <text>
        <span fg={theme.accent}>{"NYAPYU"}</span>
        <span fg={theme.dim}>{"  /  anime catalog"}</span>
      </text>
    );
  }
  return (
    <box flexDirection="column">
      {WORDMARK.map((line, index) => (
        <text key={line} fg={theme.mark[index] ?? theme.accent}>
          {line}
        </text>
      ))}
    </box>
  );
}

export function CompactMark() {
  return (
    <text>
      <span fg={theme.accent}>{"NYAPYU"}</span>
      <span fg={theme.dim}>{" \u00b7"}</span>
    </text>
  );
}

const TABS: Array<{ key: Tab; label: string }> = [
  { key: "browse", label: "Browse" },
  { key: "series", label: "Series" },
  { key: "episodes", label: "Episodes" },
];

function HeaderTab({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const [hover, setHover] = useState(false);
  return (
    <box
      onMouseDown={(event) => {
        if (event.button === 0) onPress();
      }}
      onMouseOver={() => setHover(true)}
      onMouseOut={() => setHover(false)}
      backgroundColor={active ? theme.accent : hover ? theme.hoverBg : undefined}
      paddingLeft={1}
      paddingRight={1}
    >
      <text fg={active ? readableOn(theme.accent) : hover ? theme.hoverText : theme.muted}>{label}</text>
    </box>
  );
}

function HeaderLink({ label, onPress }: { label: string; onPress: () => void }) {
  const [hover, setHover] = useState(false);
  return (
    <box
      onMouseDown={(event) => {
        if (event.button === 0) onPress();
      }}
      onMouseOver={() => setHover(true)}
      onMouseOut={() => setHover(false)}
      backgroundColor={hover ? theme.hoverBg : undefined}
    >
      <text fg={hover ? theme.hoverText : theme.dim}>{label}</text>
    </box>
  );
}

export function AppHeader({
  tab,
  query,
  searching,
  draft,
  narrow,
  width,
  onTab,
  onSearch,
  onSettings,
  onHelp,
}: {
  tab: Tab;
  query: string;
  searching: boolean;
  draft: string;
  narrow: boolean;
  width: number;
  onTab: (tab: Tab) => void;
  onSearch: () => void;
  onSettings: () => void;
  onHelp: () => void;
}) {
  return (
    <box flexDirection="column">
      <box flexDirection="row" justifyContent="space-between" paddingLeft={1} paddingRight={1} alignItems="center">
        <HeaderLink label="NYAPYU" onPress={() => onTab("browse")} />
        <box flexDirection="row">
          {TABS.map((entry) => (
            <HeaderTab key={entry.key} label={entry.label} active={entry.key === tab} onPress={() => onTab(entry.key)} />
          ))}
        </box>
        <box flexDirection="row">
          {!narrow ? <HeaderLink label="? keys" onPress={onHelp} /> : null}
          <text fg={theme.dim}>{"  ·  "}</text>
          <HeaderLink label=", settings" onPress={onSettings} />
        </box>
      </box>
      <box
        flexDirection="row"
        paddingLeft={1}
        paddingRight={1}
        backgroundColor={searching ? theme.selectedBg : undefined}
        onMouseDown={(event) => {
          if (event.button === 0 && !searching) onSearch();
        }}
      >
        <text fg={searching ? theme.accent : theme.dim}>{"/ "}</text>
        <text fg={searching ? theme.text : query ? theme.text : theme.dim} wrapMode="none">
          {searching
            ? `${truncateStart(draft, Math.max(4, width - 5))}\u258f`
            : truncateStart(query || "Search releases, titles, episode numbers", Math.max(4, width - 3))}
        </text>
      </box>
      <text fg={theme.border}>{"\u2500".repeat(Math.max(0, width))}</text>
    </box>
  );
}

export interface Hint {
  key: string;
  label: string;
}

export function Footer({ hints, status, width }: { hints: Hint[]; status?: string; width: number }) {
  const visible: Hint[] = [];
  let used = 0;
  const budget = Math.max(12, width - (status ? status.length + 3 : 2));
  for (const hint of hints) {
    const cost = hint.key.length + hint.label.length + 3;
    if (visible.length > 0 && used + cost > budget) break;
    visible.push(hint);
    used += cost;
  }
  return (
    <box flexDirection="row" justifyContent="space-between" paddingLeft={1} paddingRight={1}>
      <text wrapMode="none">
        {visible.map((hint, index) => (
          <span key={`${hint.key}-${index}`}>
            {index > 0 ? <span fg={theme.dim}>{"  "}</span> : null}
            <span fg={theme.accentSoft}>{hint.key}</span>
            <span fg={theme.muted}>{` ${hint.label}`}</span>
          </span>
        ))}
      </text>
      {status ? <text fg={theme.muted} wrapMode="none">{status}</text> : null}
    </box>
  );
}

export function SectionTitle({ title, meta, width }: { title: string; meta?: string; width: number }) {
  return (
    <box flexDirection="row" justifyContent="space-between">
      <text fg={theme.accentWarm}>{title}</text>
      {meta ? <text fg={theme.dim}>{meta.slice(0, Math.max(0, width - title.length - 2))}</text> : null}
    </box>
  );
}

export function DaySeparator({ label, width }: { label: string; width: number }) {
  const left = `\u258e ${label} `;
  return (
    <text>
      <span fg={theme.accentWarm}>{left}</span>
      <span fg={theme.border}>{"\u2500".repeat(Math.max(0, width - left.length))}</span>
    </text>
  );
}

export function ErrorState({ message, width }: { message: string; width: number }) {
  return (
    <box flexDirection="column">
      <text fg={theme.error}>{"! "}{message.slice(0, Math.max(0, width - 2))}</text>
      <text fg={theme.muted}>{"r retry  \u00b7  esc back"}</text>
    </box>
  );
}

export function EmptyState({ message }: { message: string }) {
  return <text fg={theme.muted}>{message}</text>;
}

export function LoadingState({ label }: { label: string }) {
  return <Spinner label={label} />;
}

export function clampWindow(selected: number, count: number, rows: number): number {
  const size = Math.max(1, Math.min(rows, count));
  return Math.max(0, Math.min(selected - Math.floor(size / 2), count - size));
}

/** Returns true when the same row was pressed again within the double-click window. */
export function useDoubleClick(): (key: string | number) => boolean {
  const last = useRef<{ key: string | number; time: number } | null>(null);
  return (key) => {
    const now = Date.now();
    if (last.current?.key === key && now - last.current.time < 450) {
      last.current = null;
      return true;
    }
    last.current = { key, time: now };
    return false;
  };
}

export function ActionButton({
  label,
  hint,
  onPress,
  active = false,
  disabled = false,
}: {
  label: string;
  hint?: string;
  onPress: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  const [hover, setHover] = useState(false);
  return (
    <box
      onMouseDown={(event) => {
        if (event.button === 0 && !disabled) onPress();
      }}
      onMouseOver={() => setHover(true)}
      onMouseOut={() => setHover(false)}
      backgroundColor={disabled ? undefined : active ? theme.selectedBg : hover ? theme.hoverBg : undefined}
      paddingLeft={1}
      paddingRight={1}
    >
      <text fg={disabled ? theme.dim : active ? theme.accent : hover ? theme.hoverText : theme.muted}>
        {label}
        {hint ? <span fg={theme.dim}>{`  ${hint}`}</span> : null}
      </text>
    </box>
  );
}
