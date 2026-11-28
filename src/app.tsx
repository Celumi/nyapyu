import { useEffect, useRef, useState } from "react";
import { decodePasteBytes } from "@opentui/core";
import { useKeyboard, usePaste, useRenderer, useTerminalDimensions } from "@opentui/react";
import { defaultConfig, defaultConfigPath, loadConfig, saveConfig } from "./config";
import type { AppConfig } from "./config";
import { FeedClient } from "./feed/client";
import type { FeedApi, FeedRelease } from "./feed/types";
import { truncate } from "./feed/format";
import { BrowseScreen } from "./tui/BrowseScreen";
import { ConfigContext } from "./tui/config-context";
import { EpisodeScreen } from "./tui/EpisodeScreen";
import { FileScreen } from "./tui/FileScreen";
import { GalleryScreen } from "./tui/GalleryScreen";
import { InputLockContext } from "./tui/input-lock";
import { SeriesScreen } from "./tui/SeriesScreen";
import { SettingsScreen } from "./tui/SettingsScreen";
import { applyTheme, setReducedMotion, theme } from "./tui/theme";
import { AppHeader, Footer, type Tab } from "./tui/ui";
import { EpisodesUpdatesScreen, SeriesUpdatesScreen } from "./tui/UpdatesScreens";
import { ViewScreen } from "./tui/ViewScreen";
import { WelcomeScreen } from "./tui/WelcomeScreen";

type DetailRoute =
  | { kind: "view"; id: number }
  | { kind: "file"; fileId: number; release: FeedRelease }
  | { kind: "gallery"; fileId: number; release: FeedRelease; shotIndex?: number; trackIndex?: number }
  | { kind: "series"; aid: number }
  | { kind: "episode"; eid: number };

interface DetailEntry {
  key: number;
  route: DetailRoute;
}

const defaultClient = new FeedClient();
const TABS: Tab[] = ["browse", "series", "episodes"];

function HelpOverlay({ width, onClose }: { width: number; onClose: () => void }) {
  const panelWidth = Math.min(88, width - 4);
  const rows: Array<[string, string]> = [
    ["Tabs", "Tab / 1 2 3 switch  \u00b7  / search  \u00b7  , settings"],
    ["Global", "? keys  \u00b7  q quit  \u00b7  esc back / close"],
    ["Browse", "\u2191\u2193 move  \u00b7  enter open  \u00b7  n/p page  \u00b7  f sort  \u00b7  h hq"],
    ["View", "\u2191\u2193 file  \u00b7  enter file  \u00b7  s screenshots  \u00b7  d downloads"],
    ["", "c copy hash  \u00b7  o source  \u00b7  t series  \u00b7  e episode"],
    ["File", "\u2191\u2193 / [ ] siblings  \u00b7  s screenshots  \u00b7  d downloads  \u00b7  v details"],
    ["Gallery", "\u2190\u2192 frame  \u00b7  \u2191\u2193 track  \u00b7  t tracks  \u00b7  i image  \u00b7  o original"],
    ["Downloads", "\u2191\u2193 choose  \u00b7  enter open  \u00b7  c copy  \u00b7  s save  \u00b7  esc close"],
    ["Settings", "\u2191\u2193 field  \u00b7  \u2190\u2192 change  \u00b7  enter edit  \u00b7  s save  \u00b7  esc cancel"],
  ];
  return (
    <box position="absolute" top={0} left={0} width="100%" height="100%" justifyContent="center" alignItems="center" backgroundColor="#120f18">
      <box flexDirection="column" border borderStyle="single" borderColor={theme.border} paddingLeft={2} paddingRight={2} width={panelWidth}>
        <text fg={theme.accentWarm}>{"Keys"}</text>
        <text fg={theme.dim}>{"Every action has a key. Mouse works on rows, tabs, filters and actions."}</text>
        <box flexDirection="column" paddingTop={1}>
          {rows.map(([name, keys], index) => (
            <box key={`${name}-${index}`} flexDirection="row">
              <text fg={theme.accentSoft} width={10}>{name}</text>
              <text fg={theme.muted}>{truncate(keys, Math.max(10, panelWidth - 16))}</text>
            </box>
          ))}
        </box>
        <box
          flexDirection="row"
          justifyContent="flex-end"
          onMouseDown={(event) => {
            if (event.button === 0) onClose();
          }}
        >
          <text fg={theme.accentSoft}>{"close  \u00b7  esc"}</text>
        </box>
      </box>
    </box>
  );
}

