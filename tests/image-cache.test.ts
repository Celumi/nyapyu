import { expect, test } from "bun:test";
import { ImageCache } from "../src/image-cache";

function imageResponse(bytes: Uint8Array, type = "image/png"): Response {
  return new Response(bytes as BodyInit, { headers: { "content-type": type } });
}

test("concurrent requests share one fetch and cache its bytes", async () => {
  let calls = 0;
  const cache = new ImageCache(1024, 8, 1024, async () => {
    calls += 1;
    return imageResponse(new Uint8Array([1, 2, 3, 4]));
  });
  const [first, second] = await Promise.all([cache.load("https://img.test/a.png"), cache.load("https://img.test/a.png")]);
  expect(first).toEqual(new Uint8Array([1, 2, 3, 4]));
  expect(second).toBe(first);
  expect(calls).toBe(1);
  expect(cache.get("https://img.test/a.png")).toEqual(new Uint8Array([1, 2, 3, 4]));
  expect(cache.count).toBe(1);
  expect(cache.byteSize).toBe(4);
});

test("entry and byte limits evict the least recently used image", () => {
  const cache = new ImageCache(10, 2, 10);
  cache.set("a", new Uint8Array(4));
  cache.set("b", new Uint8Array(4));
  expect(cache.get("a")).not.toBeNull();
  cache.set("c", new Uint8Array(4));
  expect(cache.get("a")).not.toBeNull();
  expect(cache.get("b")).toBeNull();
  expect(cache.get("c")).not.toBeNull();
  expect(cache.count).toBe(2);
  expect(cache.byteSize).toBe(8);
});

test("oversized entries are returned to the caller but not cached", async () => {
  const cache = new ImageCache(8, 4, 4, async () => imageResponse(new Uint8Array(6)));
  const bytes = await cache.load("https://img.test/large.png");
  expect(bytes.byteLength).toBe(6);
  expect(cache.get("https://img.test/large.png")).toBeNull();
  expect(cache.count).toBe(0);
});

test("http, content-type and size failures are not cached and can be retried", async () => {
  let status = 500;
  const cache = new ImageCache(5, 4, 5, async () => {
    if (status !== 200) return new Response("nope", { status });
    return imageResponse(new Uint8Array(6));
  });
  await expect(cache.load("https://img.test/x.png")).rejects.toThrow("HTTP 500");
  status = 200;
  await expect(cache.load("https://img.test/x.png")).rejects.toThrow("larger than the session image limit");
  expect(cache.get("https://img.test/x.png")).toBeNull();

  const wrongType = new ImageCache(16, 4, 5, async () => imageResponse(new Uint8Array(2), "text/html"));
  await expect(wrongType.load("https://img.test/x.png")).rejects.toThrow("non-image");
});

test("clear drops cached bytes", () => {
  const cache = new ImageCache();
  cache.set("a", new Uint8Array(10));
  cache.clear();
  expect(cache.get("a")).toBeNull();
  expect(cache.count).toBe(0);
  expect(cache.byteSize).toBe(0);
});
