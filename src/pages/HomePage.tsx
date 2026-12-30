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
      setTopRated(tr.results.slice(0, 10));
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
    <div className="flex flex-col gap-9 pb-12">
      {/* Full-Bleed Edge-to-Edge Cinematic Hero (melts seamlessly into the window background) */}
      {hero ? (
        <section className="relative w-full overflow-hidden">
          <div className="relative h-[360px] w-full sm:h-[440px] lg:h-[500px]">
            {hero.backdrop_url && (
              <img
                src={hero.backdrop_url}
                alt={hero.title}
                className="h-full w-full object-cover object-top"
              />
            )}
            {/* Smooth multi-stop dissolve into #04060b */}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#04060b] via-[#04060b]/35 to-[#04060b]/35" />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#04060b]/85 via-[#04060b]/30 to-transparent" />

            <div className="absolute inset-x-0 bottom-0 mx-auto flex max-w-[1440px] flex-col gap-3 px-4 pb-8 sm:px-6 lg:px-10">
              <div className="flex items-center gap-2.5">
                <Badge>Featured</Badge>
                {hero.release_date && (
                  <span className="text-xs font-semibold text-white/80">
                    {hero.release_date.slice(0, 4)}
                  </span>
                )}
                {hero.rating > 0 && (
                  <span className="rounded-md bg-amber-500/20 px-1.5 py-0.5 text-xs font-bold text-amber-300 ring-1 ring-amber-400/30">
                    ★ {hero.rating.toFixed(1)}
                  </span>
                )}
              </div>
              <h1 className="max-w-2xl text-3xl font-extrabold tracking-tight text-white drop-shadow sm:text-5xl">
                {hero.title}
              </h1>
              <p className="line-clamp-2 max-w-xl text-xs leading-relaxed text-white/80 sm:text-sm">
                {hero.overview}
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1.5">
                <Button
                  variant="primary"
                  size="lg"
                  icon={<HugeiconsIcon icon={PlayIcon} size={17} />}
                  onClick={() => onSelectMedia(hero.media_type, hero.id)}
                >
                  {t("play")}
                </Button>
                <Button
                  size="lg"
                  icon={<HugeiconsIcon icon={InformationCircleIcon} size={17} />}
                  onClick={() => onSelectMedia(hero.media_type, hero.id)}
                >
                  {t("details")}
                </Button>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <section className="mx-4 mt-16 sm:mx-6 lg:mx-10">
          <div className="bit-panel flex flex-col gap-3 rounded-2xl p-6">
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
          </div>
        </section>
      )}

      {/* Padded Row Container */}
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-9 px-4 sm:px-6 lg:px-10">
        {/* Continue Watching — Wide Landscape Cards (16:9) */}
        {progress.length > 0 && (
          <section className="flex flex-col gap-1.5">
            <RowHeader title={t("continueWatching")} onSeeAll={() => onNavigate("library")} />
            <div className="bit-row -mx-1 flex gap-4 overflow-x-auto px-1 pb-3 pt-4">
              {progress.slice(0, 10).map((p) => {
                const pct = p.duration_secs > 0 ? (p.position_secs / p.duration_secs) * 100 : 0;
                return (
                  <div key={p.key} className="w-[245px] shrink-0 sm:w-[290px]">
                    <MediaCard
                      aspect="landscape"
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

        {/* Top 10 Today — Crisp SVG Outlined Numbers aligned strictly to Poster height */}
        {topRated.length > 0 && (
          <section className="flex flex-col gap-1.5">
            <RowHeader title="Top 10" onSeeAll={() => onNavigate("movies")} />
            <div className="bit-row -mx-1 flex gap-6 overflow-x-auto px-2 pb-3 pt-4">
              {topRated.slice(0, 10).map((m, idx) => (
                <div
                  key={m.id}
                  onClick={() => onSelectMedia("movie", m.id)}
                  className="group relative flex shrink-0 cursor-pointer items-start"
                >
                  {/* Number container matches poster height ONLY so it never overlaps title/year */}
                  <div className="relative -me-4 flex h-[202px] w-[72px] shrink-0 items-end justify-end sm:h-[232px] sm:w-[86px]">
                    <svg
                      viewBox={idx === 9 ? "0 0 132 140" : "0 0 92 140"}
                      className={`bit-top10-svg h-[126px] sm:h-[146px] ${
                        idx === 9 ? "w-[110px] sm:w-[126px]" : "w-[78px] sm:w-[92px]"
                      }`}
                      aria-hidden="true"
                    >
                      <text
                        x={idx === 9 ? "128" : "86"}
                        y="128"
                        textAnchor="end"
                        fontSize={idx === 9 ? "118" : "138"}
                      >
                        {idx + 1}
                      </text>
                    </svg>
                  </div>
                  <div className="relative z-10 w-[135px] sm:w-[155px]">
                    <MediaCard
                      title={m.title}
                      imageUrl={m.poster_url}
                      rating={m.rating}
                      year={m.release_date?.slice(0, 4)}
                      onClick={() => onSelectMedia("movie", m.id)}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Trending Movies — Portrait Posters */}
        {trendingMovies.length > 0 && (
          <section className="flex flex-col gap-1.5">
            <RowHeader title={t("trendingMovies")} onSeeAll={() => onNavigate("movies")} />
            <div className="bit-row -mx-1 flex gap-4 overflow-x-auto px-1 pb-3 pt-4">
              {trendingMovies.slice(1).map((m) => (
                <div key={m.id} className="w-[148px] shrink-0 sm:w-[172px]">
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

        {/* Trending Series — Portrait Posters */}
        {trendingSeries.length > 0 && (
          <section className="flex flex-col gap-1.5">
            <RowHeader title={t("trendingSeries")} onSeeAll={() => onNavigate("series")} />
            <div className="bit-row -mx-1 flex gap-4 overflow-x-auto px-1 pb-3 pt-4">
              {trendingSeries.map((s) => (
                <div key={s.id} className="w-[148px] shrink-0 sm:w-[172px]">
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

        {/* Suggested Live Channels — Landscape Grid */}
        <section className="flex flex-col gap-3">
          <RowHeader title={t("suggestedChannels")} onSeeAll={() => onNavigate("live")} />
          {channels.length > 0 ? (
            <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4">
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
