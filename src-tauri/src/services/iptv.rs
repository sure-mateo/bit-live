use crate::db::{Channel, Database, EpgProgram};
use crate::error::AppResult;
use crate::services::tmdb::build_http_client;
use quick_xml::events::Event;
use quick_xml::Reader;
use uuid::Uuid;

fn extract_attr(line: &str, attr: &str) -> Option<String> {
    let needle = format!("{}=\"", attr);
    let start = line.find(&needle)? + needle.len();
    let rest = &line[start..];
    let end = rest.find('"')?;
    let val = rest[..end].trim();
    if val.is_empty() {
        None
    } else {
        Some(val.to_string())
    }
}

fn looks_arabic(name: &str, group: &str) -> bool {
    let has_arabic_chars = name
        .chars()
        .chain(group.chars())
        .any(|c| ('\u{0600}'..='\u{06FF}').contains(&c));
    if has_arabic_chars {
        return true;
    }
    let lower_g = group.to_lowercase();
    let lower_n = name.to_lowercase();
    lower_g.contains("arab")
        || lower_g.contains("arabic")
        || lower_g.contains("egypt")
        || lower_g.contains("saudi")
        || lower_g.contains("gulf")
        || lower_g.contains("maghreb")
        || lower_n.starts_with("ar:")
        || lower_n.starts_with("ar |")
        || lower_n.contains("arabic")
}

pub fn parse_m3u(content: &str, source_id: &str) -> Vec<Channel> {
    let mut channels = Vec::new();
    let mut pending_name = String::new();
    let mut pending_logo: Option<String> = None;
    let mut pending_group = String::from("General");
    let mut pending_tvg_id: Option<String> = None;
    let mut has_extinf = false;

    for raw_line in content.lines() {
        let line = raw_line.trim();
        if line.is_empty() {
            continue;
        }
        if line.starts_with("#EXTINF") {
            has_extinf = true;
            pending_logo = extract_attr(line, "tvg-logo");
            pending_group = extract_attr(line, "group-title").unwrap_or_else(|| "General".into());
            pending_tvg_id = extract_attr(line, "tvg-id");
            pending_name = line
                .rsplit(',')
                .next()
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| "Unknown Channel".into());
        } else if line.starts_with('#') {
            continue;
        } else if has_extinf && (line.starts_with("http://") || line.starts_with("https://") || line.starts_with("rtmp://")) {
            let is_arabic = looks_arabic(&pending_name, &pending_group);
            channels.push(Channel {
                id: Uuid::new_v4().to_string(),
                source_id: source_id.to_string(),
                tvg_id: pending_tvg_id.take(),
                name: std::mem::take(&mut pending_name),
                stream_url: line.to_string(),
                logo_url: pending_logo.take(),
                group_name: std::mem::take(&mut pending_group),
                is_arabic,
                hidden: false,
            });
            pending_group = String::from("General");
            has_extinf = false;
        }
    }
    channels
}

pub async fn refresh_m3u_source(db: &Database, source_id: &str, name: &str, url: &str) -> AppResult<usize> {
    db.upsert_m3u_source(source_id, name, url)?;
    let content = if url.starts_with("http://") || url.starts_with("https://") {
        let client = build_http_client(db);
        match client.get(url).send().await {
            Ok(resp) => {
                if !resp.status().is_success() {
                    let msg = format!("HTTP {}", resp.status());
                    let _ = db.replace_channels(source_id, &[], Some(&msg));
                    return Err(crate::error::AppError::External(msg));
                }
                resp.text().await?
            }
            Err(e) => {
                let msg = e.to_string();
                let _ = db.replace_channels(source_id, &[], Some(&msg));
                return Err(e.into());
            }
        }
    } else {
        std::fs::read_to_string(url)?
    };

    let channels = parse_m3u(&content, source_id);
    let count = channels.len();
    db.replace_channels(source_id, &channels, None)?;
    Ok(count)
}

