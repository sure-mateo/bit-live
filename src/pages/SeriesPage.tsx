import { useEffect, useState } from "react";
import { GlassButton, GlassTabs } from "@/components/liquid-glass";
import { GlassSelect } from "@/components/liquid-glass/glass-select";
import { MediaCard } from "@/components/MediaCard";
import { api } from "@/lib/tauri";
import { useAppSettings } from "@/lib/ui-mode";
import type { TmdbGenre, TmdbMediaSummary } from "@/lib/types";

interface SeriesPageProps {
  onSelectMedia: (mediaType: "movie" | "tv", id: number) => void;
}

const CATEGORIES = [
  { value: "/tv/popular", labelKey: "popular" as const },
  { value: "/tv/top_rated", labelKey: "topRated" as const },
  { value: "/tv/on_the_air", labelKey: "nowPlaying" as const },
  { value: "/tv/airing_today", labelKey: "airingToday" as const },
];

export function SeriesPage({ onSelectMedia }: SeriesPageProps) {
  const { t } = useAppSettings();
  const [endpoint, setEndpoint] = useState("/tv/popular");
  const [genre, setGenre] = useState("");
  const [genres, setGenres] = useState<TmdbGenre[]>([]);
  const [sortBy, setSortBy] = useState("");
  const [origLang, setOrigLang] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [items, setItems] = useState<TmdbMediaSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.tmdbGenres("tv").then(setGenres).catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const useDiscover = Boolean(genre || sortBy || origLang);
    api
      .tmdbList({
        endpoint: useDiscover ? "/discover/tv" : endpoint,
        mediaType: "tv",
        page,
        withGenres: genre || undefined,
        withOriginalLanguage: origLang || undefined,
        sortBy: useDiscover ? sortBy || "popularity.desc" : undefined,
      })
      .then((res) => {
        if (!active) return;
        setItems(res.results);
        setTotalPages(Math.min(res.total_pages, 500));
      })
      .catch((e) => active && setError(String(e)))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [endpoint, genre, sortBy, origLang, page]);

  return (
    <div className="flex flex-col gap-5 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-white">{t("series")}</h1>
        <GlassTabs
          aria-label="Series categories"
          value={endpoint}
          onValueChange={(v) => {
            setEndpoint(v);
            setGenre("");
            setPage(1);
          }}
          options={CATEGORIES.map((c) => ({ value: c.value, label: t(c.labelKey) }))}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <GlassSelect
          label=""
          aria-label="Genre"
          className="w-44"
          value={genre || "all"}
          onValueChange={(v) => {
            setGenre(!v || v === "all" ? "" : v);
            setPage(1);
          }}
          options={[
            { value: "all", label: t("all") },
            ...genres.map((g) => ({ value: String(g.id), label: g.name })),
          ]}
        />
        <GlassSelect
          label=""
          aria-label="Sort by"
          className="w-48"
          value={sortBy || "default"}
          onValueChange={(v) => {
            setSortBy(!v || v === "default" ? "" : v);
            setPage(1);
          }}
          options={[
            { value: "default", label: "Default Order" },
            { value: "popularity.desc", label: "Most Popular" },
            { value: "vote_average.desc", label: "Highest Rated" },
            { value: "first_air_date.desc", label: "Newest Air Date" },
          ]}
        />
        <GlassSelect
          label=""
          aria-label="Original language"
          className="w-44"
          value={origLang || "all"}
          onValueChange={(v) => {
            setOrigLang(!v || v === "all" ? "" : v);
            setPage(1);
          }}
          options={[
            { value: "all", label: "All Languages" },
            { value: "en", label: "English" },
            { value: "ar", label: "Arabic" },
            { value: "ja", label: "Japanese" },
            { value: "ko", label: "Korean" },
            { value: "fr", label: "French" },
            { value: "es", label: "Spanish" },
            { value: "de", label: "German" },
          ]}
        />
      </div>

      {error ? (
        <div className="bit-panel rounded-2xl p-6 text-sm text-amber-300">{t("tmdbMissing")}</div>
      ) : loading ? (
        <div className="py-12 text-center text-white/60">{t("loading")}</div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {items.map((s) => (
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
          <div className="flex items-center justify-center gap-3 pt-4">
            <GlassButton disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              ←
            </GlassButton>
            <span className="text-sm text-white/75">
              {page} / {totalPages}
            </span>
            <GlassButton
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              →
            </GlassButton>
          </div>
        </>
      )}
    </div>
  );
}
