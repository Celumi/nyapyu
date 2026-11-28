import { useEffect, useRef, useState } from "react";
import { decodePasteBytes } from "@opentui/core";
import { useKeyboard, usePaste, useRenderer, useTerminalDimensions } from "@opentui/react";
import { FeedClient } from "./feed/client";
import type { FeedApi, FeedRelease } from "./feed/types";
import { BrowseScreen } from "./tui/BrowseScreen";
import { EpisodeScreen } from "./tui/EpisodeScreen";
import { FileScreen } from "./tui/FileScreen";
import { GalleryScreen } from "./tui/GalleryScreen";
import { SeriesScreen } from "./tui/SeriesScreen";
import { ViewScreen } from "./tui/ViewScreen";
import { EpisodesUpdatesScreen, SeriesUpdatesScreen } from "./tui/UpdatesScreens";
import { theme } from "./tui/theme";
import { truncate } from "./feed/format";
import { AppHeader, Footer, type Tab } from "./tui/ui";
import { InputLockContext } from "./tui/input-lock";

type DetailRoute =
  | { kind: "view"; id: number }
  | { kind: "file"; fileId: number; release: FeedRelease }
  | { kind: "gallery"; fileId: number; release: FeedRelease }
  | { kind: "series"; aid: number }
  | { kind: "episode"; eid: number };

interface DetailEntry {
  key: number;
  route: DetailRoute;
}

const defaultClient = new FeedClient();
const TABS: Tab[] = ["browse", "series", "episodes"];

function HelpOverlay({ width }: { width: number }) {
  const rows: Array<[string, string]> = [
    ["Tabs", "Tab / 1 2 3 switch  \u00b7  / search  \u00b7  ? close  \u00b7  q quit"],
    ["Catalog", "\u2191\u2193 move  \u00b7  enter open  \u00b7  t series  \u00b7  e episode"],
    ["", "n/p page  \u00b7  f sort  \u00b7  h hq  \u00b7  r reload"],
    ["View", "enter file  \u00b7  s shots  \u00b7  d download  \u00b7  o source"],
    ["File", "[ ] sibling  \u00b7  s shots  \u00b7  d download  \u00b7  v info"],
    ["Gallery", "\u2190\u2192 frame  \u00b7  \u2191\u2193 track  \u00b7  i image  \u00b7  o original"],
    ["", "r reload  \u00b7  esc back"],
  ];
  return (
    <box
      position="absolute"
      top={0}
      left={0}
      width="100%"
      height="100%"
      justifyContent="center"
      alignItems="center"
      backgroundColor="#120f18"
    >
      <box flexDirection="column" border borderStyle="single" borderColor={theme.border} paddingLeft={2} paddingRight={2} width={Math.min(84, width - 4)}>
        <text fg={theme.accentWarm}>{"Keys"}</text>
        <text fg={theme.dim}>{"Every action is a key. Esc closes this panel."}</text>
        <box flexDirection="column" paddingTop={1}>
          {rows.map(([name, keys], index) => (
            <box key={`${name}-${index}`} flexDirection="row">
              <text fg={theme.accentSoft} width={9}>{name}</text>
              <text fg={theme.muted}>{truncate(keys, Math.max(10, Math.min(84, width - 4) - 16))}</text>
            </box>
          ))}
        </box>
        <text fg={theme.dim}>{"? / esc close"}</text>
      </box>
    </box>
  );
}

