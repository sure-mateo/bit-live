const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;
const { getCurrentWindow } = window.__TAURI__.window;

const win = getCurrentWindow();

const i18n = {
  en: {
    setupTag: "SETUP",
    checking: "Checking GitHub…",
    titleLoading: "Preparing BIT LIVE Setup",
    subtitleLoading: "Detecting installed version and latest release.",
    installedLabel: "Installed",
    latestLabel: "Latest",
    sizeLabel: "Size",
    releaseNotes: "Release notes",
    tabUpdate: "Install / Update",
    tabUninstall: "Uninstall",
    optionsTitle: "Options",
    keepDataLabel: "Keep my data (Recommended)",
    keepDataDesc: "Preserves your library, favorites, watch history, playlists & settings.",
    clearCacheLabel: "Clear P2P & video cache",
    clearCacheDesc: "Frees temporary downloaded torrent cache files.",
    desktopLabel: "Create Desktop shortcut",
    desktopDesc: "Places a quick launch icon on your Desktop.",
    startMenuLabel: "Create Start Menu shortcut",
    startMenuDesc: "Adds BIT LIVE to Windows Start Menu.",
    launchLabel: "Launch BIT LIVE when done",
    launchDesc: "Starts the app automatically after install or update.",
    folderLabel: "Install folder",
    uninstallTitle: "Uninstall BIT LIVE",
    deleteDataLabel: "Delete all user data",
    deleteDataDesc: "Permanently removes your SQLite database, favorites, watchlist, history & settings.",
    clearCacheLabel2: "Clear P2P & video cache",
    clearCacheDesc2: "Removes temporary stream & torrent files.",
    badgeInstall: "Ready to Install",
    badgeUpdate: "Update Available",
    badgeOk: "Up to Date",
    titleInstall: "Install BIT LIVE",
    subInstall: "One-click install straight from GitHub Releases.",
    titleUpdate: "Update Ready",
    subUpdate: "Automatically replaces the old version and keeps your data safe.",
    titleOk: "BIT LIVE is Up to Date",
    subOk: "You have the latest version installed. You can launch, reinstall, or uninstall.",
    btnInstall: "Install Now",
    btnUpdate: "Update Now",
    btnReinstall: "Reinstall",
    btnUninstall: "Uninstall BIT LIVE",
    btnLaunch: "Launch App",
    btnDoneLaunch: "Launch BIT LIVE",
    btnClose: "Close",
    working: "Working…",
    notInstalled: "None",
    noAsset: "No Windows executable found in the latest GitHub release yet.",
    langSwitch: "عربي",
  },
  ar: {
    setupTag: "تثبيت",
    checking: "جاري التحقق من GitHub…",
    titleLoading: "تجهيز مثبت BIT LIVE",
    subtitleLoading: "جاري فحص الإصدار المثبت وآخر تحديث.",
    installedLabel: "المثبّت",
    latestLabel: "الأحدث",
    sizeLabel: "الحجم",
    releaseNotes: "ملاحظات الإصدار",
    tabUpdate: "تثبيت / تحديث",
    tabUninstall: "إزالة التثبيت",
    optionsTitle: "الخيارات",
    keepDataLabel: "الاحتفاظ ببياناتي (موصى به)",
    keepDataDesc: "يحفظ المكتبة والمفضلة وسجل المشاهدة والقوائم والإعدادات.",
    clearCacheLabel: "مسح كاش الفيديو و P2P",
    clearCacheDesc: "يمسح ملفات التخزين المؤقت الخاصة بالتشغيل.",
    desktopLabel: "إنشاء اختصار على سطح المكتب",
    desktopDesc: "يضع أيقونة تشغيل سريع على سطح المكتب.",
    startMenuLabel: "إنشاء اختصار في قائمة ابدأ",
    startMenuDesc: "يضيف BIT LIVE إلى قائمة ابدأ في ويندوز.",
    launchLabel: "تشغيل BIT LIVE بعد الانتهاء",
    launchDesc: "يفتح التطبيق تلقائياً بعد التثبيت أو التحديث.",
    folderLabel: "مجلد التثبيت",
    uninstallTitle: "إزالة BIT LIVE",
    deleteDataLabel: "حذف جميع بيانات المستخدم",
    deleteDataDesc: "يحذف قاعدة البيانات والمفضلة وسجل المشاهدة والإعدادات نهائياً.",
    clearCacheLabel2: "مسح كاش الفيديو و P2P",
    clearCacheDesc2: "يحذف ملفات البث والتورنت المؤقتة.",
    badgeInstall: "جاهز للتثبيت",
    badgeUpdate: "يتوفر تحديث جديد",
    badgeOk: "محدّث",
    titleInstall: "تثبيت BIT LIVE",
    subInstall: "تثبيت مباشر بضغطة واحدة من GitHub Releases.",
    titleUpdate: "التحديث جاهز",
    subUpdate: "سيتم حذف النسخة القديمة وتنزيل الجديدة تلقائياً مع حفظ بياناتك.",
    titleOk: "BIT LIVE على آخر إصدار",
    subOk: "لديك أحدث نسخة مثبّتة. يمكنك التشغيل أو إعادة التثبيت أو الإزالة.",
    btnInstall: "تثبيت الآن",
    btnUpdate: "تحديث الآن",
    btnReinstall: "إعادة التثبيت",
    btnUninstall: "إزالة BIT LIVE",
    btnLaunch: "تشغيل التطبيق",
    btnDoneLaunch: "تشغيل BIT LIVE",
    btnClose: "إغلاق",
    working: "جاري التنفيذ…",
    notInstalled: "غير مثبّت",
    noAsset: "لم يتم العثور على ملف Windows في آخر إصدار على GitHub.",
    langSwitch: "EN",
  },
};

