import { useEffect, useState } from "react";
import { Button, Input, Select, Tabs, toast } from "@/components/ui";
import { api } from "@/lib/tauri";
import { useAppSettings } from "@/lib/ui-mode";
import type {
  AddonRecord,
  DebridUser,
  SyncStatus,
  TorrentEngineStatus,
  TorrentItemInfo,
  UpdateCheckResult,
} from "@/lib/types";

export function SettingsPage() {
  const { settings, t, updateSetting } = useAppSettings();
  const [tab, setTab] = useState("general");
  const [tmdbKey, setTmdbKey] = useState(settings.tmdb_api_key ?? "");
  const [rdToken, setRdToken] = useState(settings.realdebrid_token ?? "");
  const [proxyUrl, setProxyUrl] = useState(settings.network_proxy_url ?? "");
  const [syncUrl, setSyncUrl] = useState(settings.sync_server_url ?? "");
  const [addonUrl, setAddonUrl] = useState("");
  const [addons, setAddons] = useState<AddonRecord[]>([]);
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
  const [rdUser, setRdUser] = useState<DebridUser | null>(null);
  const [rdTorrents, setRdTorrents] = useState<{ id: string; filename: string; status: string; progress: number }[]>([]);
  const [rdMagnet, setRdMagnet] = useState("");
  const [rdLink, setRdLink] = useState("");
  const [discordAppId, setDiscordAppId] = useState(settings.discord_client_id ?? "");
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [repoSlug, setRepoSlug] = useState(settings.github_repo ?? "");
  const [p2pStatus, setP2pStatus] = useState<TorrentEngineStatus | null>(null);
  const [p2pTorrents, setP2pTorrents] = useState<TorrentItemInfo[]>([]);
  const [p2pMagnet, setP2pMagnet] = useState("");

  useEffect(() => {
    setTmdbKey(settings.tmdb_api_key ?? "");
    setRdToken(settings.realdebrid_token ?? "");
    setProxyUrl(settings.network_proxy_url ?? "");
    setSyncUrl(settings.sync_server_url ?? "");
    setRepoSlug(settings.github_repo ?? "");
    setDiscordAppId(settings.discord_client_id ?? "");
  }, [settings]);

  useEffect(() => {
    api.listAddons().then(setAddons).catch(() => {});
    api.getSyncStatus().then(setSyncStatus).catch(() => {});
    api.torrentStatus().then(setP2pStatus).catch(() => {});
    api.torrentList().then(setP2pTorrents).catch(() => {});
  }, []);

  const refreshP2p = async () => {
    const [st, list] = await Promise.allSettled([api.torrentStatus(), api.torrentList()]);
    if (st.status === "fulfilled") setP2pStatus(st.value);
    if (list.status === "fulfilled") setP2pTorrents(list.value);
  };

  const saveField = async (key: string, value: string) => {
    await updateSetting(key, value);
    toast.success(t("saved"));
  };

  const handleInstallAddon = async () => {
    if (!addonUrl.trim()) return;
    try {
      const a = await api.installAddon(addonUrl.trim());
      setAddonUrl("");
      toast.success(`Installed addon: ${a.name}`);
      setAddons(await api.listAddons());
    } catch (e) {
      toast.error(String(e));
    }
  };

  const handleCheckDebrid = async () => {
    try {
      const [user, torrents] = await Promise.all([api.debridUser(), api.debridTorrents()]);
      setRdUser(user);
      setRdTorrents(torrents);
      toast.success(`Connected: ${user.username} (${user.account_type})`);
    } catch (e) {
      toast.error(String(e));
    }
  };

  const handleAddMagnet = async () => {
    if (!rdMagnet.trim()) return;
    try {
      const id = await api.debridAddMagnet(rdMagnet.trim());
      setRdMagnet("");
      toast.success(`Added magnet (${id})`);
      setRdTorrents(await api.debridTorrents());
    } catch (e) {
      toast.error(String(e));
    }
  };

  const handleResetAll = async () => {
    if (!window.confirm("This will delete all local favorites, history, playlists, channels, and addons. Continue?")) {
      return;
    }
    try {
      await api.resetAllData();
      setAddons([]);
      toast.success("Local data has been reset");
    } catch (e) {
      toast.error(String(e));
    }
  };

  const handleExport = async () => {
    const data = await api.exportBackup();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bit-live-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Backup exported");
  };

  const handleImport = async (file: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await api.importBackup(parsed);
      toast.success("Backup imported successfully");
    } catch (e) {
      toast.error(`Backup import failed: ${String(e)}`);
    }
  };

  return (
    <div className="flex flex-col gap-5 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-white">{t("settings")}</h1>
        <Tabs
          aria-label="Settings tabs"
          value={tab}
          onValueChange={setTab}
          options={[
            { value: "general", label: t("general") },
            { value: "player", label: t("player") },
            { value: "network", label: t("network") },
            { value: "account", label: t("account") },
            { value: "advanced", label: t("advanced") },
          ]}
        />
      </div>

      {tab === "general" && (
        <div className="bit-panel flex flex-col gap-4 rounded-2xl p-5">
          <Row label="Language">
            <Select
              className="w-48"
              value={settings.language ?? "en"}
              onValueChange={(v) => v && saveField("language", v)}
              options={[
                { value: "ar", label: "العربية (RTL)" },
                { value: "en", label: "English (LTR)" },
              ]}
            />
          </Row>
          <Row label="Region">
            <Select
              className="w-36"
              value={settings.region ?? "US"}
              onValueChange={(v) => v && saveField("region", v)}
              options={["US", "SA", "AE", "EG", "GB", "DE", "FR", "JP"].map((r) => ({
                value: r,
                label: r,
              }))}
            />
          </Row>
          <Row label="Scrollbar Side">
            <Select
              className="w-36"
              value={settings.scrollbar_side ?? "right"}
              onValueChange={(v) => v && saveField("scrollbar_side", v)}
              options={[
                { value: "right", label: "Right" },
                { value: "left", label: "Left" },
              ]}
            />
          </Row>
          <Row label={t("uiLite")}>
            <Select
              className="w-48"
              value={settings.ui_lite ?? "auto"}
              onValueChange={(v) => v && saveField("ui_lite", v)}
              options={[
                { value: "auto", label: "Auto" },
                { value: "true", label: "Fast" },
              ]}
            />
          </Row>
          <Row label={t("tvMode")}>
            <Button
              size="md"
              variant={settings.tv_mode === "true" ? "primary" : "default"}
              className={settings.tv_mode === "true" ? "bg-sky-500 text-white" : ""}
              onClick={() => saveField("tv_mode", settings.tv_mode === "true" ? "false" : "true")}
            >
              {settings.tv_mode === "true" ? "ON" : "OFF"}
            </Button>
          </Row>
          <Row label={t("arabicChannels")}>
            <Button
              size="md"
              variant={settings.show_arabic_channels === "true" ? "primary" : "default"}
              className={settings.show_arabic_channels === "true" ? "bg-sky-500 text-white" : ""}
              onClick={() =>
                saveField(
                  "show_arabic_channels",
                  settings.show_arabic_channels === "true" ? "false" : "true"
                )
              }
            >
              {settings.show_arabic_channels === "true" ? "ON" : "OFF"}
            </Button>
          </Row>
          <Row label="Live Seasonal Events (Snow / Themes)">
            <Button
              size="md"
              variant={settings.live_events_enabled !== "false" ? "primary" : "default"}
              className={settings.live_events_enabled !== "false" ? "bg-sky-500 text-white" : ""}
              onClick={() =>
                saveField(
                  "live_events_enabled",
                  settings.live_events_enabled === "false" ? "true" : "false"
                )
              }
            >
              {settings.live_events_enabled === "false" ? "OFF" : "ON"}
            </Button>
          </Row>
          <Row label="Discord Rich Presence">
            <div className="flex flex-wrap items-center gap-2">
              <Input
                size="md"
                className="w-52"
                placeholder="Discord App ID (optional)"
                value={discordAppId}
                onValueChange={setDiscordAppId}
              />
              <Button size="md" onClick={() => saveField("discord_client_id", discordAppId)}>
                {t("save")}
              </Button>
              <Button
                size="md"
                variant={settings.discord_enabled === "true" ? "primary" : "default"}
                className={settings.discord_enabled === "true" ? "bg-indigo-500 text-white" : ""}
                onClick={() =>
                  saveField("discord_enabled", settings.discord_enabled === "true" ? "false" : "true")
                }
              >
                {settings.discord_enabled === "true" ? "ON" : "OFF"}
              </Button>
            </div>
          </Row>
        </div>
      )}

      {tab === "player" && (
        <div className="bit-panel flex flex-col gap-4 rounded-2xl p-5">
          <Row label="Default Speed">
            <Select
              className="w-32"
              value={settings.player_default_speed ?? "1"}
              onValueChange={(v) => v && saveField("player_default_speed", v)}
              options={["0.75", "1", "1.25", "1.5", "2"].map((s) => ({
                value: s,
                label: `${s}x`,
              }))}
            />
          </Row>
          <Row label="Auto Next Episode">
            <Button
              size="sm"
              onClick={() =>
                saveField(
                  "player_auto_next",
                  settings.player_auto_next === "false" ? "true" : "false"
                )
              }
            >
              {settings.player_auto_next === "false" ? "OFF" : "ON"}
            </Button>
          </Row>
          <Row label="Skip Intro Button (+85s / key S)">
            <Button
              size="md"
              onClick={() =>
                saveField(
                  "player_skip_intro",
                  settings.player_skip_intro === "true" ? "false" : "true"
                )
              }
            >
              {settings.player_skip_intro === "true" ? "ON" : "OFF"}
            </Button>
          </Row>
          <Row label="Built-in P2P Torrent Streaming (Stremio-style, Free)">
            <Button
              size="md"
              variant={settings.p2p_enabled !== "false" ? "primary" : "default"}
              className={settings.p2p_enabled !== "false" ? "bg-sky-500 text-white" : ""}
              onClick={() =>
                saveField(
                  "p2p_enabled",
                  settings.p2p_enabled === "false" ? "true" : "false"
                )
              }
            >
              {settings.p2p_enabled === "false" ? "OFF" : "ON"}
            </Button>
          </Row>

          {/* Local P2P Engine Management Panel */}
          <div className="mt-1 flex flex-col gap-3 rounded-xl border border-white/10 bg-black/25 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-white">Local P2P Engine (No Real-Debrid Needed)</p>
                <p className="text-xs text-white/55">
                  {p2pStatus?.message ?? "Ready — starts automatically when you play a Torrent/Magnet stream."}
                </p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" onClick={refreshP2p}>
                  Refresh
                </Button>
                <Button
                  size="sm"
                  onClick={async () => {
                    try {
                      const bytes = await api.torrentClearCache();
                      const mb = (bytes / (1024 * 1024)).toFixed(1);
                      toast.success(`Cleared P2P cache (${mb} MB freed)`);
                      await refreshP2p();
                    } catch (e) {
                      toast.error(String(e));
                    }
                  }}
                >
                  Clear P2P Cache
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Input
                className="min-w-[220px] flex-1"
                placeholder="Test magnet:?xt=urn:btih:... or infoHash"
                value={p2pMagnet}
                onValueChange={setP2pMagnet}
              />
              <Button
                size="sm"
                variant="primary"
                onClick={async () => {
                  if (!p2pMagnet.trim()) return;
                  try {
                    const res = await api.torrentPlay(p2pMagnet.trim());
                    toast.success(`Streaming ready: ${res.filename}`);
                    setP2pMagnet("");
                    await refreshP2p();
                  } catch (e) {
                    toast.error(String(e));
                  }
                }}
              >
                Start Local Stream
              </Button>
            </div>

            {p2pTorrents.length > 0 && (
              <div className="grid gap-2">
                {p2pTorrents.map((tr) => (
                  <div
                    key={tr.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-white">{tr.name}</p>
                      <p className="text-white/50">
                        {tr.state} • {tr.progress_percent.toFixed(1)}% • {tr.download_mbps.toFixed(2)} Mbps
                      </p>
                    </div>
                    <Button
                      size="sm"
                      onClick={async () => {
                        try {
                          await api.torrentRemove(tr.id, true);
                          toast.success("Removed torrent & deleted temp files");
                          await refreshP2p();
                        } catch (e) {
                          toast.error(String(e));
                        }
                      }}
                    >
                      Remove
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "network" && (
        <div className="bit-panel flex flex-col gap-4 rounded-2xl p-5">
          <Row label="Timeout (seconds)">
            <Select
              className="w-32"
              value={settings.network_timeout_secs ?? "20"}
              onValueChange={(v) => v && saveField("network_timeout_secs", v)}
              options={["10", "20", "30", "60"].map((v) => ({
                value: v,
                label: `${v}s`,
              }))}
            />
          </Row>
          <div className="flex flex-col gap-2">
            <label className="text-sm text-white/80">Proxy URL (HTTP / SOCKS5)</label>
            <div className="flex gap-2">
              <Input
                className="flex-1"
                placeholder="socks5://127.0.0.1:1080"
                value={proxyUrl}
                onValueChange={setProxyUrl}
              />
              <Button onClick={() => saveField("network_proxy_url", proxyUrl)}>
                {t("save")}
              </Button>
            </div>
          </div>
        </div>
      )}

      {tab === "account" && (
        <div className="flex flex-col gap-4">
          <div className="bit-panel flex flex-col gap-3 rounded-2xl p-5">
            <h2 className="text-sm font-semibold text-white">Local Storage &amp; Device Transfer</h2>
            <p className="text-xs leading-relaxed text-white/65">
              All favorites, watch history, watchlist, progress, playlists, M3U sources, addons, and settings are stored locally on this device in SQLite. Export a single JSON backup file to move everything to another phone or computer.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" className="bg-sky-500 text-white" onClick={handleExport}>
                Export Data File (.json)
              </Button>
              <Button
                onClick={() => document.getElementById("bit-import-backup-input")?.click()}
              >
                Import Data File (.json)
              </Button>
              <input
                id="bit-import-backup-input"
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => {
                  handleImport(e.target.files?.[0] ?? null);
                  e.currentTarget.value = "";
                }}
              />
            </div>
          </div>

          <div className="bit-panel flex flex-col gap-4 rounded-2xl p-5">
            <h2 className="text-sm font-semibold text-white">Optional Cloud Sync Server</h2>
            {syncStatus && (
              <div className="rounded-xl border border-white/10 bg-white/5 p-3 text-xs text-white/75">
                <p className="font-semibold text-sky-300">Status: {syncStatus.state}</p>
                <p className="mt-1">{syncStatus.message}</p>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Input
                className="flex-1 min-w-[220px]"
                placeholder="https://sync.example.com (optional)"
                value={syncUrl}
                onValueChange={setSyncUrl}
              />
              <Button onClick={() => saveField("sync_server_url", syncUrl)}>
                {t("save")}
              </Button>
              <Button
                onClick={async () => {
                  const st = await api.triggerSync();
                  setSyncStatus(st);
                  toast(st.message);
                }}
              >
                Sync Now
              </Button>
            </div>
            <Row label="Conflict Strategy">
              <Select
                className="w-44"
                value={settings.sync_conflict_strategy ?? "newest"}
                onValueChange={(v) => v && saveField("sync_conflict_strategy", v)}
                options={[
                  { value: "newest", label: "Newest wins" },
                  { value: "local", label: "Local wins" },
                  { value: "cloud", label: "Cloud wins" },
                  { value: "merge", label: "Merge" },
                ]}
              />
            </Row>
          </div>
        </div>
      )}

      {tab === "advanced" && (
        <div className="flex flex-col gap-4">
          {/* API Keys */}
          <div className="bit-panel flex flex-col gap-3 rounded-2xl p-5">
            <h2 className="text-sm font-semibold text-white">API Keys</h2>
            <div className="flex flex-wrap gap-2">
              <Input
                className="flex-1 min-w-[220px]"
                type="password"
                placeholder="TMDB API Key or Bearer Token"
                value={tmdbKey}
                onValueChange={setTmdbKey}
              />
              <Button
                variant="primary"
                className="bg-sky-500 text-white"
                onClick={() => saveField("tmdb_api_key", tmdbKey)}
              >
                {t("save")}
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Input
                className="flex-1 min-w-[220px]"
                type="password"
                placeholder="Real-Debrid API Token"
                value={rdToken}
                onValueChange={setRdToken}
              />
              <Button onClick={() => saveField("realdebrid_token", rdToken)}>
                {t("save")}
              </Button>
              <Button onClick={handleCheckDebrid}>Verify</Button>
            </div>
            {rdUser && (
              <div className="flex flex-col gap-2 rounded-xl border border-emerald-400/20 bg-emerald-500/5 p-3">
                <p className="text-xs text-emerald-300">
                  Real-Debrid: {rdUser.username} ({rdUser.account_type}) — Expires {rdUser.expiration}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Input
                    className="flex-1 min-w-[200px]"
                    placeholder="magnet:?xt=urn:btih:..."
                    value={rdMagnet}
                    onValueChange={setRdMagnet}
                  />
                  <Button size="sm" onClick={handleAddMagnet}>
                    Add Magnet
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Input
                    className="flex-1 min-w-[200px]"
                    placeholder="Paste host link to unrestrict..."
                    value={rdLink}
                    onValueChange={setRdLink}
                  />
                  <Button
                    size="sm"
                    onClick={async () => {
                      if (!rdLink.trim()) return;
                      try {
                        const res = await api.debridUnrestrict(rdLink.trim());
                        await navigator.clipboard.writeText(res.download_url).catch(() => {});
                        toast.success(`Unrestricted: ${res.filename} (URL copied)`);
                        setRdLink("");
                      } catch (e) {
                        toast.error(String(e));
                      }
                    }}
                  >
                    Unrestrict
                  </Button>
                </div>
                {rdTorrents.length > 0 && (
                  <div className="grid gap-1.5">
                    {rdTorrents.slice(0, 6).map((tr) => (
                      <div key={tr.id} className="flex items-center justify-between gap-2 rounded-lg bg-black/30 px-2.5 py-1.5 text-xs">
                        <span className="truncate text-white/85">{tr.filename}</span>
                        <span className="shrink-0 text-sky-300">
                          {tr.status} {Math.round(tr.progress)}%
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Stremio Addons */}
          <div className="bit-panel flex flex-col gap-3 rounded-2xl p-5">
            <h2 className="text-sm font-semibold text-white">Stremio Addons</h2>
            <div className="flex flex-wrap gap-2">
              <Input
                className="flex-1 min-w-[240px]"
                placeholder="https://addon.example.com/manifest.json"
                value={addonUrl}
                onValueChange={setAddonUrl}
              />
              <Button onClick={handleInstallAddon}>Install</Button>
            </div>
            {addons.map((a) => (
              <div key={a.id} className="flex items-center justify-between gap-2 rounded-xl bg-white/5 p-3 text-xs">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-white">
                    {a.name} <span className="text-white/40">v{a.version}</span>
                  </p>
                  <p className="truncate text-white/50">{a.transport_url}</p>
                </div>
                <div className="flex gap-1.5">
                  <Button
                    size="sm"
                    onClick={async () => {
                      await api.setAddonPriority(a.id, Math.max(0, a.priority - 1));
                      setAddons(await api.listAddons());
                    }}
                  >
                    ↑
                  </Button>
                  <Button
                    size="sm"
                    onClick={async () => {
                      await api.setAddonPriority(a.id, a.priority + 1);
                      setAddons(await api.listAddons());
                    }}
                  >
                    ↓
                  </Button>
                  <Button
                    size="sm"
                    onClick={async () => {
                      await api.setAddonEnabled(a.id, !a.enabled);
                      setAddons(await api.listAddons());
                    }}
                  >
                    {a.enabled ? "Enabled" : "Disabled"}
                  </Button>
                  <Button
                    size="sm"
                    onClick={async () => {
                      await api.deleteAddon(a.id);
                      setAddons(await api.listAddons());
                    }}
                  >
                    {t("delete")}
                  </Button>
                </div>
              </div>
            ))}
          </div>

          {/* Updates & Cache */}
          <div className="bit-panel flex flex-col gap-3 rounded-2xl p-5">
            <Row label="Update Channel">
              <Select
                className="w-36"
                value={settings.update_channel ?? "stable"}
                onValueChange={(v) => v && saveField("update_channel", v)}
                options={[
                  { value: "stable", label: "Stable" },
                  { value: "beta", label: "Beta" },
                  { value: "nightly", label: "Nightly" },
                ]}
              />
            </Row>
            <div className="flex flex-wrap gap-2">
              <Input
                className="flex-1 min-w-[200px]"
                placeholder="owner/repo (GitHub)"
                value={repoSlug}
                onValueChange={setRepoSlug}
              />
              <Button onClick={() => saveField("github_repo", repoSlug)}>
                {t("save")}
              </Button>
              <Button
                onClick={async () => {
                  const res = await api.checkUpdates(repoSlug || undefined);
                  setUpdateResult(res);
                  toast(res.message);
                }}
              >
                Check Updates
              </Button>
            </div>
            {updateResult && <p className="text-xs text-white/70">{updateResult.message}</p>}
            <div className="flex flex-wrap gap-2 pt-2">
              <Button
                onClick={async () => {
                  const n = await api.clearCache();
                  toast.success(`Cleared ${n} cached entries`);
                }}
              >
                {t("clearCache")}
              </Button>
              <Button
                variant="primary"
                className="bg-rose-600/80 text-white"
                onClick={handleResetAll}
              >
                Reset Local Data
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span className="text-sm font-medium text-white/85">{label}</span>
      {children}
    </div>
  );
}
