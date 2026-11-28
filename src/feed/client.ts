import type { EpisodeDetail, FeedApi, FeedFile, FeedRelease, SeriesDetail } from "./types";

export const FEED_BASE_URL = "https://feed.animetosho.net";
export const SITE_BASE_URL = "https://animetosho.net";

export type Fetcher = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export class FeedError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "FeedError";
    this.status = status;
  }
}

export function coverUrl(picurl: string): string {
  if (/^https?:\/\//i.test(picurl)) return picurl;
  return `${SITE_BASE_URL}/adbpics/150/${encodeURIComponent(picurl)}-thumb.jpg`;
}

function errorMessage(body: unknown): string | null {
  if (typeof body !== "object" || body === null) return null;
  const record = body as Record<string, unknown>;
  if (typeof record.error === "string") return record.error;
  if (typeof record.error === "object" && record.error !== null) {
    const detail = record.error as Record<string, unknown>;
    const message = detail.message;
    const code = detail.code;
    if (typeof message === "string") return typeof code === "string" ? `${code}: ${message}` : message;
  }
  return null;
}

export class FeedClient implements FeedApi {
  private readonly baseUrl: string;
  private readonly fetcher: Fetcher;

  constructor(baseUrl = FEED_BASE_URL, fetcher: Fetcher = fetch) {
    this.baseUrl = baseUrl;
    this.fetcher = fetcher;
  }

  private async getJson(path: string): Promise<unknown> {
    let response: Response;
    try {
      response = await this.fetcher(`${this.baseUrl}${path}`);
    } catch (cause) {
      throw new FeedError(`Feed request failed: ${cause instanceof Error ? cause.message : String(cause)}`);
    }
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    if (!response.ok) {
      throw new FeedError(errorMessage(body) ?? `Feed request failed with HTTP ${response.status}`, response.status);
    }
    if (typeof body === "object" && body !== null && "error" in body) {
      throw new FeedError(errorMessage(body) ?? "Feed returned an error", response.status);
    }
    return body;
  }

  private async getV1Page<T>(path: string): Promise<{ data: T; total?: number }> {
    const body = await this.getJson(path);
    if (typeof body === "object" && body !== null && "ok" in body && body.ok === true && "data" in body) {
      const meta =
        "meta" in body && typeof body.meta === "object" && body.meta !== null
          ? (body.meta as Record<string, unknown>)
          : null;
      return { data: body.data as T, total: typeof meta?.total === "number" ? meta.total : undefined };
    }
    throw new FeedError("Feed returned an unexpected v1 response");
  }

  private async list(params: URLSearchParams): Promise<FeedRelease[]> {
    const body = await this.getJson(`/json?${params}`);
    if (!Array.isArray(body)) throw new FeedError("Feed returned an unexpected release list");
    return body as FeedRelease[];
  }

  listRecent(limit = 30, offset = 0): Promise<FeedRelease[]> {
    return this.list(new URLSearchParams({ limit: String(limit), offset: String(offset), hentai: "0" }));
  }

  search(query: string, limit = 30, offset = 0): Promise<FeedRelease[]> {
    return this.list(new URLSearchParams({ q: query, limit: String(limit), offset: String(offset), hentai: "0" }));
  }

  async release(id: number): Promise<FeedRelease> {
    const body = await this.getJson(`/json?${new URLSearchParams({ show: "torrent", id: String(id) })}`);
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      throw new FeedError("Feed returned an unexpected release");
    }
    return body as unknown as FeedRelease;
  }

  async file(id: number): Promise<FeedFile> {
    const body = await this.getJson(`/json?${new URLSearchParams({ show: "file", id: String(id) })}`);
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      throw new FeedError("Feed returned an unexpected file");
    }
    return body as unknown as FeedFile;
  }

  async series(aid: number, offset = 0): Promise<SeriesDetail> {
    const page = await this.getV1Page<SeriesDetail>(
      `/json/v1/series/anidb/${encodeURIComponent(String(aid))}?${new URLSearchParams({ limit: "50", offset: String(offset) })}`,
    );
    return { ...page.data, release_total: page.total };
  }

  async episode(eid: number, offset = 0): Promise<EpisodeDetail> {
    const page = await this.getV1Page<EpisodeDetail>(
      `/json/v1/episodes/${encodeURIComponent(String(eid))}?${new URLSearchParams({ limit: "50", offset: String(offset) })}`,
    );
    return { ...page.data, release_total: page.total };
  }
}
