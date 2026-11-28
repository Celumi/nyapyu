import { expect, test } from "bun:test";
import { downloadOptions, hostLabel } from "../src/feed/downloads";
import type { FeedFile, FeedRelease } from "../src/feed/types";

const release: FeedRelease = {
  id: 1,
  title: "Show S01E09",
  torrent_url: "https://example.test/download/1/torrent",
  magnet_uri: "magnet:?xt=urn:btih:abc",
  nzb_url: "https://example.test/objects/show.nzb.gz",
};
const media: FeedFile = {
  id: 2,
  name: "show.mkv",
  size: 100,
  links: {
    akirabox: "https://akirabox.com/page",
    gofile: "https://gofile.io/d/abc",
  },
  links_audio: {
    buzzheavier: "https://buzzheavier.com/audio",
  },
  attachments: [
    {
      id: 3,
      type: "subtitle",
      url: "https://example.test/show.eng.ass.xz",
      size: 2048,
      info: { language: "English", format: "ASS", forced: true },
    },
    {
      id: 4,
      type: "other",
      url: "https://example.test/archive.zip",
      size: null,
      info: { name: "All Attachments" },
    },
  ],
};

test("host labels are human readable", () => {
  expect(hostLabel("akirabox")).toBe("AkiraBox");
  expect(hostLabel("buzzheavier")).toBe("BuzzHeavier");
  expect(hostLabel("gofile")).toBe("GoFile");
  expect(hostLabel("https://www.mediafire.com/file")).toBe("MediaFire");
  expect(hostLabel("some-host.example")).toBe("Some Host");
});

test("one menu lists torrent, magnet, nzb, mirrors, audio, subtitles and attachments", () => {
  const options = downloadOptions(release, media);
  expect(options.map((option) => option.label)).toEqual([
    "Torrent",
    "Magnet",
    "NZB",
    "AkiraBox",
    "GoFile",
    "Audio · BuzzHeavier",
    "Subtitle · English · ASS · Forced",
    "Attachment · Attachment",
  ]);
  expect(options.find((option) => option.label === "Torrent")?.direct).toBe(true);
  expect(options.find((option) => option.label === "Magnet")?.direct).toBe(false);
  expect(options.find((option) => option.label === "AkiraBox")?.direct).toBe(false);
  expect(options.find((option) => option.label.startsWith("Subtitle"))?.direct).toBe(true);
});

test("missing URLs produce no empty download rows", () => {
  expect(downloadOptions(null, null)).toEqual([]);
  expect(downloadOptions({ id: 1, title: "No links" }, { id: 2, name: "x", size: 1 })).toEqual([]);
});

test("screenshot originals are a separate direct image option", () => {
  const options = downloadOptions(release, null, {
    id: 9,
    title: "Screenshot at 00:03:59",
    url: "https://storage.animetosho.net/sframes/abc_1.jpg?h=72",
  });
  const image = options.find((option) => option.kind === "image");
  expect(image?.url).toBe("https://storage.animetosho.net/sframes/abc_1.png");
  expect(image?.direct).toBe(true);
});
