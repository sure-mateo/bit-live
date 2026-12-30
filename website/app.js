const REPO = "sure-mateo/bit-live";
const API_URL = `https://api.github.com/repos/${REPO}/releases/latest`;
const RELEASES_PAGE = `https://github.com/${REPO}/releases`;

document.getElementById("year").textContent = String(new Date().getFullYear());

function detectPlatform() {
  const ua = (navigator.userAgent || "").toLowerCase();
  if (ua.includes("android")) return "android";
  if (ua.includes("win")) return "windows";
  if (ua.includes("mac")) return "macos";
  if (ua.includes("linux")) return "linux";
  return "windows";
}

function formatBytes(bytes) {
  if (!bytes) return "";
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

function makeButton(asset, label, primary = false) {
  const a = document.createElement("a");
  a.href = asset.browser_download_url;
  a.className = `btn btn-sm ${primary ? "btn-primary" : "btn-glass"}`;
  a.textContent = `${label} (${formatBytes(asset.size)})`;
  a.rel = "noopener";
  return a;
}

async function loadLatestRelease() {
  const os = detectPlatform();
  const osNames = {
    windows: "Windows",
    android: "Android",
    macos: "macOS",
    linux: "Linux",
  };
  document.getElementById("detected-os").textContent = `Detected platform: ${osNames[os]}`;

  try {
    const res = await fetch(API_URL, { headers: { Accept: "application/vnd.github+json" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const assets = Array.isArray(data.assets) ? data.assets : [];

    document.getElementById("hero-version").textContent = `Latest Release: ${data.tag_name}`;
    document.getElementById("release-meta").textContent =
      `Showing assets for ${data.tag_name} — published ${new Date(data.published_at).toLocaleDateString()}`;

    const windowsAssets = assets
      .filter((a) => a.name.endsWith(".exe") || a.name.endsWith(".msi"))
      .sort((a, b) => {
        const rank = (name) => {
          const n = name.toLowerCase();
          if (n === "bit-live-setup.exe") return 0;
          if (n.includes("portable")) return 1;
          if (n.endsWith(".exe")) return 2;
          return 3;
        };
        return rank(a.name) - rank(b.name);
      });

    const groups = {
      windows: windowsAssets,
      android: assets.filter((a) => a.name.endsWith(".apk")),
      macos: assets.filter((a) => a.name.endsWith(".dmg") || a.name.endsWith(".app.tar.gz")),
      linux: assets.filter(
        (a) => a.name.endsWith(".AppImage") || a.name.endsWith(".deb") || a.name.endsWith(".rpm")
      ),
    };

    const labelFor = (name) => {
      const n = name.toLowerCase();
      if (n === "bit-live-setup.exe") return "Custom Setup (Recommended)";
      if (n.includes("portable")) return "Portable (.exe)";
      if (name.endsWith(".exe")) return "Standard Installer (.exe)";
      if (name.endsWith(".msi")) return "MSI Package (.msi)";
      if (name.endsWith(".apk")) return "Signed APK (.apk)";
      if (name.endsWith(".dmg")) return "Disk Image (.dmg)";
      if (name.endsWith(".app.tar.gz")) return "App Archive (.tar.gz)";
      if (name.endsWith(".AppImage")) return "AppImage";
      if (name.endsWith(".deb")) return "Debian / Ubuntu (.deb)";
      if (name.endsWith(".rpm")) return "Fedora / RPM (.rpm)";
      return name;
    };

    for (const [key, list] of Object.entries(groups)) {
      const container = document.getElementById(`dl-${key}`);
      container.innerHTML = "";
      if (list.length === 0) {
        const span = document.createElement("span");
        span.className = "muted";
        span.textContent = "Not available in this build";
        container.appendChild(span);
      } else {
        list.forEach((asset, idx) => {
          container.appendChild(makeButton(asset, labelFor(asset.name), key === os && idx === 0));
        });
      }
    }

    const best = groups[os]?.[0];
    const primaryBtn = document.getElementById("primary-dl-btn");
    if (best) {
      primaryBtn.href = best.browser_download_url;
      primaryBtn.textContent =
        os === "windows" && best.name.toLowerCase() === "bit-live-setup.exe"
          ? `Download ${data.tag_name} Setup (Windows)`
          : `Download ${data.tag_name} for ${osNames[os]}`;
    } else {
      primaryBtn.href = data.html_url || RELEASES_PAGE;
      primaryBtn.textContent = `Download ${data.tag_name}`;
    }
  } catch (err) {
    document.getElementById("hero-version").textContent = "Open Releases on GitHub";
    document.getElementById("release-meta").textContent =
      "Could not fetch release metadata automatically. Visit GitHub Releases directly.";
    ["windows", "android", "macos", "linux"].forEach((k) => {
      const c = document.getElementById(`dl-${k}`);
      c.innerHTML = `<a href="${RELEASES_PAGE}" target="_blank" rel="noopener" class="btn btn-sm btn-glass">GitHub Releases</a>`;
    });
  }
}

loadLatestRelease();