import { useEffect, useState } from "react";
import { GlassButton, GlassTabs } from "@/components/liquid-glass";
import { GlassInput } from "@/components/liquid-glass/glass-input";
import { toast } from "@/components/liquid-glass/glass-toast";
import { api } from "@/lib/tauri";
import { useAppSettings } from "@/lib/ui-mode";
import type { AddonRecord, DebridUser, SyncStatus, UpdateCheckResult } from "@/lib/types";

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
  }, []);

  const saveField = async (key: string, value: string) => {
    await updateSetting(key, value);
    toast.success(t("saved"));
  };

  const handleInstallAddon = async () => {
    if (!addonUrl.trim()) return;
    try {
      const a = await api.installAddon(addonUrl.trim());
      setAddonUrl("");
      toast.success(`تم تثبيت الإضافة: ${a.name}`);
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
      toast.success(`متصل: ${user.username} (${user.account_type})`);
    } catch (e) {
      toast.error(String(e));
    }
  };

  const handleAddMagnet = async () => {
    if (!rdMagnet.trim()) return;
    try {
      const id = await api.debridAddMagnet(rdMagnet.trim());
      setRdMagnet("");
      toast.success(`أُضيف Magnet (${id})`);
      setRdTorrents(await api.debridTorrents());
    } catch (e) {
      toast.error(String(e));
    }
  };

  const handleResetAll = async () => {
    if (!window.confirm("سيتم حذف جميع المفضلة، السجل، القوائم، القنوات، والإضافات المحلية. هل أنت متأكد؟")) {
      return;
    }
    try {
      await api.resetAllData();
      setAddons([]);
      toast.success("تمت إعادة تعيين البيانات المحلية");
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
    toast.success("تم تصدير النسخة الاحتياطية");
  };

  const handleImport = async (file: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await api.importBackup(parsed);
      toast.success("تم استيراد النسخة الاحتياطية بنجاح");
    } catch (e) {
      toast.error(`فشل استيراد النسخة: ${String(e)}`);
    }
  };

  return (
    <div className="flex flex-col gap-5 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-white">{t("settings")}</h1>
        <GlassTabs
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
          <Row label="Language / اللغة">
            <select
              value={settings.language ?? "en"}
              onChange={(e) => saveField("language", e.target.value)}
              className="h-10 rounded-xl border border-white/15 bg-slate-900 px-3 text-sm text-white"
            >
              <option value="ar">العربية (RTL)</option>
              <option value="en">English (LTR)</option>
            </select>
          </Row>
          <Row label="Region / المنطقة">
            <select
              value={settings.region ?? "US"}
              onChange={(e) => saveField("region", e.target.value)}
              className="h-10 rounded-xl border border-white/15 bg-slate-900 px-3 text-sm text-white"
            >
              {["US", "SA", "AE", "EG", "GB", "DE", "FR", "JP"].map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </Row>
          <Row label={t("uiLite")}>
            <GlassButton
              size="sm"
              material={settings.ui_lite === "true" ? "tinted" : "clear"}
              className={settings.ui_lite === "true" ? "bg-sky-500 text-white" : ""}
              onClick={() => saveField("ui_lite", settings.ui_lite === "true" ? "false" : "true")}
            >
              {settings.ui_lite === "true" ? "ON" : "OFF"}
            </GlassButton>
          </Row>
          <Row label={t("tvMode")}>
            <GlassButton
              size="sm"
              material={settings.tv_mode === "true" ? "tinted" : "clear"}
              className={settings.tv_mode === "true" ? "bg-sky-500 text-white" : ""}
              onClick={() => saveField("tv_mode", settings.tv_mode === "true" ? "false" : "true")}
            >
              {settings.tv_mode === "true" ? "ON" : "OFF"}
            </GlassButton>
          </Row>
          <Row label={t("arabicChannels")}>
            <GlassButton
              size="sm"
              material={settings.show_arabic_channels === "true" ? "tinted" : "clear"}
              className={settings.show_arabic_channels === "true" ? "bg-sky-500 text-white" : ""}
              onClick={() =>
                saveField(
                  "show_arabic_channels",
                  settings.show_arabic_channels === "true" ? "false" : "true"
                )
              }
            >
              {settings.show_arabic_channels === "true" ? "ON" : "OFF"}
            </GlassButton>
          </Row>
          <Row label="Discord Rich Presence">
            <div className="flex flex-wrap items-center gap-2">
              <GlassInput
                className="w-52"
                placeholder="Discord App ID (optional)"
                value={discordAppId}
                onValueChange={setDiscordAppId}
              />
              <GlassButton size="sm" onClick={() => saveField("discord_client_id", discordAppId)}>
                {t("save")}
              </GlassButton>
              <GlassButton
                size="sm"
                material={settings.discord_enabled === "true" ? "tinted" : "clear"}
                className={settings.discord_enabled === "true" ? "bg-indigo-500 text-white" : ""}
                onClick={() =>
                  saveField("discord_enabled", settings.discord_enabled === "true" ? "false" : "true")
                }
              >
                {settings.discord_enabled === "true" ? "ON" : "OFF"}
              </GlassButton>
            </div>
          </Row>
        </div>
      )}

      {tab === "player" && (
        <div className="bit-panel flex flex-col gap-4 rounded-2xl p-5">
          <Row label="Default Speed">
            <select
              value={settings.player_default_speed ?? "1"}
              onChange={(e) => saveField("player_default_speed", e.target.value)}
              className="h-10 rounded-xl border border-white/15 bg-slate-900 px-3 text-sm text-white"
            >
              {["0.75", "1", "1.25", "1.5", "2"].map((s) => (
                <option key={s} value={s}>
                  {s}x
                </option>
              ))}
            </select>
          </Row>
          <Row label="Auto Next Episode">
            <GlassButton
              size="sm"
              onClick={() =>
                saveField(
                  "player_auto_next",
                  settings.player_auto_next === "false" ? "true" : "false"
                )
              }
            >
              {settings.player_auto_next === "false" ? "OFF" : "ON"}
            </GlassButton>
          </Row>
          <Row label="Skip Intro Button (+85s / key S)">
            <GlassButton
              size="sm"
              onClick={() =>
                saveField(
                  "player_skip_intro",
                  settings.player_skip_intro === "true" ? "false" : "true"
                )
              }
            >
              {settings.player_skip_intro === "true" ? "ON" : "OFF"}
            </GlassButton>
          </Row>
        </div>
      )}

      {tab === "network" && (
        <div className="bit-panel flex flex-col gap-4 rounded-2xl p-5">
          <Row label="Timeout (seconds)">
            <select
              value={settings.network_timeout_secs ?? "20"}
              onChange={(e) => saveField("network_timeout_secs", e.target.value)}
              className="h-10 rounded-xl border border-white/15 bg-slate-900 px-3 text-sm text-white"
            >
              {["10", "20", "30", "60"].map((v) => (
                <option key={v} value={v}>
                  {v}s
                </option>
              ))}
            </select>
          </Row>
          <div className="flex flex-col gap-2">
            <label className="text-sm text-white/80">Proxy URL (HTTP / SOCKS5)</label>
            <div className="flex gap-2">
              <GlassInput
                className="flex-1"
                placeholder="socks5://127.0.0.1:1080"
                value={proxyUrl}
                onValueChange={setProxyUrl}
              />
              <GlassButton onClick={() => saveField("network_proxy_url", proxyUrl)}>
                {t("save")}
              </GlassButton>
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
              <GlassButton material="tinted" className="bg-sky-500 text-white" onClick={handleExport}>
                Export Data File (.json)
              </GlassButton>
              <label className="inline-flex h-10 cursor-pointer items-center rounded-full border border-white/15 bg-white/10 px-4 text-sm font-medium text-white transition hover:bg-white/15">
                Import Data File (.json)
                <input
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={(e) => {
                    handleImport(e.target.files?.[0] ?? null);
                    e.currentTarget.value = "";
                  }}
                />
              </label>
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
              <GlassInput
                className="flex-1 min-w-[220px]"
                placeholder="https://sync.example.com (optional)"
                value={syncUrl}
                onValueChange={setSyncUrl}
              />
              <GlassButton onClick={() => saveField("sync_server_url", syncUrl)}>
                {t("save")}
              </GlassButton>
              <GlassButton
                onClick={async () => {
                  const st = await api.triggerSync();
                  setSyncStatus(st);
                  toast(st.message);
                }}
              >
                Sync Now
              </GlassButton>
            </div>
            <Row label="Conflict Strategy">
              <select
                value={settings.sync_conflict_strategy ?? "newest"}
                onChange={(e) => saveField("sync_conflict_strategy", e.target.value)}
                className="h-10 rounded-xl border border-white/15 bg-slate-900 px-3 text-sm text-white"
              >
                <option value="newest">Newest wins</option>
                <option value="local">Local wins</option>
                <option value="cloud">Cloud wins</option>
                <option value="merge">Merge</option>
              </select>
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
              <GlassInput
                className="flex-1 min-w-[220px]"
                type="password"
                placeholder="TMDB API Key or Bearer Token"
                value={tmdbKey}
                onValueChange={setTmdbKey}
              />
              <GlassButton
                material="tinted"
                className="bg-sky-500 text-white"
                onClick={() => saveField("tmdb_api_key", tmdbKey)}
              >
                {t("save")}
              </GlassButton>
            </div>
            <div className="flex flex-wrap gap-2">
              <GlassInput
                className="flex-1 min-w-[220px]"
                type="password"
                placeholder="Real-Debrid API Token"
                value={rdToken}
                onValueChange={setRdToken}
              />
              <GlassButton onClick={() => saveField("realdebrid_token", rdToken)}>
                {t("save")}
              </GlassButton>
              <GlassButton onClick={handleCheckDebrid}>Verify</GlassButton>
            </div>
            {rdUser && (
              <div className="flex flex-col gap-2 rounded-xl border border-emerald-400/20 bg-emerald-500/5 p-3">
                <p className="text-xs text-emerald-300">
                  Real-Debrid: {rdUser.username} ({rdUser.account_type}) — Expires {rdUser.expiration}
                </p>
                <div className="flex flex-wrap gap-2">
                  <GlassInput
                    className="flex-1 min-w-[200px]"
                    placeholder="magnet:?xt=urn:btih:..."
                    value={rdMagnet}
                    onValueChange={setRdMagnet}
                  />
                  <GlassButton size="sm" onClick={handleAddMagnet}>
                    Add Magnet
                  </GlassButton>
                </div>
                <div className="flex flex-wrap gap-2">
                  <GlassInput
                    className="flex-1 min-w-[200px]"
                    placeholder="Paste host link to unrestrict..."
                    value={rdLink}
                    onValueChange={setRdLink}
                  />
                  <GlassButton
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
                  </GlassButton>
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
              <GlassInput
                className="flex-1 min-w-[240px]"
                placeholder="https://addon.example.com/manifest.json"
                value={addonUrl}
                onValueChange={setAddonUrl}
              />
              <GlassButton onClick={handleInstallAddon}>Install</GlassButton>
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
                  <GlassButton
                    size="sm"
                    onClick={async () => {
                      await api.setAddonPriority(a.id, Math.max(0, a.priority - 1));
                      setAddons(await api.listAddons());
                    }}
                  >
                    ↑
                  </GlassButton>
                  <GlassButton
                    size="sm"
                    onClick={async () => {
                      await api.setAddonPriority(a.id, a.priority + 1);
                      setAddons(await api.listAddons());
                    }}
                  >
                    ↓
                  </GlassButton>
                  <GlassButton
                    size="sm"
                    onClick={async () => {
                      await api.setAddonEnabled(a.id, !a.enabled);
                      setAddons(await api.listAddons());
                    }}
                  >
                    {a.enabled ? "Enabled" : "Disabled"}
                  </GlassButton>
                  <GlassButton
                    size="sm"
                    onClick={async () => {
                      await api.deleteAddon(a.id);
                      setAddons(await api.listAddons());
                    }}
                  >
                    {t("delete")}
                  </GlassButton>
                </div>
              </div>
            ))}
          </div>

          {/* Updates & Cache */}
          <div className="bit-panel flex flex-col gap-3 rounded-2xl p-5">
            <Row label="Update Channel">
              <select
                value={settings.update_channel ?? "stable"}
                onChange={(e) => saveField("update_channel", e.target.value)}
                className="h-10 rounded-xl border border-white/15 bg-slate-900 px-3 text-sm text-white"
              >
                <option value="stable">Stable</option>
                <option value="beta">Beta</option>
                <option value="nightly">Nightly</option>
              </select>
            </Row>
            <div className="flex flex-wrap gap-2">
              <GlassInput
                className="flex-1 min-w-[200px]"
                placeholder="owner/repo (GitHub)"
                value={repoSlug}
                onValueChange={setRepoSlug}
              />
              <GlassButton onClick={() => saveField("github_repo", repoSlug)}>
                {t("save")}
              </GlassButton>
              <GlassButton
                onClick={async () => {
                  const res = await api.checkUpdates(repoSlug || undefined);
                  setUpdateResult(res);
                  toast(res.message);
                }}
              >
                Check Updates
              </GlassButton>
            </div>
            {updateResult && <p className="text-xs text-white/70">{updateResult.message}</p>}
            <div className="flex flex-wrap gap-2 pt-2">
              <GlassButton
                onClick={async () => {
                  const n = await api.clearCache();
                  toast.success(`Cleared ${n} cached entries`);
                }}
              >
                {t("clearCache")}
              </GlassButton>
              <GlassButton
                material="tinted"
                className="bg-rose-600/80 text-white"
                onClick={handleResetAll}
              >
                Reset Local Data
              </GlassButton>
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
