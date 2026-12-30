import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import { openUrl } from "@tauri-apps/plugin-opener";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Cancel01Icon,
  FullScreenIcon,
  PauseIcon,
  PlayIcon,
  VolumeHighIcon,
  VolumeMuteIcon,
  GoBackward10SecIcon,
  GoForward10SecIcon,
} from "@hugeicons/core-free-icons";
import { Button, Select } from "@/components/ui";
import { api } from "@/lib/tauri";
import type { PlayerSource, TorrentItemInfo } from "@/lib/types";

interface PlayerModalProps {
  source: PlayerSource;
  defaultSpeed?: number;
  skipIntro?: boolean;
  hasNextEpisode?: boolean;
  onNextEpisode?: () => void;
  onClose: () => void;
  onEnded?: () => void;
}

function formatTime(secs: number): string {
  if (!Number.isFinite(secs) || secs < 0) return "00:00";
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = Math.floor(secs % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function PlayerModal({
  source,
  defaultSpeed = 1,
  skipIntro = false,
  hasNextEpisode = false,
  onNextEpisode,
  onClose,
  onEnded,
}: PlayerModalProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);

  const [resolvedUrl, setResolvedUrl] = useState<string>(source.url || "");
  const [resolvedName, setResolvedName] = useState<string>(source.subtitle || "");
  const [bootingP2p, setBootingP2p] = useState<boolean>(!source.url && Boolean(source.infoHash));
  const [buffering, setBuffering] = useState<boolean>(true);
  const [p2pStats, setP2pStats] = useState<TorrentItemInfo | null>(null);
  const [torrentId, setTorrentId] = useState<number | null>(null);
  const [elapsedSecs, setElapsedSecs] = useState<number>(0);

  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState(defaultSpeed);
  const [error, setError] = useState<string | null>(null);
  const [levels, setLevels] = useState<{ index: number; label: string }[]>([]);
  const [activeLevel, setActiveLevel] = useState(-1);
  const [audioTracks, setAudioTracks] = useState<{ index: number; label: string }[]>([]);
  const [activeAudio, setActiveAudio] = useState(0);
  const [activeSub, setActiveSub] = useState<string>("off");
  const [showControls, setShowControls] = useState(true);
  const [showInfo, setShowInfo] = useState(false);
  const hideTimer = useRef<number | null>(null);

  // Step 1: If P2P infoHash was provided without a URL, resolve it right inside the player
  useEffect(() => {
    let active = true;
    setError(null);
    if (source.url) {
      setResolvedUrl(source.url);
      setResolvedName(source.subtitle || "");
      setBootingP2p(false);
      return;
    }
    if (!source.infoHash) return;

    setBootingP2p(true);
    setBuffering(true);
    api
      .torrentPlay(source.infoHash, source.fileIdx)
      .then((res) => {
        if (!active) return;
        setTorrentId(res.torrent_id);
        setResolvedUrl(res.stream_url);
        setResolvedName(res.filename);
        setBootingP2p(false);
      })
      .catch((e) => {
        if (!active) return;
        setBootingP2p(false);
        setBuffering(false);
        setError(`P2P engine error: ${String(e)}`);
      });

    return () => {
      active = false;
    };
  }, [source.url, source.infoHash, source.fileIdx, source.subtitle]);

  // Step 2: Poll live P2P download speed/progress while buffering or viewing Info
  useEffect(() => {
    if (!source.infoHash) return;
    const timer = window.setInterval(() => {
      api
        .torrentList()
        .then((list) => {
          const match =
            (torrentId !== null && list.find((t) => t.id === torrentId)) ||
            list.find((t) => t.info_hash.toLowerCase() === source.infoHash?.toLowerCase());
          if (match) setP2pStats(match);
        })
        .catch(() => {});
    }, 1500);
    return () => window.clearInterval(timer);
  }, [source.infoHash, torrentId]);

  // Step 3: Attach HLS.js or native HTML5 video once resolvedUrl is ready
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !resolvedUrl) return;

    setError(null);
    setLevels([]);
    setAudioTracks([]);
    setBuffering(true);

    const isHls = resolvedUrl.includes(".m3u8") || Boolean(source.isLive);

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (isHls && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: Boolean(source.isLive),
      });
      hlsRef.current = hls;
      hls.loadSource(resolvedUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        setLevels(
          hls.levels.map((l, idx) => ({
            index: idx,
            label: l.height ? `${l.height}p` : `Level ${idx + 1}`,
          }))
        );
        setAudioTracks(
          hls.audioTracks.map((t, idx) => ({
            index: idx,
            label: t.name || t.lang || `Audio ${idx + 1}`,
          }))
        );
        if (source.startAtSecs && !source.isLive) {
          video.currentTime = source.startAtSecs;
        }
        video.play().catch(() => {});
      });
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (data.fatal) {
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            hls.startLoad();
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
          } else {
            setBuffering(false);
            setError(`Playback error: ${data.details}`);
          }
        }
      });
    } else {
      video.src = resolvedUrl;
      video.addEventListener(
        "loadedmetadata",
        () => {
          if (source.startAtSecs && !source.isLive) {
            video.currentTime = source.startAtSecs;
          }
          video.play().catch(() => {});
        },
        { once: true }
      );
    }

    video.playbackRate = speed;

    api
      .discordSetActivity(
        source.title,
        source.isLive ? "Live TV" : resolvedName || "Watching on BIT LIVE"
      )
      .catch(() => {});

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      api.discordClear().catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedUrl]);

  // Save watch progress periodically
  useEffect(() => {
    if (source.isLive || !resolvedUrl) return;
    const timer = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || !video.duration || video.currentTime < 3) return;
      api
        .saveProgress({
          key: source.key,
          item_type: source.itemType,
          external_id: source.externalId,
          title: source.title,
          poster_url: source.posterUrl ?? null,
          season: source.season ?? null,
          episode: source.episode ?? null,
          position_secs: video.currentTime,
          duration_secs: video.duration,
          completed: video.currentTime / video.duration > 0.92,
          updated_at: new Date().toISOString(),
        })
        .catch(() => {});
    }, 10000);
    return () => window.clearInterval(timer);
  }, [source, resolvedUrl]);

  // Keyboard & Remote shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const video = videoRef.current;
      if (!video) return;
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === " " || e.key === "k") {
        e.preventDefault();
        if (video.paused) video.play().catch(() => {});
        else video.pause();
      } else if (e.key === "ArrowRight" || e.key === "l") {
        video.currentTime = Math.min(video.duration || 0, video.currentTime + 10);
      } else if (e.key === "ArrowLeft" || e.key === "j") {
        video.currentTime = Math.max(0, video.currentTime - 10);
      } else if (e.key === "ArrowUp") {
        video.volume = Math.min(1, video.volume + 0.1);
        setVolume(video.volume);
        setMuted(false);
      } else if (e.key === "ArrowDown") {
        video.volume = Math.max(0, video.volume - 0.1);
        setVolume(video.volume);
      } else if (e.key === "s" && skipIntro && !source.isLive) {
        video.currentTime = Math.min(video.duration || 0, video.currentTime + 85);
      } else if (e.key === "f") {
        toggleFullscreen();
      } else if (e.key === "m") {
        video.muted = !video.muted;
        setMuted(video.muted);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, skipIntro, source.isLive]);

  const bumpControls = () => {
    setShowControls(true);
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setShowControls(false), 3200);
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  };

  const seekBy = (delta: number) => {
    const v = videoRef.current;
    if (!v || source.isLive) return;
    v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + delta));
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else el.requestFullscreen().catch(() => {});
  };

  const togglePip = () => {
    const v = videoRef.current;
    if (!v) return;
    if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
    else if (v.requestPictureInPicture) v.requestPictureInPicture().catch(() => {});
  };

  const handleSpeed = (next: number) => {
    setSpeed(next);
    if (videoRef.current) videoRef.current.playbackRate = next;
  };

  const handleLevel = (idx: number) => {
    setActiveLevel(idx);
    if (hlsRef.current) hlsRef.current.currentLevel = idx;
  };

  const handleAudio = (idx: number) => {
    setActiveAudio(idx);
    if (hlsRef.current) hlsRef.current.audioTrack = idx;
  };

  const handleSubChange = (val: string) => {
    setActiveSub(val);
    const v = videoRef.current;
    if (!v) return;
    for (let i = 0; i < v.textTracks.length; i++) {
      v.textTracks[i].mode = v.textTracks[i].label === val ? "showing" : "disabled";
    }
  };

  const isLocalStream = resolvedUrl.startsWith("http://127.0.0.1");
  const isMkvOrHevc = /mkv|hevc|x265/i.test(resolvedName);
  const showLoadingOverlay = (bootingP2p || (buffering && !playing)) && !error;

  // Live elapsed timer while loading/buffering so user always knows the app is actively working
  useEffect(() => {
    if (!showLoadingOverlay) {
      setElapsedSecs(0);
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSecs((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [showLoadingOverlay]);

  const loadingStage = bootingP2p
    ? p2pStats
      ? { step: "2/3", label: "Fetching metadata from peers…" }
      : { step: "1/3", label: "Connecting to DHT & trackers…" }
    : { step: "3/3", label: "Buffering video stream…" };

  return (
    <div
      ref={containerRef}
      onMouseMove={bumpControls}
      className="fixed inset-0 z-50 flex flex-col bg-black"
    >
      <video
        ref={videoRef}
        className="h-full w-full bg-black object-contain"
        playsInline
        crossOrigin={isLocalStream ? undefined : "anonymous"}
        onPlay={() => {
          setPlaying(true);
          setBuffering(false);
        }}
        onCanPlay={() => setBuffering(false)}
        onWaiting={() => setBuffering(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onDurationChange={(e) => setDuration(e.currentTarget.duration)}
        onError={() => {
          if (!resolvedUrl) return;
          setBuffering(false);
          setError(
            isMkvOrHevc
              ? "This MKV / HEVC stream codec is not supported by the built-in WebView player. Try an H.264 / MP4 stream or click Open Externally to play it in VLC."
              : "Failed to play this source. Check the URL, codec, or open it in an external player like VLC."
          );
        }}
        onEnded={() => {
          onEnded?.();
          if (hasNextEpisode && onNextEpisode) onNextEpisode();
        }}
        onClick={togglePlay}
      >
        {(source.subtitles ?? []).map((sub) => (
          <track
            key={sub.url}
            kind="subtitles"
            label={sub.label}
            srcLang={sub.lang}
            src={sub.url}
          />
        ))}
      </video>

      {/* Stremio-style Cinematic Loading Screen (Backdrop + Poster + Stage Stepper + Elapsed Timer + Live P2P Stats + Cancel) */}
      {showLoadingOverlay && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center overflow-hidden bg-[#04060b]">
          {(source.backdropUrl || source.posterUrl) && (
            <img
              src={source.backdropUrl || source.posterUrl || ""}
              alt=""
              className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover opacity-30"
            />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/65 to-black/75" />

          <div className="relative z-10 flex max-w-md flex-col items-center gap-4 px-6 text-center">
            {source.posterUrl && (
              <img
                src={source.posterUrl}
                alt={source.title}
                className="h-44 w-30 rounded-2xl border border-white/15 object-cover shadow-2xl"
              />
            )}
            <div className="flex flex-col gap-1">
              <h2 className="text-xl font-extrabold text-white">{source.title}</h2>
              {resolvedName && (
                <p className="line-clamp-1 text-xs text-white/60">{resolvedName}</p>
              )}
            </div>

            <div className="flex items-center gap-3 rounded-full border border-white/10 bg-black/55 px-4 py-2">
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/20 border-t-sky-400" />
              <span className="text-sm font-medium text-sky-300">
                {source.infoHash ? `${loadingStage.step} ${loadingStage.label}` : "Buffering video…"}
              </span>
              <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white/75">
                {elapsedSecs}s
              </span>
            </div>

            {source.infoHash && p2pStats && (
              <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold text-white/70">
                <span className="rounded-full bg-white/10 px-2.5 py-1">
                  State: <span className="text-white">{p2pStats.state}</span>
                </span>
                <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-emerald-300 tabular-nums">
                  {p2pStats.progress_percent.toFixed(1)}% • {p2pStats.download_mbps.toFixed(2)} Mbps
                </span>
              </div>
            )}

            {source.infoHash && bootingP2p && elapsedSecs >= 10 && (
              <p className="max-w-sm rounded-2xl border border-amber-400/25 bg-amber-500/10 px-3.5 py-2 text-xs leading-relaxed text-amber-200">
                Taking longer than usual — waiting for active seeders. Auto-timeout at 35s, or cancel now to try another stream.
              </p>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {resolvedUrl && (
                <Button
                  size="sm"
                  onClick={() => openUrl(resolvedUrl).catch(() => {})}
                >
                  Open in External Player
                </Button>
              )}
              <Button size="sm" onClick={onClose}>
                Cancel & Choose Another Stream
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Error Overlay with One-Click External Player */}
      {error && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/80 p-6">
          <div className="pointer-events-auto max-w-md rounded-3xl border border-rose-500/35 bg-[#0a101d] p-6 text-center shadow-2xl">
            <p className="text-sm leading-relaxed font-semibold text-rose-200">{error}</p>
            {resolvedUrl && (
              <p className="mt-2 truncate text-[11px] text-white/45">{resolvedUrl}</p>
            )}
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {resolvedUrl && (
                <Button
                  variant="primary"
                  onClick={() => openUrl(resolvedUrl).catch(() => {})}
                >
                  Open in External Player (VLC)
                </Button>
              )}
              <Button onClick={onClose}>Close</Button>
            </div>
          </div>
        </div>
      )}

      {/* Top Overlay */}
      <div
        className={`absolute inset-x-0 top-0 z-30 flex items-center justify-between gap-3 bg-gradient-to-b from-black/85 to-transparent p-4 transition-opacity duration-200 ${
          showControls || showLoadingOverlay || error ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        <div className="min-w-0">
          <h2 className="truncate text-lg font-bold text-white">{source.title}</h2>
          {resolvedName && <p className="truncate text-xs text-white/70">{resolvedName}</p>}
        </div>
        <div className="flex items-center gap-2">
          {resolvedUrl && (
            <Button size="md" onClick={() => openUrl(resolvedUrl).catch(() => {})}>
              External Player
            </Button>
          )}
          <Button size="md" onClick={() => setShowInfo((v) => !v)}>
            Info
          </Button>
          <Button
            size="md"
            aria-label="Close player"
            className="w-10 !px-0"
            onClick={onClose}
          >
            <HugeiconsIcon icon={Cancel01Icon} />
          </Button>
        </div>
      </div>

      {showInfo && (
        <div className="absolute end-4 top-20 z-30 w-80 max-w-[90vw] rounded-2xl border border-white/15 bg-black/90 p-3.5 text-xs text-white/80">
          <p className="font-semibold text-sky-300">Source Info</p>
          <p className="mt-1">Type: {source.isLive ? "Live HLS" : source.infoHash ? "Local P2P Stream" : source.itemType}</p>
          <p className="mt-0.5">Speed: {speed}x</p>
          {p2pStats && (
            <p className="mt-0.5 text-emerald-300">
              P2P: {p2pStats.progress_percent.toFixed(1)}% • {p2pStats.download_mbps.toFixed(2)} Mbps
            </p>
          )}
          <p className="mt-0.5 break-all text-white/55">{resolvedUrl || "Resolving…"}</p>
        </div>
      )}

      {/* Bottom Overlay */}
      <div
        className={`absolute inset-x-0 bottom-0 z-30 flex flex-col gap-3 bg-gradient-to-t from-black/90 via-black/60 to-transparent p-4 transition-opacity duration-200 ${
          showControls && !bootingP2p && !error ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        {!source.isLive && (
          <div className="flex items-center gap-3">
            <span className="w-14 text-xs tabular-nums text-white/80">
              {formatTime(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={1}
              value={currentTime}
              onChange={(e) => {
                const next = Number(e.target.value);
                if (videoRef.current) videoRef.current.currentTime = next;
                setCurrentTime(next);
              }}
              className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-white/25 accent-sky-400"
            />
            <span className="w-14 text-end text-xs tabular-nums text-white/80">
              {formatTime(duration)}
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2" dir="ltr">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/55 p-1.5">
            <Button size="sm" aria-label="Back 30s" onClick={() => seekBy(-30)}>
              <span className="text-xs font-semibold tabular-nums">-30s</span>
            </Button>
            <Button size="sm" aria-label="Back 10s" className="w-9 !px-0" onClick={() => seekBy(-10)}>
              <HugeiconsIcon icon={GoBackward10SecIcon} />
            </Button>
            <Button
              size="sm"
              variant="primary"
              className="w-10 !px-0 bg-sky-500 text-white"
              aria-label={playing ? "Pause" : "Play"}
              onClick={togglePlay}
            >
              <HugeiconsIcon icon={playing ? PauseIcon : PlayIcon} />
            </Button>
            <Button size="sm" aria-label="Forward 10s" className="w-9 !px-0" onClick={() => seekBy(10)}>
              <HugeiconsIcon icon={GoForward10SecIcon} />
            </Button>
            <Button size="sm" aria-label="Forward 30s" onClick={() => seekBy(30)}>
              <span className="text-xs font-semibold tabular-nums">+30s</span>
            </Button>
          </div>
          {skipIntro && !source.isLive && (
            <Button size="md" onClick={() => seekBy(85)}>
              Skip Intro (+85s)
            </Button>
          )}
          {hasNextEpisode && onNextEpisode && (
            <Button size="md" variant="primary" className="bg-sky-500 text-white" onClick={onNextEpisode}>
              Next Ep
            </Button>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="md"
              aria-label={muted ? "Unmute" : "Mute"}
              className="w-10 !px-0"
              onClick={() => {
                const next = !muted;
                setMuted(next);
                if (videoRef.current) videoRef.current.muted = next;
              }}
            >
              <HugeiconsIcon icon={muted || volume === 0 ? VolumeMuteIcon : VolumeHighIcon} />
            </Button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => {
                const val = Number(e.target.value);
                setVolume(val);
                setMuted(val === 0);
                if (videoRef.current) {
                  videoRef.current.volume = val;
                  videoRef.current.muted = val === 0;
                }
              }}
              className="h-1.5 w-20 cursor-pointer appearance-none rounded-full bg-white/25 accent-sky-400"
            />

            {!source.isLive && (
              <Select
                aria-label="Speed"
                value={String(speed)}
                onValueChange={(v) => v && handleSpeed(Number(v))}
                options={[0.5, 0.75, 1, 1.25, 1.5, 2].map((s) => ({
                  value: String(s),
                  label: `${s}x`,
                }))}
              />
            )}

            {levels.length > 0 && (
              <Select
                aria-label="Quality"
                value={String(activeLevel)}
                onValueChange={(v) => v !== "" && handleLevel(Number(v))}
                options={[
                  { value: "-1", label: "Auto" },
                  ...levels.map((l) => ({ value: String(l.index), label: l.label })),
                ]}
              />
            )}

            {audioTracks.length > 1 && (
              <Select
                aria-label="Audio"
                value={String(activeAudio)}
                onValueChange={(v) => v !== "" && handleAudio(Number(v))}
                options={audioTracks.map((a) => ({
                  value: String(a.index),
                  label: a.label,
                }))}
              />
            )}

            {(source.subtitles ?? []).length > 0 && (
              <Select
                aria-label="Subtitles"
                value={activeSub}
                onValueChange={(v) => v && handleSubChange(v)}
                options={[
                  { value: "off", label: "Sub: Off" },
                  ...(source.subtitles ?? []).map((s) => ({
                    value: s.label,
                    label: s.label,
                  })),
                ]}
              />
            )}

            <Button size="md" onClick={togglePip}>
              PiP
            </Button>
            <Button
              size="md"
              aria-label="Fullscreen"
              className="w-10 !px-0"
              onClick={toggleFullscreen}
            >
              <HugeiconsIcon icon={FullScreenIcon} />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
