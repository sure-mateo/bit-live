#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Emitter};
use tokio::io::AsyncWriteExt;

const GITHUB_REPO: &str = "sure-mateo/bit-live";
const APP_EXE_NAME: &str = "bit-live.exe";
const SETUP_EXE_NAME: &str = "BIT-LIVE-Setup.exe";
const APP_IDENTIFIER: &str = "com.bitlive.app";

#[derive(Debug, Clone, Serialize)]
struct SetupStatus {
    installed: bool,
    installed_version: Option<String>,
    install_dir: String,
    data_dir: String,
    cache_dir: String,
    uninstall_mode: bool,
    latest_version: Option<String>,
    release_notes: Option<String>,
    download_url: Option<String>,
    asset_name: Option<String>,
    asset_size: u64,
    update_available: bool,
    error: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
struct InstallOptions {
    install_dir: String,
    keep_data: bool,
    clear_cache: bool,
    desktop_shortcut: bool,
    start_menu_shortcut: bool,
    launch_after: bool,
    download_url: String,
    target_version: String,
}

#[derive(Debug, Clone, Deserialize)]
struct UninstallOptions {
    install_dir: String,
    delete_data: bool,
    clear_cache: bool,
}

#[derive(Debug, Clone, Serialize)]
struct ProgressEvent {
    stage: String,
    step: u8,
    total_steps: u8,
    percent: f64,
    downloaded_bytes: u64,
    total_bytes: u64,
    speed_mbps: f64,
    message: String,
}

#[derive(Debug, Deserialize)]
struct GithubRelease {
    tag_name: String,
    body: Option<String>,
    assets: Vec<GithubAsset>,
}

#[derive(Debug, Deserialize)]
struct GithubAsset {
    name: String,
    browser_download_url: String,
    size: u64,
}

fn default_install_dir() -> PathBuf {
    #[cfg(target_os = "windows")]
    {
        if let Ok(local) = std::env::var("LOCALAPPDATA") {
            return PathBuf::from(local).join("BIT LIVE");
        }
    }
    std::env::temp_dir().join("BIT LIVE")
}

fn app_data_dir() -> PathBuf {
    #[cfg(target_os = "windows")]
    {
        if let Ok(appdata) = std::env::var("APPDATA") {
            return PathBuf::from(appdata).join(APP_IDENTIFIER);
        }
    }
    default_install_dir().join("data")
}

fn app_cache_dir() -> PathBuf {
    #[cfg(target_os = "windows")]
    {
        if let Ok(local) = std::env::var("LOCALAPPDATA") {
            return PathBuf::from(local).join(APP_IDENTIFIER);
        }
    }
    default_install_dir().join("cache")
}

fn read_installed_version(install_dir: &Path) -> Option<String> {
    let ver_file = install_dir.join("version.txt");
    if let Ok(txt) = std::fs::read_to_string(ver_file) {
        let v = txt.trim().trim_start_matches('v').to_string();
        if !v.is_empty() {
            return Some(v);
        }
    }
    None
}

fn parse_semver(v: &str) -> (u64, u64, u64) {
    let clean = v.trim().trim_start_matches('v');
    let mut parts = clean.split('.').map(|p| {
        p.chars()
            .take_while(|c| c.is_ascii_digit())
            .collect::<String>()
            .parse::<u64>()
            .unwrap_or(0)
    });
    (
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
    )
}

fn emit_progress(
    app: &AppHandle,
    stage: &str,
    step: u8,
    total_steps: u8,
    percent: f64,
    downloaded_bytes: u64,
    total_bytes: u64,
    speed_mbps: f64,
    message: impl Into<String>,
) {
    let _ = app.emit(
        "setup-progress",
        ProgressEvent {
            stage: stage.to_string(),
            step,
            total_steps,
            percent,
            downloaded_bytes,
            total_bytes,
            speed_mbps,
            message: message.into(),
        },
    );
}

#[cfg(target_os = "windows")]
fn run_powershell(script: &str) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let status = std::process::Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", script])
        .creation_flags(CREATE_NO_WINDOW)
        .status()
        .map_err(|e| format!("PowerShell error: {}", e))?;
    if !status.success() {
        return Err(format!("PowerShell exited with status {}", status));
    }
    Ok(())
}

#[cfg(target_os = "windows")]
fn kill_running_app() {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let _ = std::process::Command::new("taskkill")
        .args(["/F", "/IM", APP_EXE_NAME])
        .creation_flags(CREATE_NO_WINDOW)
        .status();
}

#[cfg(not(target_os = "windows"))]
fn kill_running_app() {}

#[cfg(target_os = "windows")]
fn escape_ps(s: &str) -> String {
    s.replace('\'', "''")
}

