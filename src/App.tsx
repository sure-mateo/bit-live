import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { openUrl } from "@tauri-apps/plugin-opener";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Bookmark01Icon,
  Film01Icon,
  Home01Icon,
  LiveStreaming02Icon,
  Menu01Icon,
  Cancel01Icon,
  Search01Icon,
  Settings02Icon,
  Tv01Icon,
} from "@hugeicons/core-free-icons";
import { Button, Toaster, toast } from "@/components/ui";
import { DetailModal } from "@/components/DetailModal";
import { PlayerModal } from "@/components/PlayerModal";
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
  PlayerSource,
  UpdateCheckResult,
  UpdateProgressEvent,
} from "@/lib/types";

const isMobilePlatform =
  typeof navigator !== "undefined" &&
  /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent || "");

function BitLiveShell() {
  const { t, settings, loaded, isRtl } = useAppSettings();
  const [tab, setTab] = useState<AppTab>("home");
  const [visited, setVisited] = useState<Set<AppTab>>(() => new Set(["home"]));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [topSearch, setTopSearch] = useState("");
  const [selectedMedia, setSelectedMedia] = useState<{ mediaType: "movie" | "tv"; id: number } | null>(null);
  const [playerSource, setPlayerSource] = useState<PlayerSource | null>(null);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [dismissUpdate, setDismissUpdate] = useState(false);
  const [downloadingUpdate, setDownloadingUpdate] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<number>(0);

  const navigate = (next: AppTab) => {
    setMobileMenuOpen(false);
    if (next === tab) return;
    setTab(next);
    setVisited((prev) => {
      if (prev.has(next)) return prev;
      const copy = new Set(prev);
      copy.add(next);
      return copy;
    });
  };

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
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [loaded, settings.github_repo]);

  const handleInAppUpdate = async () => {
    if (!updateInfo) return;
    if (isMobilePlatform && updateInfo.asset_url) {
      // Android blocks silent background APK installs; trigger the direct signed APK download
      // in-place so Android's package installer updates the app while keeping all SQLite data.
      openUrl(updateInfo.asset_url).catch(() => {});
      toast.success("Downloading the latest signed APK — tap it when finished to update (your data stays safe).");
      return;
    }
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

  const handleTopSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = topSearch.trim();
    if (!val) {
      navigate("search");
      return;
    }
    if (val.startsWith("magnet:")) {
      toast("Starting P2P stream from magnet link...");
      try {
        const res = await api.torrentPlay(val);
        setPlayerSource({
          key: `magnet:${res.info_hash}`,
          itemType: "movie",
          externalId: res.info_hash,
          title: res.filename,
          url: res.stream_url,
        });
        setTopSearch("");
      } catch (err) {
        toast.error(String(err));
      }
      return;
    }
    if (val.startsWith("http://") || val.startsWith("https://")) {
      setPlayerSource({
        key: `url:${val}`,
        itemType: "channel",
        externalId: val,
        title: "Direct Stream",
        url: val,
        isLive: val.includes(".m3u8"),
      });
      setTopSearch("");
      return;
    }
    navigate("search");
  };

  const winMinimize = () => {
    try {
      getCurrentWindow().minimize().catch(() => {});
    } catch {
      // Ignore outside Tauri
    }
  };
  const winToggleMaximize = () => {
    try {
      getCurrentWindow().toggleMaximize().catch(() => {});
    } catch {
      // Ignore outside Tauri
    }
  };
  const winClose = () => {
    try {
      getCurrentWindow().close().catch(() => {});
    } catch {
      // Ignore outside Tauri
    }
  };

  const scrollbarDir = settings.scrollbar_side === "left" ? "rtl" : "ltr";

  const navItems: { value: AppTab; label: string; icon: React.ReactNode }[] = [
    { value: "home", label: t("home"), icon: <HugeiconsIcon icon={Home01Icon} size={21} /> },
    { value: "live", label: t("live"), icon: <HugeiconsIcon icon={LiveStreaming02Icon} size={21} /> },
    { value: "movies", label: t("movies"), icon: <HugeiconsIcon icon={Film01Icon} size={21} /> },
    { value: "series", label: t("series"), icon: <HugeiconsIcon icon={Tv01Icon} size={21} /> },
    { value: "library", label: t("library"), icon: <HugeiconsIcon icon={Bookmark01Icon} size={21} /> },
    { value: "settings", label: t("settings"), icon: <HugeiconsIcon icon={Settings02Icon} size={21} /> },
  ];

  // Lightweight startup splash while SQLite/settings load
  if (!loaded) {
    return (
      <div className="bit-canvas flex h-dvh flex-col items-center justify-center gap-4">
        <img src="/logo.png" alt="BIT LIVE" className="h-16 w-16 object-contain" />
        <div className="bit-wordmark text-xl text-white">BIT LIVE</div>
      </div>
    );
  }

  const isHomeTab = tab === "home";

  return (
    <div className="bit-canvas relative flex h-dvh overflow-hidden">
      {/* Desktop Slim Sidebar Rail — direct logo with NO square box */}
      <aside className="relative z-40 hidden w-[78px] shrink-0 flex-col items-center border-e border-white/[0.06] bg-[#050810]/90 py-5 md:flex">
        <button
          type="button"
          onClick={() => navigate("home")}
          aria-label="BIT LIVE Home"
          className="mb-8 flex cursor-pointer items-center justify-center transition-transform duration-150 hover:scale-110 focus-visible:outline-sky-400"
        >
          <img src="/logo.png" alt="BIT LIVE" className="h-9 w-9 object-contain" />
        </button>

        <nav className="flex flex-1 flex-col items-center gap-2">
          {navItems.map((item) => {
            const active = tab === item.value;
            return (
              <button
                key={item.value}
                type="button"
                onClick={() => navigate(item.value)}
                title={item.label}
                aria-label={item.label}
                className={`relative flex w-16 cursor-pointer flex-col items-center gap-1 rounded-2xl px-1 py-2.5 text-[10px] font-semibold transition-all duration-150 ${
                  active
                    ? "bg-sky-500/16 text-sky-300 ring-1 ring-sky-400/30"
                    : "text-white/50 hover:bg-white/[0.06] hover:text-white"
                }`}
              >
                {active && (
                  <span className="absolute -start-[7px] top-1/2 h-5 w-1 -translate-y-1/2 rounded-full bg-sky-400" />
                )}
                {item.icon}
                <span className="max-w-full truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Mobile Slide-Out Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="absolute inset-0 bg-black/65"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-64 flex-col gap-2 border-e border-white/10 bg-[#0b1220] p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <img src="/logo.png" alt="BIT LIVE" className="h-8 w-8 object-contain" />
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setMobileMenuOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-white/75"
              >
                <HugeiconsIcon icon={Cancel01Icon} size={18} />
              </button>
            </div>
            {navItems.map((item) => {
              const active = tab === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => navigate(item.value)}
                  className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition ${
                    active
                      ? "bg-sky-500/20 text-sky-300"
                      : "text-white/75 hover:bg-white/[0.07] hover:text-white"
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </aside>
        </div>
      )}

      {/* Content Column with Integrated Custom Title Bar */}
      <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Custom Frameless Top Bar (draggable on desktop, floats cleanly over full-bleed Home hero) */}
        <header
          data-tauri-drag-region
          className={`bit-safe-top z-30 flex shrink-0 items-center justify-between gap-3 px-4 pb-2.5 sm:px-6 md:h-14 md:py-0 ${
            isHomeTab
              ? "md:pointer-events-auto md:absolute md:inset-x-0 md:top-0 md:bg-gradient-to-b md:from-[#04060b]/80 md:to-transparent"
              : "border-b border-white/[0.05] bg-[#04060b]/70"
          }`}
        >
          {/* Mobile menu + direct logo (hidden on desktop to prevent duplicate logo) */}
          <div className="flex shrink-0 items-center gap-2 md:hidden">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.06] text-white active:scale-95"
            >
              <HugeiconsIcon icon={Menu01Icon} size={19} />
            </button>
            <img src="/logo.png" alt="BIT LIVE" className="h-7 w-7 object-contain" />
          </div>

          {/* Left drag spacer on desktop */}
          <div data-tauri-drag-region className="hidden w-24 shrink-0 md:block" />

          {/* Single Centered Search / Paste Link Pill + Open Local File */}
          <form
            onSubmit={handleTopSearchSubmit}
            className="mx-auto flex w-full max-w-md items-center gap-2 rounded-full border border-white/12 bg-black/45 px-4 py-1.5 backdrop-blur-md transition focus-within:border-sky-400/65 focus-within:bg-black/65"
          >
            <HugeiconsIcon icon={Search01Icon} size={16} className="shrink-0 text-white/50" />
            <input
              type="text"
              value={topSearch}
              onChange={(e) => setTopSearch(e.target.value)}
              placeholder="Search or paste stream / magnet link"
              className="w-full bg-transparent text-sm text-white placeholder:text-white/45 outline-none"
            />
            <label
              title="Open local video file"
              className="cursor-pointer rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-semibold text-white/75 transition hover:bg-white/15 hover:text-white"
            >
              File
              <input
                type="file"
                accept="video/*,.mkv,.avi,.mov,.webm,.mp4"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const blobUrl = URL.createObjectURL(file);
                  setPlayerSource({
                    key: `local:${file.name}:${file.size}`,
                    itemType: "movie",
                    externalId: file.name,
                    title: file.name.replace(/\.[^/.]+$/, ""),
                    subtitle: file.name,
                    url: blobUrl,
                  });
                  e.target.value = "";
                }}
              />
            </label>
          </form>

          {/* Right Controls: Update pill (if available) + Custom Desktop Window Controls */}
          <div className="flex shrink-0 items-center gap-2">
            {updateInfo?.update_available && !dismissUpdate && (
              <div className="flex items-center gap-1">
                <Button
                  size="sm"
                  variant="primary"
                  disabled={downloadingUpdate}
                  onClick={handleInAppUpdate}
                >
                  {downloadingUpdate ? `${updateProgress}%` : `v${updateInfo.latest_version}`}
                </Button>
                {!downloadingUpdate && (
                  <Button size="sm" variant="ghost" onClick={() => setDismissUpdate(true)}>
                    ×
                  </Button>
                )}
              </div>
            )}

            {!isMobilePlatform && (
              <div className="hidden items-center gap-0.5 md:flex" dir="ltr">
                <button
                  type="button"
                  aria-label="Minimize"
                  onClick={winMinimize}
                  className="flex h-8 w-9 cursor-pointer items-center justify-center rounded-lg text-white/70 transition hover:bg-white/10 hover:text-white"
                >
                  <svg width="11" height="1" viewBox="0 0 11 1" fill="currentColor">
                    <rect width="11" height="1" rx="0.5" />
                  </svg>
                </button>
                <button
                  type="button"
                  aria-label="Maximize"
                  onClick={winToggleMaximize}
                  className="flex h-8 w-9 cursor-pointer items-center justify-center rounded-lg text-white/70 transition hover:bg-white/10 hover:text-white"
                >
                  <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.1">
                    <rect x="0.8" y="0.8" width="8.4" height="8.4" rx="1.2" />
                  </svg>
                </button>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={winClose}
                  className="flex h-8 w-9 cursor-pointer items-center justify-center rounded-lg text-white/70 transition hover:bg-rose-600 hover:text-white"
                >
                  <svg width="10" height="10" viewBox="0 0 10 10" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round">
                    <path d="M1 1l8 8M9 1L1 9" />
                  </svg>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Main Scroll Container — full-bleed on Home so Hero melts right into window edges */}
        <main
          dir={scrollbarDir}
          className={`bit-safe-bottom min-h-0 flex-1 overflow-y-auto ${
            isHomeTab ? "px-0 pt-0" : "px-4 pt-5 sm:px-6 lg:px-8"
          }`}
        >
          <div dir={isRtl ? "rtl" : "ltr"} className={isHomeTab ? "w-full" : "mx-auto max-w-[1440px]"}>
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
                  initialQuery={topSearch}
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

      {/* Real Video / HLS / P2P Player */}
      {playerSource && (
        <PlayerModal
          source={playerSource}
          defaultSpeed={Number(settings.player_default_speed) || 1}
          skipIntro={settings.player_skip_intro === "true"}
          onClose={() => setPlayerSource(null)}
        />
      )}

      <Toaster />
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