let lang = "en";
let mode = "install"; // "install" | "uninstall"
let statusData = null;
let busy = false;
let completed = false;

const el = (id) => document.getElementById(id);

function t(key) {
  return (i18n[lang] && i18n[lang][key]) || i18n.en[key] || key;
}

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return "—";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}

function applyLang() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  el("langBtn").textContent = t("langSwitch");
  document.querySelectorAll("[data-i18n]").forEach((node) => {
    node.textContent = t(node.dataset.i18n);
  });
  renderState();
}

function showError(msg) {
  const box = el("errorBox");
  if (!msg) {
    box.classList.add("hidden");
    box.textContent = "";
  } else {
    box.classList.remove("hidden");
    box.textContent = msg;
  }
}

function renderState() {
  if (!statusData) return;

  el("installedVer").textContent = statusData.installed_version
    ? `v${statusData.installed_version}`
    : t("notInstalled");
  el("latestVer").textContent = statusData.latest_version
    ? `v${statusData.latest_version}`
    : "—";
  el("assetSize").textContent = formatBytes(statusData.asset_size);
  el("versionRow").classList.remove("hidden");

  if (!el("installDir").value) {
    el("installDir").value = statusData.install_dir;
  }

  if (statusData.release_notes) {
    el("notesWrap").classList.remove("hidden");
    el("releaseNotes").textContent = statusData.release_notes;
  }

  if (statusData.installed) {
    el("modeTabs").classList.remove("hidden");
  }

  const badge = el("statusBadge");
  badge.className = "status-badge";
  if (statusData.update_available) {
    badge.classList.add("update");
    badge.textContent = t("badgeUpdate");
    el("heroTitle").textContent = t("titleUpdate");
    el("heroSubtitle").textContent = t("subUpdate");
  } else if (statusData.installed) {
    badge.classList.add("ok");
    badge.textContent = t("badgeOk");
    el("heroTitle").textContent = t("titleOk");
    el("heroSubtitle").textContent = t("subOk");
  } else {
    badge.classList.add("install");
    badge.textContent = t("badgeInstall");
    el("heroTitle").textContent = t("titleInstall");
    el("heroSubtitle").textContent = t("subInstall");
  }

  // Toggle panels
  if (!busy) {
    el("optionsPanel").classList.toggle("hidden", mode !== "install");
    el("uninstallPanel").classList.toggle("hidden", mode !== "uninstall");
  }
  el("tabInstall").classList.toggle("active", mode === "install");
  el("tabUninstall").classList.toggle("active", mode === "uninstall");

  const primary = el("primaryBtn");
  const secondary = el("secondaryBtn");
  primary.className = "btn primary";

  if (busy) {
    primary.disabled = true;
    primary.textContent = t("working");
    secondary.classList.add("hidden");
    return;
  }

  if (completed) {
    primary.disabled = false;
    if (mode === "uninstall") {
      primary.textContent = t("btnClose");
    } else {
      primary.textContent = t("btnDoneLaunch");
    }
    secondary.classList.add("hidden");
    return;
  }

  if (mode === "uninstall") {
    primary.classList.add("danger");
    primary.disabled = !statusData.installed;
    primary.textContent = t("btnUninstall");
    secondary.classList.remove("hidden");
    secondary.textContent = t("btnLaunch");
  } else {
    if (!statusData.download_url) {
      primary.disabled = true;
      primary.textContent = t("btnInstall");
      showError(statusData.error || t("noAsset"));
    } else {
      primary.disabled = false;
      primary.textContent = statusData.update_available
        ? t("btnUpdate")
        : statusData.installed
        ? t("btnReinstall")
        : t("btnInstall");
    }
    if (statusData.installed) {
      secondary.classList.remove("hidden");
      secondary.textContent = t("btnLaunch");
    } else {
      secondary.classList.add("hidden");
    }
  }
}

