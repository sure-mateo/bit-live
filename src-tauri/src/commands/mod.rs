use crate::db::{
    AddonRecord, BackupData, Channel, Database, EpgProgram, HistoryItem, LibraryItem, M3uSource,
    Playlist, PlaylistItem, WatchProgress,
};
use crate::error::AppResult;
use crate::services::debrid::{self, DebridTorrent, DebridUnrestricted, DebridUser};
use crate::services::discord::DiscordService;
use crate::services::iptv;
use crate::services::stremio::{self, StremioCatalogItem, StremioStream, StremioSubtitle};
use crate::services::sync::{self, SyncStatus};
use crate::services::tmdb::{
    self, TmdbDetail, TmdbEpisode, TmdbGenre, TmdbListResponse,
};
use crate::services::torrent::{
    TorrentEngineStatus, TorrentItemInfo, TorrentService, TorrentStreamResponse,
};
use crate::services::updater::{self, LiveEventConfig, UpdateCheckResult};
use chrono::Utc;
use std::collections::HashMap;
use std::sync::Arc;
use tauri::State;
use uuid::Uuid;

pub struct AppState {
    pub db: Arc<Database>,
    pub discord: Arc<DiscordService>,
    pub torrent: Arc<TorrentService>,
}

// ---- Settings & Cache ----
#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> AppResult<HashMap<String, String>> {
    state.db.get_settings()
}

#[tauri::command]
pub fn set_setting(state: State<'_, AppState>, key: String, value: String) -> AppResult<()> {
    state.db.set_setting(&key, &value)?;
    if key == "discord_enabled" && value != "true" {
        state.discord.clear();
    }
    Ok(())
}

#[tauri::command]
pub fn clear_cache(state: State<'_, AppState>) -> AppResult<usize> {
    state.db.clear_cache()
}

#[tauri::command]
pub fn export_backup(state: State<'_, AppState>) -> AppResult<BackupData> {
    state.db.export_backup()
}

#[tauri::command]
pub fn import_backup(state: State<'_, AppState>, backup: BackupData) -> AppResult<()> {
    state.db.import_backup(&backup)
}

// ---- Library ----
#[tauri::command]
pub fn list_favorites(state: State<'_, AppState>) -> AppResult<Vec<LibraryItem>> {
    state.db.list_favorites()
}

#[tauri::command]
pub fn toggle_favorite(state: State<'_, AppState>, item: LibraryItem) -> AppResult<bool> {
    state.db.toggle_favorite(&item)
}

#[tauri::command]
pub fn list_watchlist(state: State<'_, AppState>) -> AppResult<Vec<LibraryItem>> {
    state.db.list_watchlist()
}

#[tauri::command]
pub fn toggle_watchlist(state: State<'_, AppState>, item: LibraryItem) -> AppResult<bool> {
    state.db.toggle_watchlist(&item)
}

#[tauri::command]
pub fn save_progress(state: State<'_, AppState>, progress: WatchProgress) -> AppResult<()> {
    state.db.save_progress(&progress)
}

#[tauri::command]
pub fn list_progress(state: State<'_, AppState>, limit: Option<i64>) -> AppResult<Vec<WatchProgress>> {
    state.db.list_progress(limit.unwrap_or(24))
}

#[tauri::command]
pub fn list_history(
    state: State<'_, AppState>,
    item_type: Option<String>,
    limit: Option<i64>,
) -> AppResult<Vec<HistoryItem>> {
    state.db.list_history(item_type.as_deref(), limit.unwrap_or(100))
}

#[tauri::command]
pub fn delete_history_item(state: State<'_, AppState>, id: String) -> AppResult<()> {
    state.db.delete_history_item(&id)
}

#[tauri::command]
pub fn clear_history(state: State<'_, AppState>) -> AppResult<()> {
    state.db.clear_history()
}

#[tauri::command]
pub fn list_playlists(state: State<'_, AppState>) -> AppResult<Vec<Playlist>> {
    state.db.list_playlists()
}

#[tauri::command]
pub fn create_playlist(
    state: State<'_, AppState>,
    name: String,
    description: Option<String>,
) -> AppResult<Playlist> {
    state.db.create_playlist(&name, description.as_deref())
}

#[tauri::command]
pub fn rename_playlist(state: State<'_, AppState>, id: String, name: String) -> AppResult<()> {
    state.db.rename_playlist(&id, &name)
}

#[tauri::command]
pub fn delete_playlist(state: State<'_, AppState>, id: String) -> AppResult<()> {
    state.db.delete_playlist(&id)
}

