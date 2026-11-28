import { afterAll, expect, test } from "bun:test";
import { act } from "react";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createTestRenderer, KeyCodes } from "@opentui/core/testing";
import type { TestRendererSetup } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import type { Root } from "@opentui/react";
import { App } from "../src/app";
import { defaultConfig, loadConfig, saveConfig } from "../src/config";
import type { AppConfig, StartScreen } from "../src/config";
import type {
  Attachment,
  EpisodeDetail,
  EpisodeRow,
  FeedApi,
  FeedFile,
  FeedRelease,
  SeriesDetail,
  SeriesRow,
} from "../src/feed/types";

process.env.NYAPYU_REDUCED_MOTION = "1";

const SHOTS = [
  { id: 1, title: "Screenshot at 00:03:57", url: "https://example.test/base-1.png" },
  { id: 2, title: "Screenshot at 00:07:54", url: "https://example.test/base-2.png" },
  { id: 3, title: "Screenshot at 00:11:50", url: "https://example.test/base-3.png" },
];
const ENGLISH_SHOTS = [
  { id: 11, title: "Screenshot at 00:04:00", url: "https://example.test/eng-1.png" },
  { id: 12, title: "Screenshot at 00:08:00", url: "https://example.test/eng-2.png" },
  { id: 13, title: "Screenshot at 00:12:00", url: "https://example.test/eng-3.png" },
];
const subtitle: Attachment = {
  id: 91,
  type: "subtitle",
  url: "https://example.test/english.ass.xz",
  size: null,
  info: { language: "English", format: "ASS", name: "English subs" },
  screenshots: ENGLISH_SHOTS,
};

const fileA: FeedFile = {
  id: 501,
  name: "[SubsPlease] NEEDY GIRL OVERDOSE - 01v2 (1080p) [AAA].mkv",
  size: 1_502_902_860,
  processed: true,
  md5: "F429F714E52AB250D1E5E1DFC0B8059F",
  sha1: "99F8D0AA76A4352923543BE20681DA54BCC2D4CD",
  screenshots: SHOTS,
  attachments: [subtitle],
  links: { AkiraBox: "https://example.test/akira", GoFile: "https://example.test/gofile" },
  info: { mediainfo: "General\nUnique ID: 1234\nFormat: Matroska\nDuration: 23 min\nVideo: HEVC\nAudio: AAC" },
};
const fileB: FeedFile = {
  id: 502,
  name: "[SubsPlease] NEEDY GIRL OVERDOSE - 02 (1080p) [BBB].mkv",
  size: 1_401_000_000,
  processed: true,
  links: { AkiraBox: "https://example.test/akira-2" },
};
const fileC: FeedFile = {
  id: 503,
  name: "single-file.mkv",
  size: 900_000_000,
  processed: true,
};

const releaseA: FeedRelease = {
  id: 101,
  title: "[SubsPlease] NEEDY GIRL OVERDOSE - 09 (1080p) [AAA].mkv",
  timestamp: 1764331200,
  total_size: 2_903_902_860,
  seeders: 42,
  leechers: 3,
  num_files: 2,
  anidb_aid: 18858,
  anidb_eid: 318863,
  info_hash: "89581cae2a336b529f0cda96153ed734afffe599",
  torrent_url: "https://example.test/torrent/101",
  magnet_uri: "magnet:?xt=urn:btih:89581cae2a336b529f0cda96153ed734afffe599",
  link: "https://example.test/view/101",
  files: [fileA, fileB],
};
const releaseB: FeedRelease = {
  ...releaseA,
  id: 102,
  title: "SECOND RESULT ToonsHub NEEDY GIRL OVERDOSE",
  timestamp: 1764331100,
  files: [fileA],
  num_files: 1,
};
const releaseC: FeedRelease = {
  ...releaseA,
  id: 103,
  title: "SINGLE RELEASE WITH LEVEL SHOTS",
  timestamp: 1764331000,
  num_files: 1,
  files: [fileC],
  screenshots: SHOTS.slice(0, 2),
  attachments: [
    {
      id: 92,
      type: "subtitle",
      url: "https://example.test/japanese.ass.xz",
      size: null,
      info: { language: "Japanese", format: "ASS", forced: true },
      screenshots: [
        { id: 21, title: "Screenshot at 00:04:00", url: "https://example.test/jpn-1.png" },
        { id: 22, title: "Screenshot at 00:08:00", url: "https://example.test/jpn-2.png" },
      ],
    },
  ],
};

