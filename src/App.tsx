import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [topSearch, setTopSearch] = useState("");
  const [selectedMedia, setSelectedMedia] = useState<{ mediaType: "movie" | "tv"; id: number } | null>(null);
  const [playerSource, setPlayerSource] = useState<PlayerSource | null>(null);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [dismissUpdate, setDismissUpdate] = useState(false);
  const [downloadingUpdate, setDownloadingUpdate] = useState(false);
  const [updateProgress, setUpdateProgress] = useState<number>(0);
  const [liveEvent, setLiveEvent] = useState<LiveEventConfig | null>(null);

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

      if (settings.live_events_enabled !== "false") {
        api
          .fetchLiveEvent(repo)
          .then((ev) => setLiveEvent(ev))
          .catch(() => {});
      } else {
        setLiveEvent(null);
      }
    }, 1000);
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

  const handleTopSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = topSearch.trim();
    if (!val) {
      navigate("search");
      return;
    }
    // Support pasting magnet links directly like Stremio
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
    // Support pasting direct video / HLS stream URLs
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

  const isChristmas =
    liveEvent?.theme === "christmas" && settings.live_events_enabled !== "false";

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
        <div className="bit-wordmark flex items-center gap-2 text-2xl text-white">
          <span>BIT</span>
          <span className="rounded-lg bg-sky-500/20 px-2 py-0.5 text-sm font-bold tracking-[0.2em] text-sky-300 ring-1 ring-sky-400/30">
            LIVE
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      data-event={isChristmas ? "christmas" : "default"}
      className="bit-canvas relative flex h-dvh overflow-hidden"
    >
      {/* Subtle seasonal overlay (corner lights + gentle snow, never blocks UI) */}
      {liveEvent && settings.live_events_enabled !== "false" && (
        <LiveEventOverlay event={liveEvent} />
      )}

      {/* Desktop Slim Sidebar Rail (distinctive active pill + accent bar) */}
      <aside className="relative z-30 hidden w-[82px] shrink-0 flex-col items-center border-e border-white/[0.06] bg-[#060912]/90 py-5 md:flex">
        <button
          type="button"
          onClick={() => navigate("home")}
          aria-label="BIT LIVE Home"
          className="mb-7 flex h-12 w-12 cursor-pointer items-center justify-center rounded-2xl border border-white/[0.06] bg-white/[0.03] transition hover:scale-105 hover:border-sky-400/35"
        >
          <img
            src={isChristmas ? "/logo-christmas.png" : "/logo.png"}
            alt="BIT LIVE"
            className="h-9 w-9 object-contain"
          />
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
                    ? isChristmas
                      ? "bg-amber-400/14 text-amber-200 ring-1 ring-amber-400/30 shadow-[0_6px_18px_rgba(245,158,11,0.12)]"
                      : "bg-sky-500/16 text-sky-300 ring-1 ring-sky-400/30 shadow-[0_6px_18px_rgba(14,165,233,0.16)]"
                    : "text-white/50 hover:bg-white/[0.06] hover:text-white"
                }`}
              >
                {active && (
                  <span
                    className={`absolute -start-[9px] top-1/2 h-5 w-1 -translate-y-1/2 rounded-full ${
                      isChristmas ? "bg-amber-300" : "bg-sky-400"
                    }`}
                  />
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
              <div className="flex items-center gap-2.5">
                <img
                  src={isChristmas ? "/logo-christmas.png" : "/logo.png"}
                  alt="BIT LIVE"
                  className="h-8 w-8 object-contain"
                />
                <span className="bit-wordmark text-sm text-white">
                  BIT <span className="text-sky-300">LIVE</span>
                </span>
              </div>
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

      {/* Right Content Column: Clean Top Bar + Full-Height Scroll Area */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="bit-safe-top relative z-30 flex shrink-0 items-center justify-between gap-2.5 border-b border-white/[0.05] bg-[#04060b]/60 px-3.5 pb-2.5 sm:px-6 md:border-b-0 md:bg-transparent md:py-3">
          <div className="flex shrink-0 items-center gap-2 md:hidden">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMobileMenuOpen(true)}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-white/[0.06] text-white active:scale-95"
            >
              <HugeiconsIcon icon={Menu01Icon} size={19} />
            </button>
            <img
              src={isChristmas ? "/logo-christmas.png" : "/logo.png"}
              alt="BIT LIVE"
              className="h-7 w-7 object-contain"
            />
          </div>

          <div className="hidden items-center gap-2 md:flex">
            <span
              className={`bit-wordmark text-sm ${
                isChristmas ? "text-[#e0b882]" : "text-white/90"
              }`}
            >
              BIT
            </span>
            <span
              className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tracking-[0.18em] ring-1 ${
                isChristmas
                  ? "bg-red-600/25 text-amber-200 ring-amber-400/35"
                  : "bg-sky-500/15 text-sky-300 ring-sky-400/30"
              }`}
            >
              LIVE
            </span>
          </div>

          {/* Centered Stremio-style Search / Paste Link Pill */}
          <form
            onSubmit={handleTopSearchSubmit}
            className="mx-auto flex w-full max-w-md items-center gap-2 rounded-full border border-white/12 bg-white/[0.07] px-4 py-2 transition focus-within:border-sky-400/60 focus-within:bg-white/[0.11]"
          >
            <HugeiconsIcon icon={Search01Icon} size={17} className="shrink-0 text-white/50" />
            <input
              type="text"
              value={topSearch}
              onChange={(e) => setTopSearch(e.target.value)}
              placeholder="Search or paste stream / magnet link"
              className="w-full bg-transparent text-sm text-white placeholder:text-white/45 outline-none"
            />
          </form>

          {/* Right Utility Controls */}
          <div className="flex shrink-0 items-center gap-2">
            {updateInfo?.update_available && !dismissUpdate ? (
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="primary"
                  disabled={downloadingUpdate}
                  onClick={handleInAppUpdate}
                >
                  {downloadingUpdate ? `${updateProgress}%` : `Update v${updateInfo.latest_version}`}
                </Button>
                {!downloadingUpdate && (
                  <Button size="sm" variant="ghost" onClick={() => setDismissUpdate(true)}>
                    ×
                  </Button>
                )}
              </div>
            ) : (
              <button
                type="button"
                aria-label="Search page"
                onClick={() => navigate("search")}
                className="hidden h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-white/10 bg-white/[0.05] text-white/75 transition hover:bg-white/[0.12] hover:text-white sm:flex"
              >
                <HugeiconsIcon icon={Search01Icon} size={17} />
              </button>
            )}
          </div>
        </header>

        {/* Main Scroll Container — Right scrollbar by default, customizable in Settings */}
        <main
          dir={scrollbarDir}
          className="bit-safe-bottom min-h-0 flex-1 overflow-y-auto px-3.5 pt-3 sm:px-6 lg:px-8"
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
