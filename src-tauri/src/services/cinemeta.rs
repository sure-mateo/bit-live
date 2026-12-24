use crate::db::Database;
use crate::error::AppResult;
use crate::services::tmdb::{
    build_http_client, TmdbCastMember, TmdbDetail, TmdbEpisode, TmdbGenre, TmdbListResponse,
    TmdbMediaSummary, TmdbSeasonSummary, TmdbVideo,
};
use serde_json::Value;

const CINEMETA_BASE: &str = "https://v3-cinemeta.strem.io";

fn parse_meta_summary(v: &Value, default_type: &str) -> Option<TmdbMediaSummary> {
    let raw_id = v.get("id")?.as_str()?;
    // Encode IMDB id deterministically into a positive i64 if numeric "tt1234567"
    let num_id = raw_id
        .trim_start_matches("tt")
        .parse::<i64>()
        .ok()
        .unwrap_or_else(|| {
            use std::hash::{Hash, Hasher};
            let mut h = std::collections::hash_map::DefaultHasher::new();
            raw_id.hash(&mut h);
            (h.finish() & 0x7FFF_FFFF_FFFF) as i64
        });

    let ctype = v.get("type").and_then(|x| x.as_str()).unwrap_or(default_type);
    let media_type = if ctype == "series" || ctype == "tv" {
        "tv"
    } else {
        "movie"
    }
    .to_string();

    let title = v
        .get("name")
        .or_else(|| v.get("title"))
        .and_then(|x| x.as_str())
        .unwrap_or("Untitled")
        .to_string();

    let overview = v
        .get("description")
        .and_then(|x| x.as_str())
        .unwrap_or("")
        .to_string();

    let poster_url = v
        .get("poster")
        .and_then(|x| x.as_str())
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string());

    let backdrop_url = v
        .get("background")
        .and_then(|x| x.as_str())
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .or_else(|| poster_url.clone());

    let release_date = v
        .get("releaseInfo")
        .or_else(|| v.get("year"))
        .and_then(|x| {
            x.as_str()
                .map(|s| s.to_string())
                .or_else(|| x.as_i64().map(|n| n.to_string()))
        });

    let rating = v
        .get("imdbRating")
        .and_then(|x| {
            x.as_f64()
                .or_else(|| x.as_str().and_then(|s| s.parse::<f64>().ok()))
        })
        .unwrap_or(0.0);

    Some(TmdbMediaSummary {
        id: num_id,
        media_type,
        title,
        overview,
        poster_url,
        backdrop_url,
        release_date,
        rating,
        vote_count: 0,
        genre_ids: vec![],
        original_language: Some("en".into()),
    })
}

fn format_imdb_id(id: i64) -> String {
    format!("tt{:07}", id)
}

async fn get_json_cached(db: &Database, url: &str, ttl_secs: i64) -> AppResult<Value> {
    let key = format!("cinemeta:{}", url);
    if let Some(cached) = db.cache_get(&key)? {
        if let Ok(v) = serde_json::from_str::<Value>(&cached) {
            return Ok(v);
        }
    }
    let client = build_http_client(db);
    let text = client.get(url).send().await?.error_for_status()?.text().await?;
    let val: Value = serde_json::from_str(&text)?;
    let _ = db.cache_set(&key, &text, ttl_secs);
    Ok(val)
}

pub fn default_genres(media_type: &str) -> Vec<TmdbGenre> {
    let list: &[(i64, &str)] = if media_type == "tv" {
        &[
            (1, "Action"),
            (2, "Adventure"),
            (3, "Animation"),
            (4, "Comedy"),
            (5, "Crime"),
            (6, "Documentary"),
            (7, "Drama"),
            (8, "Family"),
            (9, "Fantasy"),
            (10, "Mystery"),
            (11, "Sci-Fi"),
            (12, "Thriller"),
        ]
    } else {
        &[
            (1, "Action"),
            (2, "Adventure"),
            (3, "Animation"),
            (4, "Comedy"),
            (5, "Crime"),
            (6, "Documentary"),
            (7, "Drama"),
            (8, "Family"),
            (9, "Fantasy"),
            (10, "Horror"),
            (11, "Mystery"),
            (12, "Romance"),
            (13, "Sci-Fi"),
            (14, "Thriller"),
        ]
    };
    list.iter()
        .map(|(id, name)| TmdbGenre {
            id: *id,
            name: (*name).to_string(),
        })
        .collect()
}