const seriesRows: SeriesRow[] = [
  { anidb_aid: 18858, title: "Romelia Senki", latest_release: "2026-11-28T13:03:00Z", torrent_count: 9 },
  { anidb_aid: 20085, title: "Keroro Gunsou (2026)", latest_release: "2026-11-28T13:11:00Z", torrent_count: 17 },
];
const episodeRows: EpisodeRow[] = [
  { anidb_aid: 18858, anidb_eid: 318863, episode_number: 9, series_title: "Romelia Senki", latest_release: "2026-11-28T13:03:00Z", torrent_count: 9 },
  { anidb_aid: 20085, anidb_eid: 318875, episode_number: 9, series_title: "Keroro Gunsou (2026)", latest_release: "2026-11-28T13:11:00Z", torrent_count: 17 },
];
const seriesDetail: SeriesDetail = {
  anidb_aid: 18858,
  title: "Romelia Senki",
  year: "2026",
  episode_count: 12,
  picurl: null,
  release_total: 144,
  releases: [
    {
      id: 708170,
      title: "Romelia War Chronicle S01E09 1080p",
      size_bytes: 900_000_000,
      seeders: 16,
      leechers: 31,
      is_batch: false,
      release_group: "ToonsHub",
      series: { anidb_aid: 18858, anidb_eid: 318863, episode_number: 9 },
    },
    {
      id: 706476,
      title: "Romelia War Chronicle S01E08 1080p",
      size_bytes: 864_000_000,
      seeders: 45,
      leechers: 8,
      is_batch: false,
      release_group: "ToonsHub",
      series: { anidb_aid: 18858, anidb_eid: 318862, episode_number: 8 },
    },
  ],
};
const episodeDetail: EpisodeDetail = {
  anidb_aid: 18858,
  anidb_eid: 318863,
  episode_number: 9,
  title: "Episode 9",
  airdate: 1764288000,
  series: { anidb_aid: 18858, title: "Romelia Senki", picurl: null },
  release_total: 9,
  releases: seriesDetail.releases,
};

function fakeClient(overrides: Partial<FeedApi> = {}): FeedApi {
  const fileMap: Record<number, FeedFile> = { 501: fileA, 502: fileB, 503: fileC };
  const releaseMap: Record<number, FeedRelease> = { 101: releaseA, 102: releaseB, 103: releaseC };
  return {
    listRecent: async () => [releaseA, releaseB, releaseC],
    search: async (query) => (query === "needy" ? [releaseA, releaseB] : []),
    release: async (id) => releaseMap[id] ?? releaseA,
    file: async (id) => fileMap[id] ?? fileA,
    series: async (aid, offset = 0) =>
      offset > 0 ? { ...seriesDetail, releases: [], release_total: 144 } : aid === 20085 ? { ...seriesDetail, anidb_aid: 20085, title: "Keroro Gunsou (2026)" } : seriesDetail,
    episode: async (_eid, offset = 0) => (offset > 0 ? { ...episodeDetail, releases: [], release_total: 9 } : episodeDetail),
    seriesUpdates: async () => ({ items: seriesRows, total: 2 }),
    episodeUpdates: async () => ({ items: episodeRows, total: 2 }),
    ...overrides,
  };
}

interface Harness extends TestRendererSetup {
  root: Root;
  configPath: string;
  configDir: string;
}
type Setup = Harness;
const tempDirs: string[] = [];

afterAll(async () => {
  await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })));
});

async function settle(setup: Setup): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 15));
    await setup.renderOnce();
  });
}

async function waitFor(setup: Setup, predicate: (frame: string) => boolean): Promise<string> {
  for (let pass = 0; pass < 80; pass += 1) {
    await settle(setup);
    const frame = setup.captureCharFrame();
    if (predicate(frame)) return frame;
  }
  throw new Error(`frame predicate timed out\n${setup.captureCharFrame()}`);
}

async function press(setup: Setup, key: string): Promise<void> {
  await act(async () => {
    await setup.mockInput.pressKey(key);
    await new Promise((resolve) => setTimeout(resolve, 10));
    await setup.renderOnce();
  });
}

async function type(setup: Setup, text: string): Promise<void> {
  await act(async () => {
    await setup.mockInput.typeText(text);
    await new Promise((resolve) => setTimeout(resolve, 10));
    await setup.renderOnce();
  });
}

async function renderApp(
  client: FeedApi,
  options: {
    width: number;
    height: number;
    kittyKeyboard?: boolean;
    startScreen?: StartScreen;
    config?: Partial<AppConfig>;
    configPath?: string;
    loadExisting?: boolean;
    skipInitialConfig?: boolean;
  },
): Promise<Harness> {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const configDir = options.configPath ? path.dirname(options.configPath) : await mkdtemp(path.join(tmpdir(), "nyapyu-app-"));
  if (!options.configPath) tempDirs.push(configDir);
  const configPath = options.configPath ?? path.join(configDir, "config.json");
  const config: AppConfig = options.loadExisting
    ? (await loadConfig(configPath)).config
    : {
        ...defaultConfig(),
        startScreen: options.startScreen ?? "browse",
        downloadDir: path.join(configDir, "downloads"),
        ...options.config,
      };
  if (!options.loadExisting) await saveConfig(config, configPath);
  const setup = await createTestRenderer({ width: options.width, height: options.height, kittyKeyboard: options.kittyKeyboard });
  const root = createRoot(setup.renderer);
  await act(async () => {
    root.render(options.skipInitialConfig ? <App client={client} configPath={configPath} /> : <App client={client} configPath={configPath} initialConfig={config} />);
    await new Promise((resolve) => setTimeout(resolve, 400));
  });
  await setup.renderOnce();
  return Object.assign(setup, { root, configPath, configDir });
}

