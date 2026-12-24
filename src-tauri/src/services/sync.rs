use crate::db::Database;
use crate::error::AppResult;
use chrono::Utc;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SyncStatus {
    pub configured: bool,
    pub enabled: bool,
    pub server_url: Option<String>,
    pub strategy: String,
    pub last_sync_at: Option<String>,
    pub state: String, // "not_configured" | "idle" | "error"
    pub message: String,
}

pub fn get_sync_status(db: &Database) -> AppResult<SyncStatus> {
    let server_url = db
        .get_setting("sync_server_url")?
        .filter(|s| !s.trim().is_empty());
    let enabled = db.get_setting("sync_enabled")?.as_deref() == Some("true");
    let strategy = db
        .get_setting("sync_conflict_strategy")?
        .unwrap_or_else(|| "newest".into());
    let last_sync_at = db.get_setting("sync_last_at")?;

    if server_url.is_none() {
        return Ok(SyncStatus {
            configured: false,
            enabled: false,
            server_url: None,
            strategy,
            last_sync_at,
            state: "not_configured".into(),
            message: "BIT Live Sync server is not configured. Data stays safely in local SQLite until a real sync server URL is provided.".into(),
        });
    }

    Ok(SyncStatus {
        configured: true,
        enabled,
        server_url,
        strategy,
        last_sync_at,
        state: "idle".into(),
        message: "Sync server endpoint configured. Ready to synchronize when connected.".into(),
    })
}

pub async fn trigger_sync(db: &Database) -> AppResult<SyncStatus> {
    let status = get_sync_status(db)?;
    if !status.configured {
        return Ok(status);
    }
    let server_url = status.server_url.clone().unwrap_or_default();
    let token = db.get_setting("sync_token")?.unwrap_or_default();
    let client = crate::services::tmdb::build_http_client(db);
    let backup = db.export_backup()?;

    let resp = client
        .post(format!("{}/v1/sync", server_url.trim_end_matches('/')))
        .bearer_auth(token)
        .json(&serde_json::json!({
            "strategy": status.strategy,
            "data": backup,
        }))
        .send()
        .await;

    match resp {
        Ok(r) if r.status().is_success() => {
            let now = Utc::now().to_rfc3339();
            db.set_setting("sync_last_at", &now)?;
            Ok(SyncStatus {
                last_sync_at: Some(now),
                state: "idle".into(),
                message: "Sync completed.".into(),
                ..status
            })
        }
        Ok(r) => Ok(SyncStatus {
            state: "error".into(),
            message: format!("Sync server returned HTTP {}", r.status()),
            ..status
        }),
        Err(e) => Ok(SyncStatus {
            state: "error".into(),
            message: format!("Sync failed: {}", e),
            ..status
        }),
    }
}
