pub mod commands;
pub mod db;
pub mod error;
pub mod services;

use commands::AppState;
use db::Database;
use services::discord::DiscordService;
use services::torrent::TorrentService;
use std::sync::Arc;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let app_data = app
                .path()
                .app_data_dir()
                .expect("failed to resolve app data directory");
            let db_path = app_data.join("bit_live.db");
            let database = Arc::new(Database::open(&db_path).expect("failed to initialize SQLite database"));
            let discord = DiscordService::new("1585678921993822210");
            let torrent = TorrentService::new(std::env::temp_dir().join("bit-live-p2p"));

            // Auto-load default iptv-org playlist on first launch in the background
            let db_for_boot = Arc::clone(&database);
            tauri::async_runtime::spawn(async move {
                if let Ok(existing) = db_for_boot.query_channels(None, None, None, true, true, 1) {
                    if existing.is_empty() {
                        let _ = services::iptv::refresh_m3u_source(
                            &db_for_boot,
                            "iptv-org-default",
                            "IPTV-org Global",
                            "https://iptv-org.github.io/iptv/index.m3u",
                        )
                        .await;
                    }
                }
            });

            app.manage(AppState {
                db: database,
                discord: Arc::new(discord),
                torrent: Arc::new(torrent),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_settings,
            commands::set_setting,
            commands::clear_cache,
            commands::export_backup,
            commands::import_backup,
            commands::list_favorites,
            commands::toggle_favorite,
            commands::list_watchlist,
            commands::toggle_watchlist,
            commands::save_progress,
            commands::list_progress,
            commands::list_history,
            commands::delete_history_item,
            commands::clear_history,
            commands::list_playlists,
            commands::create_playlist,
            commands::rename_playlist,
            commands::delete_playlist,
            commands::add_playlist_item,
            commands::list_playlist_items,
            commands::remove_playlist_item,
            commands::reorder_playlist_items,
            commands::reset_all_data,
            commands::add_search_query,
            commands::list_search_history,
            commands::clear_search_history,
            commands::tmdb_list,
            commands::tmdb_genres,
            commands::tmdb_detail,
            commands::tmdb_season,
            commands::tmdb_search,
            commands::list_m3u_sources,
            commands::import_m3u_source,
            commands::delete_m3u_source,
            commands::query_channels,
            commands::list_channel_groups,
            commands::set_channel_hidden,
            commands::refresh_epg,
            commands::get_channel_epg,
            commands::list_addons,
            commands::install_addon,
            commands::set_addon_enabled,
            commands::set_addon_priority,
            commands::delete_addon,
            commands::addon_streams,
            commands::addon_subtitles,
            commands::fetch_subtitle_vtt,
            commands::open_external_player,
            commands::addon_search,
            commands::debrid_user,
            commands::debrid_unrestrict,
            commands::debrid_torrents,
            commands::debrid_add_magnet,
            commands::discord_set_activity,
            commands::discord_clear,
            commands::get_sync_status,
            commands::trigger_sync,
            commands::check_updates,
            commands::download_and_install_update,
            commands::fetch_live_event,
            commands::torrent_status,
            commands::torrent_play,
            commands::torrent_list,
            commands::torrent_remove,
            commands::torrent_clear_cache,
        ])
        .run(tauri::generate_context!())
        .expect("error while running BIT LIVE");
}
