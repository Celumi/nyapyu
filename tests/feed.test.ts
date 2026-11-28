import { expect, test } from "bun:test";
import { FeedError } from "../src/feed/client";
import { FeedClient } from "../src/feed/client";
import { coverUrl } from "../src/feed/client";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function clientWith(handler: (url: string) => Response, baseUrl = "https://feed.test") {
  const calls: string[] = [];
  const client = new FeedClient(baseUrl, async (input) => {
    const url = String(input);
    calls.push(url);
    return handler(url);
  });
  return { client, calls };
}

test("listRecent and search set paging and filter parameters", async () => {
  const { client, calls } = clientWith(() =>
    jsonResponse([
      {
        id: 1,
        title: "Episode 1",
        timestamp: 100,
        total_size: 2048,
        files: [],
        screenshots: [{ id: 2, title: "Screenshot at 00:01:00", url: "https://img.test/1.png" }],
      },
    ]),
  );
  const recent = await client.listRecent(10, 20);
  expect(recent[0].title).toBe("Episode 1");
  expect(recent[0].screenshots?.[0].url).toBe("https://img.test/1.png");
  await client.search("needy girl & overdose", 5, 0);
  const searchUrl = new URL(calls[1]);
  expect(searchUrl.pathname).toBe("/json");
  expect(searchUrl.searchParams.get("q")).toBe("needy girl & overdose");
  expect(searchUrl.searchParams.get("limit")).toBe("5");
  expect(searchUrl.searchParams.get("hentai")).toBe("0");
  expect(new URL(calls[0]).searchParams.get("offset")).toBe("20");
});

test("release and file use the show parameter and preserve detail fields", async () => {
  const { client, calls } = clientWith((url) => {
    if (url.includes("show=torrent")) {
      return jsonResponse({
        id: 7,
        title: "Batch",
        files: [{ id: 9, name: "ep.mkv", size: 10, attachments: [{ id: 3, type: "subtitle", url: "u", size: null }] }],
      });
    }
    return jsonResponse({
      id: 9,
      name: "ep.mkv",
      size: 10,
      screenshots: [{ id: 4, title: "Screenshot at 00:00:10", url: "https://img.test/shot.png" }],
      attachments: [{ id: 3, type: "subtitle", url: "u", size: null, screenshots: [] }],
    });
  });
  const release = await client.release(7);
  expect(release.files?.[0].id).toBe(9);
  const file = await client.file(9);
  expect(file.screenshots?.[0].url).toBe("https://img.test/shot.png");
  expect(new URL(calls[0]).searchParams.get("id")).toBe("7");
  expect(new URL(calls[1]).searchParams.get("show")).toBe("file");
});

test("v1 series, episode and episode search unwrap the ok/data envelope", async () => {
  const { client, calls } = clientWith((url) => {
    if (url.includes("/series/anidb/")) {
      return jsonResponse({ ok: true, meta: { total: 136 }, data: { anidb_aid: 5, title: "Show", picurl: "1.jpg" } });
    }
    return jsonResponse({ ok: true, data: { anidb_aid: 5, anidb_eid: 6, episode_number: 2, releases: [] } });
  });
  const series = await client.series(5, 50);
  expect(series.title).toBe("Show");
  expect(series.release_total).toBe(136);
  expect((await client.episode(6)).episode_number).toBe(2);
  expect(calls[0]).toContain("/json/v1/series/anidb/5");
  expect(new URL(calls[0]).searchParams.get("offset")).toBe("50");
});

test("HTTP and Feed errors surface as FeedError", async () => {
  const failing = clientWith(() => jsonResponse({ error: "Requested file not found" }, 404)).client;
  await expect(failing.file(1)).rejects.toBeInstanceOf(FeedError);
  await expect(failing.file(1)).rejects.toThrow("Requested file not found");

  const v1Failure = clientWith(() => jsonResponse({ ok: false, error: { code: "not_found", message: "No series" } })).client;
  await expect(v1Failure.series(1)).rejects.toThrow("not_found: No series");

  const unexpected = clientWith(() => jsonResponse({})).client;
  await expect(unexpected.listRecent()).rejects.toThrow("Feed returned an unexpected release list");
});

test("coverUrl accepts relative and absolute series artwork", () => {
  expect(coverUrl("329303.jpg")).toBe("https://animetosho.net/adbpics/150/329303.jpg-thumb.jpg");
  expect(coverUrl("https://img.test/cover.jpg")).toBe("https://img.test/cover.jpg");
});
