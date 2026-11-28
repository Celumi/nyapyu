import { useState } from "react";
import { useRenderer } from "@opentui/react";
import { FeedClient } from "./feed/client";
import type { FeedApi, FeedRelease } from "./feed/types";
import { HomeScreen } from "./tui/HomeScreen";
import { ReleaseScreen } from "./tui/ReleaseScreen";
import { ViewerScreen } from "./tui/ViewerScreen";
import { SeriesScreen } from "./tui/SeriesScreen";
import { EpisodeScreen } from "./tui/EpisodeScreen";

export type Route =
  | { kind: "home" }
  | { kind: "release"; id: number }
  | { kind: "viewer"; fileId: number; release: FeedRelease }
  | { kind: "series"; aid: number }
  | { kind: "episode"; eid: number };

const defaultClient = new FeedClient();

export function App({ client = defaultClient }: { client?: FeedApi }) {
  const renderer = useRenderer();
  const [stack, setStack] = useState<Route[]>([{ kind: "home" }]);
  const route = stack[stack.length - 1] ?? { kind: "home" };

  const push = (next: Route) => setStack((current) => [...current, next]);
  const back = () => setStack((current) => (current.length > 1 ? current.slice(0, -1) : current));
  const quit = () => renderer.destroy();

  switch (route.kind) {
    case "release":
      return (
        <ReleaseScreen
          key={route.id}
          client={client}
          id={route.id}
          onBack={back}
          onOpenViewer={(fileId, release) => push({ kind: "viewer", fileId, release })}
          onOpenSeries={(aid) => push({ kind: "series", aid })}
          onQuit={quit}
        />
      );
    case "viewer":
      return <ViewerScreen key={route.fileId} client={client} fileId={route.fileId} release={route.release} onBack={back} onQuit={quit} />;
    case "series":
      return (
        <SeriesScreen
          key={route.aid}
          client={client}
          aid={route.aid}
          onBack={back}
          onOpenRelease={(id) => push({ kind: "release", id })}
          onOpenEpisode={(eid) => push({ kind: "episode", eid })}
          onQuit={quit}
        />
      );
    case "episode":
      return (
        <EpisodeScreen
          key={route.eid}
          client={client}
          eid={route.eid}
          onBack={back}
          onOpenRelease={(id) => push({ kind: "release", id })}
          onOpenSeries={(aid) => push({ kind: "series", aid })}
          onQuit={quit}
        />
      );
    default:
      return (
        <HomeScreen
          client={client}
          onOpenRelease={(id) => push({ kind: "release", id })}
          onOpenSeries={(aid) => push({ kind: "series", aid })}
          onQuit={quit}
        />
      );
  }
}
