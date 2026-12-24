import { useEffect, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { PlayIcon, InformationCircleIcon, RefreshIcon } from "@hugeicons/core-free-icons";
import { GlassBadge, GlassButton } from "@/components/liquid-glass";
import { MediaCard } from "@/components/MediaCard";
import { api } from "@/lib/tauri";
import { useAppSettings } from "@/lib/ui-mode";
import type { AppTab, Channel, PlayerSource, TmdbMediaSummary, WatchProgress } from "@/lib/types";

interface HomePageProps {
  onNavigate: (tab: AppTab) => void;
  onSelectMedia: (mediaType: "movie" | "tv", id: number) => void;
  onPlay: (source: PlayerSource) => void;
}

export function HomePage({ onNavigate, onSelectMedia, onPlay }: HomePageProps) {
  const { t } = useAppSettings();
  const [progress, setProgress] = useState<WatchProgress[]>([]);
  const [trendingMovies, setTrendingMovies] = useState<TmdbMediaSummary[]>([]);
  const [trendingSeries, setTrendingSeries] = useState<TmdbMediaSummary[]>([]);
  const [topRated, setTopRated] = useState<TmdbMediaSummary[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [tmdbError, setTmdbError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    setTmdbError(null);
    const [progRes, chRes] = await Promise.allSettled([
      api.listProgress(10),
      api.queryChannels({ limit: 8 }),
    ]);
    if (progRes.status === "fulfilled") setProgress(progRes.value);
    if (chRes.status === "fulfilled") setChannels(chRes.value);

    try {
      const [m, s, tr] = await Promise.all([
        api.tmdbList({ endpoint: "/trending/movie/week", mediaType: "movie" }),
        api.tmdbList({ endpoint: "/trending/tv/week", mediaType: "tv" }),
        api.tmdbList({ endpoint: "/movie/top_rated", mediaType: "movie" }),
      ]);
      setTrendingMovies(m.results.slice(0, 12));
      setTrendingSeries(s.results.slice(0, 12));
      setTopRated(tr.results.slice(0, 12));
    } catch (e) {
      setTmdbError(String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const hero = trendingMovies[0] ?? trendingSeries[0] ?? null;

  return (
    <div className="flex flex-col gap-8 pb-24">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-slate-900/60">
        {hero?.backdrop_url && (
          <img
            src={hero.backdrop_url}
            alt={hero.title}
            className="absolute inset-0 h-full w-full object-cover opacity-55"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#05070d] via-[#05070d]/55 to-transparent" />
        <div className="relative z-10 flex min-h-[290px] flex-col justify-end gap-4 p-6 sm:p-8">
          {hero ? (
            <>
              <div className="flex items-center gap-2">
                <GlassBadge>Featured</GlassBadge>
                {hero.release_date && (
                  <span className="text-xs font-medium text-white/75">
                    {hero.release_date.slice(0, 4)}
                  </span>
                )}
              </div>
              <h1 className="max-w-2xl text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                {hero.title}
              </h1>
              <p className="line-clamp-3 max-w-2xl text-sm leading-relaxed text-white/80">
                {hero.overview}
              </p>
              <div className="flex flex-wrap gap-2">
                <GlassButton
                  material="tinted"
                  className="bg-sky-500 text-white"
                  icon={<HugeiconsIcon icon={PlayIcon} />}
                  onClick={() => onSelectMedia(hero.media_type, hero.id)}
                >
                  {t("play")}
                </GlassButton>
                <GlassButton
                  icon={<HugeiconsIcon icon={InformationCircleIcon} />}
                  onClick={() => onSelectMedia(hero.media_type, hero.id)}
                >
                  {t("details")}
                </GlassButton>
              </div>
            </>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/logo.png"
                  alt="BIT LIVE"
                  className="h-12 w-12 object-contain brightness-0 invert drop-shadow-[0_0_12px_rgba(56,189,248,0.5)]"
                />
                <GlassBadge>BIT</GlassBadge>
                <span className="text-xs text-white/60">Free Catalog • Live TV • Liquid Glass</span>
              </div>
              <h1 className="text-3xl font-extrabold text-white">BIT LIVE</h1>
              <p className="max-w-xl text-sm leading-relaxed text-white/75">
                {tmdbError ? t("tmdbMissing") : loading ? t("loading") : t("noData")}
              </p>
              <div className="flex flex-wrap gap-2">
                <GlassButton
                  material="tinted"
                  className="bg-sky-500 text-white"
                  onClick={() => onNavigate("settings")}
                >
                  {t("openSettings")}
                </GlassButton>
                <GlassButton
                  icon={<HugeiconsIcon icon={RefreshIcon} />}
                  onClick={load}
                >
                  {t("refresh")}
                </GlassButton>
                <GlassButton onClick={() => onNavigate("live")}>{t("live")}</GlassButton>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Continue Watching */}
      {progress.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold text-white">{t("continueWatching")}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {progress.slice(0, 6).map((p) => {
              const pct = p.duration_secs > 0 ? (p.position_secs / p.duration_secs) * 100 : 0;
              return (
                <MediaCard
                  key={p.key}
                  title={p.title}
                  subtitle={
                    p.season && p.episode ? `S${p.season}E${p.episode}` : p.item_type
                  }
                  imageUrl={p.poster_url}
                  progressPercent={pct}
                  onClick={() => {
                    if (p.item_type === "movie" || p.item_type === "series") {
                      onSelectMedia(p.item_type === "series" ? "tv" : "movie", Number(p.external_id));
                    }
                  }}
                />
              );
            })}
          </div>
        </section>
      )}

      {/* Trending Movies */}
      {trendingMovies.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white">{t("trendingMovies")}</h2>
            <GlassButton size="sm" onClick={() => onNavigate("movies")}>
              {t("all")}
            </GlassButton>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {trendingMovies.map((m) => (
              <MediaCard
                key={m.id}
                title={m.title}
                imageUrl={m.poster_url}
                rating={m.rating}
                year={m.release_date?.slice(0, 4)}
                onClick={() => onSelectMedia("movie", m.id)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Trending Series */}
      {trendingSeries.length > 0 && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white">{t("trendingSeries")}</h2>
            <GlassButton size="sm" onClick={() => onNavigate("series")}>
              {t("all")}
            </GlassButton>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {trendingSeries.map((s) => (
              <MediaCard
                key={s.id}
                title={s.title}
                imageUrl={s.poster_url}
                rating={s.rating}
                year={s.release_date?.slice(0, 4)}
                onClick={() => onSelectMedia("tv", s.id)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Top Rated */}
      {topRated.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold text-white">{t("topRated")}</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {topRated.slice(0, 6).map((m) => (
              <MediaCard
                key={m.id}
                title={m.title}
                imageUrl={m.poster_url}
                rating={m.rating}
                year={m.release_date?.slice(0, 4)}
                onClick={() => onSelectMedia("movie", m.id)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Suggested Live Channels */}
      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">{t("suggestedChannels")}</h2>
          <GlassButton size="sm" onClick={() => onNavigate("live")}>
            {t("live")}
          </GlassButton>
        </div>
        {channels.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {channels.map((ch) => (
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
        ) : (
          <div className="bit-panel rounded-2xl p-5 text-sm text-white/65">
            لا توجد قنوات مستوردة بعد. افتح قسم <strong className="text-white">{t("live")}</strong> لاستيراد قائمة M3U حقيقية.
          </div>
        )}
      </section>
    </div>
  );
}
