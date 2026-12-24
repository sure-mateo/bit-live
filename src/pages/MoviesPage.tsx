import { useEffect, useState } from "react";
import { GlassButton, GlassTabs } from "@/components/liquid-glass";
import { GlassSelect } from "@/components/liquid-glass/glass-select";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { MediaCard } from "@/components/MediaCard";
import { api } from "@/lib/tauri";
import { useAppSettings } from "@/lib/ui-mode";
import type { TmdbGenre, TmdbMediaSummary } from "@/lib/types";

interface MoviesPageProps {
  onSelectMedia: (mediaType: "movie" | "tv", id: number) => void;
}

const CATEGORIES = [
  { value: "/movie/popular", labelKey: "popular" as const },
  { value: "/movie/top_rated", labelKey: "topRated" as const },
  { value: "/movie/upcoming", labelKey: "upcoming" as const },
  { value: "/movie/now_playing", labelKey: "nowPlaying" as const },
];

export function MoviesPage({ onSelectMedia }: MoviesPageProps) {
  const { t } = useAppSettings();
  const [endpoint, setEndpoint] = useState("/movie/popular");
  const [genre, setGenre] = useState("");
  const [genres, setGenres] = useState<TmdbGenre[]>([]);
  const [year, setYear] = useState("");
  const [sortBy, setSortBy] = useState("");
  const [origLang, setOrigLang] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [items, setItems] = useState<TmdbMediaSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.tmdbGenres("movie").then(setGenres).catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const useDiscover = Boolean(genre || year || sortBy || origLang);
    api
      .tmdbList({
        endpoint: useDiscover ? "/discover/movie" : endpoint,
        mediaType: "movie",
        page,
        withGenres: genre || undefined,
        year: year || undefined,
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
  }, [endpoint, genre, year, sortBy, origLang, page]);

  return (
    <div className="flex flex-col gap-5 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-white">{t("movies")}</h1>
        <GlassTabs
          aria-label="Movie categories"
          value={endpoint}
          onValueChange={(v) => {
            setEndpoint(v);
            setGenre("");
            setPage(1);
          }}
          options={CATEGORIES.map((c) => ({ value: c.value, label: t(c.labelKey) }))}
        />
      </div>

      {/* Filters */}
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
        <GlassInput
          size="lg"
          type="number"
          placeholder="Year"
          min={1920}
          max={2030}
          value={year}
          onValueChange={(val) => {
            setYear(val);
            setPage(1);
          }}
          className="w-32"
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
            { value: "primary_release_date.desc", label: "Newest Release" },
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
            {items.map((m) => (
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