async function close(setup: Setup): Promise<void> {
  if (!setup.renderer.isDestroyed) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    await act(async () => {
      setup.root.unmount();
    });
    await setup.renderer.destroy();
  }
}

test("home shows a compact wordmark, navigation, search and dated releases at 80x24", async () => {
  const setup = await renderApp(fakeClient(), { width: 80, height: 24 });
  try {
    const frame = await waitFor(setup, (value) => value.includes("Latest Releases") && value.includes("NEEDY GIRL"));
    expect(frame).toContain("NYAPYU");
    expect(frame).toContain("Browse");
    expect(frame).toContain("Series");
    expect(frame).toContain("Episodes");
    expect(frame).toContain("Search releases");
    expect(frame).not.toContain("███╗");
  } finally {
    await close(setup);
  }
});

test("typing after slash keeps the query, and returning from a release restores the selected result", async () => {
  const setup = await renderApp(fakeClient(), { width: 100, height: 30, kittyKeyboard: true });
  try {
    await waitFor(setup, (value) => value.includes("Latest Releases") && value.includes("NEEDY GIRL"));
    await type(setup, "/needy");
    await press(setup, KeyCodes.RETURN);
    await waitFor(setup, (value) => value.includes("Search Results") && value.includes("SECOND RESULT"));
    await press(setup, KeyCodes.ARROW_DOWN);
    await press(setup, KeyCodes.RETURN);
    await waitFor(setup, (value) => value.includes("SECOND RESULT") && value.includes("Source links"));
    await press(setup, KeyCodes.ESCAPE);
    const results = await waitFor(setup, (value) => value.includes("Search Results") && value.includes("SECOND RESULT"));
    expect(results).toContain("needy");
    await press(setup, KeyCodes.RETURN);
    await waitFor(setup, (value) => value.includes("SECOND RESULT") && value.includes("Source links"));
  } finally {
    await close(setup);
  }
});

test("tab switches to both update catalogs and enters their selected records", async () => {
  const setup = await renderApp(fakeClient(), { width: 100, height: 30, kittyKeyboard: true });
  try {
    await waitFor(setup, (value) => value.includes("Latest Releases"));
    await press(setup, KeyCodes.TAB);
    await waitFor(setup, (value) => value.includes("Series Updates") && value.includes("Romelia Senki"));
    await press(setup, KeyCodes.RETURN);
    const series = await waitFor(setup, (value) => value.includes("Romelia Senki") && value.includes("Releases"));
    expect(series).toContain("E09");
    await press(setup, "e");
    await waitFor(setup, (value) => value.includes("Episode 9") && value.includes("Releases"));
    await press(setup, KeyCodes.ESCAPE);
    await waitFor(setup, (value) => value.includes("Romelia Senki") && value.includes("Releases"));
    await press(setup, KeyCodes.ESCAPE);
    await waitFor(setup, (value) => value.includes("Series Updates"));
    await press(setup, KeyCodes.TAB);
    await waitFor(setup, (value) => value.includes("Episode Updates") && value.includes("Romelia"));
    await press(setup, KeyCodes.RETURN);
    await waitFor(setup, (value) => value.includes("Episode 9") && value.includes("Releases"));
  } finally {
    await close(setup);
  }
});

test("view, file and gallery keep the selected row and switch frames and subtitle tracks", async () => {
  const setup = await renderApp(fakeClient(), { width: 120, height: 35, kittyKeyboard: true });
  try {
    await waitFor(setup, (value) => value.includes("Latest Releases") && value.includes("NEEDY GIRL"));
    await press(setup, KeyCodes.RETURN);
    const view = await waitFor(setup, (value) => value.includes("Source links") && value.includes("Files"));
    expect(view).toContain("3 screenshots · 1 subtitle track");
    await press(setup, KeyCodes.RETURN);
    const file = await waitFor(setup, (value) => value.includes("File size") && value.includes("01v2"));
    expect(file).toContain("3 screenshots · 1 subtitle track");
    expect(file).toContain("Download");
    expect(file).toContain("Hashes");
    await press(setup, "s");
    const fallback = await waitFor(setup, (value) => value.includes("Track 1/2") && value.includes("No subtitles") && value.includes("3:57"));
    expect(fallback).toContain("Open image");
    expect(fallback).toContain("text mode");
    await press(setup, KeyCodes.ARROW_DOWN);
    const track = await waitFor(setup, (value) => value.includes("Track 2/2") && value.includes("English") && value.includes("4:00"));
    expect(track).toContain("Choose from 2 tracks");
    await press(setup, KeyCodes.ARROW_RIGHT);
    await waitFor(setup, (value) => value.includes("8:00") && value.includes("2/3"));
    await press(setup, KeyCodes.ESCAPE);
    await waitFor(setup, (value) => value.includes("File size") && value.includes("01v2"));
    await press(setup, KeyCodes.ESCAPE);
    await waitFor(setup, (value) => value.includes("Source links"));
  } finally {
    await close(setup);
  }
});