async function init() {
  el("minBtn").addEventListener("click", () => win.minimize());
  el("closeBtn").addEventListener("click", () => win.close());
  el("langBtn").addEventListener("click", () => {
    lang = lang === "en" ? "ar" : "en";
    applyLang();
  });

  el("tabInstall").addEventListener("click", () => {
    if (busy) return;
    mode = "install";
    completed = false;
    showError("");
    el("progressPanel").classList.add("hidden");
    renderState();
  });

  el("tabUninstall").addEventListener("click", () => {
    if (busy) return;
    mode = "uninstall";
    completed = false;
    showError("");
    el("progressPanel").classList.add("hidden");
    renderState();
  });

  el("secondaryBtn").addEventListener("click", async () => {
    if (!statusData) return;
    try {
      await invoke("launch_app", { installDir: el("installDir").value });
      await win.close();
    } catch (e) {
      showError(String(e));
    }
  });

  el("primaryBtn").addEventListener("click", handlePrimaryAction);

  await listen("setup-progress", (event) => {
    const p = event.payload;
    el("progressPanel").classList.remove("hidden");
    el("progressStage").textContent = `${p.step}/${p.total_steps}`;
    el("progressPct").textContent = `${Math.round(p.percent)}%`;
    el("progressBar").style.width = `${Math.max(4, Math.min(100, p.percent))}%`;
    el("progressMsg").textContent = p.message;
    if (p.total_bytes > 0) {
      const stats = `${formatBytes(p.downloaded_bytes)} / ${formatBytes(p.total_bytes)}${
        p.speed_mbps > 0 ? ` • ${p.speed_mbps.toFixed(1)} MB/s` : ""
      }`;
      el("progressStats").textContent = stats;
    } else {
      el("progressStats").textContent = "";
    }
  });

  try {
    statusData = await invoke("get_setup_status");
    if (statusData.uninstall_mode && statusData.installed) {
      mode = "uninstall";
    }
    if (statusData.error) {
      showError(statusData.error);
    }
    renderState();
  } catch (e) {
    showError(String(e));
  }
}

async function handlePrimaryAction() {
  if (!statusData || busy) return;

  if (completed) {
    if (mode === "uninstall") {
      await win.close();
    } else {
      try {
        await invoke("launch_app", { installDir: el("installDir").value });
        await win.close();
      } catch (e) {
        showError(String(e));
      }
    }
    return;
  }

  busy = true;
  showError("");
  el("optionsPanel").classList.add("hidden");
  el("uninstallPanel").classList.add("hidden");
  el("progressPanel").classList.remove("hidden");
  renderState();

  try {
    if (mode === "uninstall") {
      await invoke("run_uninstall", {
        options: {
          install_dir: el("installDir").value,
          delete_data: el("optDeleteData").checked,
          clear_cache: el("optUninstallCache").checked,
        },
      });
    } else {
      await invoke("run_install_or_update", {
        options: {
          install_dir: el("installDir").value,
          keep_data: el("optKeepData").checked,
          clear_cache: el("optClearCache").checked,
          desktop_shortcut: el("optDesktop").checked,
          start_menu_shortcut: el("optStartMenu").checked,
          launch_after: el("optLaunch").checked,
          download_url: statusData.download_url,
          target_version: statusData.latest_version || "0.8.1",
        },
      });
    }
    completed = true;
  } catch (e) {
    showError(String(e));
  } finally {
    busy = false;
    renderState();
  }
}

init();
