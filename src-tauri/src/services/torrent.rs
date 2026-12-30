use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TorrentStreamResponse {
    pub torrent_id: usize,
    pub file_idx: usize,
    pub filename: String,
    pub stream_url: String,
    pub info_hash: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TorrentEngineStatus {
    pub supported: bool,
    pub running: bool,
    pub port: Option<u16>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TorrentItemInfo {
    pub id: usize,
    pub name: String,
    pub info_hash: String,
    pub state: String,
    pub progress_percent: f64,
    pub progress_bytes: u64,
    pub total_bytes: u64,
    pub download_mbps: f64,
    pub finished: bool,
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
mod inner {
    use super::{TorrentEngineStatus, TorrentItemInfo, TorrentStreamResponse};
    use crate::error::{AppError, AppResult};
    use librqbit::api::Api;
    use librqbit::http_api::{HttpApi, HttpApiOptions};
    use librqbit::{AddTorrent, AddTorrentOptions, AddTorrentResponse, Session, SessionOptions};
    use librqbit_dualstack_sockets::TcpListener;
    use std::path::PathBuf;
    use std::sync::Arc;
    use tokio::sync::Mutex;

    struct RunningEngine {
        session: Arc<Session>,
        port: u16,
    }

    pub struct TorrentService {
        inner: Mutex<Option<RunningEngine>>,
        download_dir: PathBuf,
    }

    impl TorrentService {
        pub fn new(download_dir: PathBuf) -> Self {
            Self {
                inner: Mutex::new(None),
                download_dir,
            }
        }

        async fn ensure_started(&self) -> AppResult<(Arc<Session>, u16)> {
            let mut guard = self.inner.lock().await;
            if let Some(ref running) = *guard {
                return Ok((Arc::clone(&running.session), running.port));
            }

            std::fs::create_dir_all(&self.download_dir)?;
            let opts = SessionOptions {
                persistence: None,
                fastresume: false,
                ..Default::default()
            };
            let session = Session::new_with_opts(self.download_dir.clone(), opts)
                .await
                .map_err(|e| AppError::External(format!("Failed to start P2P engine: {}", e)))?;

            let addr: std::net::SocketAddr = "127.0.0.1:0".parse().unwrap();
            let listener = TcpListener::bind_tcp(addr, Default::default())
                .map_err(|e| AppError::External(format!("Failed to bind local stream server: {}", e)))?;
            let port = listener.bind_addr().port();

            // Allow Windows/macOS/Linux Tauri WebView origins inside librqbit's built-in HTTP API CORS layer
            if std::env::var_os("CORS_ALLOW_REGEXP").is_none() {
                std::env::set_var(
                    "CORS_ALLOW_REGEXP",
                    r"^(https?://tauri\.localhost|tauri://localhost|http://localhost:\d+|http://127\.0\.0\.1:\d+)$",
                );
            }

            let api = Api::new(Arc::clone(&session), None, None);
            let http_api = HttpApi::new(
                api,
                Some(HttpApiOptions {
                    read_only: false,
                    ..Default::default()
                }),
            );
            tokio::spawn(async move {
                let _ = http_api.make_http_api_and_run(listener, None).await;
            });

            *guard = Some(RunningEngine {
                session: Arc::clone(&session),
                port,
            });
            Ok((session, port))
        }

        pub async fn status(&self) -> TorrentEngineStatus {
            let guard = self.inner.lock().await;
            match *guard {
                Some(ref r) => TorrentEngineStatus {
                    supported: true,
                    running: true,
                    port: Some(r.port),
                    message: format!("Local P2P streaming server running on 127.0.0.1:{}", r.port),
                },
                None => TorrentEngineStatus {
                    supported: true,
                    running: false,
                    port: None,
                    message: "Ready — starts automatically when you play a Torrent/Magnet stream.".into(),
                },
            }
        }

        pub async fn list_torrents(&self) -> Vec<TorrentItemInfo> {
            let guard = self.inner.lock().await;
            let Some(ref running) = *guard else {
                return Vec::new();
            };

            running.session.with_torrents(|iter| {
                iter.map(|(id, handle)| {
                    let stats = handle.stats();
                    let name = handle
                        .name()
                        .unwrap_or_else(|| handle.info_hash().as_string());
                    let percent = if stats.total_bytes > 0 {
                        (stats.progress_bytes as f64 / stats.total_bytes as f64) * 100.0
                    } else {
                        0.0
                    };
                    let download_mbps = stats
                        .live
                        .as_ref()
                        .map(|l| l.download_speed.mbps)
                        .unwrap_or(0.0);

                    TorrentItemInfo {
                        id,
                        name,
                        info_hash: handle.info_hash().as_string(),
                        state: format!("{:?}", stats.state),
                        progress_percent: (percent * 10.0).round() / 10.0,
                        progress_bytes: stats.progress_bytes,
                        total_bytes: stats.total_bytes,
                        download_mbps: (download_mbps * 100.0).round() / 100.0,
                        finished: stats.finished,
                    }
                })
                .collect()
            })
        }

        pub async fn remove_torrent(&self, id: usize, delete_files: bool) -> AppResult<()> {
            let guard = self.inner.lock().await;
            let Some(ref running) = *guard else {
                return Ok(());
            };
            running
                .session
                .delete(id.into(), delete_files)
                .await
                .map_err(|e| AppError::External(format!("Failed to remove torrent: {}", e)))?;
            Ok(())
        }

        pub async fn clear_cache(&self) -> AppResult<u64> {
            // Stop and drop active torrents first so Windows unlocks file handles
            let ids: Vec<usize> = {
                let guard = self.inner.lock().await;
                if let Some(ref running) = *guard {
                    running.session.with_torrents(|iter| iter.map(|(id, _)| id).collect())
                } else {
                    Vec::new()
                }
            };
            for id in ids {
                let _ = self.remove_torrent(id, true).await;
            }
            let mut freed: u64 = 0;
            if self.download_dir.exists() {
                if let Ok(entries) = std::fs::read_dir(&self.download_dir) {
                    for entry in entries.flatten() {
                        let path = entry.path();
                        if let Ok(meta) = entry.metadata() {
                            if meta.is_file() {
                                freed += meta.len();
                                let _ = std::fs::remove_file(&path);
                            } else if meta.is_dir() {
                                let _ = std::fs::remove_dir_all(&path);
                            }
                        }
                    }
                }
            }
            Ok(freed)
        }

        pub async fn play_magnet(
            &self,
            info_hash_or_magnet: &str,
            preferred_file_idx: Option<usize>,
            extra_sources: Option<Vec<String>>,
        ) -> AppResult<TorrentStreamResponse> {
            let (session, port) = self.ensure_started().await?;
            let magnet = if info_hash_or_magnet.trim().starts_with("magnet:") {
                info_hash_or_magnet.trim().to_string()
            } else {
                // Merge Stremio/Torrentio trackers + reliable public announce trackers
                let hash = info_hash_or_magnet.trim();
                let mut seen = std::collections::HashSet::new();
                let mut url = format!("magnet:?xt=urn:btih:{}", hash);

                if let Some(sources) = extra_sources {
                    for s in sources {
                        if let Some(tr) = s.strip_prefix("tracker:") {
                            let tr = tr.trim();
                            if !tr.is_empty() && seen.insert(tr.to_string()) {
                                url.push_str("&tr=");
                                url.push_str(&urlencoding::encode(tr));
                            }
                        }
                    }
                }

                const DEFAULT_TRACKERS: &[&str] = &[
                    "udp://tracker.opentrackr.org:1337/announce",
                    "udp://open.stealth.si:80/announce",
                    "udp://tracker.torrent.eu.org:451/announce",
                    "udp://exodus.desync.com:6969/announce",
                    "udp://tracker.tiny-vps.com:6969/announce",
                    "udp://tracker.openbittorrent.com:6969/announce",
                    "udp://open.demonii.com:1337/announce",
                    "http://tracker.opentrackr.org:1337/announce",
                ];
                for tr in DEFAULT_TRACKERS {
                    if seen.insert((*tr).to_string()) {
                        url.push_str("&tr=");
                        url.push_str(&urlencoding::encode(tr));
                    }
                }
                url
            };

            let add_resp = session
                .add_torrent(
                    AddTorrent::from_url(magnet.clone()),
                    Some(AddTorrentOptions {
                        overwrite: true,
                        only_files: preferred_file_idx.map(|i| vec![i]),
                        ..Default::default()
                    }),
                )
                .await
                .map_err(|e| AppError::External(format!("Failed to add magnet: {}", e)))?;

            let (torrent_id, handle) = match add_resp {
                AddTorrentResponse::Added(id, h) => (id, h),
                AddTorrentResponse::AlreadyManaged(id, h) => (id, h),
                AddTorrentResponse::ListOnly(_) => {
                    return Err(AppError::External("Unexpected ListOnly response".into()));
                }
            };

            // Bound metadata wait so dead/low-seeder torrents fail clearly instead of hanging silently forever
            match tokio::time::timeout(
                std::time::Duration::from_secs(28),
                handle.wait_until_initialized(),
            )
            .await
            {
                Ok(Ok(())) => {}
                Ok(Err(e)) => {
                    return Err(AppError::External(format!(
                        "Failed to fetch torrent metadata: {}",
                        e
                    )));
                }
                Err(_) => {
                    let _ = session.delete(torrent_id.into(), false).await;
                    return Err(AppError::External(
                        "Timed out waiting for peers (28s). Try a stream with more seeders or use a Direct/Debrid stream.".into(),
                    ));
                }
            }

            let (file_idx, filename) = handle
                .with_metadata(|meta| {
                    if let Some(idx) = preferred_file_idx {
                        if let Some(info) = meta.file_infos.get(idx) {
                            return (idx, info.relative_filename.to_string_lossy().to_string());
                        }
                    }
                    meta.file_infos
                        .iter()
                        .enumerate()
                        .filter(|(_, f)| {
                            let n = f.relative_filename.to_string_lossy().to_lowercase();
                            n.ends_with(".mp4")
                                || n.ends_with(".mkv")
                                || n.ends_with(".webm")
                                || n.ends_with(".avi")
                                || n.ends_with(".mov")
                        })
                        .max_by_key(|(_, f)| f.len)
                        .map(|(i, f)| (i, f.relative_filename.to_string_lossy().to_string()))
                        .unwrap_or((0, "video.mp4".to_string()))
                })
                .unwrap_or((preferred_file_idx.unwrap_or(0), "video.mp4".to_string()));

            let info_hash = handle.info_hash().as_string();
            let base_name = std::path::Path::new(&filename)
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("video.mp4");
            let encoded_name = urlencoding::encode(base_name);
            let stream_url = format!(
                "http://127.0.0.1:{}/torrents/{}/stream/{}/{}",
                port, torrent_id, file_idx, encoded_name
            );

            Ok(TorrentStreamResponse {
                torrent_id,
                file_idx,
                filename,
                stream_url,
                info_hash,
            })
        }
    }
}

#[cfg(any(target_os = "android", target_os = "ios"))]
mod inner {
    use super::{TorrentEngineStatus, TorrentItemInfo, TorrentStreamResponse};
    use crate::error::{AppError, AppResult};
    use std::path::PathBuf;

    pub struct TorrentService;

    impl TorrentService {
        pub fn new(_download_dir: PathBuf) -> Self {
            Self
        }

        pub async fn status(&self) -> TorrentEngineStatus {
            TorrentEngineStatus {
                supported: false,
                running: false,
                port: None,
                message: "Built-in P2P engine is available on Desktop. Use direct addon streams or Real-Debrid on mobile.".into(),
            }
        }

        pub async fn list_torrents(&self) -> Vec<TorrentItemInfo> {
            Vec::new()
        }

        pub async fn remove_torrent(&self, _id: usize, _delete_files: bool) -> AppResult<()> {
            Ok(())
        }

        pub async fn clear_cache(&self) -> AppResult<u64> {
            Ok(0)
        }

        pub async fn play_magnet(
            &self,
            _info_hash_or_magnet: &str,
            _preferred_file_idx: Option<usize>,
            _extra_sources: Option<Vec<String>>,
        ) -> AppResult<TorrentStreamResponse> {
            Err(AppError::NotConfigured(
                "Local P2P streaming engine is only supported on Desktop builds right now.".into(),
            ))
        }
    }
}

pub use inner::TorrentService;
