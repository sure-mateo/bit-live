use crate::error::AppResult;
use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::Path;
use std::sync::Mutex;
use uuid::Uuid;

pub struct Database {
    conn: Mutex<Connection>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LibraryItem {
    pub id: String,
    pub item_type: String, // "movie" | "series" | "channel"
    pub external_id: String,
    pub title: String,
    pub poster_url: Option<String>,
    pub backdrop_url: Option<String>,
    pub subtitle: Option<String>,
    pub rating: Option<f64>,
    pub year: Option<String>,
    pub priority: Option<i64>,
    pub added_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HistoryItem {
    pub id: String,
    pub item_type: String,
    pub external_id: String,
    pub title: String,
    pub poster_url: Option<String>,
    pub season: Option<i64>,
    pub episode: Option<i64>,
    pub position_secs: f64,
    pub duration_secs: f64,
    pub watched_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WatchProgress {
    pub key: String, // e.g. "movie:123" or "series:456:s1:e2"
    pub item_type: String,
    pub external_id: String,
    pub title: String,
    pub poster_url: Option<String>,
    pub season: Option<i64>,
    pub episode: Option<i64>,
    pub position_secs: f64,
    pub duration_secs: f64,
    pub completed: bool,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Playlist {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub item_count: i64,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlaylistItem {
    pub id: String,
    pub playlist_id: String,
    pub item_type: String,
    pub external_id: String,
    pub title: String,
    pub poster_url: Option<String>,
    pub sort_order: i64,
    pub added_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct M3uSource {
    pub id: String,
    pub name: String,
    pub url: String,
    pub enabled: bool,
    pub channel_count: i64,
    pub last_updated: Option<String>,
    pub last_error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Channel {
    pub id: String,
    pub source_id: String,
    pub tvg_id: Option<String>,
    pub name: String,
    pub stream_url: String,
    pub logo_url: Option<String>,
    pub group_name: String,
    pub is_arabic: bool,
    pub hidden: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EpgProgram {
    pub channel_id: String,
    pub title: String,
    pub description: Option<String>,
    pub start_time: String,
    pub end_time: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AddonRecord {
    pub id: String,
    pub name: String,
    pub transport_url: String,
    pub version: String,
    pub description: Option<String>,
    pub logo: Option<String>,
    pub manifest_json: String,
    pub enabled: bool,
    pub priority: i64,
    pub last_updated: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BackupData {
    pub version: i32,
    pub exported_at: String,
    pub settings: HashMap<String, String>,
    pub favorites: Vec<LibraryItem>,
    pub watchlist: Vec<LibraryItem>,
    pub history: Vec<HistoryItem>,
    pub progress: Vec<WatchProgress>,
    pub playlists: Vec<Playlist>,
    pub playlist_items: Vec<PlaylistItem>,
    pub m3u_sources: Vec<M3uSource>,
    pub addons: Vec<AddonRecord>,
}

impl Database {
    pub fn open(path: &Path) -> AppResult<Self> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let conn = Connection::open(path)?;
        conn.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA foreign_keys = ON;
             PRAGMA synchronous = NORMAL;",
        )?;
        let db = Self {
            conn: Mutex::new(conn),
        };
        db.migrate()?;
        Ok(db)
    }

    #[cfg(test)]
    pub fn open_in_memory() -> AppResult<Self> {
        let conn = Connection::open_in_memory()?;
        conn.execute_batch("PRAGMA foreign_keys = ON;")?;
        let db = Self {
            conn: Mutex::new(conn),
        };
        db.migrate()?;
        Ok(db)
    }

    fn migrate(&self) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS favorites (
                id TEXT PRIMARY KEY,
                item_type TEXT NOT NULL,
                external_id TEXT NOT NULL,
                title TEXT NOT NULL,
                poster_url TEXT,
                backdrop_url TEXT,
                subtitle TEXT,
                rating REAL,
                year TEXT,
                added_at TEXT NOT NULL,
                UNIQUE(item_type, external_id)
            );

            CREATE TABLE IF NOT EXISTS watchlist (
                id TEXT PRIMARY KEY,
                item_type TEXT NOT NULL,
                external_id TEXT NOT NULL,
                title TEXT NOT NULL,
                poster_url TEXT,
                backdrop_url TEXT,
                subtitle TEXT,
                rating REAL,
                year TEXT,
                priority INTEGER NOT NULL DEFAULT 0,
                added_at TEXT NOT NULL,
                UNIQUE(item_type, external_id)
            );

            CREATE TABLE IF NOT EXISTS history (
                id TEXT PRIMARY KEY,
                item_type TEXT NOT NULL,
                external_id TEXT NOT NULL,
                title TEXT NOT NULL,
                poster_url TEXT,
                season INTEGER,
                episode INTEGER,
                position_secs REAL NOT NULL DEFAULT 0,
                duration_secs REAL NOT NULL DEFAULT 0,
                watched_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_history_watched ON history(watched_at DESC);

            CREATE TABLE IF NOT EXISTS watch_progress (
                key TEXT PRIMARY KEY,
                item_type TEXT NOT NULL,
                external_id TEXT NOT NULL,
                title TEXT NOT NULL,
                poster_url TEXT,
                season INTEGER,
                episode INTEGER,
                position_secs REAL NOT NULL DEFAULT 0,
                duration_secs REAL NOT NULL DEFAULT 0,
                completed INTEGER NOT NULL DEFAULT 0,
                updated_at TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_progress_updated ON watch_progress(updated_at DESC);

            CREATE TABLE IF NOT EXISTS playlists (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                description TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS playlist_items (
                id TEXT PRIMARY KEY,
                playlist_id TEXT NOT NULL,
                item_type TEXT NOT NULL,
                external_id TEXT NOT NULL,
                title TEXT NOT NULL,
                poster_url TEXT,
                sort_order INTEGER NOT NULL DEFAULT 0,
                added_at TEXT NOT NULL,
                FOREIGN KEY(playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
                UNIQUE(playlist_id, item_type, external_id)
            );

            CREATE TABLE IF NOT EXISTS m3u_sources (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                url TEXT NOT NULL,
                enabled INTEGER NOT NULL DEFAULT 1,
                last_updated TEXT,
                last_error TEXT
            );

            CREATE TABLE IF NOT EXISTS channels (
                id TEXT PRIMARY KEY,
                source_id TEXT NOT NULL,
                tvg_id TEXT,
                name TEXT NOT NULL,
                stream_url TEXT NOT NULL,
                logo_url TEXT,
                group_name TEXT NOT NULL DEFAULT 'General',
                is_arabic INTEGER NOT NULL DEFAULT 0,
                hidden INTEGER NOT NULL DEFAULT 0,
                FOREIGN KEY(source_id) REFERENCES m3u_sources(id) ON DELETE CASCADE
            );
            CREATE INDEX IF NOT EXISTS idx_channels_source ON channels(source_id);
            CREATE INDEX IF NOT EXISTS idx_channels_group ON channels(group_name);
            CREATE INDEX IF NOT EXISTS idx_channels_name ON channels(name);

            CREATE TABLE IF NOT EXISTS epg_programs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                channel_id TEXT NOT NULL,
                title TEXT NOT NULL,
                description TEXT,
                start_time TEXT NOT NULL,
                end_time TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_epg_lookup ON epg_programs(channel_id, start_time, end_time);

            CREATE TABLE IF NOT EXISTS addons (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                transport_url TEXT NOT NULL UNIQUE,
                version TEXT NOT NULL DEFAULT '1.0.0',
                description TEXT,
                logo TEXT,
                manifest_json TEXT NOT NULL,
                enabled INTEGER NOT NULL DEFAULT 1,
                priority INTEGER NOT NULL DEFAULT 0,
                last_updated TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS search_history (
                query TEXT PRIMARY KEY,
                searched_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS api_cache (
                cache_key TEXT PRIMARY KEY,
                payload TEXT NOT NULL,
                expires_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sync_queue (
                id TEXT PRIMARY KEY,
                entity TEXT NOT NULL,
                action TEXT NOT NULL,
                payload TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            ",
        )?;

        // Seed sensible defaults if absent
        let defaults = [
            ("language", "en"),
            ("region", "US"),
            ("theme", "dark"),
            ("ui_lite", "auto"),
            ("ui_lite_auto", "true"),
            ("show_arabic_channels", "false"),
            ("player_default_speed", "1"),
            ("player_skip_intro", "false"),
            ("player_auto_next", "true"),
            ("p2p_enabled", "true"),
            ("network_timeout_secs", "20"),
            ("update_channel", "stable"),
            ("discord_enabled", "true"),
            ("discord_client_id", "1585678921993822210"),
            ("scrollbar_side", "right"),
            ("live_events_enabled", "true"),
            ("github_repo", "sure-mateo/bit-live"),
            ("sync_enabled", "false"),
            ("sync_conflict_strategy", "newest"),
        ];
        let now = Utc::now().to_rfc3339();
        for (k, v) in defaults {
            conn.execute(
                "INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?1, ?2, ?3)",
                params![k, v, now],
            )?;
        }
        // Seed official iptv-org playlist so Live TV works out of the box (Arabic stays hidden unless toggled in Settings)
        conn.execute(
            "INSERT OR IGNORE INTO m3u_sources (id, name, url, enabled) VALUES (?1, ?2, ?3, 1)",
            params!["iptv-org-default", "IPTV-org Global", "https://iptv-org.github.io/iptv/index.m3u"],
        )?;
        Ok(())
    }

    // ---- Settings ----
    pub fn get_settings(&self) -> AppResult<HashMap<String, String>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare("SELECT key, value FROM settings")?;
        let rows = stmt.query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))?;
        let mut map = HashMap::new();
        for row in rows {
            let (k, v) = row?;
            map.insert(k, v);
        }
        Ok(map)
    }

    pub fn get_setting(&self, key: &str) -> AppResult<Option<String>> {
        let conn = self.conn.lock().unwrap();
        let val = conn
            .query_row("SELECT value FROM settings WHERE key = ?1", params![key], |r| r.get(0))
            .optional()?;
        Ok(val)
    }

    pub fn set_setting(&self, key: &str, value: &str) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO settings (key, value, updated_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
            params![key, value, now],
        )?;
        Ok(())
    }

    // ---- Cache ----
    pub fn cache_get(&self, key: &str) -> AppResult<Option<String>> {
        let conn = self.conn.lock().unwrap();
        let now = Utc::now().timestamp();
        let val = conn
            .query_row(
                "SELECT payload FROM api_cache WHERE cache_key = ?1 AND expires_at > ?2",
                params![key, now],
                |r| r.get(0),
            )
            .optional()?;
        Ok(val)
    }

    pub fn cache_set(&self, key: &str, payload: &str, ttl_secs: i64) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        let expires = Utc::now().timestamp() + ttl_secs;
        conn.execute(
            "INSERT INTO api_cache (cache_key, payload, expires_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(cache_key) DO UPDATE SET payload = excluded.payload, expires_at = excluded.expires_at",
            params![key, payload, expires],
        )?;
        Ok(())
    }

    pub fn clear_cache(&self) -> AppResult<usize> {
        let conn = self.conn.lock().unwrap();
        let deleted = conn.execute("DELETE FROM api_cache", [])?;
        Ok(deleted)
    }

    // ---- Favorites ----
    pub fn list_favorites(&self) -> AppResult<Vec<LibraryItem>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, item_type, external_id, title, poster_url, backdrop_url, subtitle, rating, year, added_at
             FROM favorites ORDER BY added_at DESC",
        )?;
        let rows = stmt.query_map([], |r| {
            Ok(LibraryItem {
                id: r.get(0)?,
                item_type: r.get(1)?,
                external_id: r.get(2)?,
                title: r.get(3)?,
                poster_url: r.get(4)?,
                backdrop_url: r.get(5)?,
                subtitle: r.get(6)?,
                rating: r.get(7)?,
                year: r.get(8)?,
                priority: None,
                added_at: r.get(9)?,
            })
        })?;
        let mut items = Vec::new();
        for row in rows {
            items.push(row?);
        }
        Ok(items)
    }

    pub fn toggle_favorite(&self, item: &LibraryItem) -> AppResult<bool> {
        let conn = self.conn.lock().unwrap();
        let existing: Option<String> = conn
            .query_row(
                "SELECT id FROM favorites WHERE item_type = ?1 AND external_id = ?2",
                params![item.item_type, item.external_id],
                |r| r.get(0),
            )
            .optional()?;
        if let Some(id) = existing {
            conn.execute("DELETE FROM favorites WHERE id = ?1", params![id])?;
            Ok(false)
        } else {
            let now = Utc::now().to_rfc3339();
            conn.execute(
                "INSERT INTO favorites (id, item_type, external_id, title, poster_url, backdrop_url, subtitle, rating, year, added_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
                params![
                    Uuid::new_v4().to_string(),
                    item.item_type,
                    item.external_id,
                    item.title,
                    item.poster_url,
                    item.backdrop_url,
                    item.subtitle,
                    item.rating,
                    item.year,
                    now
                ],
            )?;
            Ok(true)
        }
    }

    // ---- Watchlist ----
    pub fn list_watchlist(&self) -> AppResult<Vec<LibraryItem>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, item_type, external_id, title, poster_url, backdrop_url, subtitle, rating, year, priority, added_at
             FROM watchlist ORDER BY priority DESC, added_at DESC",
        )?;
        let rows = stmt.query_map([], |r| {
            Ok(LibraryItem {
                id: r.get(0)?,
                item_type: r.get(1)?,
                external_id: r.get(2)?,
                title: r.get(3)?,
                poster_url: r.get(4)?,
                backdrop_url: r.get(5)?,
                subtitle: r.get(6)?,
                rating: r.get(7)?,
                year: r.get(8)?,
                priority: Some(r.get(9)?),
                added_at: r.get(10)?,
            })
        })?;
        let mut items = Vec::new();
        for row in rows {
            items.push(row?);
        }
        Ok(items)
    }

    pub fn toggle_watchlist(&self, item: &LibraryItem) -> AppResult<bool> {
        let conn = self.conn.lock().unwrap();
        let existing: Option<String> = conn
            .query_row(
                "SELECT id FROM watchlist WHERE item_type = ?1 AND external_id = ?2",
                params![item.item_type, item.external_id],
                |r| r.get(0),
            )
            .optional()?;
        if let Some(id) = existing {
            conn.execute("DELETE FROM watchlist WHERE id = ?1", params![id])?;
            Ok(false)
        } else {
            let now = Utc::now().to_rfc3339();
            conn.execute(
                "INSERT INTO watchlist (id, item_type, external_id, title, poster_url, backdrop_url, subtitle, rating, year, priority, added_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
                params![
                    Uuid::new_v4().to_string(),
                    item.item_type,
                    item.external_id,
                    item.title,
                    item.poster_url,
                    item.backdrop_url,
                    item.subtitle,
                    item.rating,
                    item.year,
                    item.priority.unwrap_or(0),
                    now
                ],
            )?;
            Ok(true)
        }
    }

    // ---- Progress & History ----
    pub fn save_progress(&self, p: &WatchProgress) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO watch_progress (key, item_type, external_id, title, poster_url, season, episode, position_secs, duration_secs, completed, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
             ON CONFLICT(key) DO UPDATE SET
               position_secs = excluded.position_secs,
               duration_secs = excluded.duration_secs,
               completed = excluded.completed,
               updated_at = excluded.updated_at",
            params![
                p.key,
                p.item_type,
                p.external_id,
                p.title,
                p.poster_url,
                p.season,
                p.episode,
                p.position_secs,
                p.duration_secs,
                if p.completed { 1 } else { 0 },
                now
            ],
        )?;
        conn.execute(
            "INSERT INTO history (id, item_type, external_id, title, poster_url, season, episode, position_secs, duration_secs, watched_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            params![
                Uuid::new_v4().to_string(),
                p.item_type,
                p.external_id,
                p.title,
                p.poster_url,
                p.season,
                p.episode,
                p.position_secs,
                p.duration_secs,
                now
            ],
        )?;
        Ok(())
    }

    pub fn list_progress(&self, limit: i64) -> AppResult<Vec<WatchProgress>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT key, item_type, external_id, title, poster_url, season, episode, position_secs, duration_secs, completed, updated_at
             FROM watch_progress ORDER BY updated_at DESC LIMIT ?1",
        )?;
        let rows = stmt.query_map(params![limit], |r| {
            Ok(WatchProgress {
                key: r.get(0)?,
                item_type: r.get(1)?,
                external_id: r.get(2)?,
                title: r.get(3)?,
                poster_url: r.get(4)?,
                season: r.get(5)?,
                episode: r.get(6)?,
                position_secs: r.get(7)?,
                duration_secs: r.get(8)?,
                completed: r.get::<_, i64>(9)? != 0,
                updated_at: r.get(10)?,
            })
        })?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn list_history(&self, item_type: Option<&str>, limit: i64) -> AppResult<Vec<HistoryItem>> {
        let conn = self.conn.lock().unwrap();
        let mut out = Vec::new();
        if let Some(t) = item_type {
            let mut stmt = conn.prepare(
                "SELECT id, item_type, external_id, title, poster_url, season, episode, position_secs, duration_secs, watched_at
                 FROM history WHERE item_type = ?1 ORDER BY watched_at DESC LIMIT ?2",
            )?;
            let rows = stmt.query_map(params![t, limit], Self::map_history)?;
            for row in rows {
                out.push(row?);
            }
        } else {
            let mut stmt = conn.prepare(
                "SELECT id, item_type, external_id, title, poster_url, season, episode, position_secs, duration_secs, watched_at
                 FROM history ORDER BY watched_at DESC LIMIT ?1",
            )?;
            let rows = stmt.query_map(params![limit], Self::map_history)?;
            for row in rows {
                out.push(row?);
            }
        }
        Ok(out)
    }

    fn map_history(r: &rusqlite::Row<'_>) -> rusqlite::Result<HistoryItem> {
        Ok(HistoryItem {
            id: r.get(0)?,
            item_type: r.get(1)?,
            external_id: r.get(2)?,
            title: r.get(3)?,
            poster_url: r.get(4)?,
            season: r.get(5)?,
            episode: r.get(6)?,
            position_secs: r.get(7)?,
            duration_secs: r.get(8)?,
            watched_at: r.get(9)?,
        })
    }

    pub fn delete_history_item(&self, id: &str) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM history WHERE id = ?1", params![id])?;
        Ok(())
    }

    pub fn clear_history(&self) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM history", [])?;
        Ok(())
    }

