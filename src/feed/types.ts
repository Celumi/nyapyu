export interface Screenshot {
  id: number;
  title: string;
  url: string;
}

export interface SubtitleInfo {
  format?: string;
  language?: string;
  language_code?: string;
  name?: string;
  tracknum?: number;
  default?: boolean;
  forced?: boolean;
}

export interface Attachment {
  id: number;
  type: "subtitle" | "other";
  url: string;
  size: number | null;
  info?: SubtitleInfo;
  screenshots?: Screenshot[];
}

export interface FeedFile {
  id: number | null;
  name: string;
  filename?: string;
  size: number;
  processed?: boolean;
  is_archive?: boolean;
  synthetic?: boolean;
  crc32?: string | null;
  md5?: string | null;
  sha1?: string | null;
  sha256?: string | null;
  ed2k?: string | null;
  links?: Record<string, string>;
  links_audio?: Record<string, string>;
  attachments?: Attachment[];
  screenshots?: Screenshot[];
  vidframe_timestamps?: number[] | null;
  info?: { mediainfo?: string };
}

export interface FeedRelease {
  id: number;
  title: string;
  link?: string;
  timestamp?: number;
  total_size?: number;
  seeders?: number;
  leechers?: number;
  completed?: number;
  torrent_downloaded_count?: number;
  status?: string;
  num_files?: number;
  anidb_aid?: number | null;
  anidb_eid?: number | null;
  info_hash?: string | null;
  magnet_uri?: string | null;
  torrent_url?: string | null;
  nzb_url?: string | null;
  source?: string;
  article_url?: string | null;
  website_url?: string | null;
  is_batch?: boolean;
  primary_file_id?: number | null;
  files?: FeedFile[];
  attachments?: Attachment[];
  screenshots?: Screenshot[];
}

export interface SeriesRelease {
  id: number;
  title: string;
  size_bytes?: number;
  seeders?: number;
  leechers?: number;
  is_batch?: boolean;
  resolution?: string | null;
  release_group?: string | null;
  magnet?: string | null;
  torrent_url?: string | null;
  urls?: { view?: string; source?: string };
  series?: {
    anidb_aid?: number;
    anidb_eid?: number;
    anidb_gid?: number;
    episode_number?: number;
    episode_offset?: number;
    title?: string | null;
  };
}

export interface SeriesRow {
  anidb_aid: number;
  title: string;
  latest_release?: string | null;
  torrent_count?: number;
  year?: string | number | null;
}

export interface SeriesDetail {
  anidb_aid: number;
  title: string;
  year?: string | number | null;
  airdate?: number | null;
  enddate?: number | null;
  episode_count?: number | null;
  picurl?: string | null;
  description?: string | null;
  releases?: SeriesRelease[];
  release_total?: number;
}

export interface EpisodeRow {
  anidb_aid: number;
  anidb_eid: number;
  episode_number: number | null;
  series_title: string;
  latest_release?: string | null;
  torrent_count?: number;
}

export interface EpisodeDetail {
  anidb_aid: number;
  anidb_eid: number;
  episode_number: number | null;
  title?: string | null;
  airdate?: number | null;
  series?: {
    anidb_aid?: number;
    title?: string;
    picurl?: string | null;
  };
  releases?: SeriesRelease[];
  release_total?: number;
}

export type SortOrder = "date_desc" | "date_asc" | "size_desc" | "size_asc";

export interface ListOptions {
  sort?: SortOrder;
  hq?: boolean;
}

export interface UpdatesPage<T> {
  items: T[];
  total?: number;
}

export interface FeedApi {
  listRecent(limit?: number, offset?: number, options?: ListOptions): Promise<FeedRelease[]>;
  search(query: string, limit?: number, offset?: number, options?: ListOptions): Promise<FeedRelease[]>;
  release(id: number): Promise<FeedRelease>;
  file(id: number): Promise<FeedFile>;
  series(aid: number, offset?: number): Promise<SeriesDetail>;
  episode(eid: number, offset?: number): Promise<EpisodeDetail>;
  seriesUpdates(limit?: number, offset?: number): Promise<UpdatesPage<SeriesRow>>;
  episodeUpdates(limit?: number, offset?: number): Promise<UpdatesPage<EpisodeRow>>;
}