pub async fn fetch_list(
    db: &Database,
    endpoint: &str,
    default_type: &str,
    page: i64,
    genre_id: Option<&str>,
) -> AppResult<TmdbListResponse> {
    let ctype = if default_type == "tv" || endpoint.contains("/tv") {
        "series"
    } else {
        "movie"
    };
    let catalog = if endpoint.contains("top_rated") {
        "top"
    } else if endpoint.contains("upcoming") || endpoint.contains("on_the_air") || endpoint.contains("airing_today") {
        "year"
    } else {
        "top"
    };
    let skip = (page.max(1) - 1) * 20;

    let url = if let Some(gid_str) = genre_id.filter(|s| !s.is_empty()) {
        let gname = gid_str
            .parse::<i64>()
            .ok()
            .and_then(|gid| {
                default_genres(default_type)
                    .into_iter()
                    .find(|g| g.id == gid)
                    .map(|g| g.name)
            })
            .unwrap_or_else(|| gid_str.to_string());
        format!(
            "{}/catalog/{}/{}/genre={}&skip={}.json",
            CINEMETA_BASE,
            ctype,
            catalog,
            urlencoding::encode(&gname),
            skip
        )
    } else {
        format!(
            "{}/catalog/{}/{}/skip={}.json",
            CINEMETA_BASE, ctype, catalog, skip
        )
    };

    let val = get_json_cached(db, &url, 900).await?;
    let results: Vec<TmdbMediaSummary> = val
        .get("metas")
        .and_then(|x| x.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|m| parse_meta_summary(m, default_type))
                .collect()
        })
        .unwrap_or_default();

    let total_results = results.len() as i64;
    Ok(TmdbListResponse {
        page: page.max(1),
        total_pages: if results.len() >= 20 { page.max(1) + 5 } else { page.max(1) },
        total_results,
        results,
    })
}

