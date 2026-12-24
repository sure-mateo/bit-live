import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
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
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem } from "@/components/liquid-glass";
import { api } from "@/lib/tauri";
import type { PlayerSource } from "@/lib/types";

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

  // Attach HLS.js or native source
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    setError(null);
    setLevels([]);
    setAudioTracks([]);

    const isHls = source.url.includes(".m3u8") || source.isLive;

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
      hls.loadSource(source.url);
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
            setError(`Playback error: ${data.details}`);
          }
        }
      });
    } else {
      video.src = source.url;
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

    // Discord Rich Presence
    api
      .discordSetActivity(
        source.title,
        source.isLive ? "Live TV" : source.subtitle || "Watching on BIT LIVE"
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
  }, [source.url]);

  // Save watch progress periodically
  useEffect(() => {
    if (source.isLive) return;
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
  }, [source]);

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
  }, [onClose]);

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
        crossOrigin="anonymous"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onDurationChange={(e) => setDuration(e.currentTarget.duration)}
        onError={() => setError("تعذر تشغيل هذا المصدر. تحقق من الرابط أو صيغة الوسائط.")}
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

      {error && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/75 p-6">
          <div className="pointer-events-auto max-w-md rounded-2xl border border-rose-500/40 bg-slate-950/90 p-6 text-center">
            <p className="text-base font-semibold text-rose-300">{error}</p>
            <p className="mt-2 truncate text-xs text-white/50">{source.url}</p>
            <div className="mt-4 flex justify-center gap-2">
              <GlassButton onClick={onClose}>إغلاق</GlassButton>
            </div>
          </div>
        </div>
      )}

      {/* Top Overlay */}
      <div
        className={`absolute inset-x-0 top-0 flex items-center justify-between gap-3 bg-gradient-to-b from-black/85 to-transparent p-4 transition-opacity duration-200 ${
          showControls ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        <div className="min-w-0">
          <h2 className="truncate text-lg font-bold text-white">{source.title}</h2>
          {source.subtitle && <p className="truncate text-xs text-white/70">{source.subtitle}</p>}
        </div>
        <div className="flex items-center gap-2">
          <GlassButton size="md" onClick={() => setShowInfo((v) => !v)}>
            Info
          </GlassButton>
          <GlassButton
            size="md"
            aria-label="Close player"
            className="w-10 !px-0"
            onClick={onClose}
          >
            <HugeiconsIcon icon={Cancel01Icon} />
          </GlassButton>
        </div>
      </div>

      {showInfo && (
        <div className="absolute end-4 top-20 z-20 w-80 max-w-[90vw] rounded-2xl border border-white/15 bg-black/85 p-3 text-xs text-white/80">
          <p className="font-semibold text-sky-300">Source Info</p>
          <p className="mt-1">Type: {source.isLive ? "Live HLS" : source.itemType}</p>
          <p className="mt-0.5">Speed: {speed}x</p>
          <p className="mt-0.5 break-all text-white/55">{source.url}</p>
        </div>
      )}

      {/* Bottom Overlay */}
      <div
        className={`absolute inset-x-0 bottom-0 flex flex-col gap-3 bg-gradient-to-t from-black/90 via-black/60 to-transparent p-4 transition-opacity duration-200 ${
          showControls ? "opacity-100" : "pointer-events-none opacity-0"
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

        <div className="flex flex-wrap items-center justify-between gap-2">
          <GlassButtonGroup aria-label="Transport" size="md">
            <GlassButtonGroupItem aria-label="Back 30s" onClick={() => seekBy(-30)}>
              <span className="text-xs font-semibold">-30s</span>
            </GlassButtonGroupItem>
            <GlassButtonGroupItem aria-label="Back 10s" onClick={() => seekBy(-10)}>
              <HugeiconsIcon icon={GoBackward10SecIcon} />
            </GlassButtonGroupItem>
            <GlassButtonGroupItem aria-label={playing ? "Pause" : "Play"} onClick={togglePlay}>
              <HugeiconsIcon icon={playing ? PauseIcon : PlayIcon} />
            </GlassButtonGroupItem>
            <GlassButtonGroupItem aria-label="Forward 10s" onClick={() => seekBy(10)}>
              <HugeiconsIcon icon={GoForward10SecIcon} />
            </GlassButtonGroupItem>
            <GlassButtonGroupItem aria-label="Forward 30s" onClick={() => seekBy(30)}>
              <span className="text-xs font-semibold">+30s</span>
            </GlassButtonGroupItem>
          </GlassButtonGroup>
          {skipIntro && !source.isLive && (
            <GlassButton size="md" onClick={() => seekBy(85)}>
              Skip Intro (+85s)
            </GlassButton>
          )}
          {hasNextEpisode && onNextEpisode && (
            <GlassButton size="md" material="tinted" className="bg-sky-500 text-white" onClick={onNextEpisode}>
              Next Ep
            </GlassButton>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {/* Volume */}
            <GlassButton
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
            </GlassButton>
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

            {/* Speed */}
            {!source.isLive && (
              <select
                aria-label="Speed"
                value={speed}
                onChange={(e) => handleSpeed(Number(e.target.value))}
                className="h-10 rounded-full border border-white/15 bg-black/60 px-3 text-xs text-white"
              >
                {[0.5, 0.75, 1, 1.25, 1.5, 2].map((s) => (
                  <option key={s} value={s}>
                    {s}x
                  </option>
                ))}
              </select>
            )}

            {/* HLS Quality */}
            {levels.length > 0 && (
              <select
                aria-label="Quality"
                value={activeLevel}
                onChange={(e) => handleLevel(Number(e.target.value))}
                className="h-10 rounded-full border border-white/15 bg-black/60 px-3 text-xs text-white"
              >
                <option value={-1}>Auto</option>
                {levels.map((l) => (
                  <option key={l.index} value={l.index}>
                    {l.label}
                  </option>
                ))}
              </select>
            )}

            {/* Audio Track */}
            {audioTracks.length > 1 && (
              <select
                aria-label="Audio"
                value={activeAudio}
                onChange={(e) => handleAudio(Number(e.target.value))}
                className="h-10 rounded-full border border-white/15 bg-black/60 px-3 text-xs text-white"
              >
                {audioTracks.map((a) => (
                  <option key={a.index} value={a.index}>
                    {a.label}
                  </option>
                ))}
              </select>
            )}

            {/* Subtitles */}
            {(source.subtitles ?? []).length > 0 && (
              <select
                aria-label="Subtitles"
                value={activeSub}
                onChange={(e) => handleSubChange(e.target.value)}
                className="h-10 rounded-full border border-white/15 bg-black/60 px-3 text-xs text-white"
              >
                <option value="off">Sub: Off</option>
                {(source.subtitles ?? []).map((s) => (
                  <option key={s.url} value={s.label}>
                    {s.label}
                  </option>
                ))}
              </select>
            )}

            <GlassButton size="md" onClick={togglePip}>
              PiP
            </GlassButton>
            <GlassButton
              size="md"
              aria-label="Fullscreen"
              className="w-10 !px-0"
              onClick={toggleFullscreen}
            >
              <HugeiconsIcon icon={FullScreenIcon} />
            </GlassButton>
          </div>
        </div>
      </div>
    </div>
  );
}
