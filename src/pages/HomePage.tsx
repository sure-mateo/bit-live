import { useEffect, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { PlayIcon, InformationCircleIcon, RefreshIcon } from "@hugeicons/core-free-icons";
import { Badge, Button } from "@/components/ui";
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
      setTrendingMovies(m.results.slice(0, 14));
      setTrendingSeries(s.results.slice(0, 14));
      setTopRated(tr.results.slice(0, 14));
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
    <div className="flex flex-col gap-7 pb-8">
      {/* Sleek Cinematic Hero Banner */}
      {hero ? (
        <section className="relative overflow-hidden rounded-3xl border border-white/[0.09] bg-[#0a101d] shadow-[0_18px_48px_rgba(0,0,0,0.48)]">
          {hero.backdrop_url && (
            <img
              src={hero.backdrop_url}
              alt={hero.title}
              className="absolute inset-0 h-full w-full object-cover opacity-55"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#04060b] via-[#04060b]/55 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#04060b]/85 via-transparent to-transparent" />
          <div className="relative z-10 flex min-h-[220px] flex-col justify-end gap-3 p-5 sm:min-h-[280px] sm:p-8">
            <div className="flex items-center gap-2.5">
              <Badge>Featured</Badge>
              {hero.release_date && (
                <span className="text-xs font-semibold text-white/75">
                  {hero.release_date.slice(0, 4)}
                </span>
              )}
              {hero.rating > 0 && (
                <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-xs font-bold text-amber-300 ring-1 ring-amber-400/25">
                  ★ {hero.rating.toFixed(1)}
                </span>
              )}
            </div>
            <h1 className="max-w-2xl text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
              {hero.title}
            </h1>
            <p className="line-clamp-2 max-w-xl text-xs leading-relaxed text-white/75 sm:text-sm">
              {hero.overview}
            </p>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <Button
                variant="primary"
                icon={<HugeiconsIcon icon={PlayIcon} size={16} />}
                onClick={() => onSelectMedia(hero.media_type, hero.id)}
              >
                {t("play")}
              </Button>
              <Button
                icon={<HugeiconsIcon icon={InformationCircleIcon} size={16} />}
                onClick={() => onSelectMedia(hero.media_type, hero.id)}
              >
                {t("details")}
              </Button>
            </div>
          </div>
        </section>
      ) : (
        <section className="bit-panel flex flex-col gap-3 rounded-2xl p-6">
          <div className="flex items-center gap-2.5">
            <img src="/logo.png" alt="BIT LIVE" className="h-9 w-9 object-contain" />
            <h1 className="text-2xl font-extrabold text-white">BIT LIVE</h1>
          </div>
          <p className="max-w-xl text-sm text-white/70">
            {tmdbError ? t("tmdbMissing") : loading ? t("loading") : t("noData")}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => onNavigate("settings")}>
              {t("openSettings")}
            </Button>
            <Button icon={<HugeiconsIcon icon={RefreshIcon} size={16} />} onClick={load}>
              {t("refresh")}
            </Button>
          </div>
        </section>
      )}

      {/* Continue Watching (Stremio-style horizontal carousel) */}
      {progress.length > 0 && (
        <section className="flex flex-col gap-3">
          <RowHeader title={t("continueWatching")} onSeeAll={() => onNavigate("library")} />
          <div className="bit-row flex gap-4 overflow-x-auto py-2">
            {progress.slice(0, 10).map((p) => {
              const pct = p.duration_secs > 0 ? (p.position_secs / p.duration_secs) * 100 : 0;
              return (
                <div key={p.key} className="w-[150px] shrink-0 sm:w-[175px]">
                  <MediaCard
                    title={p.title}
                    subtitle={p.season && p.episode ? `S${p.season}E${p.episode}` : p.item_type}
                    imageUrl={p.poster_url}
                    progressPercent={pct}
                    onClick={() => {
                      if (p.item_type === "movie" || p.item_type === "series") {
                        onSelectMedia(p.item_type === "series" ? "tv" : "movie", Number(p.external_id));
                      }
                    }}
                  />
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Popular Movies Carousel */}
      {trendingMovies.length > 0 && (
        <section className="flex flex-col gap-3">
          <RowHeader title={t("trendingMovies")} onSeeAll={() => onNavigate("movies")} />
          <div className="bit-row flex gap-4 overflow-x-auto py-2">
            {trendingMovies.map((m) => (
              <div key={m.id} className="w-[150px] shrink-0 sm:w-[175px]">
                <MediaCard
                  title={m.title}
                  imageUrl={m.poster_url}
                  rating={m.rating}
                  year={m.release_date?.slice(0, 4)}
                  onClick={() => onSelectMedia("movie", m.id)}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Popular Series Carousel */}
      {trendingSeries.length > 0 && (
        <section className="flex flex-col gap-3">
          <RowHeader title={t("trendingSeries")} onSeeAll={() => onNavigate("series")} />
          <div className="bit-row flex gap-4 overflow-x-auto py-2">
            {trendingSeries.map((s) => (
              <div key={s.id} className="w-[150px] shrink-0 sm:w-[175px]">
                <MediaCard
                  title={s.title}
                  imageUrl={s.poster_url}
                  rating={s.rating}
                  year={s.release_date?.slice(0, 4)}
                  onClick={() => onSelectMedia("tv", s.id)}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Top Rated Carousel */}
      {topRated.length > 0 && (
        <section className="flex flex-col gap-3">
          <RowHeader title={t("topRated")} onSeeAll={() => onNavigate("movies")} />
          <div className="bit-row flex gap-4 overflow-x-auto py-2">
            {topRated.map((m) => (
              <div key={m.id} className="w-[150px] shrink-0 sm:w-[175px]">
                <MediaCard
                  title={m.title}
                  imageUrl={m.poster_url}
                  rating={m.rating}
                  year={m.release_date?.slice(0, 4)}
                  onClick={() => onSelectMedia("movie", m.id)}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Suggested Live Channels */}
      <section className="flex flex-col gap-3">
        <RowHeader title={t("suggestedChannels")} onSeeAll={() => onNavigate("live")} />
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
            No live channels loaded yet. Open <strong className="text-white">{t("live")}</strong> to refresh or import an M3U playlist.
          </div>
        )}
      </section>
    </div>
  );
}

function RowHeader({ title, onSeeAll }: { title: string; onSeeAll: () => void }) {
  return (
    <div className="flex items-center justify-between">
      <h2 className="text-lg font-bold tracking-tight text-white">{title}</h2>
      <button
        type="button"
        onClick={onSeeAll}
        className="cursor-pointer text-xs font-semibold text-white/60 transition hover:text-white"
      >
        See All ›
      </button>
    </div>
  );
}
