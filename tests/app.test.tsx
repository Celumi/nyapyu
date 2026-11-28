import { expect, test } from "bun:test";
import { act } from "react";
import { KeyCodes } from "@opentui/core/testing";
import { testRender } from "@opentui/react/test-utils";
import { App } from "../src/app";
import type { FeedApi, FeedFile, FeedRelease } from "../src/feed/types";

const release: FeedRelease = {
  id: 627725,
  title: "[SubsPlease] NEEDY GIRL OVERDOSE (01-13) (1080p) [Batch]",
  timestamp: 1760000000,
  total_size: 19_000_000_000,
  seeders: 42,
  leechers: 3,
  anidb_aid: 18858,
  files: [],
};

const file: FeedFile = {
  id: 40273,
  name: "[SubsPlease] NEEDY GIRL OVERDOSE - 01v2 (1080p) [8E0CBF7A].mkv",
  size: 1_502_902_860,
  processed: true,
  screenshots: [{ id: 1, title: "Screenshot at 00:04:56", url: "https://example.test/shot.png" }],
  attachments: [
    {
      id: 2,
      type: "subtitle",
      url: "https://example.test/sub.ass.xz",
      size: null,
      info: { language: "English", format: "ASS", name: "English subs" },
      screenshots: [{ id: 3, title: "Screenshot at 00:04:56", url: "https://example.test/shot-eng.png" }],
    },
  ],
};

function fakeClient(overrides: Partial<FeedApi> = {}): FeedApi {
  return {
    listRecent: async () => [release],
    search: async () => [release],
    release: async () => ({ ...release, files: [file] }),
    file: async () => file,
    series: async () => ({ anidb_aid: release.anidb_aid!, title: "NEEDY GIRL OVERDOSE", episode_count: 13 }),
    episode: async () => ({ anidb_aid: 18858, anidb_eid: 318863, episode_number: 9, series: { title: "NEEDY GIRL OVERDOSE" }, releases: [] }),
    ...overrides,
  };
}

test("home renders the logo, search hint and recent releases", async () => {
  const setup = await testRender(<App client={fakeClient()} />, { width: 80, height: 24 });
  try {
    const frame = await setup.waitForFrame((value) => value.includes("Nyapyu") && value.includes("Recent releases"));
    expect(frame).toContain("NEEDY GIRL OVERDOSE");
    expect(frame).toContain("/ search releases");
    expect(frame).toContain("enter open");
  } finally {
    await act(async () => setup.renderer.destroy());
  }
});

test("enter opens the release, escape returns home", async () => {
  const setup = await testRender(<App client={fakeClient()} />, { width: 100, height: 30, kittyKeyboard: true });
  try {
    await setup.waitForFrame((value) => value.includes("Recent releases") && value.includes("NEEDY GIRL OVERDOSE"));
    await act(async () => setup.mockInput.pressKeys([KeyCodes.RETURN]));
    const releaseFrame = await setup.waitForFrame((value) => value.includes("NEEDY GIRL OVERDOSE - 01v2"));
    expect(releaseFrame).toContain("Files");
    await act(async () => setup.mockInput.pressEscape());
    await setup.waitForFrame((value) => value.includes("Recent releases"));
  } finally {
    await act(async () => setup.renderer.destroy());
  }
});

test("typing right after slash keeps the whole query", async () => {
  const searches: string[] = [];
  const client = fakeClient({
    search: async (query) => {
      searches.push(query);
      return [release];
    },
  });
  const setup = await testRender(<App client={client} />, { width: 100, height: 30, kittyKeyboard: true });
  try {
    await setup.waitForFrame((value) => value.includes("Recent releases") && value.includes("NEEDY GIRL OVERDOSE"));
    await act(async () => setup.mockInput.typeText("/needy"));
    await act(async () => setup.mockInput.pressEnter());
    await setup.waitForFrame((value) => value.includes("Results: needy"));
    expect(searches).toEqual(["needy"]);
  } finally {
    await act(async () => setup.renderer.destroy());
  }
});

test("down switches to the next subtitle screenshot track", async () => {
  const setup = await testRender(<App client={fakeClient()} />, { width: 120, height: 36, kittyKeyboard: true });
  try {
    await setup.waitForFrame((value) => value.includes("Recent releases") && value.includes("NEEDY GIRL OVERDOSE"));
    await act(async () => setup.mockInput.pressKeys([KeyCodes.RETURN]));
    await setup.waitForFrame((value) => value.includes("NEEDY GIRL OVERDOSE - 01v2"));
    await act(async () => setup.mockInput.pressKeys([KeyCodes.RETURN]));
    await setup.waitForFrame((value) => value.includes("Track 1/2: No subtitles"));
    await act(async () => setup.mockInput.pressKey(KeyCodes.ARROW_DOWN));
    const frame = await setup.waitForFrame((value) => value.includes("Track 2/2: English"));
    expect(frame).toContain("English subs");
  } finally {
    await act(async () => setup.renderer.destroy());
  }
});

test("viewer uses release-level screenshots when the file has none", async () => {
  const releaseFile: FeedFile = { ...file, screenshots: undefined, attachments: [] };
  const client = fakeClient({
    release: async () => ({
      ...release,
      files: [releaseFile],
      screenshots: [{ id: 30, title: "Screenshot at 00:01:00", url: "https://example.test/base.png" }],
      attachments: [
        {
          id: 31,
          type: "subtitle",
          url: "https://example.test/jpn.ass.xz",
          size: null,
          info: { language: "Japanese", name: "SDH", format: "ASS" },
          screenshots: [{ id: 32, title: "Screenshot at 00:01:00", url: "https://example.test/jpn.png" }],
        },
      ],
    }),
    file: async () => releaseFile,
  });
  const setup = await testRender(<App client={client} />, { width: 120, height: 36, kittyKeyboard: true });
  try {
    await setup.waitForFrame((value) => value.includes("Recent releases") && value.includes("NEEDY GIRL OVERDOSE"));
    await act(async () => setup.mockInput.pressKeys([KeyCodes.RETURN]));
    await setup.waitForFrame((value) => value.includes("NEEDY GIRL OVERDOSE - 01v2"));
    await act(async () => setup.mockInput.pressKeys([KeyCodes.RETURN]));
    await setup.waitForFrame((value) => value.includes("Track 1/2: No subtitles"));
    await act(async () => setup.mockInput.pressKey(KeyCodes.ARROW_DOWN));
    const frame = await setup.waitForFrame((value) => value.includes("Track 2/2: Japanese"));
    expect(frame).toContain("Japanese");
  } finally {
    await act(async () => setup.renderer.destroy());
  }
});
