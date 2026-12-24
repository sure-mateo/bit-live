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

#[cfg(not(any(target_os = "android", target_os = "ios")))]
mod inner {
    use super::{TorrentEngineStatus, TorrentStreamResponse};
    use crate::error::{AppError, AppResult};
    use librqbit::api::Api;
    use librqbit::http_api::{HttpApi, HttpApiOptions};
    use librqbit::{AddTorrent, AddTorrentOptions, AddTorrentResponse, Session, SessionOptions};
    use std::path::PathBuf;
    use std::sync::Arc;
    use librqbit_dualstack_sockets::TcpListener;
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

        pub async fn play_magnet(
            &self,
            info_hash_or_magnet: &str,
            preferred_file_idx: Option<usize>,
        ) -> AppResult<TorrentStreamResponse> {
            let (session, port) = self.ensure_started().await?;
            let magnet = if info_hash_or_magnet.trim().starts_with("magnet:") {
                info_hash_or_magnet.trim().to_string()
            } else {
                format!("magnet:?xt=urn:btih:{}", info_hash_or_magnet.trim())
            };

            let add_resp = session
                .add_torrent(
                    AddTorrent::from_url(magnet.clone()),
                    Some(AddTorrentOptions {
                        overwrite: true,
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

            // Wait briefly for metadata so we can pick the video file
            let _ = handle.wait_until_initialized().await;

            let (file_idx, filename) = handle
                .with_metadata(|meta| {
                    if let Some(idx) = preferred_file_idx {
                        if let Some(info) = meta.file_infos.get(idx) {
                            return (idx, info.relative_filename.to_string_lossy().to_string());
                        }
                    }
                    // Otherwise pick the largest video file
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
            let stream_url = format!(
                "http://127.0.0.1:{}/torrents/{}/stream/{}",
                port, torrent_id, file_idx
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
    use super::{TorrentEngineStatus, TorrentStreamResponse};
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

        pub async fn play_magnet(
            &self,
            _info_hash_or_magnet: &str,
            _preferred_file_idx: Option<usize>,
        ) -> AppResult<TorrentStreamResponse> {
            Err(AppError::NotConfigured(
                "Local P2P streaming engine is only supported on Desktop builds right now.".into(),
            ))
        }
    }
}

pub use inner::TorrentService;