#[tauri::command]
pub fn add_playlist_item(state: State<'_, AppState>, item: PlaylistItem) -> AppResult<()> {
    state.db.add_playlist_item(&item)
}

#[tauri::command]
pub fn list_playlist_items(state: State<'_, AppState>, playlist_id: String) -> AppResult<Vec<PlaylistItem>> {
    state.db.list_playlist_items(&playlist_id)
}

#[tauri::command]
pub fn remove_playlist_item(state: State<'_, AppState>, item_id: String) -> AppResult<()> {
    state.db.remove_playlist_item(&item_id)
}

#[tauri::command]
pub fn reorder_playlist_items(
    state: State<'_, AppState>,
    playlist_id: String,
    ordered_ids: Vec<String>,
) -> AppResult<()> {
    state.db.reorder_playlist_items(&playlist_id, &ordered_ids)
}

#[tauri::command]
pub fn reset_all_data(state: State<'_, AppState>) -> AppResult<()> {
    state.db.reset_all_data()
}

// ---- Search history ----
#[tauri::command]
pub fn add_search_query(state: State<'_, AppState>, query: String) -> AppResult<()> {
    state.db.add_search_query(&query)
}

#[tauri::command]
pub fn list_search_history(state: State<'_, AppState>) -> AppResult<Vec<String>> {
    state.db.list_search_history()
}

#[tauri::command]
pub fn clear_search_history(state: State<'_, AppState>) -> AppResult<()> {
    state.db.clear_search_history()
}

// ---- TMDB ----
#[tauri::command]
pub async fn tmdb_list(
    state: State<'_, AppState>,
    endpoint: String,
    media_type: String,
    page: Option<i64>,
    sort_by: Option<String>,
    with_genres: Option<String>,
    year: Option<String>,
    with_original_language: Option<String>,
) -> AppResult<TmdbListResponse> {
    let mut extra = Vec::new();
    if let Some(s) = sort_by {
        if !s.is_empty() {
            extra.push(("sort_by", s));
        }
    }
    if let Some(g) = with_genres {
        if !g.is_empty() {
            extra.push(("with_genres", g));
        }
    }
    if let Some(y) = year {
        if !y.is_empty() {
            if media_type == "tv" {
                extra.push(("first_air_date_year", y));
            } else {
                extra.push(("primary_release_year", y));
            }
        }
    }
    if let Some(lang) = with_original_language {
        if !lang.is_empty() {
            extra.push(("with_original_language", lang));
        }
    }
    tmdb::fetch_list(&state.db, &endpoint, &media_type, page.unwrap_or(1), &extra).await
}

#[tauri::command]
pub async fn tmdb_genres(state: State<'_, AppState>, media_type: String) -> AppResult<Vec<TmdbGenre>> {
    tmdb::fetch_genres(&state.db, &media_type).await
}

#[tauri::command]
pub async fn tmdb_detail(state: State<'_, AppState>, media_type: String, id: i64) -> AppResult<TmdbDetail> {
    tmdb::fetch_detail(&state.db, &media_type, id).await
}

#[tauri::command]
pub async fn tmdb_season(
    state: State<'_, AppState>,
    tv_id: i64,
    season_number: i64,
) -> AppResult<Vec<TmdbEpisode>> {
    tmdb::fetch_season(&state.db, tv_id, season_number).await
}

#[tauri::command]
pub async fn tmdb_search(
    state: State<'_, AppState>,
    query: String,
    page: Option<i64>,
) -> AppResult<TmdbListResponse> {
    tmdb::search_multi(&state.db, &query, page.unwrap_or(1)).await
}

// ---- IPTV / M3U / EPG ----
#[tauri::command]
pub fn list_m3u_sources(state: State<'_, AppState>) -> AppResult<Vec<M3uSource>> {
    state.db.list_m3u_sources()
}

#[tauri::command]
pub async fn import_m3u_source(
    state: State<'_, AppState>,
    id: Option<String>,
    name: String,
    url: String,
) -> AppResult<usize> {
    let sid = id.unwrap_or_else(|| Uuid::new_v4().to_string());
    iptv::refresh_m3u_source(&state.db, &sid, &name, &url).await
}

#[tauri::command]
pub fn delete_m3u_source(state: State<'_, AppState>, id: String) -> AppResult<()> {
    state.db.delete_m3u_source(&id)
}