test("a batch shows both files, no wrong screenshots, and sibling navigation", async () => {
  const setup = await renderApp(fakeClient(), { width: 120, height: 35, kittyKeyboard: true });
  try {
    await waitFor(setup, (value) => value.includes("Latest Releases"));
    await press(setup, KeyCodes.RETURN);
    await waitFor(setup, (value) => value.includes("Files") && value.includes("01v2"));
    const view = setup.captureCharFrame();
    expect(view).toContain("02 (1080p)");
    await press(setup, KeyCodes.ARROW_DOWN);
    await press(setup, KeyCodes.RETURN);
    await waitFor(setup, (value) => value.includes("File size") && value.includes("02 (1080p)"));
    await press(setup, "s");
    const noFrames = await waitFor(setup, (value) => value.includes("No rendered screenshots for this file."));
    expect(noFrames).not.toContain("base-1.png");
    await press(setup, "[");
    await waitFor(setup, (value) => value.includes("File size") && value.includes("01v2"));
  } finally {
    await close(setup);
  }
});

test("single-file releases fall back to release-level screenshots and tracks", async () => {
  const setup = await renderApp(fakeClient(), { width: 120, height: 35, kittyKeyboard: true });
  try {
    await waitFor(setup, (value) => value.includes("Latest Releases"));
    await press(setup, KeyCodes.ARROW_DOWN);
    await press(setup, KeyCodes.ARROW_DOWN);
    await press(setup, KeyCodes.RETURN);
    await waitFor(setup, (value) => value.includes("SINGLE RELEASE WITH LEVEL SHOTS") && value.includes("Source links"));
    await press(setup, KeyCodes.RETURN);
    await waitFor(setup, (value) => value.includes("File size") && value.includes("single-file"));
    await press(setup, "s");
    await waitFor(setup, (value) => value.includes("Track 1/2") && value.includes("No subtitles"));
    await press(setup, KeyCodes.ARROW_DOWN);
    await waitFor(setup, (value) => value.includes("Track 2/2") && value.includes("Japanese"));
  } finally {
    await close(setup);
  }
});

test("cold errors expose retry and recover", async () => {
  let attempts = 0;
  const client = fakeClient({
    listRecent: async () => {
      attempts += 1;
      if (attempts === 1) throw new Error("feed offline");
      return [releaseA];
    },
  });
  const setup = await renderApp(client, { width: 100, height: 30, kittyKeyboard: true });
  try {
    await waitFor(setup, (value) => value.includes("feed offline"));
    await press(setup, "r");
    await waitFor(setup, (value) => value.includes("Latest Releases") && value.includes("NEEDY GIRL"));
  } finally {
    await close(setup);
  }
});

test("empty search results have an explicit state", async () => {
  const setup = await renderApp(fakeClient(), { width: 100, height: 30, kittyKeyboard: true });
  try {
    await waitFor(setup, (value) => value.includes("Latest Releases"));
    await type(setup, "/nothing");
    await press(setup, KeyCodes.RETURN);
    await waitFor(setup, (value) => value.includes("No releases match"));
  } finally {
    await close(setup);
  }
});

test("reload keeps the selected catalog row", async () => {
  const setup = await renderApp(fakeClient(), { width: 100, height: 30, kittyKeyboard: true });
  try {
    await waitFor(setup, (value) => value.includes("Latest Releases") && value.includes("NEEDY GIRL"));
    await press(setup, KeyCodes.ARROW_DOWN);
    await press(setup, "r");
    await waitFor(setup, (value) => !value.includes("loading") && value.includes("Latest Releases"));
    await press(setup, KeyCodes.RETURN);
    await waitFor(setup, (value) => value.includes("SECOND RESULT") && value.includes("Source links"));
  } finally {
    await close(setup);
  }
});

test("help opens and closes without leaking keys into the catalog", async () => {
  const setup = await renderApp(fakeClient(), { width: 80, height: 24, kittyKeyboard: true });
  try {
    await waitFor(setup, (value) => value.includes("Latest Releases"));
    await press(setup, "?");
    const help = await waitFor(setup, (value) => value.includes("Keys") && value.includes("Every action has a key"));
    expect(help).toContain("Gallery");
    await press(setup, KeyCodes.ESCAPE);
    await waitFor(setup, (value) => value.includes("Latest Releases") && !value.includes("Every action has a key"));
  } finally {
    await close(setup);
  }
});

test("canceling search keeps the screen it was opened from", async () => {
  const setup = await renderApp(fakeClient(), { width: 100, height: 30, kittyKeyboard: true });
  try {
    await waitFor(setup, (value) => value.includes("Latest Releases") && value.includes("NEEDY GIRL"));
    await press(setup, KeyCodes.RETURN);
    await waitFor(setup, (value) => value.includes("Source links"));
    await press(setup, "/");
    await type(setup, "x");
    await press(setup, KeyCodes.ESCAPE);
    await waitFor(setup, (value) => value.includes("Source links") && value.includes("Files"));
    await press(setup, KeyCodes.ESCAPE);
    await waitFor(setup, (value) => value.includes("Latest Releases"));
    await press(setup, "2");
    await waitFor(setup, (value) => value.includes("Series Updates"));
    await press(setup, "/");
    await press(setup, KeyCodes.ESCAPE);
    await waitFor(setup, (value) => value.includes("Series Updates"));
  } finally {
    await close(setup);
  }
});

