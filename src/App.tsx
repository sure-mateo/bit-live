import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Bookmark01Icon,
  Film01Icon,
  Home01Icon,
  LiveStreaming02Icon,
  Search01Icon,
  Settings02Icon,
  Tv01Icon,
} from "@hugeicons/core-free-icons";
import { GlassButton } from "@/components/liquid-glass";
import { GlassTabBar } from "@/components/liquid-glass/glass-tab-bar";
import { GlassToaster, toast } from "@/components/liquid-glass/glass-toast";
import { DetailModal } from "@/components/DetailModal";
import { PlayerModal } from "@/components/PlayerModal";
import { LiveEventOverlay } from "@/components/LiveEventOverlay";
import { HomePage } from "@/pages/HomePage";
import { LiveTvPage } from "@/pages/LiveTvPage";
import { MoviesPage } from "@/pages/MoviesPage";
import { SeriesPage } from "@/pages/SeriesPage";
import { LibraryPage } from "@/pages/LibraryPage";
import { SearchPage } from "@/pages/SearchPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { api } from "@/lib/tauri";
import { AppSettingsProvider, useAppSettings } from "@/lib/ui-mode";
import type {
  AppTab,
  LiveEventConfig,
  PlayerSource,
  UpdateCheckResult,
  UpdateProgressEvent,
} from "@/lib/types";