#[tauri::command]
pub fn query_channels(
    state: State<'_, AppState>,
    source_id: Option<String>,
    group_name: Option<String>,
    search: Option<String>,
    include_hidden: Option<bool>,
    limit: Option<i64>,
) -> AppResult<Vec<Channel>> {
    let include_arabic = state.db.get_setting("show_arabic_channels")?.as_deref() == Some("true");
    state.db.query_channels(
        source_id.as_deref(),
        group_name.as_deref(),
        search.as_deref(),
        include_arabic,
        include_hidden.unwrap_or(false),
        limit.unwrap_or(200),
    )
}

#[tauri::command]
pub fn list_channel_groups(state: State<'_, AppState>) -> AppResult<Vec<String>> {
    let include_arabic = state.db.get_setting("show_arabic_channels")?.as_deref() == Some("true");
    state.db.list_channel_groups(include_arabic)
}

#[tauri::command]
pub fn set_channel_hidden(state: State<'_, AppState>, id: String, hidden: bool) -> AppResult<()> {
    state.db.set_channel_hidden(&id, hidden)
}

#[tauri::command]
pub async fn refresh_epg(state: State<'_, AppState>, url: String) -> AppResult<usize> {
    iptv::refresh_epg_url(&state.db, &url).await
}

#[tauri::command]
pub fn get_channel_epg(state: State<'_, AppState>, channel_id: String) -> AppResult<Vec<EpgProgram>> {
    let now = Utc::now().format("%Y-%m-%dT%H:%M:%SZ").to_string();
    state.db.get_epg_for_channel(&channel_id, &now)
}

// ---- Stremio Addons ----
#[tauri::command]
pub fn list_addons(state: State<'_, AppState>) -> AppResult<Vec<AddonRecord>> {
    state.db.list_addons()
}

#[tauri::command]
pub async fn install_addon(state: State<'_, AppState>, url: String) -> AppResult<AddonRecord> {
    stremio::install_addon(&state.db, &url).await
}

#[tauri::command]
pub fn set_addon_enabled(state: State<'_, AppState>, id: String, enabled: bool) -> AppResult<()> {
    state.db.set_addon_enabled(&id, enabled)
}

#[tauri::command]
pub fn set_addon_priority(state: State<'_, AppState>, id: String, priority: i64) -> AppResult<()> {
    state.db.set_addon_priority(&id, priority)
}

#[tauri::command]
pub fn delete_addon(state: State<'_, AppState>, id: String) -> AppResult<()> {
    state.db.delete_addon(&id)
}

#[tauri::command]
pub async fn addon_streams(
    state: State<'_, AppState>,
    content_type: String,
    id: String,
) -> AppResult<Vec<StremioStream>> {
    stremio::fetch_streams(&state.db, &content_type, &id).await
}

#[tauri::command]
pub async fn addon_subtitles(
    state: State<'_, AppState>,
    content_type: String,
    id: String,
) -> AppResult<Vec<StremioSubtitle>> {
    stremio::fetch_subtitles(&state.db, &content_type, &id).await
}

#[tauri::command]
pub async fn fetch_subtitle_vtt(
    state: State<'_, AppState>,
    url: String,
) -> AppResult<String> {
    stremio::fetch_subtitle_vtt(&state.db, &url).await
}

#[tauri::command]
pub fn open_external_player(url: String) -> AppResult<String> {
    #[cfg(target_os = "windows")]
    {
        let candidates = [
            ("mpv", "mpv"),
            ("mpv", r"C:\Program Files\mpv\mpv.exe"),
            ("VLC", r"C:\Program Files\VideoLAN\VLC\vlc.exe"),
            ("VLC", r"C:\Program Files (x86)\VideoLAN\VLC\vlc.exe"),
        ];
        for (name, bin) in candidates {
            let exists = bin == "mpv" || std::path::Path::new(bin).exists();
            if exists && std::process::Command::new(bin).arg(&url).spawn().is_ok() {
                return Ok(format!("Opened in {}", name));
            }
        }
        let _ = std::process::Command::new("cmd")
            .args(["/C", "start", "", &url])
            .spawn();
        return Ok("Opened in default system player".into());
    }
    #[cfg(target_os = "macos")]
    {
        for (name, app) in [("IINA", "IINA"), ("VLC", "VLC"), ("mpv", "mpv")] {
            if std::process::Command::new("open")
                .args(["-a", app, &url])
                .spawn()
                .is_ok()
            {
                return Ok(format!("Opened in {}", name));
            }
        }
        let _ = std::process::Command::new("open").arg(&url).spawn();
        return Ok("Opened in default player".into());
    }
    #[cfg(target_os = "linux")]
    {
        for bin in ["mpv", "vlc", "xdg-open"] {
            if std::process::Command::new(bin).arg(&url).spawn().is_ok() {
                return Ok(format!("Opened in {}", bin));
            }
        }
        return Ok("No external player found".into());
    }
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        let _ = url;
        Err(crate::error::AppError::NotConfigured(
            "External desktop player is not available on mobile.".into(),
        ))
    }
}

