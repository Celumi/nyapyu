export type ImageFetcher = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

interface CacheEntry {
  bytes: Uint8Array;
  size: number;
}

/**
 * Session image cache: bounded by both entry count and encoded bytes.
 * Decoded images stay owned by OpenTUI; only the compressed source bytes are kept here.
 */
export class ImageCache {
  private readonly entries = new Map<string, CacheEntry>();
  private readonly pending = new Map<string, Promise<Uint8Array>>();
  private total = 0;

  constructor(
    readonly maxBytes = 32 * 1024 * 1024,
    readonly maxEntries = 48,
    readonly maxItemBytes = 8 * 1024 * 1024,
    private readonly fetcher: ImageFetcher = fetch,
  ) {}

  get byteSize(): number {
    return this.total;
  }

  get count(): number {
    return this.entries.size;
  }

  get(url: string): Uint8Array | null {
    const entry = this.entries.get(url);
    if (!entry) return null;
    // Touch for LRU ordering.
    this.entries.delete(url);
    this.entries.set(url, entry);
    return entry.bytes;
  }

  set(url: string, bytes: Uint8Array): void {
    if (bytes.byteLength > this.maxItemBytes || bytes.byteLength > this.maxBytes) return;
    const previous = this.entries.get(url);
    if (previous) {
      this.total -= previous.size;
      this.entries.delete(url);
    }
    this.entries.set(url, { bytes, size: bytes.byteLength });
    this.total += bytes.byteLength;
    while (this.entries.size > this.maxEntries || this.total > this.maxBytes) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      const entry = this.entries.get(oldest);
      this.entries.delete(oldest);
      if (entry) this.total -= entry.size;
    }
  }

  remove(url: string): void {
    const entry = this.entries.get(url);
    if (!entry) return;
    this.entries.delete(url);
    this.total -= entry.size;
  }

  clear(): void {
    this.entries.clear();
    this.pending.clear();
    this.total = 0;
  }

  load(url: string): Promise<Uint8Array> {
    const cached = this.get(url);
    if (cached) return Promise.resolve(cached);
    const active = this.pending.get(url);
    if (active) return active;
    const request = this.fetchBytes(url)
      .then((bytes) => {
        this.set(url, bytes);
        return bytes;
      })
      .finally(() => {
        this.pending.delete(url);
      });
    this.pending.set(url, request);
    return request;
  }

  private async fetchBytes(url: string): Promise<Uint8Array> {
    const response = await this.fetcher(url);
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`Image request failed with HTTP ${response.status}.`);
    }
    const type = response.headers.get("content-type") ?? "";
    if (type && !type.toLowerCase().startsWith("image/")) {
      await response.body?.cancel();
      throw new Error("Image request returned a non-image response.");
    }
    if (!response.body) return new Uint8Array();
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    let complete = false;
    const fetchLimit = Math.max(this.maxBytes, this.maxItemBytes);
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          complete = true;
          break;
        }
        total += value.byteLength;
        if (total > fetchLimit) throw new Error("Image is larger than the session image limit.");
        chunks.push(value);
      }
    } finally {
      if (!complete) await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return bytes;
  }
}

export const imageCache = new ImageCache();