#[cfg(target_os = "windows")]
fn create_shortcut(target: &Path, shortcut_path: &Path, working_dir: &Path) -> Result<(), String> {
    let t = escape_ps(&target.to_string_lossy());
    let l = escape_ps(&shortcut_path.to_string_lossy());
    let w = escape_ps(&working_dir.to_string_lossy());
    let script = format!(
        "$ws = New-Object -ComObject WScript.Shell; \
         $s = $ws.CreateShortcut('{l}'); \
         $s.TargetPath = '{t}'; \
         $s.WorkingDirectory = '{w}'; \
         $s.IconLocation = '{t},0'; \
         $s.Description = 'BIT LIVE'; \
         $s.Save()"
    );
    run_powershell(&script)
}

#[cfg(target_os = "windows")]
fn register_uninstall_entry(install_dir: &Path, version: &str) {
    let setup_copy = install_dir.join(SETUP_EXE_NAME);
    let app_exe = install_dir.join(APP_EXE_NAME);
    let reg_path = r"HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\BIT LIVE";
    let dir_s = escape_ps(&install_dir.to_string_lossy());
    let ver_s = escape_ps(version);
    let icon_s = escape_ps(&app_exe.to_string_lossy());
    let uninst_s = escape_ps(&format!("\"{}\" --uninstall", setup_copy.to_string_lossy()));
    let script = format!(
        "New-Item -Path '{reg_path}' -Force | Out-Null; \
         Set-ItemProperty -Path '{reg_path}' -Name 'DisplayName' -Value 'BIT LIVE'; \
         Set-ItemProperty -Path '{reg_path}' -Name 'DisplayVersion' -Value '{ver_s}'; \
         Set-ItemProperty -Path '{reg_path}' -Name 'Publisher' -Value 'BIT LIVE'; \
         Set-ItemProperty -Path '{reg_path}' -Name 'InstallLocation' -Value '{dir_s}'; \
         Set-ItemProperty -Path '{reg_path}' -Name 'DisplayIcon' -Value '{icon_s}'; \
         Set-ItemProperty -Path '{reg_path}' -Name 'UninstallString' -Value '{uninst_s}'; \
         Set-ItemProperty -Path '{reg_path}' -Name 'NoModify' -Type DWord -Value 1; \
         Set-ItemProperty -Path '{reg_path}' -Name 'NoRepair' -Type DWord -Value 0"
    );
    let _ = run_powershell(&script);
}

#[cfg(target_os = "windows")]
fn remove_uninstall_entry() {
    let script = r"Remove-Item -Path 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\BIT LIVE' -Recurse -Force -ErrorAction SilentlyContinue";
    let _ = run_powershell(script);
}

#[cfg(target_os = "windows")]
fn desktop_shortcut_path() -> Option<PathBuf> {
    std::env::var("USERPROFILE")
        .ok()
        .map(|p| PathBuf::from(p).join("Desktop").join("BIT LIVE.lnk"))
}

#[cfg(target_os = "windows")]
fn start_menu_shortcut_path() -> Option<PathBuf> {
    std::env::var("APPDATA").ok().map(|p| {
        PathBuf::from(p)
            .join("Microsoft")
            .join("Windows")
            .join("Start Menu")
            .join("Programs")
            .join("BIT LIVE.lnk")
    })
}

fn select_windows_asset(assets: &[GithubAsset]) -> Option<&GithubAsset> {
    // 1. Prefer portable raw executable built for our custom Setup
    if let Some(a) = assets
        .iter()
        .find(|a| a.name.eq_ignore_ascii_case("BIT-LIVE-windows-portable.exe"))
    {
        return Some(a);
    }
    // 2. Any portable exe containing "portable"
    if let Some(a) = assets.iter().find(|a| {
        let n = a.name.to_lowercase();
        n.ends_with(".exe") && n.contains("portable")
    }) {
        return Some(a);
    }
    // 3. Fallback: x64 exe that isn't Setup itself
    assets.iter().find(|a| {
        let n = a.name.to_lowercase();
        n.ends_with(".exe") && !n.contains("bit-live-setup")
    })
}