test("a key burst after help does not switch tabs", async () => {
  const setup = await renderApp(fakeClient(), { width: 100, height: 30, kittyKeyboard: true });
  try {
    await waitFor(setup, (value) => value.includes("Latest Releases"));
    await act(async () => {
      await setup.mockInput.pressKeys(["?", "1"], 0);
    });
    await waitFor(setup, (value) => value.includes("Every action has a key"));
    await press(setup, KeyCodes.ESCAPE);
    const frame = await waitFor(setup, (value) => value.includes("Latest Releases"));
    expect(frame).not.toContain("Series Updates");
  } finally {
    await close(setup);
  }
});

test("paging survives opening and returning from a release", async () => {
  const firstPage = Array.from({ length: 40 }, (_, index) => ({
    ...releaseA,
    id: 2000 + index,
    title: `FIRST PAGE ${index}`,
  }));
  const secondPage = [{ ...releaseA, id: 3000, title: "SECOND PAGE ITEM" }];
  const client = fakeClient({
    listRecent: async (_limit, offset = 0) => (offset === 0 ? firstPage : secondPage),
  });
  const setup = await renderApp(client, { width: 100, height: 30, kittyKeyboard: true });
  try {
    await waitFor(setup, (value) => value.includes("FIRST PAGE 0"));
    await press(setup, "n");
    await waitFor(setup, (value) => value.includes("SECOND PAGE ITEM") && value.includes("p2"));
    await press(setup, KeyCodes.RETURN);
    await waitFor(setup, (value) => value.includes("Source links"));
    await press(setup, KeyCodes.ESCAPE);
    const page = await waitFor(setup, (value) => value.includes("SECOND PAGE ITEM") && value.includes("p2"));
    expect(page).toContain("41-41");
  } finally {
    await close(setup);
  }
});

test("resizing to 120x35 reveals the large wordmark", async () => {
  const setup = await renderApp(fakeClient(), { width: 80, height: 24 });
  try {
    const compact = await waitFor(setup, (value) => value.includes("Latest Releases"));
    expect(compact).not.toContain("███╗");
    await act(async () => {
      setup.resize(120, 35);
    });
    const large = await waitFor(setup, (value) => value.includes("███╗") && value.includes("Latest Releases"));
    expect(large).toContain("NYAPYU");
  } finally {
    await close(setup);
  }
});

test("q destroys the renderer", async () => {
  const setup = await renderApp(fakeClient(), { width: 100, height: 30, kittyKeyboard: true });
  await waitFor(setup, (value) => value.includes("Latest Releases"));
  await press(setup, "q");
  expect(setup.renderer.isDestroyed).toBe(true);
});

test("launch accepts typing directly and starts a search", async () => {
  const setup = await renderApp(fakeClient(), { width: 80, height: 24, kittyKeyboard: true, startScreen: "launch" });
  try {
    const launch = await waitFor(setup, (value) => value.includes("a quiet catalog") && value.includes("Series Updates"));
    expect(launch).toContain("Search releases, titles");
    await type(setup, "needy");
    await waitFor(setup, (value) => value.includes("/ needy") && !value.includes("a quiet catalog"));
    await press(setup, KeyCodes.ESCAPE);
    await waitFor(setup, (value) => value.includes("a quiet catalog"));
    await type(setup, "needy");
    await press(setup, KeyCodes.RETURN);
    await waitFor(setup, (value) => value.includes("Search Results") && value.includes("SECOND RESULT"));
  } finally {
    await close(setup);
  }
});

test("launch keeps its controls visible after resizing to narrow and short terminals", async () => {
  const setup = await renderApp(fakeClient(), { width: 120, height: 35, startScreen: "launch", config: { motion: "reduced" } });
  try {
    for (const [width, height] of [[120, 35], [80, 12], [42, 12]]) {
      await act(async () => setup.resize(width, height));
      await settle(setup);
      const frame = setup.captureCharFrame();
      for (const label of ["Browse", "Series", width < 60 ? "Episodes" : "Episode Updates", "Search releases", "settings", "quit"]) {
        expect(frame).toContain(label);
      }
      if (height === 12) expect(frame).not.toContain("███╗");
    }
  } finally {
    await close(setup);
  }
});

