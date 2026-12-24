import { useEffect, useRef, useState } from "react";
import { GlassButton } from "@/components/liquid-glass";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { MediaCard } from "@/components/MediaCard";
import { api } from "@/lib/tauri";
import { useAppSettings } from "@/lib/ui-mode";
import type { Channel, PlayerSource, StremioCatalogItem, TmdbMediaSummary } from "@/lib/types";

interface SearchPageProps {
  onSelectMedia: (mediaType: "movie" | "tv", id: number) => void;
  onPlay: (source: PlayerSource) => void;
}

export function SearchPage({ onSelectMedia, onPlay }: SearchPageProps) {
  const { t } = useAppSettings();
  const [query, setQuery] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [tmdbResults, setTmdbResults] = useState<TmdbMediaSummary[]>([]);
  const [channelResults, setChannelResults] = useState<Channel[]>([]);
  const [addonResults, setAddonResults] = useState<StremioCatalogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reqIdRef = useRef(0);

  useEffect(() => {
    api.listSearchHistory().then(setHistory).catch(() => {});
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setTmdbResults([]);
      setChannelResults([]);
      setAddonResults([]);
      setError(null);
      return;
    }

    const reqId = ++reqIdRef.current;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const [tmdbRes, chRes, addRes] = await Promise.allSettled([
          api.tmdbSearch(trimmed),
          api.queryChannels({ search: trimmed, limit: 24 }),
          api.addonSearch(trimmed),
        ]);
        if (reqId !== reqIdRef.current) return;
        if (tmdbRes.status === "fulfilled") setTmdbResults(tmdbRes.value.results);
        else setError(String(tmdbRes.reason));
        if (chRes.status === "fulfilled") setChannelResults(chRes.value);
        if (addRes.status === "fulfilled") setAddonResults(addRes.value);
        api.addSearchQuery(trimmed).then(() => api.listSearchHistory().then(setHistory)).catch(() => {});
      } finally {
        if (reqId === reqIdRef.current) setLoading(false);
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [query]);

  return (
    <div className="flex flex-col gap-6 pb-24">
      <h1 className="text-2xl font-bold text-white">{t("search")}</h1>

      <div className="flex gap-2">
        <GlassInput
          size="lg"
          className="w-full"
          placeholder={t("searchPlaceholder")}
          value={query}
          onValueChange={setQuery}
        />
      </div>

      {/* Local Search History */}
      {!query.trim() && history.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white/60">Recent Searches</span>
            <GlassButton
              size="sm"
              onClick={async () => {
                await api.clearSearchHistory();
                setHistory([]);
              }}
            >
              {t("clearHistory")}
            </GlassButton>
          </div>
          <div className="flex flex-wrap gap-2">
            {history.map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setQuery(h)}
                className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-white/80 hover:bg-white/10"
              >
                {h}
              </button>
            ))}
          </div>
        </div>
      )}

      {loading && <div className="text-sm text-white/60">{t("loading")}</div>}
      {error && <div className="bit-panel rounded-2xl p-4 text-xs text-amber-300">{t("tmdbMissing")}</div>}

      {/* TMDB Results */}
      {tmdbResults.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold text-white">
            {t("movies")} &amp; {t("series")}
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {tmdbResults.map((item) => (
              <MediaCard
                key={`${item.media_type}-${item.id}`}
                title={item.title}
                subtitle={item.media_type === "tv" ? "TV" : "Movie"}
                imageUrl={item.poster_url}
                rating={item.rating}
                year={item.release_date?.slice(0, 4)}
                onClick={() => onSelectMedia(item.media_type, item.id)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Live Channels Results */}
      {channelResults.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold text-white">{t("live")}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {channelResults.map((ch) => (
              <MediaCard
                key={ch.id}
                aspect="landscape"
                title={ch.name}
                subtitle={ch.group_name}
                imageUrl={ch.logo_url}
                onClick={() =>
                  onPlay({
                    key: `channel:${ch.id}`,
                    itemType: "channel",
                    externalId: ch.id,
                    title: ch.name,
                    subtitle: ch.group_name,
                    url: ch.stream_url,
                    posterUrl: ch.logo_url,
                    isLive: true,
                  })
                }
              />
            ))}
          </div>
        </section>
      )}

      {/* Stremio Addon Results */}
      {addonResults.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold text-white">Addons</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {addonResults.map((item, i) => (
              <MediaCard
                key={`${item.addon_name}-${item.id}-${i}`}
                title={item.name}
                subtitle={item.addon_name}
                imageUrl={item.poster}
                onClick={() => {}}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