#[tauri::command]
async fn get_setup_status() -> SetupStatus {
    let install_dir = default_install_dir();
    let exe_path = install_dir.join(APP_EXE_NAME);
    let installed = exe_path.exists();
    let installed_version = if installed {
        read_installed_version(&install_dir)
    } else {
        None
    };
    let uninstall_mode = std::env::args().any(|a| a == "--uninstall");

    let client = reqwest::Client::builder()
        .user_agent("BIT-LIVE-Setup/0.8.1")
        .timeout(std::time::Duration::from_secs(15))
        .build();

    let mut latest_version = None;
    let mut release_notes = None;
    let mut download_url = None;
    let mut asset_name = None;
    let mut asset_size = 0u64;
    let mut update_available = false;
    let mut error = None;

    match client {
        Ok(c) => {
            let url = format!("https://api.github.com/repos/{}/releases/latest", GITHUB_REPO);
            match c.get(&url).send().await {
                Ok(resp) if resp.status().is_success() => match resp.json::<GithubRelease>().await {
                    Ok(rel) => {
                        let latest = rel.tag_name.trim_start_matches('v').to_string();
                        if let Some(asset) = select_windows_asset(&rel.assets) {
                            download_url = Some(asset.browser_download_url.clone());
                            asset_name = Some(asset.name.clone());
                            asset_size = asset.size;
                        }
                        if let Some(ref cur) = installed_version {
                            update_available = parse_semver(&latest) > parse_semver(cur);
                        }
                        latest_version = Some(latest);
                        release_notes = rel.body;
                    }
                    Err(e) => error = Some(format!("Failed to parse GitHub release: {}", e)),
                },
                Ok(resp) => error = Some(format!("GitHub API returned HTTP {}", resp.status())),
                Err(e) => error = Some(format!("Network error checking updates: {}", e)),
            }
        }
        Err(e) => error = Some(format!("HTTP client error: {}", e)),
    }

    SetupStatus {
        installed,
        installed_version,
        install_dir: install_dir.to_string_lossy().to_string(),
        data_dir: app_data_dir().to_string_lossy().to_string(),
        cache_dir: app_cache_dir().to_string_lossy().to_string(),
        uninstall_mode,
        latest_version,
        release_notes,
        download_url,
        asset_name,
        asset_size,
        update_available,
        error,
    }
}

