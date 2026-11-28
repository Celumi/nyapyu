import { useEffect, useState } from "react";
import { truncate } from "../feed/format";
import { mixColor, reducedMotion, theme } from "./theme";
import { Footer, Wordmark, type Tab } from "./ui";

const DESTINATIONS: { tab: Tab; label: string; short: string; hint: string }[] = [
  { tab: "browse", label: "Browse", short: "Browse", hint: "1" },
  { tab: "series", label: "Series Updates", short: "Series", hint: "2" },
  { tab: "episodes", label: "Episode Updates", short: "Episodes", hint: "3" },
];

export function WelcomeScreen({
  width,
  height,
  focusedTab,
  onSearch,
  onTab,
  onSettings,
}: {
  width: number;
  height: number;
  focusedTab: Tab;
  onSearch: () => void;
  onTab: (tab: Tab) => void;
  onSettings: () => void;
}) {
  const [reveal, setReveal] = useState(reducedMotion() ? 1 : 0);
  const [searchHovered, setSearchHovered] = useState(false);

  useEffect(() => {
    if (reducedMotion()) return;
    const started = performance.now();
    const timer = setInterval(() => {
      const progress = Math.min(1, (performance.now() - started) / 320);
      setReveal(1 - (1 - progress) ** 3);
      if (progress === 1) clearInterval(timer);
    }, 32);
    return () => clearInterval(timer);
  }, []);

  const large = width >= 76 && height >= 20;
  const compact = width < 60;
  const searchWidth = Math.max(1, Math.min(68, width - 4));
  const searchLabel = truncate(compact ? "Search releases" : "Search releases, titles, episode numbers", Math.max(0, searchWidth - 6));
  const accent = searchHovered ? theme.hoverText : mixColor(theme.border, theme.accent, reveal);
  return (
    <box flexDirection="column" height="100%" width="100%">
      <box flexDirection="column" flexGrow={1} minHeight={0} alignItems="center" justifyContent="center" overflow="hidden">
        <box flexDirection="column" alignItems="center" opacity={0.55 + reveal * 0.45}>
          <Wordmark width={width} large={large} />
          {large ? <text fg={theme.muted} paddingTop={1}>{"a quiet catalog for anime releases"}</text> : null}
        </box>
        <box
          flexDirection="row"
          width={searchWidth}
          border
          borderStyle="rounded"
          borderColor={accent}
          backgroundColor={searchHovered ? theme.hoverBg : theme.selectedBg}
          paddingLeft={1}
          paddingRight={1}
          marginTop={1}
          onMouseOver={() => setSearchHovered(true)}
          onMouseOut={() => setSearchHovered(false)}
          onMouseDown={(event) => {
            if (event.button !== 0) return;
            onSearch();
          }}
        >
          <text fg={theme.accent}>{"\u276f "}</text>
          <text fg={searchHovered ? theme.hoverText : theme.muted} wrapMode="none">{searchLabel}</text>
        </box>
        <box flexDirection="row" gap={compact ? 0 : 1} paddingTop={1}>
          {DESTINATIONS.map(({ tab, label, short, hint }) => (
            <WelcomeAction key={tab} label={compact ? short : label} hint={hint} active={tab === focusedTab} onPress={() => onTab(tab)} />
          ))}
        </box>
        {large ? <text fg={theme.dim} paddingTop={1}>{"Tab selects a catalog · Enter opens it"}</text> : null}
      </box>
      <box flexShrink={0} width="100%">
        <Footer
          hints={[
            { key: ",", label: "settings" },
            { key: "?", label: "keys" },
            { key: "q", label: "quit" },
          ]}
          status={large ? "public Anime Tosho Feed" : undefined}
          width={width}
        />
      </box>
    </box>
  );
}

function WelcomeAction({ label, hint, onPress, active = false }: { label: string; hint: string; onPress: () => void; active?: boolean }) {
  const [hovered, setHovered] = useState(false);
  return (
    <box
      onMouseDown={(event) => {
        if (event.button !== 0) return;
        onPress();
      }}
      onMouseOver={() => setHovered(true)}
      onMouseOut={() => setHovered(false)}
      backgroundColor={hovered ? theme.hoverBg : active ? theme.selectedBg : undefined}
      paddingLeft={1}
      paddingRight={1}
    >
      <text fg={hovered ? theme.hoverText : active ? theme.accent : theme.muted} wrapMode="none">
        {label}
        <span fg={theme.dim}>{` ${hint}`}</span>
      </text>
    </box>
  );
}