#[tauri::command]
pub async fn addon_search(state: State<'_, AppState>, query: String) -> AppResult<Vec<StremioCatalogItem>> {
    stremio::search_addons(&state.db, &query).await
}

// ---- Real-Debrid ----
#[tauri::command]
pub async fn debrid_user(state: State<'_, AppState>) -> AppResult<DebridUser> {
    debrid::get_user(&state.db).await
}

#[tauri::command]
pub async fn debrid_unrestrict(state: State<'_, AppState>, link: String) -> AppResult<DebridUnrestricted> {
    debrid::unrestrict_link(&state.db, &link).await
}

#[tauri::command]
pub async fn debrid_torrents(state: State<'_, AppState>) -> AppResult<Vec<DebridTorrent>> {
    debrid::list_torrents(&state.db).await
}

#[tauri::command]
pub async fn debrid_add_magnet(state: State<'_, AppState>, magnet: String) -> AppResult<String> {
    debrid::add_magnet(&state.db, &magnet).await
}

// ---- Discord Rich Presence ----
#[tauri::command]
pub fn discord_set_activity(
    state: State<'_, AppState>,
    details: String,
    activity_state: String,
) -> AppResult<()> {
    let enabled = state.db.get_setting("discord_enabled")?.as_deref() == Some("true");
    if !enabled {
        return Ok(());
    }
    let client_id = state
        .db
        .get_setting("discord_client_id")?
        .unwrap_or_default();
    let _ = state.discord.set_activity_with_id(&client_id, &details, &activity_state);
    Ok(())
}

#[tauri::command]
pub fn discord_clear(state: State<'_, AppState>) -> AppResult<()> {
    state.discord.clear();
    Ok(())
}

// ---- Sync & Updater ----
#[tauri::command]
pub fn get_sync_status(state: State<'_, AppState>) -> AppResult<SyncStatus> {
    sync::get_sync_status(&state.db)
}

#[tauri::command]
pub async fn trigger_sync(state: State<'_, AppState>) -> AppResult<SyncStatus> {
    sync::trigger_sync(&state.db).await
}

#[tauri::command]
pub async fn check_updates(
    state: State<'_, AppState>,
    repo_slug: Option<String>,
) -> AppResult<UpdateCheckResult> {
    updater::check_updates(&state.db, repo_slug.as_deref()).await
}

#[tauri::command]
pub async fn download_and_install_update(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    asset_url: String,
    asset_name: String,
) -> AppResult<String> {
    updater::download_and_install_update(&app, &state.db, &asset_url, &asset_name).await
}

#[tauri::command]
pub async fn fetch_live_event(
    state: State<'_, AppState>,
    repo_slug: Option<String>,
) -> AppResult<Option<LiveEventConfig>> {
    updater::fetch_live_event(&state.db, repo_slug.as_deref()).await
}

// ---- Local P2P Torrent Streaming Engine (Stremio-style) ----
#[tauri::command]
pub async fn torrent_status(state: State<'_, AppState>) -> AppResult<TorrentEngineStatus> {
    Ok(state.torrent.status().await)
}

#[tauri::command]
pub async fn torrent_play(
    state: State<'_, AppState>,
    info_hash: String,
    file_idx: Option<usize>,
    sources: Option<Vec<String>>,
) -> AppResult<TorrentStreamResponse> {
    let enabled = state.db.get_setting("p2p_enabled")?.as_deref() != Some("false");
    if !enabled {
        return Err(crate::error::AppError::NotConfigured(
            "Local P2P streaming engine is disabled. Enable it in Settings → Player.".into(),
        ));
    }
    state.torrent.play_magnet(&info_hash, file_idx, sources).await
}

#[tauri::command]
pub async fn torrent_list(state: State<'_, AppState>) -> AppResult<Vec<TorrentItemInfo>> {
    Ok(state.torrent.list_torrents().await)
}

#[tauri::command]
pub async fn torrent_remove(
    state: State<'_, AppState>,
    id: usize,
    delete_files: Option<bool>,
) -> AppResult<()> {
    state.torrent.remove_torrent(id, delete_files.unwrap_or(true)).await
}

#[tauri::command]
pub async fn torrent_clear_cache(state: State<'_, AppState>) -> AppResult<u64> {
    state.torrent.clear_cache().await
}
