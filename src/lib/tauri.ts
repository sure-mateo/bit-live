import { invoke } from "@tauri-apps/api/core";
import type {
  AddonRecord,
  Channel,
  DebridTorrent,
  DebridUnrestricted,
  DebridUser,
  EpgProgram,
  HistoryItem,
  LibraryItem,
  M3uSource,
  Playlist,
  PlaylistItem,
  StremioCatalogItem,
  StremioStream,
  StremioSubtitle,
  SyncStatus,
  LiveEventConfig,
  TorrentEngineStatus,
  TorrentItemInfo,
  TorrentStreamResponse,
  TmdbDetail,
  TmdbEpisode,
  TmdbGenre,
  TmdbListResponse,
  UpdateCheckResult,
  WatchProgress,
} from "./types";

export const api = {
  // Settings
  getSettings: () => invoke<Record<string, string>>("get_settings"),
  setSetting: (key: string, value: string) => invoke<void>("set_setting", { key, value }),
  clearCache: () => invoke<number>("clear_cache"),
  exportBackup: () => invoke<unknown>("export_backup"),
  importBackup: (backup: unknown) => invoke<void>("import_backup", { backup }),

  // Library
  listFavorites: () => invoke<LibraryItem[]>("list_favorites"),
  toggleFavorite: (item: LibraryItem) => invoke<boolean>("toggle_favorite", { item }),
  listWatchlist: () => invoke<LibraryItem[]>("list_watchlist"),
  toggleWatchlist: (item: LibraryItem) => invoke<boolean>("toggle_watchlist", { item }),
  saveProgress: (progress: WatchProgress) => invoke<void>("save_progress", { progress }),
  listProgress: (limit = 24) => invoke<WatchProgress[]>("list_progress", { limit }),
  listHistory: (itemType?: string, limit = 100) =>
    invoke<HistoryItem[]>("list_history", { itemType: itemType ?? null, limit }),
  deleteHistoryItem: (id: string) => invoke<void>("delete_history_item", { id }),
  clearHistory: () => invoke<void>("clear_history"),

  // Playlists
  listPlaylists: () => invoke<Playlist[]>("list_playlists"),
  createPlaylist: (name: string, description?: string) =>
    invoke<Playlist>("create_playlist", { name, description: description ?? null }),
  renamePlaylist: (id: string, name: string) => invoke<void>("rename_playlist", { id, name }),
  deletePlaylist: (id: string) => invoke<void>("delete_playlist", { id }),
  addPlaylistItem: (item: PlaylistItem) => invoke<void>("add_playlist_item", { item }),
  listPlaylistItems: (playlistId: string) =>
    invoke<PlaylistItem[]>("list_playlist_items", { playlistId }),
  removePlaylistItem: (itemId: string) => invoke<void>("remove_playlist_item", { itemId }),
  reorderPlaylistItems: (playlistId: string, orderedIds: string[]) =>
    invoke<void>("reorder_playlist_items", { playlistId, orderedIds }),
  resetAllData: () => invoke<void>("reset_all_data"),

  // Search history
  addSearchQuery: (query: string) => invoke<void>("add_search_query", { query }),
  listSearchHistory: () => invoke<string[]>("list_search_history"),
  clearSearchHistory: () => invoke<void>("clear_search_history"),

  // TMDB
  tmdbList: (params: {
    endpoint: string;
    mediaType: "movie" | "tv";
    page?: number;
    sortBy?: string;
    withGenres?: string;
    year?: string;
    withOriginalLanguage?: string;
  }) =>
    invoke<TmdbListResponse>("tmdb_list", {
      endpoint: params.endpoint,
      mediaType: params.mediaType,
      page: params.page ?? 1,
      sortBy: params.sortBy ?? null,
      withGenres: params.withGenres ?? null,
      year: params.year ?? null,
      withOriginalLanguage: params.withOriginalLanguage ?? null,
    }),
  tmdbGenres: (mediaType: "movie" | "tv") => invoke<TmdbGenre[]>("tmdb_genres", { mediaType }),
  tmdbDetail: (mediaType: "movie" | "tv", id: number) =>
    invoke<TmdbDetail>("tmdb_detail", { mediaType, id }),
  tmdbSeason: (tvId: number, seasonNumber: number) =>
    invoke<TmdbEpisode[]>("tmdb_season", { tvId, seasonNumber }),
  tmdbSearch: (query: string, page = 1) => invoke<TmdbListResponse>("tmdb_search", { query, page }),

  // IPTV / M3U / EPG
  listM3uSources: () => invoke<M3uSource[]>("list_m3u_sources"),
  importM3uSource: (name: string, url: string, id?: string) =>
    invoke<number>("import_m3u_source", { id: id ?? null, name, url }),
  deleteM3uSource: (id: string) => invoke<void>("delete_m3u_source", { id }),
  queryChannels: (params: {
    sourceId?: string;
    groupName?: string;
    search?: string;
    includeHidden?: boolean;
    limit?: number;
  }) =>
    invoke<Channel[]>("query_channels", {
      sourceId: params.sourceId ?? null,
      groupName: params.groupName ?? null,
      search: params.search ?? null,
      includeHidden: params.includeHidden ?? false,
      limit: params.limit ?? 200,
    }),
  listChannelGroups: () => invoke<string[]>("list_channel_groups"),
  setChannelHidden: (id: string, hidden: boolean) => invoke<void>("set_channel_hidden", { id, hidden }),
  refreshEpg: (url: string) => invoke<number>("refresh_epg", { url }),
  getChannelEpg: (channelId: string) => invoke<EpgProgram[]>("get_channel_epg", { channelId }),

  // Stremio Addons
  listAddons: () => invoke<AddonRecord[]>("list_addons"),
  installAddon: (url: string) => invoke<AddonRecord>("install_addon", { url }),
  setAddonEnabled: (id: string, enabled: boolean) => invoke<void>("set_addon_enabled", { id, enabled }),
  setAddonPriority: (id: string, priority: number) => invoke<void>("set_addon_priority", { id, priority }),
  deleteAddon: (id: string) => invoke<void>("delete_addon", { id }),
  addonStreams: (contentType: string, id: string) =>
    invoke<StremioStream[]>("addon_streams", { contentType, id }),
  addonSubtitles: (contentType: string, id: string) =>
    invoke<StremioSubtitle[]>("addon_subtitles", { contentType, id }),
  fetchSubtitleVtt: (url: string) =>
    invoke<string>("fetch_subtitle_vtt", { url }),
  openExternalPlayer: (url: string) =>
    invoke<string>("open_external_player", { url }),
  addonSearch: (query: string) => invoke<StremioCatalogItem[]>("addon_search", { query }),

  // Real-Debrid
  debridUser: () => invoke<DebridUser>("debrid_user"),
  debridUnrestrict: (link: string) => invoke<DebridUnrestricted>("debrid_unrestrict", { link }),
  debridTorrents: () => invoke<DebridTorrent[]>("debrid_torrents"),
  debridAddMagnet: (magnet: string) => invoke<string>("debrid_add_magnet", { magnet }),

  // Discord
  discordSetActivity: (details: string, activityState: string) =>
    invoke<void>("discord_set_activity", { details, activityState }),
  discordClear: () => invoke<void>("discord_clear"),

  // Sync & Updater
  getSyncStatus: () => invoke<SyncStatus>("get_sync_status"),
  triggerSync: () => invoke<SyncStatus>("trigger_sync"),
  checkUpdates: (repoSlug?: string) =>
    invoke<UpdateCheckResult>("check_updates", { repoSlug: repoSlug ?? null }),
  downloadAndInstallUpdate: (assetUrl: string, assetName: string) =>
    invoke<string>("download_and_install_update", { assetUrl, assetName }),
  fetchLiveEvent: (repoSlug?: string) =>
    invoke<LiveEventConfig | null>("fetch_live_event", { repoSlug: repoSlug ?? null }),
  torrentStatus: () => invoke<TorrentEngineStatus>("torrent_status"),
  torrentPlay: (infoHash: string, fileIdx?: number, sources?: string[]) =>
    invoke<TorrentStreamResponse>("torrent_play", {
      infoHash,
      fileIdx: fileIdx ?? null,
      sources: sources ?? null,
    }),
  torrentList: () => invoke<TorrentItemInfo[]>("torrent_list"),
  torrentRemove: (id: number, deleteFiles = true) =>
    invoke<void>("torrent_remove", { id, deleteFiles }),
  torrentClearCache: () => invoke<number>("torrent_clear_cache"),
};
