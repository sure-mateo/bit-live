import { useEffect, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Bookmark01Icon,
  Cancel01Icon,
  FavouriteIcon,
  PlayIcon,
  StarIcon,
} from "@hugeicons/core-free-icons";
import { Button, Badge, Select, toast } from "@/components/ui";
import { api } from "@/lib/tauri";
import { useAppSettings } from "@/lib/ui-mode";
import type {
  PlayerSource,
  StremioStream,
  TmdbDetail,
  TmdbEpisode,
  TmdbMediaSummary,
} from "@/lib/types";
import { MediaCard } from "./MediaCard";

interface DetailModalProps {
  mediaType: "movie" | "tv";
  id: number;
  onClose: () => void;
  onSelectMedia: (mediaType: "movie" | "tv", id: number) => void;
  onPlay: (source: PlayerSource) => void;
}

export function DetailModal({
  mediaType,
  id,
  onClose,
  onSelectMedia,
  onPlay,
}: DetailModalProps) {
  const { t } = useAppSettings();
  const [detail, setDetail] = useState<TmdbDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [episodes, setEpisodes] = useState<TmdbEpisode[]>([]);
  const [streams, setStreams] = useState<StremioStream[]>([]);
  const [streamFilter, setStreamFilter] = useState<"all" | "4k" | "1080p" | "720p">("all");
  const [showAllStreams, setShowAllStreams] = useState(false);
  const [loadingStreams, setLoadingStreams] = useState(false);
  const [playlists, setPlaylists] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setStreams([]);
    api.listPlaylists().then((pls) => setPlaylists(pls.map((p) => ({ id: p.id, name: p.name })))).catch(() => {});
    api
      .tmdbDetail(mediaType, id)
      .then((d) => {
        if (!active) return;
        setDetail(d);
        if (mediaType === "tv" && d.seasons.length > 0) {
          const first = d.seasons.find((s) => s.season_number > 0) ?? d.seasons[0];
          setSelectedSeason(first.season_number);
        }
      })
      .catch((e) => active && setError(String(e)))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [mediaType, id]);

  useEffect(() => {
    if (mediaType !== "tv" || !detail) return;
    api
      .tmdbSeason(id, selectedSeason)
      .then(setEpisodes)
      .catch(() => setEpisodes([]));
  }, [mediaType, id, detail, selectedSeason]);

  const toLibraryItem = (d: TmdbDetail) => ({
    id: "",
    item_type: d.media_type === "tv" ? ("series" as const) : ("movie" as const),
    external_id: String(d.id),
    title: d.title,
    poster_url: d.poster_url,
    backdrop_url: d.backdrop_url,
    subtitle: d.tagline,
    rating: d.rating,
    year: d.release_date?.slice(0, 4) ?? null,
    priority: 0,
    added_at: new Date().toISOString(),
  });

  const handleFavorite = async () => {
    if (!detail) return;
    const added = await api.toggleFavorite(toLibraryItem(detail));
    toast.success(added ? "Added to favorites" : "Removed from favorites");
  };

  const handleWatchlist = async () => {
    if (!detail) return;
    const added = await api.toggleWatchlist(toLibraryItem(detail));
    toast.success(added ? "Added to watchlist" : "Removed from watchlist");
  };

  const handleLoadStreams = async (season?: number, episode?: number) => {
    if (!detail?.imdb_id) {
      toast("No IMDb ID available to fetch Stremio streams");
      return;
    }
    setLoadingStreams(true);
    setShowAllStreams(false);
    try {
      const contentType = mediaType === "tv" ? "series" : "movie";
      const stremioId =
        mediaType === "tv" && season && episode
          ? `${detail.imdb_id}:${season}:${episode}`
          : detail.imdb_id;
      const list = await api.addonStreams(contentType, stremioId);
      setStreams(list);
      if (list.length === 0) toast("No streams returned by enabled addons");
    } catch (e) {
      toast.error(String(e));
    } finally {
      setLoadingStreams(false);
    }
  };

  const playStream = async (stream: StremioStream, ep?: TmdbEpisode) => {
    if (!detail) return;
    if (stream.url) {
      let subs: { label: string; lang: string; url: string }[] = [];
      if (detail.imdb_id) {
        try {
          const contentType = mediaType === "tv" ? "series" : "movie";
          const stremioId = ep
            ? `${detail.imdb_id}:${ep.season_number}:${ep.episode_number}`
            : detail.imdb_id;
          const fetched = await api.addonSubtitles(contentType, stremioId);
          subs = fetched.map((s) => ({ label: s.lang, lang: s.lang, url: s.url }));
        } catch {
          // Optional
        }
      }
      onPlay({
        key: ep
          ? `series:${detail.id}:s${ep.season_number}:e${ep.episode_number}`
          : `movie:${detail.id}`,
        itemType: mediaType === "tv" ? "series" : "movie",
        externalId: String(detail.id),
        title: ep ? `${detail.title} — S${ep.season_number}E${ep.episode_number}` : detail.title,
        subtitle: ep?.name || detail.tagline || undefined,
        url: stream.url,
        posterUrl: detail.poster_url,
        season: ep?.season_number,
        episode: ep?.episode_number,
        subtitles: subs,
      });
    } else if (stream.external_url) {
      openUrl(stream.external_url).catch(() => {});
    } else if (stream.info_hash) {
      // Open Player IMMEDIATELY with a Stremio-style loading screen while librqbit resolves metadata & buffers
      const epKey = ep
        ? `series:${detail.id}:s${ep.season_number}:e${ep.episode_number}`
        : `movie:${detail.id}`;
      const epTitle = ep
        ? `${detail.title} — S${ep.season_number}E${ep.episode_number}`
        : detail.title;
      onPlay({
        key: epKey,
        itemType: mediaType === "tv" ? "series" : "movie",
        externalId: String(detail.id),
        title: epTitle,
        subtitle: stream.title?.split("\n")[0]?.trim() || ep?.name || undefined,
        url: "",
        posterUrl: detail.poster_url,
        backdropUrl: detail.backdrop_url,
        infoHash: stream.info_hash,
        fileIdx: stream.file_idx ?? undefined,
        season: ep?.season_number,
        episode: ep?.episode_number,
      });
    }
  };

  const handleShare = async () => {
    if (!detail) return;
    const url = `https://www.themoviedb.org/${mediaType}/${detail.id}`;
    try {
      await navigator.clipboard.writeText(`${detail.title} — ${url}`);
      toast.success("Link copied to clipboard");
    } catch {
      toast(url);
    }
  };

  const handleAddToPlaylist = async (playlistId: string) => {
    if (!detail || !playlistId) return;
    try {
      await api.addPlaylistItem({
        id: "",
        playlist_id: playlistId,
        item_type: mediaType === "tv" ? "series" : "movie",
        external_id: String(detail.id),
        title: detail.title,
        poster_url: detail.poster_url,
        sort_order: 0,
        added_at: new Date().toISOString(),
      });
      toast.success("Added to playlist");
    } catch (e) {
      toast.error(String(e));
    }
  };

  const trailer = detail?.videos.find((v) => v.site === "YouTube" && v.video_type === "Trailer");

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
      <div className="relative flex max-h-[90dvh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#0a101d] shadow-2xl">
        <div className="absolute end-4 top-4 z-20">
          <Button aria-label="Close" className="w-10 !px-0" onClick={onClose}>
            <HugeiconsIcon icon={Cancel01Icon} />
          </Button>
        </div>

        {loading ? (
          <div className="flex h-96 items-center justify-center text-white/60">{t("loading")}</div>
        ) : error || !detail ? (
          <div className="flex h-96 flex-col items-center justify-center gap-3 p-6 text-center text-rose-300">
            <p>{error || t("noData")}</p>
            <Button onClick={onClose}>{t("close")}</Button>
          </div>
        ) : (
          <div className="overflow-y-auto">
            {/* Hero */}
            <div className="relative min-h-[300px] overflow-hidden">
              {detail.backdrop_url && (
                <img
                  src={detail.backdrop_url}
                  alt={detail.title}
                  className="absolute inset-0 h-full w-full object-cover opacity-50"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#0a101d] via-[#0a101d]/65 to-transparent" />
              <div className="relative z-10 flex flex-col gap-6 p-6 sm:flex-row sm:items-end">
                {detail.poster_url && (
                  <img
                    src={detail.poster_url}
                    alt={detail.title}
                    className="h-56 w-36 shrink-0 rounded-2xl border border-white/15 object-cover shadow-xl"
                  />
                )}
                <div className="flex min-w-0 flex-1 flex-col gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge>{mediaType === "tv" ? "TV" : "Movie"}</Badge>
                    {detail.release_date && (
                      <span className="text-xs text-white/70">{detail.release_date.slice(0, 4)}</span>
                    )}
                    {detail.runtime ? (
                      <span className="text-xs text-white/70">{detail.runtime} min</span>
                    ) : null}
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
                      <HugeiconsIcon icon={StarIcon} size={13} />
                      {detail.rating.toFixed(1)}
                    </span>
                  </div>
                  <h1 className="text-2xl font-bold text-white sm:text-3xl">{detail.title}</h1>
                  {detail.tagline && <p className="text-sm text-sky-300/90">{detail.tagline}</p>}
                  <p className="max-w-2xl text-sm leading-relaxed text-white/80">
                    {detail.overview || t("noData")}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="primary"
                      className="bg-sky-500 text-white"
                      icon={<HugeiconsIcon icon={PlayIcon} />}
                      onClick={() => handleLoadStreams()}
                    >
                      {loadingStreams ? t("loading") : t("streams")}
                    </Button>
                    <Button
                      icon={<HugeiconsIcon icon={FavouriteIcon} />}
                      onClick={handleFavorite}
                    >
                      {t("favorite")}
                    </Button>
                    <Button
                      icon={<HugeiconsIcon icon={Bookmark01Icon} />}
                      onClick={handleWatchlist}
                    >
                      {t("watchlist")}
                    </Button>
                    {trailer && (
                      <Button
                        onClick={() =>
                          openUrl(`https://www.youtube.com/watch?v=${trailer.key}`).catch(() => {})
                        }
                      >
                        Trailer
                      </Button>
                    )}
                    <Button onClick={handleShare}>Share</Button>
                    {playlists.length > 0 && (
                      <Select
                        aria-label="Add to playlist"
                        placeholder="+ Playlist"
                        value=""
                        onValueChange={(v) => v && handleAddToPlaylist(v)}
                        options={playlists.map((p) => ({ value: p.id, label: p.name }))}
                      />
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-6 p-6">
              {/* Genres & Providers */}
              <div className="flex flex-wrap gap-2">
                {detail.genres.map((g) => (
                  <span
                    key={g.id}
                    className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-white/80"
                  >
                    {g.name}
                  </span>
                ))}
                {detail.watch_providers.map((p) => (
                  <span
                    key={p}
                    className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-300"
                  >
                    {p}
                  </span>
                ))}
              </div>

              {/* Streams from Stremio Addons (parsed & filterable) */}
              {streams.length > 0 && (() => {
                const parsed = streams.map((s) => {
                  const combined = `${s.name ?? ""}\n${s.title ?? ""}`;
                  const is4k = /4k|2160p/i.test(combined);
                  const is1080 = /1080p/i.test(combined);
                  const is720 = /720p/i.test(combined);
                  const res = is4k ? "4K" : is1080 ? "1080p" : is720 ? "720p" : "SD";
                  const flags: string[] = [];
                  if (/\bDV\b|Dolby.?Vision/i.test(combined)) flags.push("DV");
                  if (/HDR10\+/i.test(combined)) flags.push("HDR10+");
                  else if (/\bHDR\b/i.test(combined)) flags.push("HDR");
                  const isHevc = /hevc|x265|h\.?265/i.test(combined);
                  const isH264 = /x264|h\.?264|mp4/i.test(combined);
                  const seedMatch = combined.match(/👤\s*(\d+)/);
                  const sizeMatch = combined.match(/💾\s*([\d.,]+\s*[GMK]B)/i);
                  const srcMatch = combined.match(/⚙️\s*([^\n]+)/);
                  const titleLines = (s.title ?? "")
                    .split("\n")
                    .map((l) => l.trim())
                    .filter(Boolean);
                  const releaseName = titleLines[0] || s.name || s.url || s.info_hash || "Stream";
                  return {
                    raw: s,
                    res,
                    flags,
                    isHevc,
                    isH264,
                    seedsNum: seedMatch ? Number(seedMatch[1]) : 0,
                    seeds: seedMatch?.[1] ?? null,
                    size: sizeMatch?.[1] ?? null,
                    source: srcMatch?.[1] ?? null,
                    releaseName,
                  };
                });

                // Sort best working streams first (Web-ready H264/MP4 bonus + highest seeders)
                parsed.sort((a, b) => {
                  const scoreA = a.seedsNum + (a.isH264 ? 500 : 0) + (a.raw.url ? 5000 : 0);
                  const scoreB = b.seedsNum + (b.isH264 ? 500 : 0) + (b.raw.url ? 5000 : 0);
                  return scoreB - scoreA;
                });

                const counts = {
                  all: parsed.length,
                  "4k": parsed.filter((i) => i.res === "4K").length,
                  "1080p": parsed.filter((i) => i.res === "1080p").length,
                  "720p": parsed.filter((i) => i.res === "720p").length,
                };

                const filtered = parsed.filter((item) => {
                  if (streamFilter === "all") return true;
                  return item.res.toLowerCase() === streamFilter;
                });

                const visible = showAllStreams ? filtered : filtered.slice(0, 6);
                const hiddenCount = Math.max(0, filtered.length - visible.length);

                return (
                  <section className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-white">
                        {t("streams")}{" "}
                        <span className="text-xs font-normal text-white/50">
                          (showing {visible.length} of {filtered.length})
                        </span>
                      </h3>
                      <div className="flex flex-wrap gap-1.5">
                        {(["all", "4k", "1080p", "720p"] as const).map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => {
                              setStreamFilter(f);
                              setShowAllStreams(false);
                            }}
                            className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold uppercase transition ${
                              streamFilter === f
                                ? "bg-sky-500 text-white"
                                : "border border-white/10 bg-white/[0.05] text-white/70 hover:bg-white/10"
                            }`}
                          >
                            {f} ({counts[f]})
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {visible.map((item, i) => {
                        const resTone =
                          item.res === "4K"
                            ? "border-amber-400/35 bg-amber-500/15 text-amber-300"
                            : item.res === "1080p"
                            ? "border-sky-400/35 bg-sky-500/15 text-sky-300"
                            : item.res === "720p"
                            ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-300"
                            : "border-white/15 bg-white/5 text-white/70";
                        return (
                          <button
                            key={i}
                            type="button"
                            onClick={() => playStream(item.raw)}
                            className="flex cursor-pointer flex-col items-start gap-2 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 text-start transition hover:border-sky-400/50 hover:bg-white/[0.08]"
                          >
                            <div className="flex w-full flex-wrap items-center justify-between gap-1.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${resTone}`}>
                                  {item.res}
                                </span>
                                {item.isH264 && (
                                  <span className="rounded-md border border-emerald-400/30 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                                    Best Compat
                                  </span>
                                )}
                                {item.isHevc && (
                                  <span className="rounded-md border border-amber-400/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                                    HEVC
                                  </span>
                                )}
                                {item.flags.map((fl) => (
                                  <span
                                    key={fl}
                                    className="rounded-md border border-purple-400/30 bg-purple-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-purple-200"
                                  >
                                    {fl}
                                  </span>
                                ))}
                                <span className="text-[11px] font-medium text-white/55">
                                  {item.raw.addon_name}
                                </span>
                              </div>
                              {item.raw.url ? (
                                <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                                  Direct
                                </span>
                              ) : item.raw.info_hash ? (
                                <span className="rounded-full border border-sky-400/30 bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300">
                                  P2P Free
                                </span>
                              ) : null}
                            </div>

                            <p className="line-clamp-2 w-full text-xs leading-relaxed font-medium text-white/90">
                              {item.releaseName}
                            </p>

                            <div className="flex flex-wrap items-center gap-3 text-[11px] text-white/60">
                              {item.seeds && <span className="text-emerald-300">👤 {item.seeds} seeders</span>}
                              {item.size && <span>💾 {item.size}</span>}
                              {item.source && <span className="truncate">⚙ {item.source}</span>}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {filtered.length > 6 && (
                      <div className="flex justify-center pt-1">
                        <Button
                          size="sm"
                          onClick={() => setShowAllStreams((prev) => !prev)}
                        >
                          {showAllStreams
                            ? "Show Top 6 Only"
                            : `Show All Streams (${hiddenCount} more)`}
                        </Button>
                      </div>
                    )}
                  </section>
                );
              })()}

              {/* Seasons & Episodes */}
              {mediaType === "tv" && detail.seasons.length > 0 && (
                <section className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-white">{t("seasons")}</h3>
                    <Select
                      aria-label="Season"
                      value={String(selectedSeason)}
                      onValueChange={(v) => v && setSelectedSeason(Number(v))}
                      options={detail.seasons.map((s) => ({
                        value: String(s.season_number),
                        label: `${s.name} (${s.episode_count})`,
                      }))}
                    />
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {episodes.map((ep) => (
                      <button
                        key={ep.id}
                        type="button"
                        onClick={() => handleLoadStreams(ep.season_number, ep.episode_number)}
                        className="flex gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-start transition hover:border-sky-400/40 hover:bg-white/[0.08]"
                      >
                        {ep.still_url ? (
                          <img
                            src={ep.still_url}
                            alt={ep.name}
                            loading="lazy"
                            className="h-16 w-28 shrink-0 rounded-lg object-cover"
                          />
                        ) : (
                          <div className="flex h-16 w-28 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-xs text-white/40">
                            E{ep.episode_number}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-white">
                            {ep.episode_number}. {ep.name}
                          </p>
                          <p className="line-clamp-2 text-xs text-white/60">{ep.overview}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {/* Cast */}
              {detail.cast.length > 0 && (
                <section className="flex flex-col gap-3">
                  <h3 className="text-base font-semibold text-white">{t("cast")}</h3>
                  <div className="flex gap-3 overflow-x-auto pb-2">
                    {detail.cast.map((c) => (
                      <div key={c.id} className="w-24 shrink-0 text-center">
                        <div className="mx-auto h-20 w-20 overflow-hidden rounded-full border border-white/10 bg-slate-800">
                          {c.profile_url && (
                            <img
                              src={c.profile_url}
                              alt={c.name}
                              loading="lazy"
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>
                        <p className="mt-1.5 truncate text-xs font-medium text-white">{c.name}</p>
                        <p className="truncate text-[11px] text-white/50">{c.character}</p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Similar / Recommendations */}
              {detail.recommendations.length > 0 && (
                <section className="flex flex-col gap-3">
                  <h3 className="text-base font-semibold text-white">{t("recommendations")}</h3>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6">
                    {detail.recommendations.slice(0, 6).map((item: TmdbMediaSummary) => (
                      <MediaCard
                        key={item.id}
                        title={item.title}
                        imageUrl={item.poster_url}
                        rating={item.rating}
                        year={item.release_date?.slice(0, 4)}
                        onClick={() => onSelectMedia(item.media_type, item.id)}
                      />
                    ))}
                  </div>
                </section>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