    // ---- Playlists ----
    pub fn list_playlists(&self) -> AppResult<Vec<Playlist>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT p.id, p.name, p.description, COUNT(i.id), p.created_at, p.updated_at
             FROM playlists p LEFT JOIN playlist_items i ON i.playlist_id = p.id
             GROUP BY p.id ORDER BY p.updated_at DESC",
        )?;
        let rows = stmt.query_map([], |r| {
            Ok(Playlist {
                id: r.get(0)?,
                name: r.get(1)?,
                description: r.get(2)?,
                item_count: r.get(3)?,
                created_at: r.get(4)?,
                updated_at: r.get(5)?,
            })
        })?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn create_playlist(&self, name: &str, description: Option<&str>) -> AppResult<Playlist> {
        let conn = self.conn.lock().unwrap();
        let id = Uuid::new_v4().to_string();
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO playlists (id, name, description, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![id, name, description, now, now],
        )?;
        Ok(Playlist {
            id,
            name: name.to_string(),
            description: description.map(|s| s.to_string()),
            item_count: 0,
            created_at: now.clone(),
            updated_at: now,
        })
    }

    pub fn rename_playlist(&self, id: &str, name: &str) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "UPDATE playlists SET name = ?1, updated_at = ?2 WHERE id = ?3",
            params![name, now, id],
        )?;
        Ok(())
    }

    pub fn delete_playlist(&self, id: &str) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM playlists WHERE id = ?1", params![id])?;
        Ok(())
    }

    pub fn add_playlist_item(&self, item: &PlaylistItem) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        let now = Utc::now().to_rfc3339();
        let max_order: i64 = conn.query_row(
            "SELECT COALESCE(MAX(sort_order), -1) FROM playlist_items WHERE playlist_id = ?1",
            params![item.playlist_id],
            |r| r.get(0),
        )?;
        conn.execute(
            "INSERT OR IGNORE INTO playlist_items (id, playlist_id, item_type, external_id, title, poster_url, sort_order, added_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                Uuid::new_v4().to_string(),
                item.playlist_id,
                item.item_type,
                item.external_id,
                item.title,
                item.poster_url,
                max_order + 1,
                now
            ],
        )?;
        conn.execute(
            "UPDATE playlists SET updated_at = ?1 WHERE id = ?2",
            params![now, item.playlist_id],
        )?;
        Ok(())
    }

    pub fn list_playlist_items(&self, playlist_id: &str) -> AppResult<Vec<PlaylistItem>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, playlist_id, item_type, external_id, title, poster_url, sort_order, added_at
             FROM playlist_items WHERE playlist_id = ?1 ORDER BY sort_order ASC",
        )?;
        let rows = stmt.query_map(params![playlist_id], |r| {
            Ok(PlaylistItem {
                id: r.get(0)?,
                playlist_id: r.get(1)?,
                item_type: r.get(2)?,
                external_id: r.get(3)?,
                title: r.get(4)?,
                poster_url: r.get(5)?,
                sort_order: r.get(6)?,
                added_at: r.get(7)?,
            })
        })?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn remove_playlist_item(&self, item_id: &str) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM playlist_items WHERE id = ?1", params![item_id])?;
        Ok(())
    }

    pub fn reorder_playlist_items(&self, playlist_id: &str, ordered_ids: &[String]) -> AppResult<()> {
        let mut conn = self.conn.lock().unwrap();
        let tx = conn.transaction()?;
        for (idx, item_id) in ordered_ids.iter().enumerate() {
            tx.execute(
                "UPDATE playlist_items SET sort_order = ?1 WHERE id = ?2 AND playlist_id = ?3",
                params![idx as i64, item_id, playlist_id],
            )?;
        }
        let now = Utc::now().to_rfc3339();
        tx.execute(
            "UPDATE playlists SET updated_at = ?1 WHERE id = ?2",
            params![now, playlist_id],
        )?;
        tx.commit()?;
        Ok(())
    }

    // ---- M3U Sources & Channels ----
    pub fn list_m3u_sources(&self) -> AppResult<Vec<M3uSource>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT s.id, s.name, s.url, s.enabled, COUNT(c.id), s.last_updated, s.last_error
             FROM m3u_sources s LEFT JOIN channels c ON c.source_id = s.id
             GROUP BY s.id ORDER BY s.name ASC",
        )?;
        let rows = stmt.query_map([], |r| {
            Ok(M3uSource {
                id: r.get(0)?,
                name: r.get(1)?,
                url: r.get(2)?,
                enabled: r.get::<_, i64>(3)? != 0,
                channel_count: r.get(4)?,
                last_updated: r.get(5)?,
                last_error: r.get(6)?,
            })
        })?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn upsert_m3u_source(&self, id: &str, name: &str, url: &str) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO m3u_sources (id, name, url, enabled) VALUES (?1, ?2, ?3, 1)
             ON CONFLICT(id) DO UPDATE SET name = excluded.name, url = excluded.url",
            params![id, name, url],
        )?;
        Ok(())
    }

    pub fn delete_m3u_source(&self, id: &str) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM m3u_sources WHERE id = ?1", params![id])?;
        Ok(())
    }

    pub fn replace_channels(&self, source_id: &str, channels: &[Channel], err: Option<&str>) -> AppResult<()> {
        let mut conn = self.conn.lock().unwrap();
        let tx = conn.transaction()?;
        let now = Utc::now().to_rfc3339();
        if let Some(e) = err {
            tx.execute(
                "UPDATE m3u_sources SET last_error = ?1, last_updated = ?2 WHERE id = ?3",
                params![e, now, source_id],
            )?;
        } else {
            tx.execute("DELETE FROM channels WHERE source_id = ?1", params![source_id])?;
            for ch in channels {
                tx.execute(
                    "INSERT INTO channels (id, source_id, tvg_id, name, stream_url, logo_url, group_name, is_arabic, hidden)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                    params![
                        ch.id,
                        source_id,
                        ch.tvg_id,
                        ch.name,
                        ch.stream_url,
                        ch.logo_url,
                        ch.group_name,
                        if ch.is_arabic { 1 } else { 0 },
                        if ch.hidden { 1 } else { 0 },
                    ],
                )?;
            }
            tx.execute(
                "UPDATE m3u_sources SET last_error = NULL, last_updated = ?1 WHERE id = ?2",
                params![now, source_id],
            )?;
        }
        tx.commit()?;
        Ok(())
    }

    pub fn query_channels(
        &self,
        source_id: Option<&str>,
        group_name: Option<&str>,
        search: Option<&str>,
        include_arabic: bool,
        include_hidden: bool,
        limit: i64,
    ) -> AppResult<Vec<Channel>> {
        let conn = self.conn.lock().unwrap();
        let mut sql = String::from(
            "SELECT id, source_id, tvg_id, name, stream_url, logo_url, group_name, is_arabic, hidden
             FROM channels WHERE 1=1",
        );
        let mut binds: Vec<Box<dyn rusqlite::ToSql>> = Vec::new();
        if let Some(sid) = source_id {
            sql.push_str(" AND source_id = ?");
            binds.push(Box::new(sid.to_string()));
        }
        if let Some(g) = group_name {
            if !g.is_empty() && g != "All" {
                sql.push_str(" AND group_name = ?");
                binds.push(Box::new(g.to_string()));
            }
        }
        if let Some(q) = search {
            if !q.trim().is_empty() {
                sql.push_str(" AND name LIKE ?");
                binds.push(Box::new(format!("%{}%", q.trim())));
            }
        }
        if !include_arabic {
            sql.push_str(" AND is_arabic = 0");
        }
        if !include_hidden {
            sql.push_str(" AND hidden = 0");
        }
        sql.push_str(" ORDER BY group_name ASC, name ASC LIMIT ?");
        binds.push(Box::new(limit));

        let mut stmt = conn.prepare(&sql)?;
        let params_refs: Vec<&dyn rusqlite::ToSql> = binds.iter().map(|b| b.as_ref()).collect();
        let rows = stmt.query_map(params_refs.as_slice(), |r| {
            Ok(Channel {
                id: r.get(0)?,
                source_id: r.get(1)?,
                tvg_id: r.get(2)?,
                name: r.get(3)?,
                stream_url: r.get(4)?,
                logo_url: r.get(5)?,
                group_name: r.get(6)?,
                is_arabic: r.get::<_, i64>(7)? != 0,
                hidden: r.get::<_, i64>(8)? != 0,
            })
        })?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn list_channel_groups(&self, include_arabic: bool) -> AppResult<Vec<String>> {
        let conn = self.conn.lock().unwrap();
        let sql = if include_arabic {
            "SELECT DISTINCT group_name FROM channels WHERE hidden = 0 ORDER BY group_name ASC"
        } else {
            "SELECT DISTINCT group_name FROM channels WHERE hidden = 0 AND is_arabic = 0 ORDER BY group_name ASC"
        };
        let mut stmt = conn.prepare(sql)?;
        let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn set_channel_hidden(&self, id: &str, hidden: bool) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE channels SET hidden = ?1 WHERE id = ?2",
            params![if hidden { 1 } else { 0 }, id],
        )?;
        Ok(())
    }

    // ---- EPG ----
    pub fn replace_epg_programs(&self, programs: &[EpgProgram]) -> AppResult<()> {
        let mut conn = self.conn.lock().unwrap();
        let tx = conn.transaction()?;
        tx.execute("DELETE FROM epg_programs", [])?;
        for p in programs {
            tx.execute(
                "INSERT INTO epg_programs (channel_id, title, description, start_time, end_time)
                 VALUES (?1, ?2, ?3, ?4, ?5)",
                params![p.channel_id, p.title, p.description, p.start_time, p.end_time],
            )?;
        }
        tx.commit()?;
        Ok(())
    }

    pub fn get_epg_for_channel(&self, channel_id: &str, now_iso: &str) -> AppResult<Vec<EpgProgram>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT channel_id, title, description, start_time, end_time
             FROM epg_programs
             WHERE channel_id = ?1 AND end_time >= ?2
             ORDER BY start_time ASC LIMIT 4",
        )?;
        let rows = stmt.query_map(params![channel_id, now_iso], |r| {
            Ok(EpgProgram {
                channel_id: r.get(0)?,
                title: r.get(1)?,
                description: r.get(2)?,
                start_time: r.get(3)?,
                end_time: r.get(4)?,
            })
        })?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    // ---- Stremio Addons ----
    pub fn list_addons(&self) -> AppResult<Vec<AddonRecord>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, name, transport_url, version, description, logo, manifest_json, enabled, priority, last_updated
             FROM addons ORDER BY priority ASC, name ASC",
        )?;
        let rows = stmt.query_map([], |r| {
            Ok(AddonRecord {
                id: r.get(0)?,
                name: r.get(1)?,
                transport_url: r.get(2)?,
                version: r.get(3)?,
                description: r.get(4)?,
                logo: r.get(5)?,
                manifest_json: r.get(6)?,
                enabled: r.get::<_, i64>(7)? != 0,
                priority: r.get(8)?,
                last_updated: r.get(9)?,
            })
        })?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn upsert_addon(&self, addon: &AddonRecord) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO addons (id, name, transport_url, version, description, logo, manifest_json, enabled, priority, last_updated)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
             ON CONFLICT(transport_url) DO UPDATE SET
               name = excluded.name,
               version = excluded.version,
               description = excluded.description,
               logo = excluded.logo,
               manifest_json = excluded.manifest_json,
               last_updated = excluded.last_updated",
            params![
                addon.id,
                addon.name,
                addon.transport_url,
                addon.version,
                addon.description,
                addon.logo,
                addon.manifest_json,
                if addon.enabled { 1 } else { 0 },
                addon.priority,
                addon.last_updated
            ],
        )?;
        Ok(())
    }

    pub fn set_addon_enabled(&self, id: &str, enabled: bool) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE addons SET enabled = ?1 WHERE id = ?2",
            params![if enabled { 1 } else { 0 }, id],
        )?;
        Ok(())
    }

    pub fn set_addon_priority(&self, id: &str, priority: i64) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE addons SET priority = ?1 WHERE id = ?2",
            params![priority, id],
        )?;
        Ok(())
    }

    pub fn reset_all_data(&self) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute_batch(
            "DELETE FROM favorites;
             DELETE FROM watchlist;
             DELETE FROM history;
             DELETE FROM watch_progress;
             DELETE FROM playlist_items;
             DELETE FROM playlists;
             DELETE FROM channels;
             DELETE FROM m3u_sources;
             DELETE FROM epg_programs;
             DELETE FROM addons;
             DELETE FROM search_history;
             DELETE FROM api_cache;
             DELETE FROM sync_queue;",
        )?;
        Ok(())
    }

    pub fn delete_addon(&self, id: &str) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM addons WHERE id = ?1", params![id])?;
        Ok(())
    }

    // ---- Search history ----
    pub fn add_search_query(&self, query: &str) -> AppResult<()> {
        let trimmed = query.trim();
        if trimmed.is_empty() {
            return Ok(());
        }
        let conn = self.conn.lock().unwrap();
        let now = Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO search_history (query, searched_at) VALUES (?1, ?2)
             ON CONFLICT(query) DO UPDATE SET searched_at = excluded.searched_at",
            params![trimmed, now],
        )?;
        Ok(())
    }

    pub fn list_search_history(&self) -> AppResult<Vec<String>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT query FROM search_history ORDER BY searched_at DESC LIMIT 20",
        )?;
        let rows = stmt.query_map([], |r| r.get::<_, String>(0))?;
        let mut out = Vec::new();
        for row in rows {
            out.push(row?);
        }
        Ok(out)
    }

    pub fn clear_search_history(&self) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM search_history", [])?;
        Ok(())
    }

    // ---- Backup / Export ----
    pub fn export_backup(&self) -> AppResult<BackupData> {
        let playlists = self.list_playlists()?;
        let mut playlist_items = Vec::new();
        for p in &playlists {
            playlist_items.extend(self.list_playlist_items(&p.id)?);
        }
        Ok(BackupData {
            version: 1,
            exported_at: Utc::now().to_rfc3339(),
            settings: self.get_settings()?,
            favorites: self.list_favorites()?,
            watchlist: self.list_watchlist()?,
            history: self.list_history(None, 500)?,
            progress: self.list_progress(500)?,
            playlists,
            playlist_items,
            m3u_sources: self.list_m3u_sources()?,
            addons: self.list_addons()?,
        })
    }

    pub fn import_backup(&self, backup: &BackupData) -> AppResult<()> {
        for (k, v) in &backup.settings {
            self.set_setting(k, v)?;
        }
        for p in &backup.progress {
            self.save_progress(p)?;
        }
        for a in &backup.addons {
            self.upsert_addon(a)?;
        }
        for s in &backup.m3u_sources {
            self.upsert_m3u_source(&s.id, &s.name, &s.url)?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_settings_and_favorites_roundtrip() {
        let db = Database::open_in_memory().unwrap();
        db.set_setting("language", "en").unwrap();
        assert_eq!(db.get_setting("language").unwrap().as_deref(), Some("en"));

        let item = LibraryItem {
            id: "1".into(),
            item_type: "movie".into(),
            external_id: "550".into(),
            title: "Fight Club".into(),
            poster_url: None,
            backdrop_url: None,
            subtitle: None,
            rating: Some(8.4),
            year: Some("1999".into()),
            priority: None,
            added_at: "".into(),
        };
        assert!(db.toggle_favorite(&item).unwrap());
        assert_eq!(db.list_favorites().unwrap().len(), 1);
        assert!(!db.toggle_favorite(&item).unwrap());
        assert_eq!(db.list_favorites().unwrap().len(), 0);
    }

    #[test]
    fn test_playlist_and_progress() {
        let db = Database::open_in_memory().unwrap();
        let pl = db.create_playlist("Weekend", Some("Watch list")).unwrap();
        db.add_playlist_item(&PlaylistItem {
            id: "".into(),
            playlist_id: pl.id.clone(),
            item_type: "movie".into(),
            external_id: "100".into(),
            title: "Sample".into(),
            poster_url: None,
            sort_order: 0,
            added_at: "".into(),
        })
        .unwrap();
        assert_eq!(db.list_playlist_items(&pl.id).unwrap().len(), 1);

        db.save_progress(&WatchProgress {
            key: "movie:100".into(),
            item_type: "movie".into(),
            external_id: "100".into(),
            title: "Sample".into(),
            poster_url: None,
            season: None,
            episode: None,
            position_secs: 120.0,
            duration_secs: 3600.0,
            completed: false,
            updated_at: "".into(),
        })
        .unwrap();
        assert_eq!(db.list_progress(10).unwrap().len(), 1);
        assert_eq!(db.list_history(None, 10).unwrap().len(), 1);
    }

    #[test]
    fn test_reorder_playlist_and_reset() {
        let db = Database::open_in_memory().unwrap();
        let pl = db.create_playlist("Queue", None).unwrap();
        for ext in ["1", "2"] {
            db.add_playlist_item(&PlaylistItem {
                id: "".into(),
                playlist_id: pl.id.clone(),
                item_type: "movie".into(),
                external_id: ext.into(),
                title: format!("Movie {}", ext),
                poster_url: None,
                sort_order: 0,
                added_at: "".into(),
            })
            .unwrap();
        }
        let items = db.list_playlist_items(&pl.id).unwrap();
        assert_eq!(items.len(), 2);
        let reversed = vec![items[1].id.clone(), items[0].id.clone()];
        db.reorder_playlist_items(&pl.id, &reversed).unwrap();
        let after = db.list_playlist_items(&pl.id).unwrap();
        assert_eq!(after[0].external_id, "2");
        assert_eq!(after[1].external_id, "1");

        db.reset_all_data().unwrap();
        assert_eq!(db.list_playlists().unwrap().len(), 0);
    }
}
