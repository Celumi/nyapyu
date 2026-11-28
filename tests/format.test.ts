import { expect, test } from "bun:test";
import {
  displayWidth,
  feedDate,
  fileCountLabel,
  fileMedia,
  formatAge,
  formatBytes,
  formatTimecode,
  mediaSummary,
  nearestScreenshotIndex,
  padEnd,
  releaseStatusLabel,
  screenshotSource,
  sourceSiteLabel,
  screenshotTracks,
  screenshotTime,
  subtitleAttachments,
  subtitleLabel,
  truncate,
  truncateStart,
} from "../src/feed/format";
import type { FeedFile, FeedRelease } from "../src/feed/types";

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
  expect(tracks.map((track) => track.label)).toEqual(["No subtitles", "English · ASS · English subs · track 2"]);
  expect(tracks[1].label).toContain("English");
  expect(tracks[1].screenshots[0].url).toBe("https://example.test/eng.png");
});

test("screenshot tracks are empty when the feed has no frames", () => {
  expect(screenshotTracks({ id: 2, name: "x.mkv", size: 1 })).toEqual([]);
  expect(screenshotTracks({ id: 3, name: "x.mkv", size: 1, screenshots: [] })).toEqual([]);
});

test("subtitle labels fall back to language codes and forced flags", () => {
  expect(subtitleLabel({ language_code: "jpn", forced: true, format: "SRT" })).toBe("jpn · SRT · Forced");
  expect(subtitleLabel(undefined)).toBe("subtitle");
});

test("format helpers handle unknown sizes and long titles", () => {
  expect(formatBytes(null)).toBe("?");
  expect(formatBytes(1_502_902_860)).toBe("1.4 GiB");
  expect(truncate("abcdef", 4)).toBe("abc…");
  expect(formatAge(undefined)).toBe("");
  expect(formatTimecode(237)).toBe("3:57");
  expect(screenshotTime({ id: 1, title: "Screenshot at 00:07:54", url: "u" })).toBe(474);
});

test("cell-aware helpers keep wide Unicode names inside the requested columns", () => {
  expect(displayWidth("needy 界")).toBe(8);
  expect(displayWidth("e\u0301")).toBe(1);
  expect(truncate("界界界", 5)).toBe("界界…");
  expect(displayWidth(truncate("界界界", 4))).toBe(3);
  expect(displayWidth(padEnd("界a", 6))).toBe(6);
  expect(truncateStart("0123456789", 6)).toBe("…56789");
});

test("fileMedia only borrows release captures for single-file releases", () => {
  const releaseShots = [{ id: 90, title: "Screenshot at 00:00:10", url: "https://example.test/release.png" }];
  const release = {
    id: 1,
    title: "Release",
    screenshots: releaseShots,
    files: [
      { id: 1, name: "a.mkv", size: 1 },
      { id: 2, name: "b.mkv", size: 2 },
    ],
  } satisfies FeedRelease;
  const batchFile = fileMedia({ id: 1, name: "a.mkv", size: 1 }, release);
  expect(batchFile.screenshots).toBeUndefined();
  const single = fileMedia({ id: 1, name: "a.mkv", size: 1 }, { ...release, files: [release.files[0]] });
  expect(single.screenshots?.[0].url).toBe("https://example.test/release.png");
});

