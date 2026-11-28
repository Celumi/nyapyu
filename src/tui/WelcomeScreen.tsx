import { useEffect, useState } from "react";
import { truncate } from "../feed/format";
import { reducedMotion, theme } from "./theme";
import { Footer, Wordmark } from "./ui";

export function WelcomeScreen({
  width,
  height,
  onSearch,
  onTab,
  onSettings,
}: {
  width: number;
  height: number;
  onSearch: () => void;
  onTab: (tab: "browse" | "series" | "episodes") => void;
  onSettings: () => void;
}) {
  const [reveal, setReveal] = useState(reducedMotion() ? 1 : 0.3);

  useEffect(() => {
    if (reducedMotion()) return;
    let step = 0;
    const timer = setInterval(() => {
      step += 1;
      setReveal(Math.min(1, 0.3 + step * 0.18));
      if (step >= 4) clearInterval(timer);
    }, 55);
    return () => clearInterval(timer);
  }, []);

  const searchWidth = Math.max(36, Math.min(68, width - 8));
  const large = width >= 76;
  return (
    <box flexDirection="column" height="100%" width="100%" alignItems="center" justifyContent="center" paddingLeft={1} paddingRight={1}>
      <box
        flexDirection="column"
        alignItems="center"
        opacity={reveal}
        overflow="hidden"
        onMouseDown={(event) => {
          if (event.button === 0) onTab("browse");
        }}
      >
        <Wordmark width={width} height={height} forceLarge={large} />
        <text fg={theme.muted} paddingTop={1}>{"a quiet catalog for anime releases"}</text>
        <box
          flexDirection="row"
          width={searchWidth}
          border
          borderStyle="rounded"
          borderColor={theme.accent}
          backgroundColor={theme.selectedBg}
          paddingLeft={1}
          paddingRight={1}
          marginTop={1}
          onMouseDown={(event) => {
            if (event.button !== 0) return;
            event.stopPropagation();
            onSearch();
          }}
        >
          <text fg={theme.accent}>{"\u276f "}</text>
          <text fg={theme.muted}>{"Search releases, titles, episode numbers"}</text>
        </box>
        <box flexDirection="row" gap={1} paddingTop={1}>
          <WelcomeAction label="Browse" hint="enter" active onPress={() => onTab("browse")} />
          <WelcomeAction label="Series Updates" hint="2" onPress={() => onTab("series")} />
          <WelcomeAction label="Episode Updates" hint="3" onPress={() => onTab("episodes")} />
        </box>
        <box flexDirection="row" gap={1} paddingTop={1}>
          <text fg={theme.dim}>{truncate("Type to search, or pick a catalog.", Math.max(20, width - 8))}</text>
        </box>
      </box>
      <box position="absolute" bottom={0} left={0} width="100%">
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
  return (
    <box
      onMouseDown={(event) => {
        if (event.button !== 0) return;
        event.stopPropagation();
        onPress();
      }}
      backgroundColor={active ? theme.selectedBg : undefined}
      paddingLeft={1}
      paddingRight={1}
    >
      <text fg={active ? theme.accent : theme.muted}>
        {label}
        <span fg={theme.dim}>{`  ${hint}`}</span>
      </text>
    </box>
  );
}
