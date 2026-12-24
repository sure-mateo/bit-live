import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { GlassSurfaceProvider } from "@/components/liquid-glass";
import { setGlassEngineDisabled } from "@/components/liquid-glass/engine";
import { api } from "./tauri";
import { dict, type Lang, type TranslationKey } from "./i18n";

interface AppSettingsContextValue {
  settings: Record<string, string>;
  loaded: boolean;
  lang: Lang;
  isRtl: boolean;
  uiLite: boolean;
  tvMode: boolean;
  t: (key: TranslationKey) => string;
  updateSetting: (key: string, value: string) => Promise<void>;
  refreshSettings: () => Promise<void>;
}

const AppSettingsContext = createContext<AppSettingsContextValue | null>(null);

function detectLowEndDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = (navigator.userAgent || "").toLowerCase();
  const isMobile = /android|iphone|ipad|ipod|mobile/.test(ua);
  const cores = navigator.hardwareConcurrency || 4;
  const mem = (navigator as { deviceMemory?: number }).deviceMemory || 8;
  return isMobile || cores <= 4 || mem <= 4;
}

export function AppSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Record<string, string>>({
    language: "en",
    ui_lite: "auto",
    ui_lite_auto: "true",
    tv_mode: "false",
    scrollbar_side: "right",
    github_repo: "sure-mateo/bit-live",
    show_arabic_channels: "false",
  });
  const [loaded, setLoaded] = useState(false);

  const refreshSettings = useCallback(async () => {
    try {
      const s = await api.getSettings();
      setSettings((prev) => ({ ...prev, ...s }));
    } catch {
      // Running in browser preview without Tauri runtime
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    refreshSettings();
  }, [refreshSettings]);

  const updateSetting = useCallback(async (key: string, value: string) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    try {
      await api.setSetting(key, value);
    } catch {
      // Surface to caller if needed
    }
  }, []);

  const lang: Lang = settings.language === "ar" ? "ar" : "en";
  const isRtl = lang === "ar";
  const uiLite =
    settings.ui_lite === "true" ||
    (settings.ui_lite !== "false" && detectLowEndDevice());
  const tvMode = settings.tv_mode === "true";

  // Immediately gate WebGL2 glass engine so mobile / Fast Glass runs at native 60-120 FPS
  setGlassEngineDisabled(uiLite);

  useEffect(() => {
    setGlassEngineDisabled(uiLite);
    document.documentElement.lang = lang;
    document.documentElement.dir = isRtl ? "rtl" : "ltr";
    document.documentElement.dataset.uiLite = uiLite ? "true" : "false";
    document.documentElement.dataset.tvMode = tvMode ? "true" : "false";
  }, [lang, isRtl, uiLite, tvMode]);

  const t = useCallback((key: TranslationKey) => dict[lang][key] ?? key, [lang]);

  const value = useMemo(
    () => ({ settings, loaded, lang, isRtl, uiLite, tvMode, t, updateSetting, refreshSettings }),
    [settings, loaded, lang, isRtl, uiLite, tvMode, t, updateSetting, refreshSettings]
  );

  return (
    <AppSettingsContext.Provider value={value}>
      <GlassSurfaceProvider surface="frosted">
        {children}
      </GlassSurfaceProvider>
    </AppSettingsContext.Provider>
  );
}

export function useAppSettings() {
  const ctx = useContext(AppSettingsContext);
  if (!ctx) throw new Error("useAppSettings must be used inside AppSettingsProvider");
  return ctx;
}