test("track switching finds the nearest timecode and keeps frame-less subtitle links", () => {
  const shots = [
    { id: 1, title: "Screenshot at 00:03:57", url: "u1" },
    { id: 2, title: "Screenshot at 00:07:54", url: "u2" },
    { id: 3, title: "Screenshot at 00:11:50", url: "u3" },
  ];
  const english = [
    { id: 4, title: "Screenshot at 00:04:00", url: "e1" },
    { id: 5, title: "Screenshot at 00:08:00", url: "e2" },
  ];
  expect(nearestScreenshotIndex(english, screenshotTime({ id: 2, title: "Screenshot at 00:07:54", url: "u2" }))).toBe(1);
  expect(nearestScreenshotIndex(english, screenshotTime({ id: 1, title: "Screenshot at 00:03:57", url: "u1" }))).toBe(0);
  const file: FeedFile = {
    id: 1,
    name: "x.mkv",
    size: 1,
    attachments: [
      { id: 7, type: "subtitle", url: "https://example.test/sub.ass", size: null, info: { language: "English", format: "ASS" }, screenshots: shots },
      { id: 8, type: "subtitle", url: "https://example.test/ger.ass", size: null, info: { language: "German", format: "ASS" } },
    ],
  };
  expect(subtitleAttachments(file)).toHaveLength(2);
  expect(feedDate("not-a-date")).toBeNull();
});

test("screenshot counts variants as tracks and never sums subtitle renders", () => {
  const file: FeedFile = {
    id: 1,
    name: "episode.mkv",
    size: 1,
    screenshots: Array.from({ length: 5 }, (_, index) => ({
      id: 100 + index,
      title: `Screenshot at 00:0${index}:00`,
      url: `https://storage.animetosho.net/sframes/abc_${index + 1}.jpg?h=72`,
    })),
    attachments: Array.from({ length: 15 }, (_, index) => ({
      id: 200 + index,
      type: "subtitle" as const,
      url: `https://example.test/sub-${index}.ass.xz`,
      size: null,
      info: { language: "English", format: "ASS" },
      screenshots: Array.from({ length: 5 }, (_, shot) => ({
        id: 300 + index * 10 + shot,
        title: `Screenshot at 00:0${shot}:00`,
        url: `https://storage.animetosho.net/sframes/abc_${shot + 1}.png?s=${index + 3}`,
      })),
    })),
  };
  expect(mediaSummary(file)).toEqual({ shots: 5, tracks: 16, subtitleTracks: 15 });
});

test("known sframe thumbnails get a separate full PNG original", () => {
  const base = screenshotSource({ id: 1, title: "Screenshot at 00:03:59", url: "https://storage.animetosho.net/sframes/00161e29_1.jpg?h=72" });
  expect(base.known).toBe(true);
  expect(base.preview).toBe("https://storage.animetosho.net/sframes/00161e29_1.jpg?h=96&w=128&s=0");
  expect(base.original).toBe("https://storage.animetosho.net/sframes/00161e29_1.png");
  const subtitle = screenshotSource({ id: 2, title: "Screenshot at 00:03:59", url: "https://storage.animetosho.net/sframes/00161e29_1.png?s=3" });
  expect(subtitle.preview).toBe("https://storage.animetosho.net/sframes/00161e29_1.jpg?h=96&w=128&s=3");
  expect(subtitle.original).toBe("https://storage.animetosho.net/sframes/00161e29_1.png?s=3");
  const unknown = screenshotSource({ id: 3, title: "Screenshot", url: "https://img.test/thumb.jpg?h=72" });
  expect(unknown).toEqual({ preview: "https://img.test/thumb.jpg?h=72", original: "https://img.test/thumb.jpg?h=72", known: false });
});

test("release status and file counts use human labels", () => {
  expect(releaseStatusLabel("complete")).toBe("Complete");
  expect(releaseStatusLabel("processing")).toBe("Processing");
  expect(releaseStatusLabel("skipped")).toBe("Skipped");
  expect(releaseStatusLabel("mystery")).toBeNull();
  expect(fileCountLabel(12)).toBe("12 files");
  expect(fileCountLabel(1)).toBe("1 file");
  expect(fileCountLabel(0)).toBe("");
});

test("source sites use human names", () => {
  expect(sourceSiteLabel("tokyotosho")).toBe("TokyoTosho");
  expect(sourceSiteLabel("nyaa")).toBe("Nyaa");
  expect(sourceSiteLabel("some_source")).toBe("Some Source");
  expect(sourceSiteLabel(undefined)).toBe("");
});