function BitLiveShell() {
  const { t, settings, loaded, isRtl } = useAppSettings();
  const [tab, setTab] = useState<AppTab>("home");
  const [visited, setVisited] = useState<Set<AppTab>>(() => new Set(["home"]));
  const [selectedMedia, setSelectedMedia] = useState<{ mediaType: "movie" | "tv"; id: number } | null>(null);
  const [playerSource, setPlayerSource] = useState<PlayerSource | null>(null);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [dismissUpdate, setDismissUpdate] = useState(false);
  const [downloadingUpdate, setDownloadingUpdate] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<number>(0);
  const [liveEvent, setLiveEvent] = useState<LiveEventConfig | null>(null);
  const [dismissEvent, setDismissEvent] = useState(false);

  const navigate = (next: AppTab) => {
    if (next === tab) return;
    setTab(next);
    setVisited((prev) => {
      if (prev.has(next)) return prev;
      const copy = new Set(prev);
      copy.add(next);
      return copy;
    });
  };

  // Listen to Rust in-app updater download progress
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen<UpdateProgressEvent>("update-progress", (ev) => {
      setUpdateProgress(Math.round(ev.payload.percent));
    })
      .then((fn) => {
        unlisten = fn;
      })
      .catch(() => {});
    return () => {
      unlisten?.();
    };
  }, []);

  // Background check against GitHub Releases + Live Seasonal Events
  useEffect(() => {
    if (!loaded) return;
    const repo = settings.github_repo?.trim() || "sure-mateo/bit-live";
    const timer = window.setTimeout(() => {
      api
        .checkUpdates(repo)
        .then((res) => {
          if (res.update_available) setUpdateInfo(res);
        })
        .catch(() => {});

      if (settings.live_events_enabled !== "false") {
        api
          .fetchLiveEvent(repo)
          .then((ev) => setLiveEvent(ev))
          .catch(() => {});
      } else {
        setLiveEvent(null);
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [loaded, settings.github_repo, settings.live_events_enabled]);

  const handleInAppUpdate = async () => {
    if (!updateInfo) return;
    if (updateInfo.asset_url && updateInfo.asset_name) {
      setDownloadingUpdate(true);
      setUpdateProgress(0);
      try {
        await api.downloadAndInstallUpdate(updateInfo.asset_url, updateInfo.asset_name);
        toast.success("Update downloaded — launching installer while keeping all your data.");
      } catch (e) {
        toast.error(`In-app update failed: ${String(e)}`);
        if (updateInfo.release_url) openUrl(updateInfo.release_url).catch(() => {});
      } finally {
        setDownloadingUpdate(false);
      }
    } else if (updateInfo.release_url) {
      openUrl(updateInfo.release_url).catch(() => {});
    }
  };

  const scrollbarDir = settings.scrollbar_side === "left" ? "rtl" : "ltr";

  const navItems: { value: AppTab; label: string; icon: React.ReactNode }[] = [
    { value: "home", label: t("home"), icon: <HugeiconsIcon icon={Home01Icon} /> },
    { value: "live", label: t("live"), icon: <HugeiconsIcon icon={LiveStreaming02Icon} /> },
    { value: "movies", label: t("movies"), icon: <HugeiconsIcon icon={Film01Icon} /> },
    { value: "series", label: t("series"), icon: <HugeiconsIcon icon={Tv01Icon} /> },
    { value: "library", label: t("library"), icon: <HugeiconsIcon icon={Bookmark01Icon} /> },
    { value: "search", label: t("search"), icon: <HugeiconsIcon icon={Search01Icon} /> },
    { value: "settings", label: t("settings"), icon: <HugeiconsIcon icon={Settings02Icon} /> },
  ];

  // Lightweight startup splash while SQLite/settings finish initializing
  if (!loaded) {
    return (
      <div className="bit-canvas flex h-dvh flex-col items-center justify-center gap-4">
        <img
          src="/logo.png"
          alt="BIT LIVE"
          className="h-20 w-20 object-contain drop-shadow-[0_0_24px_rgba(56,189,248,0.45)]"
        />
        <div className="bit-wordmark flex items-center gap-2 text-2xl text-white">
          <span>BIT</span>
          <span className="rounded-lg bg-sky-500/20 px-2 py-0.5 text-sm font-bold tracking-[0.2em] text-sky-300 ring-1 ring-sky-400/30">
            LIVE
          </span>
        </div>
        <div className="h-1 w-32 overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-1/2 animate-pulse rounded-full bg-sky-400" />
        </div>
      </div>
    );
  }

  return (
    <div className="bit-canvas relative flex h-dvh flex-col overflow-hidden">
      {/* Live Seasonal Event Overlay (pure CSS, ~0% CPU) */}
      {liveEvent && settings.live_events_enabled !== "false" && (
        <LiveEventOverlay event={liveEvent} />
      )}

      {/* Sleek Brand Header */}
      <header className="relative z-30 flex shrink-0 items-center justify-between border-b border-white/[0.06] bg-black/25 px-4 py-2.5 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => navigate("home")}
          className="flex items-center gap-3 rounded-xl focus-visible:outline-sky-400"
        >
          <img
            src={liveEvent?.theme === "christmas" && settings.live_events_enabled !== "false" ? "/logo-christmas.png" : "/logo.png"}
            alt="BIT LIVE"
            className={`${liveEvent?.theme === "christmas" && settings.live_events_enabled !== "false" ? "h-10 drop-shadow-[0_0_12px_rgba(251,191,36,0.35)]" : "h-7 drop-shadow-[0_0_10px_rgba(56,189,248,0.45)]"} w-auto object-contain transition-all duration-300`}
          />
          <span
            className={`bit-wordmark flex items-center gap-1.5 text-base ${
              liveEvent?.theme === "christmas" && settings.live_events_enabled !== "false"
                ? "text-[#e0b882]"
                : "text-white"
            }`}
          >
            <span>BIT</span>
            <span
              className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tracking-[0.18em] ring-1 ${
                liveEvent?.theme === "christmas" && settings.live_events_enabled !== "false"
                  ? "bg-red-600/25 text-amber-200 ring-amber-400/40"
                  : "bg-sky-500/20 text-sky-300 ring-sky-400/30"
              }`}
            >
              LIVE
            </span>
          </span>
        </button>

        {updateInfo?.update_available && !dismissUpdate ? (
          <div className="flex items-center gap-2">
            <span className="hidden text-xs font-medium text-sky-300 sm:inline">
              {downloadingUpdate
                ? `Downloading v${updateInfo.latest_version}… ${updateProgress}%`
                : `Update v${updateInfo.latest_version} available`}
            </span>
            <GlassButton
              size="sm"
              material="tinted"
              disabled={downloadingUpdate}
              className="bg-sky-500 text-white"
              onClick={handleInAppUpdate}
            >
              {downloadingUpdate ? `${updateProgress}%` : "Update In-App"}
            </GlassButton>
            {!downloadingUpdate && (
              <GlassButton size="sm" onClick={() => setDismissUpdate(true)}>
                ×
              </GlassButton>
            )}
          </div>
        ) : (
          <span className="hidden text-xs font-medium text-white/45 sm:inline">
            Live TV • Movies • Series
          </span>
        )}
        {liveEvent?.theme === "christmas" && settings.live_events_enabled !== "false" && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-full z-20 h-11 w-full opacity-95 drop-shadow-[0_5px_12px_rgba(0,0,0,0.55)] sm:h-12"
            style={{
              backgroundImage: "url('/christmas-garland.png')",
              backgroundRepeat: "repeat-x",
              backgroundPosition: "top center",
              backgroundSize: "auto 100%",
            }}
          />
        )}
      </header>

      {/* Optional Live Event Banner */}
      {liveEvent?.title && !dismissEvent && settings.live_events_enabled !== "false" && (
        <div
          className={`relative z-10 flex items-center justify-between gap-3 border-b border-sky-400/20 bg-sky-500/10 px-4 py-1.5 text-xs text-sky-100 sm:px-6 lg:px-8 ${
            liveEvent.theme === "christmas" ? "mt-10 sm:mt-11" : ""
          }`}
        >
          <div className="truncate">
            <strong className="font-semibold text-white">{liveEvent.title}</strong>
            {liveEvent.message ? <span className="ms-2 text-sky-100/80">{liveEvent.message}</span> : null}
          </div>
          <button
            type="button"
            onClick={() => setDismissEvent(true)}
            className="shrink-0 text-white/60 hover:text-white"
            aria-label="Dismiss event banner"
          >
            ×
          </button>
        </div>
      )}

      {/* Main scrollable container — scrollbar side follows Settings (RIGHT by default) */}
      <main
        dir={scrollbarDir}
        className={`min-h-0 flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 ${
          liveEvent?.theme === "christmas" && settings.live_events_enabled !== "false" && dismissEvent
            ? "pt-12 sm:pt-14"
            : "pt-5"
        }`}
      >
        <div dir={isRtl ? "rtl" : "ltr"} className="mx-auto max-w-[1440px]">
          <div className={tab === "home" ? "bit-tab-active block" : "hidden"}>
            <HomePage
              onNavigate={navigate}
              onSelectMedia={(mediaType, id) => setSelectedMedia({ mediaType, id })}
              onPlay={setPlayerSource}
            />
          </div>
          {visited.has("live") && (
            <div className={tab === "live" ? "bit-tab-active block" : "hidden"}>
              <LiveTvPage onPlay={setPlayerSource} />
            </div>
          )}
          {visited.has("movies") && (
            <div className={tab === "movies" ? "bit-tab-active block" : "hidden"}>
              <MoviesPage onSelectMedia={(mediaType, id) => setSelectedMedia({ mediaType, id })} />
            </div>
          )}
          {visited.has("series") && (
            <div className={tab === "series" ? "bit-tab-active block" : "hidden"}>
              <SeriesPage onSelectMedia={(mediaType, id) => setSelectedMedia({ mediaType, id })} />
            </div>
          )}
          {visited.has("library") && (
            <div className={tab === "library" ? "bit-tab-active block" : "hidden"}>
              <LibraryPage onSelectMedia={(mediaType, id) => setSelectedMedia({ mediaType, id })} />
            </div>
          )}
          {visited.has("search") && (
            <div className={tab === "search" ? "bit-tab-active block" : "hidden"}>
              <SearchPage
                onSelectMedia={(mediaType, id) => setSelectedMedia({ mediaType, id })}
                onPlay={setPlayerSource}
              />
            </div>
          )}
          {visited.has("settings") && (
            <div className={tab === "settings" ? "bit-tab-active block" : "hidden"}>
              <SettingsPage />
            </div>
          )}
        </div>
      </main>

      {/* Floating Liquid Glass Tab Bar — no scrollbars */}
      <div className="pointer-events-none fixed inset-x-0 bottom-3 z-30 flex justify-center px-3">
        <div className="pointer-events-auto max-w-full overflow-visible py-1">
          <GlassTabBar
            aria-label="Main Navigation"
            value={tab}
            onValueChange={(v) => navigate(v as AppTab)}
            items={navItems}
          />
        </div>
      </div>

      {/* Detail Modal */}
      {selectedMedia && (
        <DetailModal
          mediaType={selectedMedia.mediaType}
          id={selectedMedia.id}
          onClose={() => setSelectedMedia(null)}
          onSelectMedia={(mediaType, id) => setSelectedMedia({ mediaType, id })}
          onPlay={(src) => setPlayerSource(src)}
        />
      )}

      {/* Real Video / HLS Player */}
      {playerSource && (
        <PlayerModal
          source={playerSource}
          defaultSpeed={Number(settings.player_default_speed) || 1}
          skipIntro={settings.player_skip_intro === "true"}
          onClose={() => setPlayerSource(null)}
        />
      )}

      <GlassToaster side="top" align="end" />
    </div>
  );
}

export default function App() {
  return (
    <AppSettingsProvider>
      <BitLiveShell />
    </AppSettingsProvider>
  );
}