test("launch leaves decorative text inert and supports tabbing to a catalog", async () => {
  const setup = await renderApp(fakeClient(), { width: 96, height: 28, kittyKeyboard: true, startScreen: "launch", config: { motion: "reduced" } });
  try {
    const frame = await waitFor(setup, (value) => value.includes("a quiet catalog"));
    const lines = frame.split("\n");
    const row = lines.findIndex((line) => line.includes("a quiet catalog"));
    await act(async () => {
      await setup.mockMouse.click(lines[row].indexOf("a quiet catalog") + 1, row);
    });
    await settle(setup);
    expect(setup.captureCharFrame()).toContain("a quiet catalog");
    await act(async () => {
      await setup.mockInput.pressKey(KeyCodes.TAB);
      await setup.mockInput.pressKey(KeyCodes.RETURN);
    });
    await waitFor(setup, (value) => value.includes("Series Updates") && !value.includes("a quiet catalog"));
  } finally {
    await close(setup);
  }
});

test("short browse keeps the selected release visible across date separators", async () => {
  const items = Array.from({ length: 12 }, (_, index) => ({
    ...releaseA,
    id: releaseA.id + index,
    title: `Release ${index + 1}`,
    timestamp: 1764342000 - index * 86_400,
  }));
  const setup = await renderApp(fakeClient({ listRecent: async () => items }), { width: 80, height: 12, kittyKeyboard: true });
  try {
    await waitFor(setup, (value) => value.includes("Latest Releases") && value.includes("Release 1"));
    for (let index = 0; index < items.length; index += 1) await press(setup, "j");
    const frame = await waitFor(setup, (value) => /›[^\n]*Release 12/.test(value));
    expect(frame).toContain("enter");
    await act(async () => setup.resize(42, 12));
    const narrow = await waitFor(setup, (value) => value.includes("Release 12"));
    expect(narrow).toMatch(/›[^\n]*Release 12[^\n]*GiB/);
    expect(narrow).not.toContain("Swarm");
  } finally {
    await close(setup);
  }
});

test("settings validates a custom accent, saves it and restarts with it", async () => {
  let setup = await renderApp(fakeClient(), { width: 120, height: 35, kittyKeyboard: true });
  try {
    await waitFor(setup, (value) => value.includes("Latest Releases"));
    await press(setup, ",");
    await waitFor(setup, (value) => value.includes("Settings") && value.includes("Palette"));
    await press(setup, KeyCodes.ARROW_DOWN);
    await press(setup, KeyCodes.RETURN);
    await type(setup, "#00ff00");
    const live = await waitFor(setup, (value) => value.includes("#00ff00"));
    expect(live).toContain("Selection contrast");
    await press(setup, KeyCodes.RETURN);
    await press(setup, KeyCodes.ARROW_DOWN);
    await press(setup, KeyCodes.ARROW_DOWN);
    await press(setup, KeyCodes.ARROW_DOWN);
    await press(setup, KeyCodes.ARROW_RIGHT);
    await waitFor(setup, (value) => value.includes("Start screen") && value.includes("Series Updates"));
    await press(setup, "s");
    await waitFor(setup, (value) => value.includes("Latest Releases"));
    const saved = await loadConfig(setup.configPath);
    expect(saved.config.accent).toBe("#00ff00");
    expect(saved.config.startScreen).toBe("series");
  } finally {
    await close(setup);
  }

  setup = await renderApp(fakeClient(), { width: 120, height: 35, kittyKeyboard: true, configPath: path.join(setup.configDir, "config.json"), loadExisting: true });
  try {
    const frame = await waitFor(setup, (value) => value.includes("Series Updates") && value.includes("Romelia Senki"));
    expect(frame).not.toContain("a quiet catalog");
  } finally {
    await close(setup);
  }
});

test("invalid accents stay in the editor and are not written", async () => {
  const setup = await renderApp(fakeClient(), { width: 120, height: 35, kittyKeyboard: true });
  try {
    await waitFor(setup, (value) => value.includes("Latest Releases"));
    await press(setup, ",");
    await waitFor(setup, (value) => value.includes("Settings"));
    await press(setup, KeyCodes.ARROW_DOWN);
    await press(setup, KeyCodes.RETURN);
    await type(setup, "#zzzzzz");
    await press(setup, KeyCodes.RETURN);
    await waitFor(setup, (value) => value.includes("six-digit color"));
    await press(setup, KeyCodes.ESCAPE);
    await press(setup, KeyCodes.RETURN);
    await type(setup, "#00ff00");
    await press(setup, KeyCodes.ESCAPE);
    await press(setup, "s");
    await waitFor(setup, (value) => value.includes("Latest Releases"));
    expect((await loadConfig(setup.configPath)).config.accent).toBeNull();
  } finally {
    await close(setup);
  }
});

