use crate::db::Database;
use crate::error::{AppError, AppResult};
use crate::services::tmdb::build_http_client;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{AppHandle, Emitter};
use tokio::io::AsyncWriteExt;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateCheckResult {
    pub current_version: String,
    pub latest_version: Option<String>,
    pub channel: String,
    pub update_available: bool,
    pub release_url: Option<String>,
    pub asset_name: Option<String>,
    pub asset_url: Option<String>,
    pub asset_size: Option<u64>,
    pub notes: Option<String>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct UpdateProgressEvent {
    pub downloaded: u64,
    pub total: u64,
    pub percent: f64,
    pub stage: String, // "downloading" | "verifying" | "launching" | "done"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LiveEventConfig {
    pub id: String,
    pub active: bool,
    pub theme: String, // "none" | "snow" | "rain" | "confetti" | "ramadan"
    pub title: Option<String>,
    pub message: Option<String>,
    pub accent_color: Option<String>,
    pub intensity: Option<String>, // "light" | "medium"
    pub banner_url: Option<String>,
    pub expires_at: Option<String>,
}

fn pick_platform_asset(assets: &[Value]) -> Option<(String, String, u64)> {
    let mut candidates: Vec<(i32, String, String, u64)> = Vec::new();
    for a in assets {
        let Some(name) = a.get("name").and_then(|x| x.as_str()) else { continue };
        let Some(url) = a.get("browser_download_url").and_then(|x| x.as_str()) else { continue };
        let size = a.get("size").and_then(|x| x.as_u64()).unwrap_or(0);
        let lower = name.to_lowercase();

        #[cfg(target_os = "windows")]
        let score = if lower == "bit-live-setup.exe" {
            120
        } else if lower.contains("setup") && lower.ends_with(".exe") {
            100
        } else if lower.contains("portable") && lower.ends_with(".exe") {
            20
        } else if lower.ends_with(".exe") {
            90
        } else if lower.ends_with(".msi") {
            80
        } else {
            0
        };

        #[cfg(target_os = "android")]
        let score = if lower.ends_with("-signed.apk") {
            100
        } else if lower.ends_with(".apk") {
            80
        } else {
            0
        };

        #[cfg(target_os = "macos")]
        let score = if lower.ends_with(".dmg") {
            100
        } else if lower.ends_with(".app.tar.gz") {
            80
        } else {
            0
        };

        #[cfg(target_os = "linux")]
        let score = if lower.ends_with(".appimage") {
            100
        } else if lower.ends_with(".deb") {
            80
        } else if lower.ends_with(".rpm") {
            60
        } else {
            0
        };

        if score > 0 {
            candidates.push((score, name.to_string(), url.to_string(), size));
        }
    }
    candidates.sort_by(|a, b| b.0.cmp(&a.0));
    candidates.into_iter().next().map(|(_, n, u, s)| (n, u, s))
}

fn parse_semver(v: &str) -> (u64, u64, u64) {
    let clean = v.trim().trim_start_matches('v');
    let mut parts = clean.split('.').map(|p| {
        p.chars()
            .take_while(|c| c.is_ascii_digit())
            .collect::<String>()
            .parse::<u64>()
            .unwrap_or(0)
    });
    (
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
    )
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
            asset_name: None,
            asset_url: None,
            asset_size: None,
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
            asset_name: None,
            asset_url: None,
            asset_size: None,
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
        let update_available = !tag.is_empty() && parse_semver(&tag) > parse_semver(&current);
        let assets = rel
            .get("assets")
            .and_then(|x| x.as_array())
            .map(|a| a.as_slice())
            .unwrap_or(&[]);
        let picked_asset = pick_platform_asset(assets);

        Ok(UpdateCheckResult {
            current_version: current,
            latest_version: Some(tag.clone()),
            channel,
            update_available,
            release_url: rel.get("html_url").and_then(|x| x.as_str()).map(|s| s.into()),
            asset_name: picked_asset.as_ref().map(|(n, _, _)| n.clone()),
            asset_url: picked_asset.as_ref().map(|(_, u, _)| u.clone()),
            asset_size: picked_asset.as_ref().map(|(_, _, s)| *s),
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
            asset_name: None,
            asset_url: None,
            asset_size: None,
            notes: None,
            message: "No matching release found for this channel.".into(),
        })
    }
}

