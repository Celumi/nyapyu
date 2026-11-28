import { expect, test } from "bun:test";
import { formatAge, formatBytes, screenshotTracks, subtitleLabel, truncate } from "../src/feed/format";
import type { FeedFile } from "../src/feed/types";

const baseFile: FeedFile = {
  id: 1,
  name: "episode.mkv",
  size: 100,
  screenshots: [
    { id: 10, title: "Screenshot at 00:01:00", url: "https://example.test/a.png" },
    { id: 11, title: "Screenshot at 00:02:00", url: "https://example.test/b.png" },
  ],
  attachments: [
    {
      id: 20,
      type: "subtitle",
      url: "https://example.test/eng.ass.xz",
      size: null,
      info: { language: "English", name: "English subs", format: "ASS", tracknum: 2, forced: false },
      screenshots: [{ id: 21, title: "Screenshot at 00:01:00", url: "https://example.test/eng.png" }],
    },
    {
      id: 22,
      type: "subtitle",
      url: "https://example.test/ger.ass.xz",
      size: null,
      info: { language: "German", format: "ASS", tracknum: 3 },
    },
    {
      id: 23,
      type: "other",
      url: "https://example.test/all.7z",
      size: null,
      info: { format: "ARCHIVE", name: "All Attachments" },
      screenshots: [{ id: 24, title: "Screenshot at 00:01:00", url: "https://example.test/all.png" }],
    },
  ],
};

test("screenshot tracks put base frames first and only subtitle attachments with frames", () => {
  const tracks = screenshotTracks(baseFile);
  expect(tracks.map((track) => track.label)).toEqual(["No subtitles", "English · English subs · ASS · track 2"]);
  expect(tracks[1].label).toContain("English");
  expect(tracks[1].screenshots[0].url).toBe("https://example.test/eng.png");
});

test("screenshot tracks are empty when the feed has no frames", () => {
  expect(screenshotTracks({ id: 2, name: "x.mkv", size: 1 })).toEqual([]);
  expect(screenshotTracks({ id: 3, name: "x.mkv", size: 1, screenshots: [] })).toEqual([]);
});

test("subtitle labels fall back to language codes and forced flags", () => {
  expect(subtitleLabel({ language_code: "jpn", forced: true, format: "SRT" })).toBe("jpn · forced · SRT");
  expect(subtitleLabel(undefined)).toBe("subtitle");
});

test("format helpers handle unknown sizes and long titles", () => {
  expect(formatBytes(null)).toBe("?");
  expect(formatBytes(1_502_902_860)).toBe("1.4 GiB");
  expect(truncate("abcdef", 4)).toBe("abc…");
  expect(formatAge(undefined)).toBe("");
});
