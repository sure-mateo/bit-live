use crate::db::Database;
use crate::error::AppResult;
use crate::services::tmdb::build_http_client;
use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateCheckResult {
    pub current_version: String,
    pub latest_version: Option<String>,
    pub channel: String,
    pub update_available: bool,
    pub release_url: Option<String>,
    pub notes: Option<String>,
    pub message: String,
}

pub async fn check_updates(db: &Database, repo_slug: Option<&str>) -> AppResult<UpdateCheckResult> {
    let current = env!("CARGO_PKG_VERSION").to_string();
    let channel = db
        .get_setting("update_channel")?
        .unwrap_or_else(|| "stable".into());

    let Some(repo) = repo_slug.filter(|s| !s.trim().is_empty()) else {
        return Ok(UpdateCheckResult {
            current_version: current,
            latest_version: None,
            channel,
            update_available: false,
            release_url: None,
            notes: None,
            message: "No GitHub repository configured for update checks yet.".into(),
        });
    };

    let client = build_http_client(db);
    let url = format!("https://api.github.com/repos/{}/releases", repo.trim());
    let resp = client.get(&url).send().await?;
    if !resp.status().is_success() {
        return Ok(UpdateCheckResult {
            current_version: current,
            latest_version: None,
            channel,
            update_available: false,
            release_url: None,
            notes: None,
            message: format!("GitHub Releases API returned HTTP {}", resp.status()),
        });
    }
    let releases: Vec<Value> = resp.json().await.unwrap_or_default();
    let picked = releases.into_iter().find(|r| {
        let prerelease = r.get("prerelease").and_then(|x| x.as_bool()).unwrap_or(false);
        match channel.as_str() {
            "stable" => !prerelease,
            _ => true,
        }
    });

    if let Some(rel) = picked {
        let tag = rel
            .get("tag_name")
            .and_then(|x| x.as_str())
            .unwrap_or("")
            .trim_start_matches('v')
            .to_string();
        let update_available = !tag.is_empty() && tag != current;
        Ok(UpdateCheckResult {
            current_version: current,
            latest_version: Some(tag.clone()),
            channel,
            update_available,
            release_url: rel.get("html_url").and_then(|x| x.as_str()).map(|s| s.into()),
            notes: rel.get("body").and_then(|x| x.as_str()).map(|s| s.into()),
            message: if update_available {
                format!("Update {} is available.", tag)
            } else {
                "You are on the latest version.".into()
            },
        })
    } else {
        Ok(UpdateCheckResult {
            current_version: current,
            latest_version: None,
            channel,
            update_available: false,
            release_url: None,
            notes: None,
            message: "No matching release found for this channel.".into(),
        })
    }
}