export function App({ client = defaultClient }: { client?: FeedApi }) {
  const renderer = useRenderer();
  const { width } = useTerminalDimensions();
  const [tab, setTab] = useState<Tab>("browse");
  const [details, setDetails] = useState<DetailEntry[]>([]);
  const [query, setQuery] = useState("");
  const [queryVersion, setQueryVersion] = useState(0);
  const [searching, setSearching] = useState(false);
  const [draft, setDraft] = useState("");
  const [help, setHelp] = useState(false);
  const nextKey = useRef(1);
  const searchingRef = useRef(false);
  const draftRef = useRef("");
  const inputLock = useRef(false);
  const helpRef = useRef(false);

  function push(route: DetailRoute) {
    setDetails((current) => [...current, { key: nextKey.current++, route }]);
  }

  function back() {
    setDetails((current) => current.slice(0, -1));
  }

  useEffect(() => {
    inputLock.current = searching || help;
    if (!help) helpRef.current = false;
  }, [searching, help]);

  function switchTab(next: Tab) {
    setTab(next);
    setDetails([]);
    setHelp(false);
    helpRef.current = false;
    setSearching(false);
    searchingRef.current = false;
  }

  function beginSearch() {
    setHelp(false);
    helpRef.current = false;
    inputLock.current = true;
    searchingRef.current = true;
    draftRef.current = query;
    setDraft(query);
    setSearching(true);
  }

  function cancelSearch() {
    searchingRef.current = false;
    setSearching(false);
    setDraft(query);
  }

  function commitSearch() {
    searchingRef.current = false;
    setSearching(false);
    setTab("browse");
    setDetails([]);
    setQuery(draftRef.current.trim());
    setQueryVersion((value) => value + 1);
  }

  usePaste((event) => {
    if (!searchingRef.current) return;
    draftRef.current += decodePasteBytes(event.bytes).replace(/\s+/g, " ");
    setDraft(draftRef.current);
  });

  useKeyboard((event) => {
    const name = event.name;
    if (searchingRef.current) {
      if (name === "escape") {
        cancelSearch();
      } else if (name === "return" || name === "enter") {
        commitSearch();
      } else if (name === "backspace") {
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
      if (name === "escape" || name === "?" || event.sequence === "?") setHelp(false);
      else if (name === "q") renderer.destroy();
      return;
    }

    if (name === "?" || event.sequence === "?") {
      inputLock.current = true;
      helpRef.current = true;
      setHelp(true);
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
    if (name === "tab") {
      const index = TABS.indexOf(tab);
      const next = TABS[(index + (event.shift ? TABS.length - 1 : 1)) % TABS.length];
      switchTab(next);
      return;
    }
    if (name === "1") {
      switchTab("browse");
      return;
    }
    if (name === "2") {
      switchTab("series");
      return;
    }
    if (name === "3") {
      switchTab("episodes");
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

  const rootsVisible = details.length === 0 && !help && !searching;
  const rootActive = (kind: Tab) => rootsVisible && tab === kind;
  const top = details.length - 1;

  function detailContent(route: DetailRoute, active: boolean) {
    switch (route.kind) {
      case "view":
        return (
          <ViewScreen
            client={client}
            id={route.id}
            active={active}
            onOpenFile={(fileId, release) => push({ kind: "file", fileId, release })}
            onOpenGallery={(fileId, release) => push({ kind: "gallery", fileId, release })}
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
            onOpenGallery={(fileId) => push({ kind: "gallery", fileId, release: route.release })}
          />
        );
      case "gallery":
        return <GalleryScreen client={client} fileId={route.fileId} release={route.release} active={active} onBack={back} />;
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
    <InputLockContext.Provider value={inputLock}>
    <box flexDirection="column" flexGrow={1} height="100%" width="100%">
      <AppHeader tab={tab} query={query} searching={searching} draft={draft} narrow={width < 72} width={width} />
      <box flexGrow={1} width="100%" position="relative">
        <box position="absolute" top={0} left={0} width="100%" height="100%" visible={rootActive("browse")}>
          <BrowseScreen
            client={client}
            active={rootActive("browse")}
            query={query}
            queryVersion={queryVersion}
            onOpenRelease={(id) => push({ kind: "view", id })}
            onOpenSeries={(aid) => push({ kind: "series", aid })}
            onOpenEpisode={(eid) => push({ kind: "episode", eid })}
          />
        </box>
        <box position="absolute" top={0} left={0} width="100%" height="100%" visible={rootActive("series")}>
          <SeriesUpdatesScreen
            client={client}
            active={rootActive("series")}
            onOpenSeries={(aid) => push({ kind: "series", aid })}
            onOpenEpisode={(eid) => push({ kind: "episode", eid })}
          />
        </box>
        <box position="absolute" top={0} left={0} width="100%" height="100%" visible={rootActive("episodes")}>
          <EpisodesUpdatesScreen
            client={client}
            active={rootActive("episodes")}
            onOpenEpisode={(eid) => push({ kind: "episode", eid })}
            onOpenSeries={(aid) => push({ kind: "series", aid })}
          />
        </box>
        {details.map((entry, index) => (
          <box
            key={entry.key}
            position="absolute"
            top={0}
            left={0}
            width="100%"
            height="100%"
            visible={index === top && !help && !searching}
          >
            {detailContent(entry.route, index === top && !help && !searching)}
          </box>
        ))}
        {help ? <HelpOverlay width={width} /> : null}
      </box>
      {searching ? <Footer hints={[{ key: "enter", label: "search" }, { key: "esc", label: "cancel" }]} status={`${draft.length} chars`} width={width} /> : null}
    </box>
    </InputLockContext.Provider>
  );
}
