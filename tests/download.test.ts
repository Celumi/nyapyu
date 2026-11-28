import { afterAll, expect, test } from "bun:test";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { isDirectDownload, safeFilename, saveDownload } from "../src/download";

const cleanup: string[] = [];
const servers: Array<{ stop: () => void }> = [];

afterAll(async () => {
  for (const server of servers) server.stop();
  await Promise.all(cleanup.map((value) => rm(value, { recursive: true, force: true })));
});

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "nyapyu-download-"));
  cleanup.push(dir);
  return dir;
}

function serve(handler: (request: Request) => Response | Promise<Response>): string {
  const server = Bun.serve({ port: 0, fetch: handler });
  servers.push({ stop: () => server.stop(true) });
  return `http://127.0.0.1:${server.port}`;
}

test("direct downloads are distinguished from mirror pages and magnets", () => {
  expect(isDirectDownload("https://example.test/release.torrent")).toBe(true);
  expect(isDirectDownload("https://example.test/download/123/torrent")).toBe(true);
  expect(isDirectDownload("https://example.test/subtitle.ass.xz")).toBe(true);
  expect(isDirectDownload("https://example.test/sframes/frame.jpg?h=72")).toBe(true);
  expect(isDirectDownload("magnet:?xt=urn:btih:abc")).toBe(false);
  expect(isDirectDownload("https://akirabox.com/abc/file")).toBe(false);
  expect(isDirectDownload("not a url")).toBe(false);
});

test("filenames are safe and collision-free", async () => {
  expect(safeFilename("../../evil:name?.torrent")).toBe("evil-name-.torrent");
  expect(safeFilename("CON")).toBe("_CON");
  expect(safeFilename("...")).toBe("download");
  expect(safeFilename("normal.mkv")).toBe("normal.mkv");
  const long = safeFilename(`${"a".repeat(200)}.torrent`);
  expect(long).toHaveLength(160);
  expect(long.endsWith(".torrent")).toBe(true);

  const dir = await tempDir();
  await writeFile(path.join(dir, "same.bin"), "first");
  const base = serve(() => new Response("second", { headers: { "content-type": "application/octet-stream" } }));
  const saved = await saveDownload({ url: `${base}/same.bin`, directory: dir });
  expect(saved).toBe(path.join(dir, "same (2).bin"));
  expect(await readFile(saved, "utf8")).toBe("second");
});

test("concurrent saves with the same filename keep both downloads", async () => {
  const dir = await tempDir();
  let started = 0;
  let releaseStreams!: () => void;
  const bothStarted = new Promise<void>((resolve) => { releaseStreams = resolve; });
  const base = serve((request) => {
    const text = new URL(request.url).searchParams.get("payload") ?? "";
    return new Response(new ReadableStream<Uint8Array>({
      async start(controller) {
        controller.enqueue(new TextEncoder().encode(text));
        await bothStarted;
        controller.close();
      },
    }));
  });
  const saved = await Promise.all(["first", "second"].map((payload) => saveDownload({
    url: `${base}/same.torrent?payload=${payload}`,
    directory: dir,
    onProgress({ received }) {
      if (received === 0 && ++started === 2) releaseStreams();
    },
  })));
  expect(await Promise.all(saved.map((file) => readFile(file, "utf8")))).toEqual(["first", "second"]);
  expect((await readdir(dir)).sort()).toEqual(["same (2).torrent", "same.torrent"]);
});

test("saves streamed bytes, reports progress and uses Content-Disposition", async () => {
  const dir = await tempDir();
  const body = "0123456789".repeat(500);
  const base = serve(
    () =>
      new Response(body, {
        headers: {
          "content-length": String(body.length),
          "content-disposition": "attachment; filename=\"served file.torrent\"",
          "content-type": "application/x-bittorrent",
        },
      }),
  );
  const progress: Array<{ received: number; total: number | null }> = [];
  const saved = await saveDownload({
    url: `${base}/download/42/torrent`,
    directory: dir,
    filename: "fallback.torrent",
    onProgress: (event) => progress.push(event),
  });
  expect(path.basename(saved)).toBe("served file.torrent");
  expect(await readFile(saved, "utf8")).toBe(body);
  expect(progress[0]).toEqual({ received: 0, total: body.length });
  expect(progress.at(-1)).toEqual({ received: body.length, total: body.length });
  expect(await readdir(dir)).toEqual(["served file.torrent"]);
});

test("http errors leave no partial file", async () => {
  const dir = await tempDir();
  const base = serve(() => new Response("nope", { status: 404 }));
  await expect(saveDownload({ url: `${base}/missing.torrent`, directory: dir })).rejects.toThrow("HTTP 404");
  expect(await readdir(dir)).toEqual([]);
});

test("abort removes the partial file", async () => {
  const dir = await tempDir();
  let release: (() => void) | null = null;
  const ready = new Promise<void>((resolve) => {
    release = resolve;
  });
  const base = serve(async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("start"));
        release?.();
      },
      cancel() {
        // The client aborts the body; the fixture just stops producing.
      },
    });
    return new Response(stream, { headers: { "content-length": "100" } });
  });
  const controller = new AbortController();
  const promise = saveDownload({ url: `${base}/slow.torrent`, directory: dir, filename: "slow.torrent", signal: controller.signal });
  await ready;
  controller.abort();
  await expect(promise).rejects.toHaveProperty("name", "AbortError");
  expect(await readdir(dir)).toEqual([]);
});