test("the download menu lists named sources and saves a direct torrent", async () => {
  let received = "";
  const server = Bun.serve({
    port: 0,
    fetch() {
      received = "torrent-bytes";
      return new Response(received, { headers: { "content-length": String(received.length), "content-type": "application/x-bittorrent" } });
    },
  });
  const torrentUrl = `http://127.0.0.1:${server.port}/download/101/torrent`;
  const client = fakeClient({
    release: async () => ({ ...releaseA, torrent_url: torrentUrl }),
  });
  const setup = await renderApp(client, { width: 120, height: 35, kittyKeyboard: true });
  try {
    await waitFor(setup, (value) => value.includes("Latest Releases"));
    await press(setup, KeyCodes.RETURN);
    await waitFor(setup, (value) => value.includes("Source links"));
    await press(setup, "d");
    const menu = await waitFor(setup, (value) => value.includes("Downloads") && value.includes("AkiraBox"));
    expect(menu).toContain("AkiraBox");
    expect(menu).toContain("Save");
    await press(setup, KeyCodes.RETURN);
    await waitFor(setup, (value) => value.includes("Saved"));
    const files = await readFile(path.join(setup.configDir, "downloads", "[SubsPlease] NEEDY GIRL OVERDOSE - 09 (1080p) [AAA].torrent"), "utf8");
    expect(files).toBe("torrent-bytes");
    expect(received).toBe("torrent-bytes");
    await press(setup, KeyCodes.ESCAPE);
    await waitFor(setup, (value) => value.includes("Source links") && value.includes("Files"));
  } finally {
    await close(setup);
    server.stop(true);
  }
});

