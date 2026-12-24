use crate::db::Database;
use crate::error::{AppError, AppResult};
use crate::services::tmdb::build_http_client;
use serde::{Deserialize, Serialize};
use serde_json::Value;

const RD_BASE: &str = "https://api.real-debrid.com/rest/1.0";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DebridUser {
    pub username: String,
    pub email: String,
    pub account_type: String,
    pub expiration: String,
    pub points: i64,
    pub premium_seconds: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DebridUnrestricted {
    pub id: String,
    pub filename: String,
    pub mime_type: Option<String>,
    pub filesize: i64,
    pub download_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DebridTorrent {
    pub id: String,
    pub filename: String,
    pub status: String,
    pub progress: f64,
    pub bytes: i64,
    pub links: Vec<String>,
}

fn get_token(db: &Database) -> AppResult<String> {
    if let Some(t) = db.get_setting("realdebrid_token")? {
        let trimmed = t.trim().to_string();
        if !trimmed.is_empty() {
            return Ok(trimmed);
        }
    }
    Err(AppError::NotConfigured(
        "Real-Debrid API token is not configured. Add it in Settings -> Advanced -> API Keys.".into(),
    ))
}

pub async fn get_user(db: &Database) -> AppResult<DebridUser> {
    let token = get_token(db)?;
    let client = build_http_client(db);
    let val: Value = client
        .get(format!("{}/user", RD_BASE))
        .bearer_auth(&token)
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;
    Ok(DebridUser {
        username: val.get("username").and_then(|x| x.as_str()).unwrap_or("").into(),
        email: val.get("email").and_then(|x| x.as_str()).unwrap_or("").into(),
        account_type: val.get("type").and_then(|x| x.as_str()).unwrap_or("").into(),
        expiration: val.get("expiration").and_then(|x| x.as_str()).unwrap_or("").into(),
        points: val.get("points").and_then(|x| x.as_i64()).unwrap_or(0),
        premium_seconds: val.get("premium").and_then(|x| x.as_i64()).unwrap_or(0),
    })
}

pub async fn unrestrict_link(db: &Database, link: &str) -> AppResult<DebridUnrestricted> {
    let token = get_token(db)?;
    let client = build_http_client(db);
    let val: Value = client
        .post(format!("{}/unrestrict/link", RD_BASE))
        .bearer_auth(&token)
        .form(&[("link", link)])
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;
    Ok(DebridUnrestricted {
        id: val.get("id").and_then(|x| x.as_str()).unwrap_or("").into(),
        filename: val.get("filename").and_then(|x| x.as_str()).unwrap_or("").into(),
        mime_type: val.get("mimeType").and_then(|x| x.as_str()).map(|s| s.into()),
        filesize: val.get("filesize").and_then(|x| x.as_i64()).unwrap_or(0),
        download_url: val
            .get("download")
            .and_then(|x| x.as_str())
            .ok_or_else(|| AppError::External("Real-Debrid did not return a download URL".into()))?
            .into(),
    })
}

pub async fn list_torrents(db: &Database) -> AppResult<Vec<DebridTorrent>> {
    let token = get_token(db)?;
    let client = build_http_client(db);
    let arr: Vec<Value> = client
        .get(format!("{}/torrents", RD_BASE))
        .bearer_auth(&token)
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;
    Ok(arr
        .into_iter()
        .map(|v| DebridTorrent {
            id: v.get("id").and_then(|x| x.as_str()).unwrap_or("").into(),
            filename: v.get("filename").and_then(|x| x.as_str()).unwrap_or("").into(),
            status: v.get("status").and_then(|x| x.as_str()).unwrap_or("").into(),
            progress: v.get("progress").and_then(|x| x.as_f64()).unwrap_or(0.0),
            bytes: v.get("bytes").and_then(|x| x.as_i64()).unwrap_or(0),
            links: v
                .get("links")
                .and_then(|x| x.as_array())
                .map(|a| a.iter().filter_map(|i| i.as_str().map(|s| s.into())).collect())
                .unwrap_or_default(),
        })
        .collect())
}

pub async fn add_magnet(db: &Database, magnet: &str) -> AppResult<String> {
    let token = get_token(db)?;
    let client = build_http_client(db);
    let val: Value = client
        .post(format!("{}/torrents/addMagnet", RD_BASE))
        .bearer_auth(&token)
        .form(&[("magnet", magnet)])
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;
    let id = val
        .get("id")
        .and_then(|x| x.as_str())
        .ok_or_else(|| AppError::External("Missing torrent id".into()))?
        .to_string();
    // Auto-select all files for convenience
    let _ = client
        .post(format!("{}/torrents/selectFiles/{}", RD_BASE, id))
        .bearer_auth(&token)
        .form(&[("files", "all")])
        .send()
        .await;
    Ok(id)
}