#[tauri::command]
async fn run_install_or_update(app: AppHandle, options: InstallOptions) -> Result<String, String> {
    let install_dir = PathBuf::from(options.install_dir.trim());
    let target_exe = install_dir.join(APP_EXE_NAME);
    let temp_exe = install_dir.join("bit-live.download.tmp");

    // Step 1: Close any running instance of BIT LIVE
    emit_progress(&app, "closing", 1, 4, 8.0, 0, 0, 0.0, "Closing running BIT LIVE instance…");
    kill_running_app();
    tokio::time::sleep(std::time::Duration::from_millis(600)).await;

    // Step 2: Clean old files & respect Keep/Delete Data option
    emit_progress(&app, "cleaning", 2, 4, 15.0, 0, 0, 0.0, "Preparing installation directory…");
    std::fs::create_dir_all(&install_dir)
        .map_err(|e| format!("Could not create install folder: {}", e))?;

    if target_exe.exists() {
        let _ = std::fs::remove_file(&target_exe);
    }
    if temp_exe.exists() {
        let _ = std::fs::remove_file(&temp_exe);
    }
    if !options.keep_data {
        let d = app_data_dir();
        if d.exists() {
            let _ = std::fs::remove_dir_all(&d);
        }
    }
    if options.clear_cache {
        let c = app_cache_dir();
        if c.exists() {
            let _ = std::fs::remove_dir_all(&c);
        }
    }

    // Step 3: Stream download new binary from GitHub Release
    emit_progress(&app, "downloading", 3, 4, 20.0, 0, 0, 0.0, "Downloading latest BIT LIVE binary…");
    let client = reqwest::Client::builder()
        .user_agent("BIT-LIVE-Setup/0.8.1")
        .timeout(std::time::Duration::from_secs(300))
        .build()
        .map_err(|e| format!("HTTP client error: {}", e))?;

    let resp = client
        .get(&options.download_url)
        .send()
        .await
        .map_err(|e| format!("Download failed: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!("Download failed with HTTP {}", resp.status()));
    }

    let total_bytes = resp.content_length().unwrap_or(0);
    let mut downloaded: u64 = 0;
    let started = std::time::Instant::now();
    let mut last_emit = std::time::Instant::now();

    let mut file = tokio::fs::File::create(&temp_exe)
        .await
        .map_err(|e| format!("Failed to create temp file: {}", e))?;

    let mut stream = resp.bytes_stream();
    while let Some(chunk_res) = stream.next().await {
        let chunk = chunk_res.map_err(|e| format!("Stream interrupted: {}", e))?;
        file.write_all(&chunk)
            .await
            .map_err(|e| format!("Disk write error: {}", e))?;
        downloaded += chunk.len() as u64;

        if last_emit.elapsed().as_millis() >= 120 || (total_bytes > 0 && downloaded == total_bytes) {
            let elapsed = started.elapsed().as_secs_f64().max(0.05);
            let speed_mbps = (downloaded as f64 / (1024.0 * 1024.0)) / elapsed;
            let pct = if total_bytes > 0 {
                20.0 + (downloaded as f64 / total_bytes as f64) * 65.0
            } else {
                55.0
            };
            emit_progress(
                &app,
                "downloading",
                3,
                4,
                pct.min(85.0),
                downloaded,
                total_bytes,
                (speed_mbps * 100.0).round() / 100.0,
                "Downloading BIT LIVE…",
            );
            last_emit = std::time::Instant::now();
        }
    }
    file.flush()
        .await
        .map_err(|e| format!("Failed to flush file: {}", e))?;
    drop(file);

    // Step 4: Finalize installation, copy setup as uninstaller, shortcuts & registry
    emit_progress(&app, "installing", 4, 4, 90.0, downloaded, total_bytes, 0.0, "Finalizing installation & shortcuts…");
    std::fs::rename(&temp_exe, &target_exe)
        .map_err(|e| format!("Failed to place executable: {}", e))?;

    let clean_ver = options.target_version.trim().trim_start_matches('v').to_string();
    std::fs::write(install_dir.join("version.txt"), &clean_ver)
        .map_err(|e| format!("Failed to write version file: {}", e))?;

    // Copy this custom Setup executable into the install folder so Windows Uninstaller uses it
    if let Ok(current_exe) = std::env::current_exe() {
        let setup_dest = install_dir.join(SETUP_EXE_NAME);
        if current_exe != setup_dest {
            let _ = std::fs::copy(&current_exe, &setup_dest);
        }
    }

    #[cfg(target_os = "windows")]
    {
        if options.desktop_shortcut {
            if let Some(p) = desktop_shortcut_path() {
                let _ = create_shortcut(&target_exe, &p, &install_dir);
            }
        }
        if options.start_menu_shortcut {
            if let Some(p) = start_menu_shortcut_path() {
                let _ = create_shortcut(&target_exe, &p, &install_dir);
            }
        }
        register_uninstall_entry(&install_dir, &clean_ver);
    }

    emit_progress(&app, "done", 4, 4, 100.0, downloaded, total_bytes, 0.0, "BIT LIVE is ready!");

    if options.launch_after {
        let _ = std::process::Command::new(&target_exe)
            .current_dir(&install_dir)
            .spawn();
    }

    Ok(format!("Successfully installed BIT LIVE v{}", clean_ver))
}

#[tauri::command]
async fn run_uninstall(app: AppHandle, options: UninstallOptions) -> Result<String, String> {
    let install_dir = PathBuf::from(options.install_dir.trim());

    emit_progress(&app, "closing", 1, 3, 20.0, 0, 0, 0.0, "Closing running BIT LIVE instance…");
    kill_running_app();
    tokio::time::sleep(std::time::Duration::from_millis(500)).await;

    emit_progress(&app, "removing", 2, 3, 60.0, 0, 0, 0.0, "Removing application files & shortcuts…");
    let app_exe = install_dir.join(APP_EXE_NAME);
    if app_exe.exists() {
        let _ = std::fs::remove_file(&app_exe);
    }
    let _ = std::fs::remove_file(install_dir.join("version.txt"));

    #[cfg(target_os = "windows")]
    {
        if let Some(p) = desktop_shortcut_path() {
            let _ = std::fs::remove_file(p);
        }
        if let Some(p) = start_menu_shortcut_path() {
            let _ = std::fs::remove_file(p);
        }
        remove_uninstall_entry();
    }

    if options.delete_data {
        let d = app_data_dir();
        if d.exists() {
            let _ = std::fs::remove_dir_all(&d);
        }
    }
    if options.clear_cache {
        let c = app_cache_dir();
        if c.exists() {
            let _ = std::fs::remove_dir_all(&c);
        }
    }

    emit_progress(&app, "done", 3, 3, 100.0, 0, 0, 0.0, "BIT LIVE has been uninstalled.");
    Ok("Uninstalled successfully.".to_string())
}

#[tauri::command]
fn launch_app(install_dir: String) -> Result<(), String> {
    let dir = PathBuf::from(install_dir.trim());
    let exe = dir.join(APP_EXE_NAME);
    if !exe.exists() {
        return Err("BIT LIVE executable not found.".to_string());
    }
    std::process::Command::new(&exe)
        .current_dir(&dir)
        .spawn()
        .map_err(|e| format!("Failed to launch BIT LIVE: {}", e))?;
    Ok(())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_setup_status,
            run_install_or_update,
            run_uninstall,
            launch_app
        ])
        .run(tauri::generate_context!())
        .expect("error while running BIT LIVE Setup");
}
