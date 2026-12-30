# BIT LIVE

**Official Website & Downloads:** https://bit-live.xo.je/

A fast, open-source cross-platform media discovery, streaming, and library app for **Live TV (M3U/EPG)**, **Movies**, **Series**, **Built-in P2P Torrent Streaming**, **Stremio Addons**, **Optional Real-Debrid**, and **Discord Rich Presence** — built with **Tauri v2, Rust, React 19, TypeScript, Tailwind CSS v4, and SQLite**.

## Tech Stack

| Layer | Technology |
|---|---|
| App Shell | Tauri v2 (custom frameless window & title bar) |
| Backend | Rust (Tokio, Reqwest, Rusqlite, Quick-XML, `librqbit` P2P engine, Discord IPC) |
| Frontend | React 19 + TypeScript + Vite |
| Styling | Pure CSS + Tailwind CSS v4 (fast, lightweight Stremio-inspired obsidian dark UI) |
| Local Database | SQLite (WAL mode, indexes, migrations) |
| Player | HLS.js + HTML5 Video (plus external player / VLC handoff for MKV & HEVC) |
| Installer / Updater | Custom standalone **BIT LIVE Setup** (`installer/`, Tauri v2) |

## Key Features

- **Modern Cinematic Home:** Edge-to-edge full-bleed hero banner, landscape `Continue Watching` cards with progress bars, `Top 10` carousel with crisp outlined SVG rank numbers, `Trending Movies`, `Trending Series`, and `Suggested Live Channels`.
- **Zero-Key Catalog + Optional TMDB:** Built-in free **Cinemeta** catalog works immediately with no paid API keys required. Optionally add a **TMDB API key** in Settings for richer regional metadata and watch providers.
- **Built-in P2P Torrent Streaming (Desktop):** Play Torrentio / magnet streams directly inside the app with a local `librqbit` streaming server (`127.0.0.1`), public tracker acceleration, multi-stage loading progress, live elapsed timer, speed stats, smart `4K / 1080p / 720p` stream filtering, and automatic timeout protection.
- **Live TV & EPG:** Pre-configured with **IPTV-org** playlists, multi-source M3U/M3U8 import, categories, favorites, hide/restore channels, and XMLTV EPG guide. Arabic channels are hidden by default and can be toggled in Settings.
- **Personal Library:** Favorites, Watchlist, Watch History, and custom Playlists with type filters, reordering (`↑`/`↓`), and JSON export/import across devices.
- **Global Search & Direct Links:** Unified centered search bar supporting movies, series, live channels, Stremio addons, and direct `http(s)` or `magnet:` links.
- **Player:** Real HLS/MP4 playback with `±10s` / `±30s` seek, Skip Intro (`+85s` / `S`), quality & audio selectors, subtitle tracks, playback speed, Picture-in-Picture, fullscreen, source info overlay, auto progress saving, and one-click external player (VLC) fallback.
- **Integrations:**
  - **Stremio Addons:** Install from `manifest.json`, enable/disable, priority ordering, stream & subtitle fetching, catalog search.
  - **Real-Debrid (Optional):** Verify account, list torrents, add magnet links, and unrestrict links.
  - **Discord Rich Presence:** Toggleable live activity updates using only the public Application ID.
  - **BIT Live Sync:** Client sync layer with conflict strategies (`newest`, `local`, `cloud`, `merge`); reports `not_configured` until a real sync server URL is provided.
- **Custom Setup & One-Click Updater (Windows):** Standalone **`BIT-LIVE-Setup.exe`** matching the app's dark design with one-click Install, Update, Reinstall, and Uninstall — including options to **keep or delete user data**, clear P2P cache, create Desktop/Start Menu shortcuts, and toggle English / Arabic.
- **Settings & Accessibility:** English (LTR, default) and Arabic (RTL), customizable scrollbar side (`right` / `left`), TV Mode (DPAD focus rings), HTTP/SOCKS5 proxy & timeout settings, local JSON backup export/import, cache clearing, and in-app GitHub Releases update alerts.

## Local Development

```bash
npm install
npm run build
npx tauri dev
npx tauri build
```

### Custom Setup (Windows)

```bash
cargo build --release --manifest-path installer/src-tauri/Cargo.toml
```

### Rust Tests

```bash
cargo test --manifest-path src-tauri/Cargo.toml
```

## Releases

GitHub Actions (`.github/workflows/build-release.yml`) automatically runs `cargo test` and publishes releases when a version tag (`v*`) is pushed:

- **Windows:** `BIT-LIVE-Setup.exe` (recommended custom installer/updater), `BIT-LIVE-windows-portable.exe`, and standard Tauri bundle
- **Android:** `BIT-LIVE-android-signed.apk`
- **Linux:** AppImage / `.deb` / `.rpm`
- **macOS:** `.dmg` / `.app.tar.gz`