pub async fn download_and_install_update(
    app: &AppHandle,
    db: &Database,
    asset_url: &str,
    asset_name: &str,
) -> AppResult<String> {
    if !asset_url.starts_with("https://") {
        return Err(AppError::InvalidInput("Update URL must use HTTPS".into()));
    }
    let safe_name: String = asset_name
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'))
        .collect();
    if safe_name.is_empty() {
        return Err(AppError::InvalidInput("Invalid installer filename".into()));
    }

    let dest_dir = std::env::temp_dir().join("bit-live-updates");
    tokio::fs::create_dir_all(&dest_dir).await?;
    let dest_path = dest_dir.join(&safe_name);

    let client = build_http_client(db);
    let mut resp = client.get(asset_url).send().await?.error_for_status()?;
    let total = resp.content_length().unwrap_or(0);
    let mut downloaded: u64 = 0;

    let mut file = tokio::fs::File::create(&dest_path).await?;
    while let Some(chunk) = resp.chunk().await? {
        file.write_all(&chunk).await?;
        downloaded += chunk.len() as u64;
        let percent = if total > 0 {
            ((downloaded as f64 / total as f64) * 100.0).min(100.0)
        } else {
            0.0
        };
        let _ = app.emit(
            "update-progress",
            UpdateProgressEvent {
                downloaded,
                total,
                percent,
                stage: "downloading".into(),
            },
        );
    }
    file.flush().await?;

    if downloaded == 0 {
        return Err(AppError::External("Downloaded update file is empty.".into()));
    }

    let _ = app.emit(
        "update-progress",
        UpdateProgressEvent {
            downloaded,
            total: downloaded,
            percent: 100.0,
            stage: "launching".into(),
        },
    );

    let path_str = dest_path.to_string_lossy().to_string();

    #[cfg(target_os = "windows")]
    {
        let _ = std::process::Command::new("cmd")
            .args(["/C", "start", "", &path_str])
            .spawn();
    }

    #[cfg(target_os = "linux")]
    {
        if path_str.to_lowercase().ends_with(".appimage") {
            let _ = std::process::Command::new("chmod")
                .args(["+x", &path_str])
                .status();
        }
        let _ = std::process::Command::new("xdg-open").arg(&path_str).spawn();
    }

    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("open").arg(&path_str).spawn();
    }

    #[cfg(target_os = "android")]
    {
        use tauri_plugin_opener::OpenerExt;
        let _ = app.opener().open_url(asset_url, None::<&str>);
    }

    let _ = app.emit(
        "update-progress",
        UpdateProgressEvent {
            downloaded,
            total: downloaded,
            percent: 100.0,
            stage: "done".into(),
        },
    );

    Ok(path_str)
}

pub async fn fetch_live_event(db: &Database, repo_slug: Option<&str>) -> AppResult<Option<LiveEventConfig>> {
    let enabled = db.get_setting("live_events_enabled")?.as_deref() != Some("false");
    if !enabled {
        return Ok(None);
    }
    let repo = repo_slug
        .filter(|s| !s.trim().is_empty())
        .unwrap_or("sure-mateo/bit-live");

    let url = format!("https://raw.githubusercontent.com/{}/main/live-event.json", repo.trim());
    let cache_key = format!("live_event:{}", repo.trim());
    if let Some(cached) = db.cache_get(&cache_key)? {
        if let Ok(cfg) = serde_json::from_str::<LiveEventConfig>(&cached) {
            return Ok(if cfg.active { Some(cfg) } else { None });
        }
    }

    let client = build_http_client(db);
    let resp = match client.get(&url).send().await {
        Ok(r) if r.status().is_success() => r,
        _ => return Ok(None),
    };
    let text = resp.text().await?;
    let cfg: LiveEventConfig = match serde_json::from_str(&text) {
        Ok(c) => c,
        Err(_) => return Ok(None),
    };
    // Cache for 5 minutes so events update rapidly without hammering GitHub
    let _ = db.cache_set(&cache_key, &text, 300);

    if !cfg.active {
        return Ok(None);
    }
    if let Some(ref exp) = cfg.expires_at {
        if let Ok(exp_dt) = chrono::DateTime::parse_from_rfc3339(exp) {
            if chrono::Utc::now() > exp_dt.with_timezone(&chrono::Utc) {
                return Ok(None);
            }
        }
    }
    Ok(Some(cfg))
}
