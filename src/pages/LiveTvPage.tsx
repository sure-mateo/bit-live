import { useEffect, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Delete02Icon, PlayIcon, RefreshIcon, Add01Icon } from "@hugeicons/core-free-icons";
import { GlassButton, GlassBadge } from "@/components/liquid-glass";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { toast } from "@/components/liquid-glass/glass-toast";
import { api } from "@/lib/tauri";
import { useAppSettings } from "@/lib/ui-mode";
import type { Channel, EpgProgram, M3uSource, PlayerSource } from "@/lib/types";

interface LiveTvPageProps {
  onPlay: (source: PlayerSource) => void;
}

export function LiveTvPage({ onPlay }: LiveTvPageProps) {
  const { t } = useAppSettings();
  const [sources, setSources] = useState<M3uSource[]>([]);
  const [groups, setGroups] = useState<string[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [selectedGroup, setSelectedGroup] = useState("All");
  const [search, setSearch] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [epgUrl, setEpgUrl] = useState("");
  const [activeEpg, setActiveEpg] = useState<{ channel: Channel; programs: EpgProgram[] } | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const [visibleCount, setVisibleCount] = useState(36);
  const [busy, setBusy] = useState(false);

  const loadAll = async () => {
    try {
      const [srcs, grps, chs] = await Promise.all([
        api.listM3uSources(),
        api.listChannelGroups(),
        api.queryChannels({ groupName: selectedGroup, search, includeHidden: showHidden, limit: 300 }),
      ]);
      setSources(srcs);
      setGroups(grps);
      setChannels(chs);
    } catch (e) {
      toast.error(String(e));
    }
  };

  useEffect(() => {
    setVisibleCount(36);
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedGroup, search, showHidden]);

  const handleToggleFavorite = async (ch: Channel) => {
    try {
      const added = await api.toggleFavorite({
        id: "",
        item_type: "channel",
        external_id: ch.id,
        title: ch.name,
        poster_url: ch.logo_url,
        backdrop_url: null,
        subtitle: ch.group_name,
        rating: null,
        year: null,
        priority: 0,
        added_at: new Date().toISOString(),
      });
      toast.success(added ? "Added channel to favorites" : "Removed channel from favorites");
    } catch (e) {
      toast.error(String(e));
    }
  };

  const handleImport = async () => {
    if (!sourceName.trim() || !sourceUrl.trim()) {
      toast("Enter a playlist name and M3U URL or local file path");
      return;
    }
    setBusy(true);
    try {
      const count = await api.importM3uSource(sourceName.trim(), sourceUrl.trim());
      toast.success(`Imported ${count} channels`);
      setSourceName("");
      setSourceUrl("");
      await loadAll();
    } catch (e) {
      toast.error(String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshEpg = async () => {
    if (!epgUrl.trim()) return;
    setBusy(true);
    try {
      const count = await api.refreshEpg(epgUrl.trim());
      toast.success(`EPG updated (${count} programs)`);
    } catch (e) {
      toast.error(String(e));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSource = async (id: string) => {
    await api.deleteM3uSource(id);
    toast("Source deleted");
    await loadAll();
  };

  const handleToggleHide = async (ch: Channel) => {
    await api.setChannelHidden(ch.id, !ch.hidden);
    await loadAll();
  };

  const handleInspectEpg = async (ch: Channel) => {
    const key = ch.tvg_id || ch.name;
    const programs = await api.getChannelEpg(key);
    setActiveEpg({ channel: ch, programs });
  };

  return (
    <div className="flex flex-col gap-6 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">{t("live")}</h1>
          <p className="text-xs text-white/60">
            Import M3U/M3U8 playlists, manage multiple sources, and browse XMLTV EPG schedules.
          </p>
        </div>
        <GlassButton onClick={() => setShowHidden((v) => !v)}>
          {showHidden ? "Hide Hidden" : "Show Hidden"}
        </GlassButton>
        <GlassButton icon={<HugeiconsIcon icon={RefreshIcon} />} onClick={loadAll}>
          {t("refresh")}
        </GlassButton>
      </div>

      {/* Import M3U & EPG */}
      <div className="bit-panel grid gap-4 rounded-2xl p-4 lg:grid-cols-2">
        <div className="flex flex-col gap-2.5">
          <h2 className="text-sm font-semibold text-white">{t("importM3u")}</h2>
          <div className="flex flex-wrap gap-2">
            <GlassInput
              className="min-w-[150px] flex-1"
              placeholder="Playlist name (e.g. IPTV)"
              value={sourceName}
              onValueChange={setSourceName}
            />
            <GlassInput
              className="min-w-[200px] flex-[2]"
              placeholder="https://.../playlist.m3u"
              value={sourceUrl}
              onValueChange={setSourceUrl}
            />
            <GlassButton
              material="tinted"
              className="bg-sky-500 text-white"
              disabled={busy}
              icon={<HugeiconsIcon icon={Add01Icon} />}
              onClick={handleImport}
            >
              {t("addSource")}
            </GlassButton>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <h2 className="text-sm font-semibold text-white">{t("epgUrl")}</h2>
          <div className="flex flex-wrap gap-2">
            <GlassInput
              className="min-w-[200px] flex-1"
              placeholder="https://.../epg.xml"
              value={epgUrl}
              onValueChange={setEpgUrl}
            />
            <GlassButton disabled={busy} onClick={handleRefreshEpg}>
              {t("refresh")}
            </GlassButton>
          </div>
        </div>
      </div>

      {/* Sources list */}
      {sources.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {sources.map((s) => (
            <div
              key={s.id}
              className="flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-3 py-2 text-xs"
            >
              <span className="font-semibold text-white">{s.name}</span>
              <span className="text-white/55">{s.channel_count} ch</span>
              {s.last_error && <span className="text-rose-400">({s.last_error})</span>}
              <button
                type="button"
                aria-label="Delete source"
                onClick={() => handleDeleteSource(s.id)}
                className="text-white/50 hover:text-rose-400"
              >
                <HugeiconsIcon icon={Delete02Icon} size={14} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Search & Category filter */}
      <div className="flex flex-wrap items-center gap-2">
        <GlassInput
          className="w-full sm:w-72"
          placeholder="Filter channels..."
          value={search}
          onValueChange={setSearch}
        />
        <div className="flex flex-1 gap-1.5 overflow-x-auto pb-1">
          {["All", ...groups].map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setSelectedGroup(g)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                selectedGroup === g
                  ? "bg-sky-500 text-white"
                  : "border border-white/10 bg-white/5 text-white/75 hover:bg-white/10"
              }`}
            >
              {g === "All" ? t("all") : g}
            </button>
          ))}
        </div>
      </div>

      {/* EPG panel */}
      {activeEpg && (
        <div className="bit-panel rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">EPG — {activeEpg.channel.name}</h3>
            <GlassButton size="sm" onClick={() => setActiveEpg(null)}>
              {t("close")}
            </GlassButton>
          </div>
          {activeEpg.programs.length === 0 ? (
            <p className="mt-2 text-xs text-white/55">No EPG programs found for this channel.</p>
          ) : (
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {activeEpg.programs.map((p, i) => (
                <li key={i} className="rounded-xl bg-white/5 p-2.5 text-xs">
                  <p className="font-semibold text-sky-300">{p.title}</p>
                  <p className="text-white/50">
                    {p.start_time.slice(11, 16)} – {p.end_time.slice(11, 16)}
                  </p>
                  {p.description && <p className="mt-1 text-white/70">{p.description}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Channel Grid */}
      {channels.length === 0 ? (
        <div className="bit-panel rounded-2xl p-8 text-center text-sm text-white/60">
          {t("noData")} — Add an M3U playlist URL above or click Refresh.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {channels.slice(0, visibleCount).map((ch) => (
            <div
              key={ch.id}
              className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-3.5 transition hover:border-sky-400/40 hover:bg-white/[0.08]"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-900">
                  {ch.logo_url ? (
                    <img src={ch.logo_url} alt={ch.name} loading="lazy" className="h-full w-full object-contain" />
                  ) : (
                    <span className="text-xs font-bold text-white/40">{ch.name.slice(0, 2)}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">{ch.name}</p>
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-xs text-white/55">{ch.group_name}</span>
                    {ch.is_arabic && <GlassBadge>AR</GlassBadge>}
                  </div>
                </div>
              </div>
              <div className="flex gap-2">
                <GlassButton
                  size="sm"
                  material="tinted"
                  className="flex-1 bg-sky-500 text-white"
                  icon={<HugeiconsIcon icon={PlayIcon} />}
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
                >
                  {t("play")}
                </GlassButton>
                <GlassButton size="sm" onClick={() => handleToggleFavorite(ch)}>
                  ★
                </GlassButton>
                <GlassButton size="sm" onClick={() => handleInspectEpg(ch)}>
                  EPG
                </GlassButton>
                <GlassButton size="sm" onClick={() => handleToggleHide(ch)}>
                  {ch.hidden ? t("show") : t("hide")}
                </GlassButton>
              </div>
            </div>
          ))}
        </div>
      )}

      {channels.length > visibleCount && (
        <div className="flex justify-center pt-2">
          <GlassButton size="md" onClick={() => setVisibleCount((c) => c + 36)}>
            Load More ({channels.length - visibleCount} remaining)
          </GlassButton>
        </div>
      )}
    </div>
  );
}
