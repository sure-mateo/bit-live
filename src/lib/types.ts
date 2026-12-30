export interface LibraryItem {
  id: string;
  item_type: "movie" | "series" | "channel";
  external_id: string;
  title: string;
  poster_url: string | null;
  backdrop_url: string | null;
  subtitle: string | null;
  rating: number | null;
  year: string | null;
  priority: number | null;
  added_at: string;
}

export interface HistoryItem {
  id: string;
  item_type: string;
  external_id: string;
  title: string;
  poster_url: string | null;
  season: number | null;
  episode: number | null;
  position_secs: number;
  duration_secs: number;
  watched_at: string;
}

export interface WatchProgress {
  key: string;
  item_type: string;
  external_id: string;
  title: string;
  poster_url: string | null;
  season: number | null;
  episode: number | null;
  position_secs: number;
  duration_secs: number;
  completed: boolean;
  updated_at: string;
}

export interface Playlist {
  id: string;
  name: string;
  description: string | null;
  item_count: number;
  created_at: string;
  updated_at: string;
}

export interface PlaylistItem {
  id: string;
  playlist_id: string;
  item_type: string;
  external_id: string;
  title: string;
  poster_url: string | null;
  sort_order: number;
  added_at: string;
}

export interface M3uSource {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
  channel_count: number;
  last_updated: string | null;
  last_error: string | null;
}

export interface Channel {
  id: string;
  source_id: string;
  tvg_id: string | null;
  name: string;
  stream_url: string;
  logo_url: string | null;
  group_name: string;
  is_arabic: boolean;
  hidden: boolean;
}

export interface EpgProgram {
  channel_id: string;
  title: string;
  description: string | null;
  start_time: string;
  end_time: string;
}

export interface AddonRecord {
  id: string;
  name: string;
  transport_url: string;
  version: string;
  description: string | null;
  logo: string | null;
  manifest_json: string;
  enabled: boolean;
  priority: number;
  last_updated: string;
}

export interface TmdbMediaSummary {
  id: number;
  media_type: "movie" | "tv";
  title: string;
  overview: string;
  poster_url: string | null;
  backdrop_url: string | null;
  release_date: string | null;
  rating: number;
  vote_count: number;
  genre_ids: number[];
  original_language: string | null;
}

export interface TmdbListResponse {
  page: number;
  total_pages: number;
  total_results: number;
  results: TmdbMediaSummary[];
}

export interface TmdbGenre {
  id: number;
  name: string;
}

export interface TmdbCastMember {
  id: number;
  name: string;
  character: string | null;
  profile_url: string | null;
}

export interface TmdbVideo {
  key: string;
  name: string;
  site: string;
  video_type: string;
}

export interface TmdbSeasonSummary {
  id: number;
  season_number: number;
  name: string;
  episode_count: number;
  air_date: string | null;
  poster_url: string | null;
}

export interface TmdbEpisode {
  id: number;
  episode_number: number;
  season_number: number;
  name: string;
  overview: string;
  air_date: string | null;
  runtime: number | null;
  rating: number;
  still_url: string | null;
}

export interface TmdbDetail {
  id: number;
  media_type: "movie" | "tv";
  title: string;
  tagline: string | null;
  overview: string;
  poster_url: string | null;
  backdrop_url: string | null;
  release_date: string | null;
  status: string | null;
  runtime: number | null;
  rating: number;
  vote_count: number;
  imdb_id: string | null;
  genres: TmdbGenre[];
  cast: TmdbCastMember[];
  directors: string[];
  videos: TmdbVideo[];
  seasons: TmdbSeasonSummary[];
  similar: TmdbMediaSummary[];
  recommendations: TmdbMediaSummary[];
  watch_providers: string[];
}

export interface StremioStream {
  addon_name: string;
  name: string | null;
  title: string | null;
  url: string | null;
  info_hash: string | null;
  file_idx: number | null;
  external_url: string | null;
  sources?: string[];
}

export interface StremioSubtitle {
  id: string;
  lang: string;
  url: string;
  addon_name: string;
}

export interface StremioCatalogItem {
  id: string;
  item_type: string;
  name: string;
  poster: string | null;
  description: string | null;
  addon_name: string;
}

export interface DebridUser {
  username: string;
  email: string;
  account_type: string;
  expiration: string;
  points: number;
  premium_seconds: number;
}

export interface DebridUnrestricted {
  id: string;
  filename: string;
  mime_type: string | null;
  filesize: number;
  download_url: string;
}

export interface DebridTorrent {
  id: string;
  filename: string;
  status: string;
  progress: number;
  bytes: number;
  links: string[];
}

export interface SyncStatus {
  configured: boolean;
  enabled: boolean;
  server_url: string | null;
  strategy: string;
  last_sync_at: string | null;
  state: string;
  message: string;
}

export interface UpdateCheckResult {
  current_version: string;
  latest_version: string | null;
  channel: string;
  update_available: boolean;
  release_url: string | null;
  asset_name: string | null;
  asset_url: string | null;
  asset_size: number | null;
  notes: string | null;
  message: string;
}

export interface UpdateProgressEvent {
  downloaded: number;
  total: number;
  percent: number;
  stage: string;
}

export interface TorrentStreamResponse {
  torrent_id: number;
  file_idx: number;
  filename: string;
  stream_url: string;
  info_hash: string;
}

export interface TorrentEngineStatus {
  supported: boolean;
  running: boolean;
  port: number | null;
  message: string;
}

export interface TorrentItemInfo {
  id: number;
  name: string;
  info_hash: string;
  state: string;
  progress_percent: number;
  progress_bytes: number;
  total_bytes: number;
  download_mbps: number;
  finished: boolean;
}

export interface LiveEventConfig {
  id: string;
  active: boolean;
  theme: "none" | "snow" | "rain" | "confetti" | "ramadan" | string;
  title: string | null;
  message: string | null;
  accent_color: string | null;
  intensity: string | null;
  banner_url: string | null;
  expires_at: string | null;
}

export interface PlayerSource {
  key: string;
  itemType: "movie" | "series" | "channel";
  externalId: string;
  title: string;
  subtitle?: string;
  url: string;
  posterUrl?: string | null;
  backdropUrl?: string | null;
  infoHash?: string;
  fileIdx?: number;
  sources?: string[];
  imdbId?: string | null;
  season?: number;
  episode?: number;
  startAtSecs?: number;
  isLive?: boolean;
  subtitles?: { label: string; lang: string; url: string }[];
  alternateStreams?: StremioStream[];
}

export type AppTab = "home" | "live" | "movies" | "series" | "library" | "search" | "settings";