pub async fn fetch_detail(db: &Database, media_type: &str, id: i64) -> AppResult<TmdbDetail> {
    let ctype = if media_type == "tv" { "series" } else { "movie" };
    let imdb_id = format_imdb_id(id);
    let url = format!("{}/meta/{}/{}.json", CINEMETA_BASE, ctype, imdb_id);
    let val = get_json_cached(db, &url, 1800).await?;
    let meta = val.get("meta").unwrap_or(&val);

    let title = meta
        .get("name")
        .and_then(|x| x.as_str())
        .unwrap_or("Untitled")
        .to_string();
    let overview = meta
        .get("description")
        .and_then(|x| x.as_str())
        .unwrap_or("")
        .to_string();
    let poster_url = meta.get("poster").and_then(|x| x.as_str()).map(|s| s.to_string());
    let backdrop_url = meta
        .get("background")
        .and_then(|x| x.as_str())
        .map(|s| s.to_string())
        .or_else(|| poster_url.clone());
    let release_date = meta.get("releaseInfo").and_then(|x| x.as_str()).map(|s| s.to_string());
    let runtime = meta
        .get("runtime")
        .and_then(|x| x.as_str())
        .and_then(|s| s.split_whitespace().next())
        .and_then(|n| n.parse::<i64>().ok());
    let rating = meta
        .get("imdbRating")
        .and_then(|x| {
            x.as_f64()
                .or_else(|| x.as_str().and_then(|s| s.parse::<f64>().ok()))
        })
        .unwrap_or(0.0);

    let genres = meta
        .get("genres")
        .and_then(|x| x.as_array())
        .map(|arr| {
            arr.iter()
                .enumerate()
                .filter_map(|(idx, g)| {
                    Some(TmdbGenre {
                        id: (idx + 1) as i64,
                        name: g.as_str()?.to_string(),
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    let cast = meta
        .get("cast")
        .and_then(|x| x.as_array())
        .map(|arr| {
            arr.iter()
                .enumerate()
                .filter_map(|(idx, c)| {
                    Some(TmdbCastMember {
                        id: (idx + 1) as i64,
                        name: c.as_str()?.to_string(),
                        character: None,
                        profile_url: None,
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    let directors = meta
        .get("director")
        .and_then(|x| x.as_array())
        .map(|arr| arr.iter().filter_map(|d| d.as_str().map(|s| s.to_string())).collect())
        .unwrap_or_default();

    let videos = meta
        .get("trailers")
        .and_then(|x| x.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|t| {
                    Some(TmdbVideo {
                        key: t.get("source")?.as_str()?.to_string(),
                        name: "Trailer".into(),
                        site: "YouTube".into(),
                        video_type: t
                            .get("type")
                            .and_then(|x| x.as_str())
                            .unwrap_or("Trailer")
                            .to_string(),
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    let mut seasons_map = std::collections::BTreeMap::<i64, i64>::new();
    if let Some(arr) = meta.get("videos").and_then(|x| x.as_array()) {
        for v in arr {
            if let Some(sn) = v.get("season").and_then(|x| x.as_i64()) {
                *seasons_map.entry(sn).or_insert(0) += 1;
            }
        }
    }
    let seasons = seasons_map
        .into_iter()
        .map(|(sn, count)| TmdbSeasonSummary {
            id: sn,
            season_number: sn,
            name: if sn == 0 {
                "Specials".into()
            } else {
                format!("Season {}", sn)
            },
            episode_count: count,
            air_date: None,
            poster_url: poster_url.clone(),
        })
        .collect();

    Ok(TmdbDetail {
        id,
        media_type: media_type.to_string(),
        title,
        tagline: None,
        overview,
        poster_url,
        backdrop_url,
        release_date,
        status: meta.get("status").and_then(|x| x.as_str()).map(|s| s.to_string()),
        runtime,
        rating,
        vote_count: 0,
        imdb_id: Some(imdb_id),
        genres,
        cast,
        directors,
        videos,
        seasons,
        similar: vec![],
        recommendations: vec![],
        watch_providers: vec![],
    })
}

pub async fn fetch_season(db: &Database, tv_id: i64, season_number: i64) -> AppResult<Vec<TmdbEpisode>> {
    let imdb_id = format_imdb_id(tv_id);
    let url = format!("{}/meta/series/{}.json", CINEMETA_BASE, imdb_id);
    let val = get_json_cached(db, &url, 1800).await?;
    let meta = val.get("meta").unwrap_or(&val);

    let episodes = meta
        .get("videos")
        .and_then(|x| x.as_array())
        .map(|arr| {
            arr.iter()
                .filter(|v| v.get("season").and_then(|x| x.as_i64()) == Some(season_number))
                .filter_map(|v| {
                    let ep_num = v.get("episode").or_else(|| v.get("number")).and_then(|x| x.as_i64())?;
                    Some(TmdbEpisode {
                        id: season_number * 10000 + ep_num,
                        episode_number: ep_num,
                        season_number,
                        name: v
                            .get("name")
                            .or_else(|| v.get("title"))
                            .and_then(|x| x.as_str())
                            .unwrap_or("Episode")
                            .to_string(),
                        overview: v
                            .get("overview")
                            .or_else(|| v.get("description"))
                            .and_then(|x| x.as_str())
                            .unwrap_or("")
                            .to_string(),
                        air_date: v.get("released").and_then(|x| x.as_str()).map(|s| s.to_string()),
                        runtime: None,
                        rating: 0.0,
                        still_url: v.get("thumbnail").and_then(|x| x.as_str()).map(|s| s.to_string()),
                    })
                })
                .collect()
        })
        .unwrap_or_default();

    Ok(episodes)
}

pub async fn search_multi(db: &Database, query: &str, page: i64) -> AppResult<TmdbListResponse> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok(TmdbListResponse {
            page: 1,
            total_pages: 1,
            total_results: 0,
            results: vec![],
        });
    }
    let encoded = urlencoding::encode(trimmed);
    let movie_url = format!("{}/catalog/movie/top/search={}.json", CINEMETA_BASE, encoded);
    let series_url = format!("{}/catalog/series/top/search={}.json", CINEMETA_BASE, encoded);

    let (m_res, s_res) = tokio::join!(
        get_json_cached(db, &movie_url, 600),
        get_json_cached(db, &series_url, 600)
    );

    let mut results = Vec::new();
    if let Ok(mv) = m_res {
        if let Some(arr) = mv.get("metas").and_then(|x| x.as_array()) {
            results.extend(arr.iter().filter_map(|m| parse_meta_summary(m, "movie")));
        }
    }
    if let Ok(sv) = s_res {
        if let Some(arr) = sv.get("metas").and_then(|x| x.as_array()) {
            results.extend(arr.iter().filter_map(|m| parse_meta_summary(m, "tv")));
        }
    }

    Ok(TmdbListResponse {
        page: page.max(1),
        total_pages: 1,
        total_results: results.len() as i64,
        results,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_format_imdb_id_and_genres() {
        assert_eq!(format_imdb_id(111161), "tt0111161");
        assert!(!default_genres("movie").is_empty());
        assert!(!default_genres("tv").is_empty());
    }
}
