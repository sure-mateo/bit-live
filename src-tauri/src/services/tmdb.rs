use crate::db::Database;
use crate::error::{AppError, AppResult};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::time::Duration;

const TMDB_BASE: &str = "https://api.themoviedb.org/3";
pub const TMDB_IMAGE_BASE: &str = "https://image.tmdb.org/t/p";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TmdbMediaSummary {
    pub id: i64,
    pub media_type: String, // "movie" | "tv"
    pub title: String,
    pub overview: String,
    pub poster_url: Option<String>,
    pub backdrop_url: Option<String>,
    pub release_date: Option<String>,
    pub rating: f64,
    pub vote_count: i64,
    pub genre_ids: Vec<i64>,
    pub original_language: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TmdbListResponse {
    pub page: i64,
    pub total_pages: i64,
    pub total_results: i64,
    pub results: Vec<TmdbMediaSummary>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TmdbGenre {
    pub id: i64,
    pub name: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TmdbCastMember {
    pub id: i64,
    pub name: String,
    pub character: Option<String>,
    pub profile_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TmdbVideo {
    pub key: String,
    pub name: String,
    pub site: String,
    pub video_type: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TmdbSeasonSummary {
    pub id: i64,
    pub season_number: i64,
    pub name: String,
    pub episode_count: i64,
    pub air_date: Option<String>,
    pub poster_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TmdbEpisode {
    pub id: i64,
    pub episode_number: i64,
    pub season_number: i64,
    pub name: String,
    pub overview: String,
    pub air_date: Option<String>,
    pub runtime: Option<i64>,
    pub rating: f64,
    pub still_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TmdbDetail {
    pub id: i64,
    pub media_type: String,
    pub title: String,
    pub tagline: Option<String>,
    pub overview: String,
    pub poster_url: Option<String>,
    pub backdrop_url: Option<String>,
    pub release_date: Option<String>,
    pub status: Option<String>,
    pub runtime: Option<i64>,
    pub rating: f64,
    pub vote_count: i64,
    pub imdb_id: Option<String>,
    pub genres: Vec<TmdbGenre>,
    pub cast: Vec<TmdbCastMember>,
    pub directors: Vec<String>,
    pub videos: Vec<TmdbVideo>,
    pub seasons: Vec<TmdbSeasonSummary>,
    pub similar: Vec<TmdbMediaSummary>,
    pub recommendations: Vec<TmdbMediaSummary>,
    pub watch_providers: Vec<String>,
}

pub fn build_http_client(db: &Database) -> Client {
    let timeout_secs = db
        .get_setting("network_timeout_secs")
        .ok()
        .flatten()
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(20)
        .clamp(5, 120);

    let mut builder = Client::builder()
        .timeout(Duration::from_secs(timeout_secs))
        .user_agent("BIT-LIVE/0.1.0");

    if let Ok(Some(proxy_url)) = db.get_setting("network_proxy_url") {
        let trimmed = proxy_url.trim();
        if !trimmed.is_empty() {
            if let Ok(proxy) = reqwest::Proxy::all(trimmed) {
                builder = builder.proxy(proxy);
            }
        }
    }

    builder.build().unwrap_or_else(|_| Client::new())
}

fn image_url(path: Option<&str>, size: &str) -> Option<String> {
    path.filter(|p| !p.is_empty())
        .map(|p| format!("{}/{}{}", TMDB_IMAGE_BASE, size, p))
}

fn parse_summary(v: &Value, default_type: &str) -> Option<TmdbMediaSummary> {
    let id = v.get("id")?.as_i64()?;
    let media_type = v
        .get("media_type")
        .and_then(|x| x.as_str())
        .unwrap_or(default_type)
        .to_string();
    if media_type != "movie" && media_type != "tv" {
        return None;
    }
    let title = v
        .get("title")
        .or_else(|| v.get("name"))
        .and_then(|x| x.as_str())
        .unwrap_or("Untitled")
        .to_string();
    let overview = v
        .get("overview")
        .and_then(|x| x.as_str())
        .unwrap_or("")
        .to_string();
    let poster_url = image_url(v.get("poster_path").and_then(|x| x.as_str()), "w500");
    let backdrop_url = image_url(v.get("backdrop_path").and_then(|x| x.as_str()), "w1280");
    let release_date = v
        .get("release_date")
        .or_else(|| v.get("first_air_date"))
        .and_then(|x| x.as_str())
        .map(|s| s.to_string());
    let rating = v.get("vote_average").and_then(|x| x.as_f64()).unwrap_or(0.0);
    let vote_count = v.get("vote_count").and_then(|x| x.as_i64()).unwrap_or(0);
    let genre_ids = v
        .get("genre_ids")
        .and_then(|x| x.as_array())
        .map(|arr| arr.iter().filter_map(|g| g.as_i64()).collect())
        .unwrap_or_default();
    let original_language = v
        .get("original_language")
        .and_then(|x| x.as_str())
        .map(|s| s.to_string());

    Some(TmdbMediaSummary {
        id,
        media_type,
        title,
        overview,
        poster_url,
        backdrop_url,
        release_date,
        rating,
        vote_count,
        genre_ids,
        original_language,
    })
}

fn get_api_key(db: &Database) -> AppResult<String> {
    if let Some(k) = db.get_setting("tmdb_api_key")? {
        let trimmed = k.trim().to_string();
        if !trimmed.is_empty() {
            return Ok(trimmed);
        }
    }
    if let Ok(env_key) = std::env::var("TMDB_API_KEY") {
        if !env_key.trim().is_empty() {
            return Ok(env_key.trim().to_string());
        }
    }
    Err(AppError::NotConfigured(
        "TMDB API key is not configured. Add your key in Settings -> Advanced -> API Keys.".into(),
    ))
}

fn get_lang(db: &Database) -> String {
    match db.get_setting("language").ok().flatten().as_deref() {
        Some("ar") => "ar-SA".into(),
        _ => "en-US".into(),
    }
}

async fn tmdb_get(db: &Database, path: &str, extra_query: &[(&str, String)], ttl_secs: i64) -> AppResult<Value> {
    let api_key = get_api_key(db)?;
    let lang = get_lang(db);
    let cache_key = format!("tmdb:{}:{}:{:?}", path, lang, extra_query);
    if let Some(cached) = db.cache_get(&cache_key)? {
        if let Ok(v) = serde_json::from_str::<Value>(&cached) {
            return Ok(v);
        }
    }

    let client = build_http_client(db);
    let mut url = format!("{}{}?language={}", TMDB_BASE, path, urlencoding::encode(&lang));
    // Support both TMDB v3 api_key and v4 Bearer token
    let is_bearer = api_key.starts_with("eyJ");
    if !is_bearer {
        url.push_str(&format!("&api_key={}", urlencoding::encode(&api_key)));
    }
    for (k, v) in extra_query {
        url.push_str(&format!("&{}={}", k, urlencoding::encode(v)));
    }

    let mut req = client.get(&url);
    if is_bearer {
        req = req.bearer_auth(&api_key);
    }

    let resp = req.send().await?;
    let status = resp.status();
    if !status.is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(AppError::External(format!("TMDB HTTP {}: {}", status, body)));
    }
    let text = resp.text().await?;
    let val: Value = serde_json::from_str(&text)?;
    let _ = db.cache_set(&cache_key, &text, ttl_secs);
    Ok(val)
}

pub async fn fetch_list(
    db: &Database,
    endpoint: &str,
    default_type: &str,
    page: i64,
    extra: &[(&str, String)],
) -> AppResult<TmdbListResponse> {
    if get_api_key(db).is_err() {
        let genre_id = extra
            .iter()
            .find(|(k, _)| *k == "with_genres")
            .map(|(_, v)| v.as_str());
        return crate::services::cinemeta::fetch_list(db, endpoint, default_type, page, genre_id).await;
    }
    let mut query = vec![("page", page.max(1).to_string())];
    query.extend_from_slice(extra);
    let val = tmdb_get(db, endpoint, &query, 900).await?;
    let results = val
        .get("results")
        .and_then(|x| x.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|item| parse_summary(item, default_type))
                .collect()
        })
        .unwrap_or_default();
    Ok(TmdbListResponse {
        page: val.get("page").and_then(|x| x.as_i64()).unwrap_or(1),
        total_pages: val.get("total_pages").and_then(|x| x.as_i64()).unwrap_or(1),
        total_results: val.get("total_results").and_then(|x| x.as_i64()).unwrap_or(0),
        results,
    })
}

pub async fn fetch_genres(db: &Database, media_type: &str) -> AppResult<Vec<TmdbGenre>> {
    if get_api_key(db).is_err() {
        return Ok(crate::services::cinemeta::default_genres(media_type));
    }
    let path = if media_type == "tv" {
        "/genre/tv/list"
    } else {
        "/genre/movie/list"
    };
    let val = tmdb_get(db, path, &[], 86400).await?;
    let genres = val
        .get("genres")
        .and_then(|x| x.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|g| {
                    Some(TmdbGenre {
                        id: g.get("id")?.as_i64()?,
                        name: g.get("name")?.as_str()?.to_string(),
                    })
                })
                .collect()
        })
        .unwrap_or_default();
    Ok(genres)
}

pub async fn fetch_detail(db: &Database, media_type: &str, id: i64) -> AppResult<TmdbDetail> {
    if get_api_key(db).is_err() {
        return crate::services::cinemeta::fetch_detail(db, media_type, id).await;
    }
    let path = if media_type == "tv" {
        format!("/tv/{}", id)
    } else {
        format!("/movie/{}", id)
    };
    let region = db
        .get_setting("region")?
        .unwrap_or_else(|| "US".into());
    let val = tmdb_get(
        db,
        &path,
        &[(
            "append_to_response",
            "credits,videos,similar,recommendations,external_ids,watch/providers".into(),
        )],
        1800,
    )
    .await?;

    let title = val
        .get("title")
        .or_else(|| val.get("name"))
        .and_then(|x| x.as_str())
        .unwrap_or("Untitled")
        .to_string();
    let overview = val
        .get("overview")
        .and_then(|x| x.as_str())
        .unwrap_or("")
        .to_string();
    let genres = val
        .get("genres")
        .and_then(|x| x.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|g| {
                    Some(TmdbGenre {
                        id: g.get("id")?.as_i64()?,
                        name: g.get("name")?.as_str()?.to_string(),
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    let cast = val
        .pointer("/credits/cast")
        .and_then(|x| x.as_array())
        .map(|arr| {
            arr.iter()
                .take(18)
                .filter_map(|c| {
                    Some(TmdbCastMember {
                        id: c.get("id")?.as_i64()?,
                        name: c.get("name")?.as_str()?.to_string(),
                        character: c.get("character").and_then(|x| x.as_str()).map(|s| s.to_string()),
                        profile_url: image_url(c.get("profile_path").and_then(|x| x.as_str()), "w185"),
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    let directors = val
        .pointer("/credits/crew")
        .and_then(|x| x.as_array())
        .map(|arr| {
            arr.iter()
                .filter(|c| c.get("job").and_then(|j| j.as_str()) == Some("Director"))
                .filter_map(|c| c.get("name").and_then(|n| n.as_str()).map(|s| s.to_string()))
                .collect()
        })
        .unwrap_or_default();

    let videos = val
        .pointer("/videos/results")
        .and_then(|x| x.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|v| {
                    Some(TmdbVideo {
                        key: v.get("key")?.as_str()?.to_string(),
                        name: v.get("name")?.as_str()?.to_string(),
                        site: v.get("site")?.as_str()?.to_string(),
                        video_type: v.get("type")?.as_str()?.to_string(),
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    let seasons = val
        .get("seasons")
        .and_then(|x| x.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|s| {
                    Some(TmdbSeasonSummary {
                        id: s.get("id")?.as_i64()?,
                        season_number: s.get("season_number")?.as_i64()?,
                        name: s.get("name")?.as_str()?.to_string(),
                        episode_count: s.get("episode_count").and_then(|x| x.as_i64()).unwrap_or(0),
                        air_date: s.get("air_date").and_then(|x| x.as_str()).map(|x| x.to_string()),
                        poster_url: image_url(s.get("poster_path").and_then(|x| x.as_str()), "w342"),
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    let similar = val
        .pointer("/similar/results")
        .and_then(|x| x.as_array())
        .map(|arr| {
            arr.iter()
                .take(12)
                .filter_map(|i| parse_summary(i, media_type))
                .collect()
        })
        .unwrap_or_default();

    let recommendations = val
        .pointer("/recommendations/results")
        .and_then(|x| x.as_array())
        .map(|arr| {
            arr.iter()
                .take(12)
                .filter_map(|i| parse_summary(i, media_type))
                .collect()
        })
        .unwrap_or_default();

    let watch_providers = val
        .pointer(&format!("/watch/providers/results/{}/flatrate", region))
        .and_then(|x| x.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|p| p.get("provider_name").and_then(|x| x.as_str()).map(|s| s.to_string()))
                .collect()
        })
        .unwrap_or_default();

    let imdb_id = val
        .get("imdb_id")
        .or_else(|| val.pointer("/external_ids/imdb_id"))
        .and_then(|x| x.as_str())
        .map(|s| s.to_string());

    let runtime = val.get("runtime").and_then(|x| x.as_i64()).or_else(|| {
        val.get("episode_run_time")
            .and_then(|x| x.as_array())
            .and_then(|a| a.first())
            .and_then(|x| x.as_i64())
    });

    Ok(TmdbDetail {
        id,
        media_type: media_type.to_string(),
        title,
        tagline: val.get("tagline").and_then(|x| x.as_str()).map(|s| s.to_string()),
        overview,
        poster_url: image_url(val.get("poster_path").and_then(|x| x.as_str()), "w500"),
        backdrop_url: image_url(val.get("backdrop_path").and_then(|x| x.as_str()), "w1280"),
        release_date: val
            .get("release_date")
            .or_else(|| val.get("first_air_date"))
            .and_then(|x| x.as_str())
            .map(|s| s.to_string()),
        status: val.get("status").and_then(|x| x.as_str()).map(|s| s.to_string()),
        runtime,
        rating: val.get("vote_average").and_then(|x| x.as_f64()).unwrap_or(0.0),
        vote_count: val.get("vote_count").and_then(|x| x.as_i64()).unwrap_or(0),
        imdb_id,
        genres,
        cast,
        directors,
        videos,
        seasons,
        similar,
        recommendations,
        watch_providers,
    })
}

pub async fn fetch_season(db: &Database, tv_id: i64, season_number: i64) -> AppResult<Vec<TmdbEpisode>> {
    if get_api_key(db).is_err() {
        return crate::services::cinemeta::fetch_season(db, tv_id, season_number).await;
    }
    let path = format!("/tv/{}/season/{}", tv_id, season_number);
    let val = tmdb_get(db, &path, &[], 1800).await?;
    let eps = val
        .get("episodes")
        .and_then(|x| x.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|e| {
                    Some(TmdbEpisode {
                        id: e.get("id")?.as_i64()?,
                        episode_number: e.get("episode_number")?.as_i64()?,
                        season_number: e.get("season_number").and_then(|x| x.as_i64()).unwrap_or(season_number),
                        name: e.get("name").and_then(|x| x.as_str()).unwrap_or("Episode").to_string(),
                        overview: e.get("overview").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                        air_date: e.get("air_date").and_then(|x| x.as_str()).map(|s| s.to_string()),
                        runtime: e.get("runtime").and_then(|x| x.as_i64()),
                        rating: e.get("vote_average").and_then(|x| x.as_f64()).unwrap_or(0.0),
                        still_url: image_url(e.get("still_path").and_then(|x| x.as_str()), "w300"),
                    })
                })
                .collect()
        })
        .unwrap_or_default();
    Ok(eps)
}

pub async fn search_multi(db: &Database, query: &str, page: i64) -> AppResult<TmdbListResponse> {
    if get_api_key(db).is_err() {
        return crate::services::cinemeta::search_multi(db, query, page).await;
    }
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok(TmdbListResponse {
            page: 1,
            total_pages: 1,
            total_results: 0,
            results: vec![],
        });
    }
    fetch_list(
        db,
        "/search/multi",
        "movie",
        page,
        &[("query", trimmed.to_string()), ("include_adult", "false".into())],
    )
    .await
}