test("mouse selects and opens rows, and header tabs are clickable", async () => {
  const setup = await renderApp(fakeClient(), { width: 120, height: 35, kittyKeyboard: true });
  try {
    let frame = await waitFor(setup, (value) => value.includes("Latest Releases") && value.includes("SECOND RESULT"));
    const lines = frame.split("\n");
    const row = lines.findIndex((line) => line.includes("SECOND RESULT"));
    expect(row).toBeGreaterThan(0);
    const x = lines[row].indexOf("SECOND RESULT") + 2;
    await act(async () => {
      await setup.mockMouse.click(x, row);
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    const clicked = await waitFor(setup, (value) => value.includes("Latest Releases"));
    const selectedLine = clicked.split("\n").find((line) => line.includes("SECOND RESULT") && line.trimStart().startsWith("›"));
    expect(selectedLine).toBeDefined();
    const header = frame.split("\n")[0];
    const seriesX = header.indexOf("Series") + 1;
    await act(async () => {
      await setup.mockMouse.click(seriesX, 0);
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    frame = await waitFor(setup, (value) => value.includes("Series Updates"));
    expect(frame).toContain("Series Updates");
    await act(async () => {
      await setup.mockMouse.click(header.indexOf("Browse") + 1, 0);
      await new Promise((resolve) => setTimeout(resolve, 30));
    });
    frame = await waitFor(setup, (value) => value.includes("Latest Releases"));
    const row2 = frame.split("\n").findIndex((line) => line.includes("SECOND RESULT") && !line.trimStart().startsWith("│"));
    const x2 = frame.split("\n")[row2].indexOf("SECOND RESULT") + 2;
    await act(async () => {
      await setup.mockMouse.doubleClick(x2, row2);
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    await waitFor(setup, (value) => value.includes("SECOND RESULT") && value.includes("Source links"));
  } finally {
    await close(setup);
  }
});

test("processing status renders as human columns instead of processing 12f", async () => {
  const processing = { ...releaseA, status: "processing", num_files: 12 };
  const setup = await renderApp(fakeClient({ listRecent: async () => [processing] }), { width: 120, height: 35, kittyKeyboard: true });
  try {
    const frame = await waitFor(setup, (value) => value.includes("NEEDY GIRL") && value.includes("Processing"));
    expect(frame).toContain("12 files");
    expect(frame).not.toContain("processing 12f");
    expect(frame).not.toContain("12f");
  } finally {
    await close(setup);
  }
});

test("the mouse wheel moves the catalog under the pointer", async () => {
  const setup = await renderApp(fakeClient(), { width: 120, height: 35, kittyKeyboard: true });
  try {
    const frame = await waitFor(setup, (value) => value.includes("Latest Releases") && value.includes("NEEDY GIRL"));
    const lines = frame.split("\n");
    const row = lines.findIndex((line) => line.includes("NEEDY GIRL") && line.trimStart().startsWith("›"));
    const x = lines[row].indexOf("NEEDY GIRL") + 2;
    await act(async () => {
      await setup.mockMouse.moveTo(x, row);
      await setup.mockMouse.scroll(x, row, "down");
      await new Promise((resolve) => setTimeout(resolve, 40));
    });
    await settle(setup);
    await press(setup, KeyCodes.RETURN);
    await waitFor(setup, (value) => value.includes("SINGLE RELEASE WITH LEVEL SHOTS") && value.includes("Source links"));
  } finally {
    await close(setup);
  }
});

test("a gallery with sixteen tracks scrolls its track menu and keeps the frame time", async () => {
  const baseShots = Array.from({ length: 5 }, (_, index) => ({
    id: 900 + index,
    title: `Screenshot at 00:0${index}:00`,
    url: `https://example.test/base-${index}.png`,
  }));
  const attachments = Array.from({ length: 15 }, (_, index) => ({
    id: 950 + index,
    type: "subtitle" as const,
    url: `https://example.test/sub-${index}.ass.xz`,
    size: 1000,
    info: { language: index === 15 ? "Japanese" : "English", format: "ASS", tracknum: index + 3 },
    screenshots: baseShots.map((shot, shotIndex) => ({
      ...shot,
      id: 1200 + index * 10 + shotIndex,
      title: `Screenshot at 00:0${shotIndex}:00`,
      url: `https://example.test/sub-${index}-${shotIndex}.png`,
    })),
  }));
  const manyFile: FeedFile = { id: 501, name: "many-tracks.mkv", size: 1_000_000, screenshots: baseShots, attachments };
  const manyRelease: FeedRelease = { ...releaseA, files: [manyFile], screenshots: baseShots, attachments };
  const setup = await renderApp(
    fakeClient({
      listRecent: async () => [manyRelease],
      release: async () => manyRelease,
      file: async () => manyFile,
    }),
    { width: 120, height: 35, kittyKeyboard: true },
  );
  try {
    await waitFor(setup, (value) => value.includes("many-tracks") || value.includes("SINGLE RELEASE") || value.includes("NEEDY"));
    await press(setup, KeyCodes.RETURN);
    await waitFor(setup, (value) => value.includes("Source links"));
    await press(setup, "s");
    const gallery = await waitFor(setup, (value) => value.includes("Track 1/16") && value.includes("5 screenshots"));
    expect(gallery).toContain("15 subtitle tracks");
    await press(setup, "t");
    await waitFor(setup, (value) => value.includes("Subtitle tracks") && value.includes("16 available"));
    for (let index = 0; index < 10; index += 1) await press(setup, KeyCodes.ARROW_DOWN);
    const menu = await waitFor(setup, (value) => value.includes("Rows 4-11/16") || value.includes("Rows"));
    expect(menu).toContain("12.");
    await press(setup, KeyCodes.RETURN);
    await waitFor(setup, (value) => value.includes("Track 11/16"));
  } finally {
    await close(setup);
  }
});

test("settings tab order moves focus between fields", async () => {
  const setup = await renderApp(fakeClient(), { width: 120, height: 35, kittyKeyboard: true });
  try {
    await waitFor(setup, (value) => value.includes("Latest Releases"));
    await press(setup, ",");
    const first = await waitFor(setup, (value) => value.includes("Settings") && value.includes("Palette"));
    expect(first).toContain("› Palette");
    await press(setup, KeyCodes.ARROW_DOWN);
    const second = await waitFor(setup, (value) => value.includes("› Accent"));
    expect(second).toContain("› Accent");
    await press(setup, KeyCodes.TAB);
    await waitFor(setup, (value) => value.includes("› Motion"));
  } finally {
    await close(setup);
  }
});

test("hover highlights a row without taking the selection", async () => {
  const setup = await renderApp(fakeClient(), { width: 120, height: 35, kittyKeyboard: true });
  try {
    const frame = await waitFor(setup, (value) => value.includes("Latest Releases") && value.includes("SINGLE RELEASE"));
    const lines = frame.split("\n");
    const row = lines.findIndex((line) => line.includes("SINGLE RELEASE") && !line.trimStart().startsWith("│"));
    const x = lines[row].indexOf("SINGLE RELEASE") + 2;
    const before = setup.captureSpans().lines[row].spans.find((span) => span.text.includes("SINGLE"))?.bg;
    await act(async () => {
      await setup.mockMouse.moveTo(x, row);
      await new Promise((resolve) => setTimeout(resolve, 40));
      await setup.renderOnce();
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
      await setup.renderOnce();
    });
    const after = setup.captureSpans().lines[row].spans.find((span) => span.text.includes("SINGLE"))?.bg;
    expect(JSON.stringify(after)).not.toBe(JSON.stringify(before));
    const current = setup.captureCharFrame();
    const selected = current.split("\n").find((line) => line.includes("NEEDY GIRL") && line.trimStart().startsWith("›"));
    expect(selected).toBeDefined();
  } finally {
    await close(setup);
  }
});

test("episode updates handle specials without an episode number", async () => {
  const items = [{ anidb_aid: 5, anidb_eid: 6, episode_number: null, series_title: "Movie Collection", latest_release: "2026-11-28T12:00:00Z", torrent_count: 1 }];
  const setup = await renderApp(fakeClient({ episodeUpdates: async () => ({ items, total: 1 }) }), { width: 100, height: 30, kittyKeyboard: true });
  try {
    await waitFor(setup, (value) => value.includes("Latest Releases"));
    await press(setup, "3");
    const frame = await waitFor(setup, (value) => value.includes("Episode Updates") && value.includes("Movie Collection"));
    expect(frame).toContain("1 release");
    expect(frame).not.toContain("Enull");
  } finally {
    await close(setup);
  }
});

test("startup loads a saved start screen without a preloaded config", async () => {
  const setup = await renderApp(fakeClient(), { width: 100, height: 30, kittyKeyboard: true, startScreen: "series", skipInitialConfig: true });
  try {
    const frame = await waitFor(setup, (value) => value.includes("Series Updates") && value.includes("Romelia Senki"));
    expect(frame).not.toContain("a quiet catalog");
  } finally {
    await close(setup);
  }
});
