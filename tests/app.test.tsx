import { expect, test } from "bun:test";
import { act } from "react";
import { createTestRenderer, KeyCodes } from "@opentui/core/testing";
import type { TestRendererSetup } from "@opentui/core/testing";
import { createRoot } from "@opentui/react";
import type { Root } from "@opentui/react";
import { App } from "../src/app";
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
}
type Setup = Harness;

async function settle(setup: Setup): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 15));
  });
  await setup.renderOnce();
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
  });
  await setup.renderOnce();
}

async function type(setup: Setup, text: string): Promise<void> {
  await act(async () => {
    await setup.mockInput.typeText(text);
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
  await setup.renderOnce();
}

async function renderApp(client: FeedApi, options: { width: number; height: number; kittyKeyboard?: boolean }): Promise<Harness> {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const setup = await createTestRenderer(options);
  const root = createRoot(setup.renderer);
  await act(async () => {
    root.render(<App client={client} />);
    await new Promise((resolve) => setTimeout(resolve, 80));
  });
  await setup.renderOnce();
  return Object.assign(setup, { root });
}

async function close(setup: Setup): Promise<void> {
  if (!setup.renderer.isDestroyed) {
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
    await waitFor(setup, (value) => value.includes("Source links") && value.includes("Files"));
    await press(setup, KeyCodes.RETURN);
    const file = await waitFor(setup, (value) => value.includes("File size") && value.includes("01v2"));
    expect(file).toContain("Download");
    expect(file).toContain("Hashes");
    await press(setup, "s");
    const fallback = await waitFor(setup, (value) => value.includes("Track 1/2: No subtitles") && value.includes("3:57"));
    expect(fallback).toContain("Open original");
    expect(fallback).toContain("text mode");
    await press(setup, KeyCodes.ARROW_DOWN);
    const track = await waitFor(setup, (value) => value.includes("Track 2/2: English") && value.includes("4:00"));
    expect(track).toContain("Tracks:");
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
    await waitFor(setup, (value) => value.includes("Track 1/2: No subtitles"));
    await press(setup, KeyCodes.ARROW_DOWN);
    await waitFor(setup, (value) => value.includes("Track 2/2: Japanese"));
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
    const help = await waitFor(setup, (value) => value.includes("Keys") && value.includes("Every action is a key"));
    expect(help).toContain("Gallery");
    await press(setup, KeyCodes.ESCAPE);
    await waitFor(setup, (value) => value.includes("Latest Releases") && !value.includes("Every action is a key"));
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
    await waitFor(setup, (value) => value.includes("Every action is a key"));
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
