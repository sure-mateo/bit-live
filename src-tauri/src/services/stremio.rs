use crate::db::{AddonRecord, Database};
use crate::error::{AppError, AppResult};
use crate::services::tmdb::build_http_client;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StremioStream {
    pub addon_name: String,
    pub name: Option<String>,
    pub title: Option<String>,
    pub url: Option<String>,
    pub info_hash: Option<String>,
    pub file_idx: Option<i64>,
    pub external_url: Option<String>,
    #[serde(default)]
    pub sources: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StremioSubtitle {
    pub id: String,
    pub lang: String,
    pub url: String,
    pub addon_name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StremioCatalogItem {
    pub id: String,
    pub item_type: String,
    pub name: String,
    pub poster: Option<String>,
    pub description: Option<String>,
    pub addon_name: String,
}

fn normalize_transport_url(url: &str) -> String {
    let trimmed = url.trim().trim_end_matches('/');
    if trimmed.starts_with("stremio://") {
        trimmed.replacen("stremio://", "https://", 1)
    } else if trimmed.ends_with("/manifest.json") {
        trimmed.to_string()
    } else {
        format!("{}/manifest.json", trimmed)
    }
}

fn base_from_manifest(manifest_url: &str) -> String {
    manifest_url
        .trim_end_matches("/manifest.json")
        .trim_end_matches('/')
        .to_string()
}

pub async fn install_addon(db: &Database, raw_url: &str) -> AppResult<AddonRecord> {
    let manifest_url = normalize_transport_url(raw_url);
    let client = build_http_client(db);
    let resp = client.get(&manifest_url).send().await?.error_for_status()?;
    let text = resp.text().await?;
    let manifest: Value = serde_json::from_str(&text)
        .map_err(|_| AppError::External("Invalid Stremio manifest JSON".into()))?;

    let id = manifest
        .get("id")
        .and_then(|x| x.as_str())
        .ok_or_else(|| AppError::External("Manifest missing required 'id' field".into()))?
        .to_string();
    let name = manifest
        .get("name")
        .and_then(|x| x.as_str())
        .unwrap_or(&id)
        .to_string();
    let version = manifest
        .get("version")
        .and_then(|x| x.as_str())
        .unwrap_or("1.0.0")
        .to_string();
    let description = manifest.get("description").and_then(|x| x.as_str()).map(|s| s.to_string());
    let logo = manifest.get("logo").and_then(|x| x.as_str()).map(|s| s.to_string());

    let record = AddonRecord {
        id,
        name,
        transport_url: manifest_url,
        version,
        description,
        logo,
        manifest_json: text,
        enabled: true,
        priority: 0,
        last_updated: Utc::now().to_rfc3339(),
    };
    db.upsert_addon(&record)?;
    Ok(record)
}

pub async fn fetch_streams(db: &Database, content_type: &str, id: &str) -> AppResult<Vec<StremioStream>> {
    let addons = db.list_addons()?;
    let client = build_http_client(db);
    let mut results = Vec::new();

    for addon in addons.into_iter().filter(|a| a.enabled) {
        let base = base_from_manifest(&addon.transport_url);
        let url = format!("{}/stream/{}/{}.json", base, content_type, urlencoding::encode(id));
        if let Ok(Ok(resp)) = tokio::time::timeout(
            std::time::Duration::from_secs(10),
            client.get(&url).send(),
        )
        .await
        {
            if let Ok(val) = resp.json::<Value>().await {
                if let Some(arr) = val.get("streams").and_then(|x| x.as_array()) {
                    for s in arr {
                        let sources = s
                            .get("sources")
                            .and_then(|x| x.as_array())
                            .map(|arr| {
                                arr.iter()
                                    .filter_map(|v| v.as_str().map(|st| st.to_string()))
                                    .collect::<Vec<String>>()
                            })
                            .unwrap_or_default();
                        results.push(StremioStream {
                            addon_name: addon.name.clone(),
                            name: s.get("name").and_then(|x| x.as_str()).map(|x| x.to_string()),
                            title: s.get("title").or_else(|| s.get("description")).and_then(|x| x.as_str()).map(|x| x.to_string()),
                            url: s.get("url").and_then(|x| x.as_str()).map(|x| x.to_string()),
                            info_hash: s.get("infoHash").and_then(|x| x.as_str()).map(|x| x.to_string()),
                            file_idx: s.get("fileIdx").and_then(|x| x.as_i64()),
                            external_url: s.get("externalUrl").and_then(|x| x.as_str()).map(|x| x.to_string()),
                            sources,
                        });
                    }
                }
            }
        }
    }
    Ok(results)
}

pub async fn fetch_subtitles(db: &Database, content_type: &str, id: &str) -> AppResult<Vec<StremioSubtitle>> {
    let addons = db.list_addons()?;
    let client = build_http_client(db);
    let mut results = Vec::new();
    let mut seen_urls = std::collections::HashSet::new();
    let mut had_opensubtitles = false;

    for addon in addons.into_iter().filter(|a| a.enabled) {
        let base = base_from_manifest(&addon.transport_url);
        if base.contains("opensubtitles-v3.strem.io") {
            had_opensubtitles = true;
        }
        let url = format!("{}/subtitles/{}/{}.json", base, content_type, urlencoding::encode(id));
        if let Ok(resp) = client.get(&url).send().await {
            if let Ok(val) = resp.json::<Value>().await {
                if let Some(arr) = val.get("subtitles").and_then(|x| x.as_array()) {
                    for s in arr {
                        if let (Some(sid), Some(lang), Some(surl)) = (
                            s.get("id").and_then(|x| x.as_str()),
                            s.get("lang").and_then(|x| x.as_str()),
                            s.get("url").and_then(|x| x.as_str()),
                        ) {
                            if seen_urls.insert(surl.to_string()) {
                                results.push(StremioSubtitle {
                                    id: sid.to_string(),
                                    lang: lang.to_string(),
                                    url: surl.to_string(),
                                    addon_name: addon.name.clone(),
                                });
                            }
                        }
                    }
                }
            }
        }
    }

    // Built-in free zero-config OpenSubtitles v3 fallback so every movie/series gets Arabic, English, etc. subtitles automatically
    if !had_opensubtitles {
        let fallback_url = format!(
            "https://opensubtitles-v3.strem.io/subtitles/{}/{}.json",
            content_type,
            urlencoding::encode(id)
        );
        if let Ok(resp) = client.get(&fallback_url).send().await {
            if let Ok(val) = resp.json::<Value>().await {
                if let Some(arr) = val.get("subtitles").and_then(|x| x.as_array()) {
                    for s in arr {
                        if let (Some(sid), Some(lang), Some(surl)) = (
                            s.get("id").and_then(|x| x.as_str()),
                            s.get("lang").and_then(|x| x.as_str()),
                            s.get("url").and_then(|x| x.as_str()),
                        ) {
                            if seen_urls.insert(surl.to_string()) {
                                results.push(StremioSubtitle {
                                    id: sid.to_string(),
                                    lang: lang.to_string(),
                                    url: surl.to_string(),
                                    addon_name: "OpenSubtitles v3".into(),
                                });
                            }
                        }
                    }
                }
            }
        }
    }

    // Pin Arabic and English subtitles to the top
    results.sort_by_key(|s| {
        let l = s.lang.to_lowercase();
        if l.starts_with("ar") || l == "ara" || l == "arb" {
            0
        } else if l.starts_with("en") || l == "eng" {
            1
        } else {
            2
        }
    });

    Ok(results)
}

pub fn convert_srt_to_vtt(raw: &str) -> String {
    let cleaned = raw
        .trim_start_matches('\u{feff}')
        .replace("\r\n", "\n")
        .replace('\r', "\n");
    if cleaned.trim_start().starts_with("WEBVTT") {
        return cleaned;
    }
    let mut out = String::from("WEBVTT\n\n");
    for line in cleaned.lines() {
        if line.contains("-->") {
            out.push_str(&line.replace(',', "."));
        } else {
            out.push_str(line);
        }
        out.push('\n');
    }
    out
}

pub async fn fetch_subtitle_vtt(db: &Database, url: &str) -> AppResult<String> {
    if !url.starts_with("http://") && !url.starts_with("https://") {
        return Err(AppError::InvalidInput("Subtitle URL must be HTTP/HTTPS".into()));
    }
    let client = build_http_client(db);
    let resp = client.get(url).send().await?.error_for_status()?;
    let bytes = resp.bytes().await?;
    let text = String::from_utf8_lossy(&bytes).to_string();
    Ok(convert_srt_to_vtt(&text))
}

pub async fn search_addons(db: &Database, query: &str) -> AppResult<Vec<StremioCatalogItem>> {
    let addons = db.list_addons()?;
    let client = build_http_client(db);
    let mut items = Vec::new();
    let encoded = urlencoding::encode(query.trim());

    for addon in addons.into_iter().filter(|a| a.enabled) {
        let Ok(manifest) = serde_json::from_str::<Value>(&addon.manifest_json) else { continue };
        let Some(catalogs) = manifest.get("catalogs").and_then(|x| x.as_array()) else { continue };
        let base = base_from_manifest(&addon.transport_url);

        for cat in catalogs.iter().take(2) {
            let Some(ctype) = cat.get("type").and_then(|x| x.as_str()) else { continue };
            let Some(cid) = cat.get("id").and_then(|x| x.as_str()) else { continue };
            let url = format!("{}/catalog/{}/{}/search={}.json", base, ctype, cid, encoded);
            if let Ok(resp) = client.get(&url).send().await {
                if let Ok(val) = resp.json::<Value>().await {
                    if let Some(metas) = val.get("metas").and_then(|x| x.as_array()) {
                        for m in metas.iter().take(10) {
                            if let (Some(id), Some(name)) = (
                                m.get("id").and_then(|x| x.as_str()),
                                m.get("name").and_then(|x| x.as_str()),
                            ) {
                                items.push(StremioCatalogItem {
                                    id: id.to_string(),
                                    item_type: m.get("type").and_then(|x| x.as_str()).unwrap_or(ctype).to_string(),
                                    name: name.to_string(),
                                    poster: m.get("poster").and_then(|x| x.as_str()).map(|s| s.to_string()),
                                    description: m.get("description").and_then(|x| x.as_str()).map(|s| s.to_string()),
                                    addon_name: addon.name.clone(),
                                });
                            }
                        }
                    }
                }
            }
        }
    }
    Ok(items)
}

#[cfg(test)]
mod tests {
    use super::convert_srt_to_vtt;

    #[test]
    fn test_convert_srt_to_vtt() {
        let srt = "\u{feff}1\r\n00:01:02,345 --> 00:01:05,678\r\nمرحبا بك\r\n";
        let vtt = convert_srt_to_vtt(srt);
        assert!(vtt.starts_with("WEBVTT\n\n"));
        assert!(vtt.contains("00:01:02.345 --> 00:01:05.678"));
        assert!(vtt.contains("مرحبا بك"));
    }
}
