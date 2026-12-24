# BIT LIVE

**Official Website & Downloads:** https://bit-live.xo.je/

A cross-platform media discovery, streaming, and library desktop app for **Live TV (M3U/EPG)**, **Movies**, **Series**, **Personal Library**, **Stremio Addons**, **Real-Debrid**, and **Discord Rich Presence** — built with **Tauri v2, Rust, React 19, TypeScript, SQLite, and Liquid Glass**.

## Tech Stack

| Layer | Technology |
|---|---|
| App Shell | Tauri v2 |
| Backend | Rust (Tokio, Reqwest, Rusqlite, Quick-XML, Discord IPC) |
| Frontend | React 19 + TypeScript + Vite |
| Design System | [Liquid Glass](https://liquidglass.onemorethink.dev/) (42 verbatim components) + Tailwind CSS v4 |
| Performance Mode | UI LITE (manual & automatic low-end detection) |
| Local Database | SQLite (WAL mode, indexes, migrations) |
| Player | HLS.js + HTML5 Video (quality, audio tracks, subtitles, speed, PiP, keyboard/remote shortcuts) |

## Features

- **Home:** Featured hero banner, Continue Watching with progress bars, Trending Movies, Trending Series, Top Rated, and Suggested Live Channels.
- **Live TV:** Import multiple M3U/M3U8 playlists, category filters, search, favorites, hide/restore channels, and XMLTV EPG program guide. Arabic channels are hidden by default and can be toggled in Settings.
- **Movies & Series:** Powered by the TMDB API with SQLite TTL caching, genre & year filters, full detail modals with cast, directors, trailers, watch providers by region, seasons/episodes, and recommendations.
- **Personal Library:** Favorites, Watchlist, Watch History, and custom Playlists with type filters, item reordering (`↑`/`↓`), and JSON export.
- **Global Search:** Unified debounced search across TMDB, Live Channels, and installed Stremio Addons with local search history and stale-request protection.
- **Player:** Real HLS/MP4 playback with `±10s` / `±30s` seek, quality selector, audio/subtitle track switching, playback speed, Picture-in-Picture, fullscreen, source info overlay, next-episode hook, and automatic progress saving to SQLite.
- **Integrations:**
  - **Stremio Addons:** Install from `manifest.json`, enable/disable, priority ordering, fetch streams, subtitles, and catalog search.
  - **Real-Debrid:** Verify account status, list torrents with progress, add magnet links, and unrestrict links.
  - **Discord Rich Presence:** Toggleable live activity updates with graceful fallback when Discord is not running.
  - **BIT Live Sync:** Client sync layer with conflict strategies (`newest`, `local`, `cloud`, `merge`); honestly reports `not_configured` until a real sync server URL is provided.
- **Settings & Privacy:** English (LTR, default) and Arabic (RTL) language switch, Region selector, UI LITE mode, TV Mode (DPAD focus rings), HTTP/SOCKS5 proxy & timeout settings, JSON backup export/import, cache clearing, local data reset with confirmation, and GitHub Releases update checker (`stable` / `beta` / `nightly`).

## Local Development

```bash
npm install
npm run build
npx tauri dev
npx tauri build
```

## Rust Tests

```bash
cargo test --manifest-path src-tauri/Cargo.toml
```

## Releases

GitHub Actions (`.github/workflows/build-release.yml`) automatically runs `cargo test` and builds/publishes releases for **Windows**, **Linux**, and **macOS** when a version tag (`v*`) is pushed.

## Notes

- Uses the official [Liquid Glass](https://liquidglass.onemorethink.dev/) component library (MIT).
- No private API keys or default IPTV playlists are bundled; add your own TMDB API key, M3U sources, Stremio addons, or Real-Debrid token in **Settings**.