fn normalize_xmltv_time(raw: &str) -> String {
    // Convert "20261224140000 +0000" -> "2026-12-24T14:00:00Z" (lexicographically sortable)
    let digits: String = raw.chars().take_while(|c| c.is_ascii_digit()).collect();
    if digits.len() >= 14 {
        format!(
            "{}-{}-{}T{}:{}:{}Z",
            &digits[0..4],
            &digits[4..6],
            &digits[6..8],
            &digits[8..10],
            &digits[10..12],
            &digits[12..14]
        )
    } else {
        raw.to_string()
    }
}

pub fn parse_xmltv(xml: &str) -> Vec<EpgProgram> {
    let mut reader = Reader::from_str(xml);
    reader.config_mut().trim_text(true);
    let mut buf = Vec::new();
    let mut programs = Vec::new();

    let mut current: Option<EpgProgram> = None;
    let mut current_tag = String::new();

    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(e)) => {
                let tag = String::from_utf8_lossy(e.name().as_ref()).to_string();
                current_tag = tag.clone();
                if tag == "programme" {
                    let mut channel_id = String::new();
                    let mut start_time = String::new();
                    let mut end_time = String::new();
                    for attr in e.attributes().flatten() {
                        let k = String::from_utf8_lossy(attr.key.as_ref());
                        let v = String::from_utf8_lossy(&attr.value);
                        match k.as_ref() {
                            "channel" => channel_id = v.to_string(),
                            "start" => start_time = normalize_xmltv_time(&v),
                            "stop" => end_time = normalize_xmltv_time(&v),
                            _ => {}
                        }
                    }
                    current = Some(EpgProgram {
                        channel_id,
                        title: String::new(),
                        description: None,
                        start_time,
                        end_time,
                    });
                }
            }
            Ok(Event::Text(t)) => {
                if let Some(ref mut p) = current {
                    if let Ok(text) = t.unescape() {
                        let s = text.into_owned();
                        if current_tag == "title" && p.title.is_empty() {
                            p.title = s;
                        } else if current_tag == "desc" {
                            p.description = Some(s);
                        }
                    }
                }
            }
            Ok(Event::End(e)) => {
                let tag = String::from_utf8_lossy(e.name().as_ref()).to_string();
                if tag == "programme" {
                    if let Some(p) = current.take() {
                        if !p.channel_id.is_empty() && !p.title.is_empty() {
                            programs.push(p);
                        }
                    }
                }
                current_tag.clear();
            }
            Ok(Event::Eof) => break,
            Err(_) => break,
            _ => {}
        }
        buf.clear();
    }
    programs
}

pub async fn refresh_epg_url(db: &Database, url: &str) -> AppResult<usize> {
    let client = build_http_client(db);
    let xml = client.get(url).send().await?.error_for_status()?.text().await?;
    let programs = parse_xmltv(&xml);
    let count = programs.len();
    db.replace_epg_programs(&programs)?;
    db.set_setting("epg_url", url)?;
    Ok(count)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_m3u() {
        let sample = r#"#EXTM3U
#EXTINF:-1 tvg-id="bbc.uk" tvg-logo="https://example.com/bbc.png" group-title="News",BBC World News
https://example.com/live/bbc.m3u8
#EXTINF:-1 group-title="Arabic",قناة تجريبية
https://example.com/live/ar.m3u8
"#;
        let chs = parse_m3u(sample, "src-1");
        assert_eq!(chs.len(), 2);
        assert_eq!(chs[0].name, "BBC World News");
        assert_eq!(chs[0].group_name, "News");
        assert!(!chs[0].is_arabic);
        assert!(chs[1].is_arabic);
    }

    #[test]
    fn test_parse_xmltv() {
        let xml = r#"<tv><programme start="20261224100000 +0000" stop="20261224110000 +0000" channel="bbc.uk"><title>Morning News</title><desc>Live report</desc></programme></tv>"#;
        let progs = parse_xmltv(xml);
        assert_eq!(progs.len(), 1);
        assert_eq!(progs[0].channel_id, "bbc.uk");
        assert_eq!(progs[0].title, "Morning News");
    }
}
