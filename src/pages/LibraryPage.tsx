import { useEffect, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Delete02Icon, Add01Icon } from "@hugeicons/core-free-icons";
import { GlassButton, GlassTabs } from "@/components/liquid-glass";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { toast } from "@/components/liquid-glass/glass-toast";
import { MediaCard } from "@/components/MediaCard";
import { api } from "@/lib/tauri";
import { useAppSettings } from "@/lib/ui-mode";
import type { HistoryItem, LibraryItem, Playlist, PlaylistItem } from "@/lib/types";

interface LibraryPageProps {
  onSelectMedia: (mediaType: "movie" | "tv", id: number) => void;
}

export function LibraryPage({ onSelectMedia }: LibraryPageProps) {
  const { t } = useAppSettings();
  const [tab, setTab] = useState("favorites");
  const [favorites, setFavorites] = useState<LibraryItem[]>([]);
  const [watchlist, setWatchlist] = useState<LibraryItem[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [selectedPlaylist, setSelectedPlaylist] = useState<Playlist | null>(null);
  const [playlistItems, setPlaylistItems] = useState<PlaylistItem[]>([]);
  const [newPlaylistName, setNewPlaylistName] = useState("");

  const loadAll = async () => {
    const [favs, wl, hist, pls] = await Promise.all([
      api.listFavorites(),
      api.listWatchlist(),
      api.listHistory(),
      api.listPlaylists(),
    ]);
    setFavorites(favs);
    setWatchlist(wl);
    setHistory(hist);
    setPlaylists(pls);
  };

  useEffect(() => {
    loadAll().catch(() => {});
  }, []);

  const openPlaylist = async (p: Playlist) => {
    setSelectedPlaylist(p);
    const items = await api.listPlaylistItems(p.id);
    setPlaylistItems(items);
  };

  const handleCreatePlaylist = async () => {
    if (!newPlaylistName.trim()) return;
    await api.createPlaylist(newPlaylistName.trim());
    setNewPlaylistName("");
    toast.success("تم إنشاء القائمة");
    await loadAll();
  };

  const handleDeletePlaylist = async (id: string) => {
    await api.deletePlaylist(id);
    if (selectedPlaylist?.id === id) {
      setSelectedPlaylist(null);
      setPlaylistItems([]);
    }
    toast("تم حذف القائمة");
    await loadAll();
  };

  const handleClearHistory = async () => {
    await api.clearHistory();
    setHistory([]);
    toast("تم مسح سجل المشاهدة");
  };

  return (
    <div className="flex flex-col gap-5 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-white">{t("library")}</h1>
        <GlassTabs
          aria-label="Library sections"
          value={tab}
          onValueChange={setTab}
          options={[
            { value: "favorites", label: t("favorite") },
            { value: "watchlist", label: t("watchlist") },
            { value: "history", label: t("history") },
            { value: "playlists", label: t("playlists") },
          ]}
        />
      </div>

      {tab === "favorites" && (
        favorites.length === 0 ? (
          <div className="bit-panel rounded-2xl p-8 text-center text-sm text-white/60">
            {t("noData")}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {favorites.map((item) => (
              <MediaCard
                key={item.id}
                title={item.title}
                imageUrl={item.poster_url}
                rating={item.rating}
                year={item.year}
                onClick={() => {
                  if (item.item_type !== "channel") {
                    onSelectMedia(item.item_type === "series" ? "tv" : "movie", Number(item.external_id));
                  }
                }}
              />
            ))}
          </div>
        )
      )}

      {tab === "watchlist" && (
        watchlist.length === 0 ? (
          <div className="bit-panel rounded-2xl p-8 text-center text-sm text-white/60">
            {t("noData")}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {watchlist.map((item) => (
              <MediaCard
                key={item.id}
                title={item.title}
                imageUrl={item.poster_url}
                rating={item.rating}
                year={item.year}
                onClick={() => {
                  if (item.item_type !== "channel") {
                    onSelectMedia(item.item_type === "series" ? "tv" : "movie", Number(item.external_id));
                  }
                }}
              />
            ))}
          </div>
        )
      )}

      {tab === "history" && (
        <div className="flex flex-col gap-3">
          {history.length > 0 && (
            <div className="flex justify-end">
              <GlassButton size="sm" onClick={handleClearHistory}>
                {t("clearHistory")}
              </GlassButton>
            </div>
          )}
          {history.length === 0 ? (
            <div className="bit-panel rounded-2xl p-8 text-center text-sm text-white/60">
              {t("noData")}
            </div>
          ) : (
            <div className="grid gap-2">
              {history.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {h.poster_url && (
                      <img src={h.poster_url} alt={h.title} className="h-14 w-10 rounded-lg object-cover" />
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">{h.title}</p>
                      <p className="text-xs text-white/55">
                        {h.item_type} • {h.watched_at.slice(0, 16).replace("T", " ")}
                      </p>
                    </div>
                  </div>
                  <GlassButton
                    size="sm"
                    aria-label="Delete history item"
                    className="w-8 !px-0"
                    onClick={async () => {
                      await api.deleteHistoryItem(h.id);
                      await loadAll();
                    }}
                  >
                    <HugeiconsIcon icon={Delete02Icon} size={14} />
                  </GlassButton>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "playlists" && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            <GlassInput
              className="flex-1 min-w-[200px]"
              placeholder={t("createPlaylist")}
              value={newPlaylistName}
              onValueChange={setNewPlaylistName}
            />
            <GlassButton
              material="tinted"
              className="bg-sky-500 text-white"
              icon={<HugeiconsIcon icon={Add01Icon} />}
              onClick={handleCreatePlaylist}
            >
              {t("save")}
            </GlassButton>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {playlists.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4"
              >
                <button
                  type="button"
                  className="min-w-0 flex-1 text-start"
                  onClick={() => openPlaylist(p)}
                >
                  <p className="truncate text-sm font-semibold text-white">{p.name}</p>
                  <p className="text-xs text-white/55">{p.item_count} items</p>
                </button>
                <GlassButton
                  size="sm"
                  aria-label="Delete playlist"
                  className="w-8 !px-0"
                  onClick={() => handleDeletePlaylist(p.id)}
                >
                  <HugeiconsIcon icon={Delete02Icon} size={14} />
                </GlassButton>
              </div>
            ))}
          </div>
          {selectedPlaylist && (
            <div className="bit-panel rounded-2xl p-4">
              <h3 className="mb-3 text-sm font-semibold text-white">{selectedPlaylist.name}</h3>
              {playlistItems.length === 0 ? (
                <p className="text-xs text-white/55">{t("noData")}</p>
              ) : (
                <div className="grid gap-2">
                  {playlistItems.map((pi) => (
                    <div key={pi.id} className="flex items-center justify-between rounded-xl bg-white/5 p-2.5 text-sm">
                      <span>{pi.title}</span>
                      <GlassButton
                        size="sm"
                        onClick={async () => {
                          await api.removePlaylistItem(pi.id);
                          openPlaylist(selectedPlaylist);
                        }}
                      >
                        {t("delete")}
                      </GlassButton>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
