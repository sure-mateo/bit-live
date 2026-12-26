import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "./tauri";
import { dict, type Lang, type TranslationKey } from "./i18n";

interface AppSettingsContextValue {
  settings: Record<string, string>;
  loaded: boolean;
  lang: Lang;
  isRtl: boolean;
  tvMode: boolean;
  t: (key: TranslationKey) => string;
  updateSetting: (key: string, value: string) => Promise<void>;
  refreshSettings: () => Promise<void>;
}

const AppSettingsContext = createContext<AppSettingsContextValue | null>(null);

export function AppSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Record<string, string>>({
    language: "en",
    tv_mode: "false",
    scrollbar_side: "right",
    live_events_enabled: "true",
    github_repo: "sure-mateo/bit-live",
    show_arabic_channels: "false",
    p2p_enabled: "true",
  });
  const [loaded, setLoaded] = useState(false);

  const refreshSettings = useCallback(async () => {
    try {
      const s = await api.getSettings();
      setSettings((prev) => ({ ...prev, ...s }));
    } catch {
      // Browser preview fallback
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
      // Ignored in preview mode
    }
  }, []);

  const lang: Lang = settings.language === "ar" ? "ar" : "en";
  const isRtl = lang === "ar";
  const tvMode = settings.tv_mode === "true";

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = isRtl ? "rtl" : "ltr";
    document.documentElement.dataset.tvMode = tvMode ? "true" : "false";
  }, [lang, isRtl, tvMode]);

  const t = useCallback((key: TranslationKey) => dict[lang][key] ?? key, [lang]);

  const value = useMemo(
    () => ({ settings, loaded, lang, isRtl, tvMode, t, updateSetting, refreshSettings }),
    [settings, loaded, lang, isRtl, tvMode, t, updateSetting, refreshSettings]
  );

  return <AppSettingsContext.Provider value={value}>{children}</AppSettingsContext.Provider>;
}

export function useAppSettings() {
  const ctx = useContext(AppSettingsContext);
  if (!ctx) throw new Error("useAppSettings must be used inside AppSettingsProvider");
  return ctx;
}