export function App({ client = defaultClient, configPath, initialConfig }: { client?: FeedApi; configPath?: string; initialConfig?: AppConfig }) {
  const renderer = useRenderer();
  const { width, height } = useTerminalDimensions();
  const [boot] = useState(() => {
    let loaded;
    if (initialConfig) {
      loaded = { config: initialConfig, warnings: [], path: configPath ?? defaultConfigPath() };
    } else {
      try {
        loaded = loadConfig(configPath);
      } catch (cause) {
        loaded = {
          config: defaultConfig(),
          warnings: [`Settings could not be loaded: ${cause instanceof Error ? cause.message : String(cause)}`],
          path: configPath ?? defaultConfigPath(),
        };
      }
    }
    applyTheme(loaded.config.palette, loaded.config.accent);
    setReducedMotion(loaded.config.motion === "reduced");
    return loaded;
  });
  const initialTab: Tab = boot.config.startScreen !== "launch" && boot.config.startScreen !== "browse" ? boot.config.startScreen : "browse";
  const [tab, setTab] = useState<Tab>(initialTab);
  const [mountedTabs, setMountedTabs] = useState<Record<Tab, boolean>>({
    browse: true,
    series: initialTab === "series",
    episodes: initialTab === "episodes",
  });
  const [details, setDetails] = useState<DetailEntry[]>([]);
  const [query, setQuery] = useState("");
  const [queryVersion, setQueryVersion] = useState(0);
  const [searching, setSearching] = useState(false);
  const [draft, setDraft] = useState("");
  const [help, setHelp] = useState(false);
  const [config, setConfig] = useState<AppConfig>(boot.config);
  const [activeConfigPath, setActiveConfigPath] = useState(boot.path);
  const [warnings, setWarnings] = useState<string[]>(boot.warnings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [welcome, setWelcome] = useState(boot.config.startScreen === "launch");
  const welcomeTab = useRef<Tab>("browse");
  const nextKey = useRef(1);
  const searchingRef = useRef(false);
  const draftRef = useRef("");
  const inputLock = useRef(false);
  const helpRef = useRef(false);
  const settingsRef = useRef(false);
  const searchWelcomeRef = useRef(false);

  useEffect(() => {
    inputLock.current = searching || help;
    if (!help) helpRef.current = false;
  }, [searching, help]);

  function push(route: DetailRoute) {
    setDetails((current) => [...current, { key: nextKey.current++, route }]);
  }

  function back() {
    setDetails((current) => current.slice(0, -1));
  }

  function activateTab(next: Tab) {
    setMountedTabs((value) => (value[next] ? value : { ...value, [next]: true }));
    setTab(next);
    setDetails([]);
  }

  function switchTab(next: Tab) {
    if (inputLock.current) return;
    setWelcome(false);
    activateTab(next);
    setHelp(false);
    helpRef.current = false;
    setSearching(false);
    searchingRef.current = false;
  }

  function beginSearch(initial = "") {
    if (inputLock.current || settingsRef.current) return;
    searchWelcomeRef.current = welcome;
    setWelcome(false);
    if (help) {
      setHelp(false);
      helpRef.current = false;
    }
    inputLock.current = true;
    searchingRef.current = true;
    draftRef.current = initial;
    setDraft(initial);
    setSearching(true);
  }

  function cancelSearch() {
    searchingRef.current = false;
    inputLock.current = false;
    setSearching(false);
    setDraft(query);
    if (searchWelcomeRef.current) {
      searchWelcomeRef.current = false;
      setWelcome(true);
    }
  }

  function commitSearch() {
    searchingRef.current = false;
    inputLock.current = false;
    searchWelcomeRef.current = false;
    setSearching(false);
    setWelcome(false);
    setTab("browse");
    setDetails([]);
    setQuery(draftRef.current.trim());
    setQueryVersion((value) => value + 1);
  }

  function openHelp() {
    if (inputLock.current || settingsRef.current) return;
    inputLock.current = true;
    helpRef.current = true;
    setHelp(true);
  }

  function closeHelp() {
    inputLock.current = false;
    helpRef.current = false;
    setHelp(false);
  }

  function openSettings() {
    if (inputLock.current || settingsRef.current) return;
    settingsRef.current = true;
    inputLock.current = true;
    setHelp(false);
    helpRef.current = false;
    setSettingsOpen(true);
  }

  function closeSettings() {
    settingsRef.current = false;
    inputLock.current = false;
    setSettingsOpen(false);
  }

  async function saveSettings(next: AppConfig) {
    await saveConfig(next, activeConfigPath);
    applyTheme(next.palette, next.accent);
    setReducedMotion(next.motion === "reduced");
    setConfig(next);
    setWarnings([]);
    closeSettings();
  }

  usePaste((event) => {
    if (!searchingRef.current) return;
    draftRef.current += decodePasteBytes(event.bytes).replace(/\s+/g, " ");
    setDraft(draftRef.current);
  });

  useKeyboard((event) => {
    const name = event.name;
    if (searchingRef.current) {
      if (name === "escape") cancelSearch();
      else if (name === "return" || name === "enter") commitSearch();
      else if (name === "backspace") {
        draftRef.current = draftRef.current.slice(0, -1);
        setDraft(draftRef.current);
      } else if (name === "space") {
        draftRef.current += " ";
        setDraft(draftRef.current);
      } else if (!event.ctrl && !event.meta && event.sequence.length === 1 && event.sequence >= " ") {
        draftRef.current += event.sequence;
        setDraft(draftRef.current);
      }
      return;
    }

    if (helpRef.current) {
      if (name === "escape" || name === "?" || event.sequence === "?") closeHelp();
      else if (name === "q") renderer.destroy();
      return;
    }

    if (settingsRef.current) return;

    if (welcome) {
      if (name === "q") renderer.destroy();
      else if (name === "?" || event.sequence === "?") openHelp();
      else if (name === ",") openSettings();
      else if (name === "return" || name === "enter") {
        switchTab(welcomeTab.current);
      } else if (name === "tab" || name === "left" || name === "right") {
        const step = name === "left" || event.shift ? -1 : 1;
        welcomeTab.current = TABS[(TABS.indexOf(welcomeTab.current) + step + TABS.length) % TABS.length];
        setTab(welcomeTab.current);
      } else if (name === "1" || name === "2" || name === "3") {
        switchTab(TABS[Number(name) - 1]);
      } else if (name === "/" || event.sequence === "/") beginSearch();
      else if (!event.ctrl && !event.meta && event.sequence.length === 1 && event.sequence >= " ") {
        beginSearch(event.sequence);
      }
      return;
    }

    if (inputLock.current) return;

    if (name === "?" || event.sequence === "?") {
      openHelp();
      return;
    }
    if (name === "q") {
      renderer.destroy();
      return;
    }
    if (name === "/" || event.sequence === "/") {
      beginSearch();
      return;
    }
    if (name === ",") {
      openSettings();
      return;
    }
    if (name === "tab") {
      const index = TABS.indexOf(tab);
      const next = TABS[(index + (event.shift ? TABS.length - 1 : 1)) % TABS.length];
      switchTab(next);
      return;
    }
    if (name === "1" || name === "2" || name === "3") {
      switchTab(TABS[Number(name) - 1]);
      return;
    }
    if (name === "escape") {
      if (details.length > 0) back();
      else if (tab !== "browse") switchTab("browse");
      else if (query) {
        setQuery("");
        setQueryVersion((value) => value + 1);
      }
    }
  });

  const rootsVisible = details.length === 0 && !help && !searching && !welcome && !settingsOpen;
  const rootActive = (kind: Tab) => rootsVisible && tab === kind;
  const top = details.length - 1;
  const downloadDirectory = config.downloadDir;

  function detailContent(route: DetailRoute, active: boolean) {
    switch (route.kind) {
      case "view":
        return (
          <ViewScreen
            client={client}
            id={route.id}
            active={active}
            downloadDirectory={downloadDirectory}
            onOpenFile={(fileId, release) => push({ kind: "file", fileId, release })}
            onOpenGallery={(fileId, release, shotIndex = 0, trackIndex = 0) =>
              push({ kind: "gallery", fileId, release, shotIndex, trackIndex })
            }
            onOpenSeries={(aid) => push({ kind: "series", aid })}
            onOpenEpisode={(eid) => push({ kind: "episode", eid })}
          />
        );
      case "file":
        return (
          <FileScreen
            client={client}
            fileId={route.fileId}
            release={route.release}
            active={active}
            downloadDirectory={downloadDirectory}
            onOpenGallery={(fileId, shotIndex = 0, trackIndex = 0) =>
              push({ kind: "gallery", fileId, release: route.release, shotIndex, trackIndex })
            }
          />
        );
      case "gallery":
        return (
          <GalleryScreen
            client={client}
            fileId={route.fileId}
            release={route.release}
            active={active}
            downloadDirectory={downloadDirectory}
            initialShot={route.shotIndex}
            initialTrack={route.trackIndex}
          />
        );
      case "series":
        return (
          <SeriesScreen
            client={client}
            aid={route.aid}
            active={active}
            onOpenRelease={(id) => push({ kind: "view", id })}
            onOpenEpisode={(eid) => push({ kind: "episode", eid })}
          />
        );
      case "episode":
        return (
          <EpisodeScreen
            client={client}
            eid={route.eid}
            active={active}
            onOpenRelease={(id) => push({ kind: "view", id })}
            onOpenSeries={(aid) => push({ kind: "series", aid })}
          />
        );
    }
  }

  return (
    <ConfigContext.Provider value={config}>
      <InputLockContext.Provider value={inputLock}>
        <box flexDirection="column" flexGrow={1} height="100%" width="100%">
          {!welcome && !settingsOpen ? (
            <AppHeader
              tab={tab}
              query={query}
              searching={searching}
              draft={draft}
              narrow={width < 72}
              width={width}
              onTab={switchTab}
              onSearch={() => beginSearch()}
              onSettings={openSettings}
              onHelp={openHelp}
            />
          ) : null}
          {!welcome && !settingsOpen && warnings.length > 0 ? (
            <text fg={theme.warning} paddingLeft={1} paddingRight={1}>
              {truncate(`! ${warnings[0]}  \u00b7  , settings`, width - 2)}
            </text>
          ) : null}
          <box flexGrow={1} width="100%" position="relative">
            {welcome ? (
              <WelcomeScreen
                width={width}
                height={height}
                focusedTab={tab}
                onSearch={() => beginSearch()}
                onTab={switchTab}
                onSettings={openSettings}
              />
            ) : null}
            {mountedTabs.browse ? <box position="absolute" top={0} left={0} width="100%" height="100%" visible={rootActive("browse")}>
              <BrowseScreen
                client={client}
                active={rootActive("browse")}
                query={query}
                queryVersion={queryVersion}
                onOpenRelease={(id) => push({ kind: "view", id })}
                onOpenSeries={(aid) => push({ kind: "series", aid })}
                onOpenEpisode={(eid) => push({ kind: "episode", eid })}
              />
            </box> : null}
            {mountedTabs.series ? <box position="absolute" top={0} left={0} width="100%" height="100%" visible={rootActive("series")}>
              <SeriesUpdatesScreen
                client={client}
                active={rootActive("series")}
                onOpenSeries={(aid) => push({ kind: "series", aid })}
                onOpenEpisode={(eid) => push({ kind: "episode", eid })}
              />
            </box> : null}
            {mountedTabs.episodes ? <box position="absolute" top={0} left={0} width="100%" height="100%" visible={rootActive("episodes")}>
              <EpisodesUpdatesScreen
                client={client}
                active={rootActive("episodes")}
                onOpenEpisode={(eid) => push({ kind: "episode", eid })}
                onOpenSeries={(aid) => push({ kind: "series", aid })}
              />
            </box> : null}
            {details.map((entry, index) => (
              <box
                key={entry.key}
                position="absolute"
                top={0}
                left={0}
                width="100%"
                height="100%"
                visible={index === top && !help && !searching && !welcome && !settingsOpen}
              >
                {detailContent(entry.route, index === top && !help && !searching && !welcome && !settingsOpen)}
              </box>
            ))}
            {settingsOpen ? (
              <SettingsScreen
                config={config}
                configPath={activeConfigPath}
                warnings={warnings}
                onSave={saveSettings}
                onCancel={closeSettings}
              />
            ) : null}
            {help ? <HelpOverlay width={width} onClose={closeHelp} /> : null}
          </box>
          {searching ? (
            <Footer
              hints={[
                { key: "enter", label: "search" },
                { key: "esc", label: "cancel" },
              ]}
              status={`${draft.length} chars`}
              width={width}
            />
          ) : null}
        </box>
      </InputLockContext.Provider>
    </ConfigContext.Provider>
  );
}
