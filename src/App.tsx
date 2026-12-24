import { useState } from "react";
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
import { GlassTabBar } from "@/components/liquid-glass/glass-tab-bar";
import { GlassToaster } from "@/components/liquid-glass/glass-toast";
import { DetailModal } from "@/components/DetailModal";
import { PlayerModal } from "@/components/PlayerModal";
import { HomePage } from "@/pages/HomePage";
import { LiveTvPage } from "@/pages/LiveTvPage";
import { MoviesPage } from "@/pages/MoviesPage";
import { SeriesPage } from "@/pages/SeriesPage";
import { LibraryPage } from "@/pages/LibraryPage";
import { SearchPage } from "@/pages/SearchPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { AppSettingsProvider, useAppSettings } from "@/lib/ui-mode";
import type { AppTab, PlayerSource } from "@/lib/types";

function BitLiveShell() {
  const { t, settings } = useAppSettings();
  const [tab, setTab] = useState<AppTab>("home");
  const [selectedMedia, setSelectedMedia] = useState<{ mediaType: "movie" | "tv"; id: number } | null>(null);
  const [playerSource, setPlayerSource] = useState<PlayerSource | null>(null);

  const navItems: { value: AppTab; label: string; icon: React.ReactNode }[] = [
    { value: "home", label: t("home"), icon: <HugeiconsIcon icon={Home01Icon} /> },
    { value: "live", label: t("live"), icon: <HugeiconsIcon icon={LiveStreaming02Icon} /> },
    { value: "movies", label: t("movies"), icon: <HugeiconsIcon icon={Film01Icon} /> },
    { value: "series", label: t("series"), icon: <HugeiconsIcon icon={Tv01Icon} /> },
    { value: "library", label: t("library"), icon: <HugeiconsIcon icon={Bookmark01Icon} /> },
    { value: "search", label: t("search"), icon: <HugeiconsIcon icon={Search01Icon} /> },
    { value: "settings", label: t("settings"), icon: <HugeiconsIcon icon={Settings02Icon} /> },
  ];

  return (
    <div className="bit-canvas relative flex h-dvh flex-col overflow-hidden">
      {/* Subtle Brand Header */}
      <header className="flex shrink-0 items-center justify-between border-b border-white/[0.06] bg-black/20 px-4 py-2.5 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => setTab("home")}
          className="flex items-center gap-2.5 rounded-xl focus-visible:outline-sky-400"
        >
          <img
            src="/logo.png"
            alt="BIT LIVE"
            className="h-8 w-8 object-contain brightness-0 invert drop-shadow-[0_0_8px_rgba(56,189,248,0.45)]"
          />
          <span className="text-sm font-extrabold tracking-widest text-white">BIT LIVE</span>
        </button>
        <span className="hidden text-xs text-white/45 sm:inline">Live TV • Movies • Series</span>
      </header>

      {/* Main scrollable content */}
      <main className="min-h-0 flex-1 overflow-y-auto px-4 pt-5 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-[1440px]">
          {tab === "home" && (
            <HomePage
              onNavigate={setTab}
              onSelectMedia={(mediaType, id) => setSelectedMedia({ mediaType, id })}
              onPlay={setPlayerSource}
            />
          )}
          {tab === "live" && <LiveTvPage onPlay={setPlayerSource} />}
          {tab === "movies" && (
            <MoviesPage onSelectMedia={(mediaType, id) => setSelectedMedia({ mediaType, id })} />
          )}
          {tab === "series" && (
            <SeriesPage onSelectMedia={(mediaType, id) => setSelectedMedia({ mediaType, id })} />
          )}
          {tab === "library" && (
            <LibraryPage onSelectMedia={(mediaType, id) => setSelectedMedia({ mediaType, id })} />
          )}
          {tab === "search" && (
            <SearchPage
              onSelectMedia={(mediaType, id) => setSelectedMedia({ mediaType, id })}
              onPlay={setPlayerSource}
            />
          )}
          {tab === "settings" && <SettingsPage />}
        </div>
      </main>

      {/* Floating Liquid Glass Tab Bar */}
      <div className="pointer-events-none fixed inset-x-0 bottom-3 z-30 flex justify-center px-3">
        <div className="pointer-events-auto max-w-full overflow-visible py-1">
          <GlassTabBar
            aria-label="Main Navigation"
            value={tab}
            onValueChange={(v) => setTab(v as AppTab)}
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
