import type {
  EpisodeDetail,
  EpisodeRow,
  FeedApi,
  FeedFile,
  FeedRelease,
  ListOptions,
  SeriesDetail,
  SeriesRow,
  UpdatesPage,
} from "./types";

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

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function isRelease(value: unknown): value is FeedRelease {
  return record(value) && isId(value.id) && typeof value.title === "string";
}

function isFile(value: unknown): value is FeedFile {
  return record(value) && (value.id === null || isId(value.id)) &&
    typeof value.name === "string" && typeof value.size === "number" && Number.isFinite(value.size);
}

function isSeriesRow(value: unknown): value is SeriesRow {
  return record(value) && isId(value.anidb_aid) && typeof value.title === "string";
}

function isEpisodeRow(value: unknown): value is EpisodeRow {
  return record(value) && isId(value.anidb_aid) && isId(value.anidb_eid) && typeof value.series_title === "string";
}

function optionalList(value: unknown, valid: (item: unknown) => boolean): boolean {
  return value == null || (Array.isArray(value) && value.every(valid));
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

  private async getV1Page(path: string): Promise<{ data: unknown; total?: number }> {
    const body = await this.getJson(path);
    if (typeof body === "object" && body !== null && "ok" in body && body.ok === true && "data" in body) {
      const meta =
        "meta" in body && typeof body.meta === "object" && body.meta !== null
          ? (body.meta as Record<string, unknown>)
          : null;
      return { data: body.data, total: typeof meta?.total === "number" ? meta.total : undefined };
    }
    throw new FeedError("Feed returned an unexpected v1 response");
  }

  private async list(params: URLSearchParams): Promise<FeedRelease[]> {
    const body = await this.getJson(`/json?${params}`);
    if (!Array.isArray(body) || !body.every(isRelease)) throw new FeedError("Feed returned an unexpected release list");
    return body;
  }

  private listParams(limit: number, offset: number, options: ListOptions): URLSearchParams {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset), hentai: "0" });
    if (options.sort && options.sort !== "date_desc") params.set("sort", options.sort);
    if (options.hq) params.set("hq", "1");
    return params;
  }

  listRecent(limit = 30, offset = 0, options: ListOptions = {}): Promise<FeedRelease[]> {
    return this.list(this.listParams(limit, offset, options));
  }

  search(query: string, limit = 30, offset = 0, options: ListOptions = {}): Promise<FeedRelease[]> {
    const params = this.listParams(limit, offset, options);
    params.set("q", query);
    return this.list(params);
  }

  async release(id: number): Promise<FeedRelease> {
    const body = await this.getJson(`/json?${new URLSearchParams({ show: "torrent", id: String(id) })}`);
    if (!isRelease(body) || !optionalList(body.files, isFile)) {
      throw new FeedError("Feed returned an unexpected release");
    }
    return body;
  }

  async file(id: number): Promise<FeedFile> {
    const body = await this.getJson(`/json?${new URLSearchParams({ show: "file", id: String(id) })}`);
    if (!isFile(body)) {
      throw new FeedError("Feed returned an unexpected file");
    }
    return body;
  }

  async series(aid: number, offset = 0): Promise<SeriesDetail> {
    const page = await this.getV1Page(
      `/json/v1/series/anidb/${encodeURIComponent(String(aid))}?${new URLSearchParams({ limit: "50", offset: String(offset) })}`,
    );
    const data = page.data;
    if (!record(data) || !isSeriesRow(data) || !optionalList(data.releases, isRelease)) {
      throw new FeedError("Feed returned unexpected series details");
    }
    return { ...data, release_total: page.total };
  }

  async episode(eid: number, offset = 0): Promise<EpisodeDetail> {
    const page = await this.getV1Page(
      `/json/v1/episodes/${encodeURIComponent(String(eid))}?${new URLSearchParams({ limit: "50", offset: String(offset) })}`,
    );
    const data = page.data;
    if (!record(data) || !isId(data.anidb_aid) || !isId(data.anidb_eid) ||
        (data.episode_number !== null && typeof data.episode_number !== "number") ||
        !optionalList(data.releases, isRelease)) {
      throw new FeedError("Feed returned unexpected episode details");
    }
    return { ...data, anidb_aid: data.anidb_aid, anidb_eid: data.anidb_eid, episode_number: data.episode_number, release_total: page.total };
  }

  private async updates<T>(path: string, limit: number, offset: number, valid: (item: unknown) => item is T): Promise<UpdatesPage<T>> {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    const page = await this.getV1Page(`${path}?${params}`);
    if (!Array.isArray(page.data) || !page.data.every(valid)) throw new FeedError("Feed returned an unexpected update list");
    return { items: page.data, total: page.total };
  }

  seriesUpdates(limit = 50, offset = 0): Promise<UpdatesPage<SeriesRow>> {
    return this.updates("/json/v1/series", limit, offset, isSeriesRow);
  }

  episodeUpdates(limit = 50, offset = 0): Promise<UpdatesPage<EpisodeRow>> {
    return this.updates("/json/v1/episodes", limit, offset, isEpisodeRow);
  }
}
