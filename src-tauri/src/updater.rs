use ed25519_dalek::{Signature, VerifyingKey};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, OnceLock};
use tauri::{AppHandle, Emitter};

const MANIFEST_URL: &str = "https://moyu.wangchangyu.cn/updates/latest.json";
const REPO_API_LATEST: &str =
    "https://api.github.com/repos/www654cc-pixel/kurocat-moyu/releases/latest";
const REPO_RELEASES_PAGE: &str =
    "https://github.com/www654cc-pixel/kurocat-moyu/releases/latest";
const SELF_HOSTED_DOWNLOADS_PAGE: &str = "https://moyu.wangchangyu.cn/";

/// Optional compiled-in Ed25519 public key (64 lowercase hex chars).
/// Release CI injects `MOYUBOX_UPDATE_PUBLIC_KEY` at compile time via env var.
const DEFAULT_MANIFEST_PUBLIC_KEY_HEX: &str = "";

const BG_UPDATE_INITIAL_DELAY_SECS: u64 = 8;
const BG_UPDATE_BASE_INTERVAL_SECS: u64 = 24 * 60 * 60;
const BG_UPDATE_JITTER_SECS: u64 = 15 * 60;
const BG_UPDATE_SLEEP_STEP_SECS: u64 = 60;
const BG_UPDATE_DISABLED_POLL_SECS: u64 = 2;

const MAX_REDIRECT_HOPS: usize = 5;
const MAX_JSON_RESPONSE_BYTES: usize = 2 * 1024 * 1024;
const HARD_MAX_DOWNLOAD_BYTES: u64 = 200 * 1024 * 1024;
#[allow(dead_code)]
const MIN_BINARY_DOWNLOAD_BYTES: u64 = 500_000;

pub const CURRENT_VERSION: &str = env!("CARGO_PKG_VERSION");

static LATEST_UPDATE_CACHE: OnceLock<Mutex<Option<UpdateInfo>>> = OnceLock::new();
static AUTO_CHECK_ENABLED: AtomicBool = AtomicBool::new(false);
static BG_CHECKER_STARTED: AtomicBool = AtomicBool::new(false);
static INSTALL_IN_PROGRESS: AtomicBool = AtomicBool::new(false);

struct InstallLockGuard;

impl InstallLockGuard {
    fn try_acquire() -> Option<Self> {
        INSTALL_IN_PROGRESS
            .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
            .ok()
            .map(|_| Self)
    }
}

impl Drop for InstallLockGuard {
    fn drop(&mut self) {
        INSTALL_IN_PROGRESS.store(false, Ordering::SeqCst);
    }
}

pub fn get_cached_update_info() -> Option<UpdateInfo> {
    LATEST_UPDATE_CACHE
        .get_or_init(|| Mutex::new(None))
        .lock()
        .ok()
        .and_then(|guard| guard.clone())
}

fn store_cached_update_info(info: &UpdateInfo) {
    if let Ok(mut guard) = LATEST_UPDATE_CACHE.get_or_init(|| Mutex::new(None)).lock() {
        *guard = Some(info.clone());
    }
}

fn configured_manifest_public_key() -> Option<&'static str> {
    if let Some(env_key) = option_env!("MOYUBOX_UPDATE_PUBLIC_KEY") {
        let trimmed = env_key.trim();
        if !trimmed.is_empty() {
            return Some(trimmed);
        }
    }
    let fallback = DEFAULT_MANIFEST_PUBLIC_KEY_HEX.trim();
    if !fallback.is_empty() {
        Some(fallback)
    } else {
        None
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub has_update: bool,
    pub release_url: String,
    pub asset_name: Option<String>,
    pub download_url: Option<String>,
    pub asset_sha256: Option<String>,
    pub asset_size: Option<u64>,
    pub install_kind: String,
    pub notes_summary: String,
    #[serde(default)]
    pub notes_full: String,
    #[serde(default)]
    pub pub_date: Option<String>,
    #[serde(default)]
    pub source: String,
    #[serde(default)]
    pub manifest_verified: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PendingWhatsNew {
    pub version: String,
    #[serde(default)]
    pub pub_date: Option<String>,
    #[serde(default)]
    pub notes: String,
    #[serde(default)]
    pub release_url: Option<String>,
}

fn truncate_notes_full(raw: Option<&str>) -> String {
    let text = raw.unwrap_or("").trim();
    if text.is_empty() {
        return String::new();
    }
    text.chars().take(4096).collect()
}

pub fn should_prompt_whats_new(current_version: &str, last_seen_version: &str) -> bool {
    let seen = last_seen_version.trim().trim_start_matches(['v', 'V']);
    if seen.is_empty() {
        return true;
    }
    if parse_strict_semver(seen).is_none() {
        return true;
    }
    is_newer_version(current_version, seen)
}

fn pending_whats_new_path() -> PathBuf {
    crate::config::app_data_dir().join("pending_whats_new.json")
}

fn save_pending_whats_new(info: &UpdateInfo) {
    let notes = if !info.notes_full.trim().is_empty() {
        info.notes_full.trim().to_string()
    } else {
        info.notes_summary.trim().to_string()
    };
    if info.latest_version.trim().is_empty() || notes.is_empty() {
        return;
    }
    let payload = PendingWhatsNew {
        version: info.latest_version.trim().trim_start_matches(['v', 'V']).to_string(),
        pub_date: info.pub_date.clone(),
        notes,
        release_url: Some(info.release_url.clone()),
    };
    let path = pending_whats_new_path();
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    if let Ok(json) = serde_json::to_string_pretty(&payload) {
        let _ = std::fs::write(&path, json);
    }
}

pub fn load_pending_whats_new() -> Option<PendingWhatsNew> {
    let path = pending_whats_new_path();
    let raw = std::fs::read_to_string(&path).ok()?;
    let parsed: PendingWhatsNew = serde_json::from_str(&raw).ok()?;
    let cur = CURRENT_VERSION.trim().trim_start_matches(['v', 'V']);
    let ver = parsed.version.trim().trim_start_matches(['v', 'V']);
    if ver == cur && !parsed.notes.trim().is_empty() {
        Some(parsed)
    } else {
        None
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateProgressEvent {
    pub stage: String,
    pub message: String,
    pub info: Option<UpdateInfo>,
}

#[derive(Debug, Clone, Deserialize)]
struct SignedManifest {
    schema: u32,
    version: String,
    pub_date: String,
    channel: String,
    #[serde(default)]
    notes: String,
    assets: BTreeMap<String, ManifestAsset>,
    manifest_sig: String,
}

#[derive(Debug, Clone, Deserialize)]
struct ManifestAsset {
    name: String,
    url: String,
    size: u64,
    sha256: String,
}

#[derive(Debug, Serialize)]
struct CanonicalManifest<'a> {
    schema: u32,
    version: &'a str,
    pub_date: &'a str,
    channel: &'a str,
    notes: &'a str,
    assets: BTreeMap<&'a str, CanonicalManifestAsset<'a>>,
}

#[derive(Debug, Serialize)]
struct CanonicalManifestAsset<'a> {
    name: &'a str,
    url: &'a str,
    size: u64,
    sha256: String,
}

#[derive(Debug, Deserialize)]
struct GhRelease {
    tag_name: String,
    html_url: Option<String>,
    body: Option<String>,
    published_at: Option<String>,
    #[serde(default)]
    draft: bool,
    #[serde(default)]
    prerelease: bool,
    #[serde(default)]
    assets: Vec<GhAsset>,
}

#[derive(Debug, Deserialize)]
struct GhAsset {
    name: String,
    browser_download_url: String,
    size: Option<u64>,
    digest: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum UrlPurpose {
    Manifest,
    GitHubApi,
    AssetDownload,
    BrowserReleasePage,
}

pub fn parse_strict_semver(raw: &str) -> Option<(u64, u64, u64)> {
    let clean = raw.trim().trim_start_matches(['v', 'V']);
    if clean.is_empty() || clean.contains('-') || clean.contains('+') {
        return None;
    }
    let mut parts = clean.split('.');
    let major_s = parts.next()?;
    let minor_s = parts.next()?;
    let patch_s = parts.next()?;
    if parts.next().is_some() {
        return None;
    }
    if [major_s, minor_s, patch_s]
        .iter()
        .any(|s| s.is_empty() || !s.bytes().all(|b| b.is_ascii_digit()))
    {
        return None;
    }
    Some((
        major_s.parse::<u64>().ok()?,
        minor_s.parse::<u64>().ok()?,
        patch_s.parse::<u64>().ok()?,
    ))
}

pub fn is_newer_version(latest: &str, current: &str) -> bool {
    match (parse_strict_semver(latest), parse_strict_semver(current)) {
        (Some(l), Some(c)) => l > c,
        _ => false,
    }
}

fn extract_sha256(digest: &Option<String>) -> Option<String> {
    let raw = digest.as_deref()?.trim();
    let hex = raw
        .strip_prefix("sha256:")
        .unwrap_or(raw)
        .trim()
        .to_ascii_lowercase();
    if hex.len() == 64 && hex.bytes().all(|b| b.is_ascii_hexdigit()) {
        Some(hex)
    } else {
        None
    }
}

fn decode_hex_array<const N: usize>(hex: &str) -> Result<[u8; N], String> {
    let clean = hex.trim();
    if clean.len() != N * 2 {
        return Err(format!("十六进制长度不匹配，期望 {} 字节", N));
    }
    let mut out = [0u8; N];
    let bytes = clean.as_bytes();
    for i in 0..N {
        let hi = (bytes[i * 2] as char)
            .to_digit(16)
            .ok_or_else(|| "包含非法十六进制字符".to_string())?;
        let lo = (bytes[i * 2 + 1] as char)
            .to_digit(16)
            .ok_or_else(|| "包含非法十六进制字符".to_string())?;
        out[i] = ((hi << 4) | lo) as u8;
    }
    Ok(out)
}

fn canonical_manifest_json(manifest: &SignedManifest) -> Result<String, String> {
    let mut sorted_assets = BTreeMap::new();
    for (k, v) in &manifest.assets {
        sorted_assets.insert(
            k.as_str(),
            CanonicalManifestAsset {
                name: v.name.as_str(),
                url: v.url.as_str(),
                size: v.size,
                sha256: v.sha256.trim().to_ascii_lowercase(),
            },
        );
    }
    let canonical = CanonicalManifest {
        schema: manifest.schema,
        version: manifest.version.as_str(),
        pub_date: manifest.pub_date.as_str(),
        channel: manifest.channel.as_str(),
        notes: manifest.notes.as_str(),
        assets: sorted_assets,
    };
    serde_json::to_string(&canonical).map_err(|e| format!("序列化更新清单失败: {}", e))
}

fn verify_signed_manifest(manifest: &SignedManifest, pubkey_hex: &str) -> Result<(), String> {
    if manifest.schema != 1 {
        return Err(format!("不支持的更新清单版本: {}", manifest.schema));
    }
    if manifest.channel != "stable" {
        return Err(format!("非正式版更新渠道: {}", manifest.channel));
    }
    if parse_strict_semver(&manifest.version).is_none() {
        return Err("更新清单版本号格式非法".to_string());
    }
    let pk_bytes = decode_hex_array::<32>(pubkey_hex)
        .map_err(|_| "内置更新公钥格式非法".to_string())?;
    let sig_bytes = decode_hex_array::<64>(&manifest.manifest_sig)
        .map_err(|_| "更新清单签名格式非法".to_string())?;

    let verifying_key = VerifyingKey::from_bytes(&pk_bytes)
        .map_err(|_| "内置更新公钥无效".to_string())?;
    let signature = Signature::from_bytes(&sig_bytes);
    let canonical = canonical_manifest_json(manifest)?;

    verifying_key
        .verify_strict(canonical.as_bytes(), &signature)
        .map_err(|_| "更新清单签名验证失败，已中止更新".to_string())
}

fn sanitize_url_for_log(url: &str) -> String {
    url.split('?').next().unwrap_or(url).to_string()
}

fn parse_https_url(url: &str) -> Result<(String, u16, String), String> {
    let trimmed = url.trim();
    if trimmed.is_empty()
        || trimmed
            .bytes()
            .any(|b| b <= 0x20 || b == 0x7f)
    {
        return Err("更新地址包含非法字符".to_string());
    }
    let rest = trimmed
        .strip_prefix("https://")
        .ok_or_else(|| format!("仅允许 HTTPS 更新地址: {}", sanitize_url_for_log(trimmed)))?;

    let (authority, path_and_query) = match rest.find('/') {
        Some(idx) => (&rest[..idx], &rest[idx..]),
        None => (rest, "/"),
    };
    if authority.is_empty() || authority.contains('@') || authority.contains('\\') {
        return Err("更新地址主机名非法".to_string());
    }

    let (host_raw, port) = if let Some(colon) = authority.rfind(':') {
        let port_str = &authority[colon + 1..];
        let parsed = port_str
            .parse::<u16>()
            .map_err(|_| "更新地址端口非法".to_string())?;
        (&authority[..colon], parsed)
    } else {
        (authority, 443)
    };

    if port != 443 {
        return Err("仅允许标准 HTTPS 443 端口".to_string());
    }
    let host = host_raw.to_ascii_lowercase();
    if host.is_empty() || !host.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'-') {
        return Err("更新地址主机名格式非法".to_string());
    }
    if path_and_query.contains('#') {
        return Err("更新地址不允许包含片段标识".to_string());
    }

    Ok((host, port, path_and_query.to_string()))
}

fn validate_https_url(url: &str, purpose: UrlPurpose) -> Result<(String, u16, String), String> {
    let (host, port, path_and_query) = parse_https_url(url)?;
    let path_only = path_and_query
        .split('?')
        .next()
        .unwrap_or(&path_and_query);

    let allowed = match purpose {
        UrlPurpose::Manifest => {
            host == "moyu.wangchangyu.cn" && path_only == "/updates/latest.json"
        }
        UrlPurpose::GitHubApi => {
            host == "api.github.com"
                && path_only == "/repos/www654cc-pixel/kurocat-moyu/releases/latest"
        }
        UrlPurpose::AssetDownload => {
            (host == "moyu.wangchangyu.cn" && path_only.starts_with("/downloads/"))
                || (host == "github.com"
                    && path_only.starts_with("/www654cc-pixel/kurocat-moyu/releases/download/"))
                || host == "objects.githubusercontent.com"
                || host == "release-assets.githubusercontent.com"
        }
        UrlPurpose::BrowserReleasePage => {
            (host == "moyu.wangchangyu.cn"
                && (path_only == "/" || path_only.starts_with("/downloads/")))
                || (host == "github.com"
                    && path_only.starts_with("/www654cc-pixel/kurocat-moyu/releases"))
                || host == "objects.githubusercontent.com"
                || host == "release-assets.githubusercontent.com"
        }
    };

    if !allowed {
        return Err(format!(
            "更新地址不在受信任域名白名单内: {}",
            sanitize_url_for_log(url)
        ));
    }
    Ok((host, port, path_and_query))
}

fn resolve_redirect_url(current_host: &str, location: &str) -> Result<String, String> {
    let loc = location.trim();
    if loc.is_empty() {
        return Err("重定向响应缺少 Location 头".to_string());
    }
    if loc.starts_with("https://") {
        return Ok(loc.to_string());
    }
    if loc.starts_with('/') && !loc.starts_with("//") {
        return Ok(format!("https://{}{}", current_host, loc));
    }
    Err(format!(
        "拒绝不安全的重定向目标: {}",
        sanitize_url_for_log(loc)
    ))
}

#[allow(dead_code)]
fn max_download_size_bytes(expected_size: Option<u64>) -> u64 {
    match expected_size {
        Some(expected) if expected > 0 => expected
            .saturating_add(expected / 10)
            .saturating_add(1024 * 1024)
            .min(HARD_MAX_DOWNLOAD_BYTES),
        _ => HARD_MAX_DOWNLOAD_BYTES,
    }
}

fn detect_install_kind() -> &'static str {
    #[cfg(all(windows, feature = "win7", target_arch = "x86"))]
    {
        return "windows-win7-x86";
    }
    #[cfg(all(windows, feature = "win7", not(target_arch = "x86")))]
    {
        return "windows-win7";
    }
    #[cfg(all(windows, not(feature = "win7")))]
    {
        if let Ok(exe) = std::env::current_exe() {
            if let Some(dir) = exe.parent() {
                if dir.join("uninstall.exe").exists() {
                    return "windows-nsis";
                }
            }
        }
        return "windows-portable";
    }
    #[cfg(target_os = "macos")]
    {
        return "macos-app";
    }
    #[cfg(target_os = "linux")]
    {
        if cfg!(target_arch = "loongarch64") {
            return "linux-loongarch64-deb";
        }
        if cfg!(feature = "kylin-v10") {
            if cfg!(target_arch = "aarch64") {
                return "linux-kylin-v10-deb-arm64";
            }
            return "linux-kylin-v10-deb-amd64";
        }
        if cfg!(target_arch = "aarch64") {
            return "linux-deb-arm64";
        }
        return "linux-deb-amd64";
    }
    #[cfg(all(not(windows), not(target_os = "macos"), not(target_os = "linux")))]
    {
        return "manual";
    }
}

fn select_manifest_asset<'a>(
    assets: &'a BTreeMap<String, ManifestAsset>,
    install_kind: &str,
) -> Option<&'a ManifestAsset> {
    match install_kind {
        "windows-nsis" => assets
            .get("windows-nsis")
            .or_else(|| assets.get("windows-portable")),
        "windows-portable" => assets.get("windows-portable"),
        "macos-app" => assets.get("macos-universal"),
        _ => None,
    }
}

fn select_asset<'a>(assets: &'a [GhAsset], install_kind: &str) -> Option<&'a GhAsset> {
    let want_108 = cfg!(feature = "layout-108");
    match install_kind {
        "windows-nsis" => assets
            .iter()
            .find(|a| {
                let n = a.name.to_ascii_lowercase();
                n.ends_with("-setup.exe") && n.contains("x64") && (n.contains("108key") == want_108)
            })
            .or_else(|| {
                assets.iter().find(|a| {
                    let n = a.name.to_ascii_lowercase();
                    n.ends_with("-setup.exe") && n.contains("x64")
                })
            })
            .or_else(|| {
                assets
                    .iter()
                    .find(|a| a.name.to_ascii_lowercase().ends_with("-windows-x64.exe"))
            }),
        "windows-portable" => assets
            .iter()
            .find(|a| {
                let n = a.name.to_ascii_lowercase();
                n.ends_with("-windows-x64.exe") && (n.contains("108key") == want_108)
            })
            .or_else(|| {
                assets
                    .iter()
                    .find(|a| a.name.to_ascii_lowercase().ends_with("-windows-x64.exe"))
            })
            .or_else(|| {
                assets.iter().find(|a| {
                    let n = a.name.to_ascii_lowercase();
                    n.ends_with("-x64-portable.zip")
                        && !n.contains("win7")
                        && (n.contains("108key") == want_108)
                })
            })
            .or_else(|| {
                assets.iter().find(|a| {
                    let n = a.name.to_ascii_lowercase();
                    n.ends_with("-x64-portable.zip") && !n.contains("win7")
                })
            }),
        "windows-win7" => assets
            .iter()
            .find(|a| {
                let n = a.name.to_ascii_lowercase();
                n.contains("win7") && n.contains("x64") && n.ends_with(".zip")
            })
            .or_else(|| {
                assets.iter().find(|a| {
                    let n = a.name.to_ascii_lowercase();
                    n.contains("win7") && !n.contains("x86") && n.ends_with(".zip")
                })
            }),
        "windows-win7-x86" => assets.iter().find(|a| {
            let n = a.name.to_ascii_lowercase();
            n.contains("win7") && n.contains("x86") && n.ends_with(".zip")
        }),
        "macos-app" => assets
            .iter()
            .find(|a| a.name.to_ascii_lowercase().ends_with("-macos-universal.app.tar.gz"))
            .or_else(|| {
                assets
                    .iter()
                    .find(|a| a.name.to_ascii_lowercase().ends_with("-macos-universal.dmg"))
            }),
        "linux-loongarch64-deb" => assets
            .iter()
            .find(|a| {
                let n = a.name.to_ascii_lowercase();
                n.ends_with(".deb") && n.contains("loongarch64")
            })
            .or_else(|| {
                assets.iter().find(|a| {
                    let n = a.name.to_ascii_lowercase();
                    n.ends_with(".tar.gz") && n.contains("loongarch64")
                })
            }),
        "linux-kylin-v10-deb-arm64" => assets.iter().find(|a| {
            let n = a.name.to_ascii_lowercase();
            n.ends_with(".deb")
                && n.contains("kylin-v10")
                && (n.contains("arm64") || n.contains("aarch64"))
        }),
        "linux-kylin-v10-deb-amd64" => assets.iter().find(|a| {
            let n = a.name.to_ascii_lowercase();
            n.ends_with(".deb")
                && n.contains("kylin-v10")
                && (n.contains("amd64") || n.contains("x86_64"))
        }),
        "linux-deb-arm64" => assets
            .iter()
            .find(|a| {
                let n = a.name.to_ascii_lowercase();
                n.ends_with(".deb")
                    && !n.contains("kylin-v10")
                    && (n.contains("arm64") || n.contains("aarch64"))
            })
            .or_else(|| {
                assets.iter().find(|a| {
                    let n = a.name.to_ascii_lowercase();
                    n.ends_with(".appimage") && (n.contains("arm64") || n.contains("aarch64"))
                })
            }),
        "linux-deb-amd64" => assets
            .iter()
            .find(|a| {
                let n = a.name.to_ascii_lowercase();
                n.ends_with(".deb")
                    && !n.contains("kylin-v10")
                    && (n.contains("amd64") || n.contains("x86_64"))
            })
            .or_else(|| {
                assets.iter().find(|a| {
                    let n = a.name.to_ascii_lowercase();
                    n.ends_with(".appimage") && (n.contains("amd64") || n.contains("x86_64"))
                })
            }),
        _ => None,
    }
}

fn summarize_notes(body: Option<&str>) -> String {
    let Some(raw) = body else {
        return String::new();
    };
    raw.lines()
        .map(|l| l.trim())
        .filter(|l| !l.is_empty() && !l.starts_with('#'))
        .take(3)
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(180)
        .collect()
}

/// Compact pure-Rust FIPS 180-4 SHA-256 hasher (zero external crate/process dependency).
#[allow(dead_code)]
struct Sha256 {
    state: [u32; 8],
    buf: [u8; 64],
    buf_len: usize,
    total_bytes: u64,
}

impl Sha256 {
    const K: [u32; 64] = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4,
        0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe,
        0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f,
        0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
        0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc,
        0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
        0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116,
        0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
        0xc67178f2,
    ];

    fn new() -> Self {
        Self {
            state: [
                0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab,
                0x5be0cd19,
            ],
            buf: [0u8; 64],
            buf_len: 0,
            total_bytes: 0,
        }
    }

    fn compress(state: &mut [u32; 8], block: &[u8; 64]) {
        let mut w = [0u32; 64];
        for i in 0..16 {
            w[i] = u32::from_be_bytes([
                block[i * 4],
                block[i * 4 + 1],
                block[i * 4 + 2],
                block[i * 4 + 3],
            ]);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16]
                .wrapping_add(s0)
                .wrapping_add(w[i - 7])
                .wrapping_add(s1);
        }

        let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut h] = *state;
        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let ch = (e & f) ^ ((!e) & g);
            let t1 = h
                .wrapping_add(s1)
                .wrapping_add(ch)
                .wrapping_add(Self::K[i])
                .wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let t2 = s0.wrapping_add(maj);

            h = g;
            g = f;
            f = e;
            e = d.wrapping_add(t1);
            d = c;
            c = b;
            b = a;
            a = t1.wrapping_add(t2);
        }

        state[0] = state[0].wrapping_add(a);
        state[1] = state[1].wrapping_add(b);
        state[2] = state[2].wrapping_add(c);
        state[3] = state[3].wrapping_add(d);
        state[4] = state[4].wrapping_add(e);
        state[5] = state[5].wrapping_add(f);
        state[6] = state[6].wrapping_add(g);
        state[7] = state[7].wrapping_add(h);
    }

    fn update(&mut self, mut data: &[u8]) {
        self.total_bytes = self.total_bytes.wrapping_add(data.len() as u64);
        if self.buf_len > 0 {
            let take = (64 - self.buf_len).min(data.len());
            self.buf[self.buf_len..self.buf_len + take].copy_from_slice(&data[..take]);
            self.buf_len += take;
            data = &data[take..];
            if self.buf_len == 64 {
                let block = self.buf;
                Self::compress(&mut self.state, &block);
                self.buf_len = 0;
            }
        }
        while data.len() >= 64 {
            let mut block = [0u8; 64];
            block.copy_from_slice(&data[..64]);
            Self::compress(&mut self.state, &block);
            data = &data[64..];
        }
        if !data.is_empty() {
            self.buf[..data.len()].copy_from_slice(data);
            self.buf_len = data.len();
        }
    }

    fn finish_hex(mut self) -> String {
        let bit_len = self.total_bytes.wrapping_mul(8);
        self.buf[self.buf_len] = 0x80;
        self.buf_len += 1;
        if self.buf_len > 56 {
            self.buf[self.buf_len..64].fill(0);
            let block = self.buf;
            Self::compress(&mut self.state, &block);
            self.buf_len = 0;
        }
        self.buf[self.buf_len..56].fill(0);
        self.buf[56..64].copy_from_slice(&bit_len.to_be_bytes());
        let block = self.buf;
        Self::compress(&mut self.state, &block);

        let mut out = String::with_capacity(64);
        for word in self.state {
            use std::fmt::Write;
            let _ = write!(&mut out, "{:08x}", word);
        }
        out
    }
}

#[cfg(any(target_os = "macos", test))]
fn sha256_file(path: &Path) -> Result<(String, u64), String> {
    use std::io::Read;
    let mut file =
        std::fs::File::open(path).map_err(|e| format!("打开下载文件校验失败: {}", e))?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 64 * 1024];
    let mut total: u64 = 0;
    loop {
        let n = file
            .read(&mut buf)
            .map_err(|e| format!("读取下载文件校验失败: {}", e))?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
        total = total.saturating_add(n as u64);
    }
    Ok((hasher.finish_hex(), total))
}

#[cfg(windows)]
mod winhttp_client {
    use super::{resolve_redirect_url, validate_https_url, UrlPurpose, MAX_REDIRECT_HOPS};
    use std::ffi::c_void;
    use std::ptr::{null, null_mut};
    use windows_sys::Win32::Foundation::{GetLastError, ERROR_INSUFFICIENT_BUFFER};
    use windows_sys::Win32::Networking::WinHttp::{
        WinHttpCloseHandle, WinHttpConnect, WinHttpOpen, WinHttpOpenRequest,
        WinHttpQueryDataAvailable, WinHttpQueryHeaders, WinHttpReadData, WinHttpReceiveResponse,
        WinHttpSendRequest, WinHttpSetOption, WinHttpSetTimeouts,
        WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, WINHTTP_ACCESS_TYPE_DEFAULT_PROXY, WINHTTP_FLAG_SECURE,
        WINHTTP_FLAG_SECURE_PROTOCOL_TLS1_2, WINHTTP_FLAG_SECURE_PROTOCOL_TLS1_3,
        WINHTTP_OPTION_REDIRECT_POLICY, WINHTTP_OPTION_REDIRECT_POLICY_NEVER,
        WINHTTP_OPTION_SECURE_PROTOCOLS, WINHTTP_QUERY_FLAG_NUMBER, WINHTTP_QUERY_LOCATION,
        WINHTTP_QUERY_STATUS_CODE,
    };

    struct Handle(*mut c_void);

    impl Drop for Handle {
        fn drop(&mut self) {
            if !self.0.is_null() {
                unsafe {
                    let _ = WinHttpCloseHandle(self.0);
                }
            }
        }
    }

    fn to_wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    fn query_location_header(request: *mut c_void) -> Result<String, String> {
        let mut size_bytes: u32 = 0;
        let ok = unsafe {
            WinHttpQueryHeaders(
                request,
                WINHTTP_QUERY_LOCATION,
                null(),
                null_mut(),
                &mut size_bytes,
                null_mut(),
            )
        };
        if ok != 0 || size_bytes == 0 {
            return Err("重定向响应缺少 Location 头".to_string());
        }
        let err = unsafe { GetLastError() };
        if err != ERROR_INSUFFICIENT_BUFFER {
            return Err(format!("读取重定向 Location 头失败 (错误码 {})", err));
        }
        let mut buf = vec![0u16; (size_bytes as usize / 2) + 2];
        let mut actual_bytes = (buf.len() * 2) as u32;
        let ok2 = unsafe {
            WinHttpQueryHeaders(
                request,
                WINHTTP_QUERY_LOCATION,
                null(),
                buf.as_mut_ptr() as *mut c_void,
                &mut actual_bytes,
                null_mut(),
            )
        };
        if ok2 == 0 {
            let err2 = unsafe { GetLastError() };
            return Err(format!("读取重定向目标地址失败 (错误码 {})", err2));
        }
        let len_u16 = (actual_bytes as usize / 2).min(buf.len());
        let slice = &buf[..len_u16];
        let trimmed_len = slice.iter().position(|&c| c == 0).unwrap_or(slice.len());
        Ok(String::from_utf16_lossy(&slice[..trimmed_len]))
    }

    /// Performs a native WinHTTP HTTPS-only GET request with manual redirect validation
    /// against the domain/path allowlist on every hop.
    pub fn get_stream(
        initial_url: &str,
        purpose: UrlPurpose,
        user_agent: &str,
        extra_headers: Option<&str>,
        receive_timeout_ms: i32,
        mut on_chunk: impl FnMut(&[u8]) -> Result<(), String>,
    ) -> Result<(), String> {
        let ua_w = to_wide(user_agent);

        let session_raw = unsafe {
            let h = WinHttpOpen(
                ua_w.as_ptr(),
                WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
                null(),
                null(),
                0,
            );
            if !h.is_null() {
                h
            } else {
                WinHttpOpen(
                    ua_w.as_ptr(),
                    WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,
                    null(),
                    null(),
                    0,
                )
            }
        };
        if session_raw.is_null() {
            let err = unsafe { GetLastError() };
            return Err(format!("初始化 WinHTTP 会话失败 (错误码 {})", err));
        }
        let session = Handle(session_raw);

        unsafe {
            let _ = WinHttpSetTimeouts(session.0, 15_000, 15_000, 30_000, receive_timeout_ms);
            let mut protocols =
                WINHTTP_FLAG_SECURE_PROTOCOL_TLS1_2 | WINHTTP_FLAG_SECURE_PROTOCOL_TLS1_3;
            if WinHttpSetOption(
                session.0,
                WINHTTP_OPTION_SECURE_PROTOCOLS,
                &protocols as *const u32 as *const c_void,
                std::mem::size_of::<u32>() as u32,
            ) == 0
            {
                protocols = WINHTTP_FLAG_SECURE_PROTOCOL_TLS1_2;
                let _ = WinHttpSetOption(
                    session.0,
                    WINHTTP_OPTION_SECURE_PROTOCOLS,
                    &protocols as *const u32 as *const c_void,
                    std::mem::size_of::<u32>() as u32,
                );
            }
        }

        let mut current_url = initial_url.to_string();
        for hop in 0..=MAX_REDIRECT_HOPS {
            let (host, port, path) = validate_https_url(&current_url, purpose)?;
            let host_w = to_wide(&host);
            let connect_raw = unsafe { WinHttpConnect(session.0, host_w.as_ptr(), port, 0) };
            if connect_raw.is_null() {
                let err = unsafe { GetLastError() };
                return Err(format!("连接更新服务器失败 (错误码 {})", err));
            }
            let connect = Handle(connect_raw);

            let verb_w = to_wide("GET");
            let path_w = to_wide(&path);
            let req_raw = unsafe {
                WinHttpOpenRequest(
                    connect.0,
                    verb_w.as_ptr(),
                    path_w.as_ptr(),
                    null(),
                    null(),
                    null(),
                    WINHTTP_FLAG_SECURE,
                )
            };
            if req_raw.is_null() {
                let err = unsafe { GetLastError() };
                return Err(format!("创建更新请求失败 (错误码 {})", err));
            }
            let request = Handle(req_raw);

            // Disable automatic redirects so every Location target is validated against the HTTPS allowlist.
            let redirect_policy: u32 = WINHTTP_OPTION_REDIRECT_POLICY_NEVER;
            if unsafe {
                WinHttpSetOption(
                    request.0,
                    WINHTTP_OPTION_REDIRECT_POLICY,
                    &redirect_policy as *const u32 as *const c_void,
                    std::mem::size_of::<u32>() as u32,
                )
            } == 0
            {
                let err = unsafe { GetLastError() };
                return Err(format!("设置重定向安全策略失败 (错误码 {})", err));
            }

            let headers_w = if hop == 0 {
                extra_headers.map(to_wide)
            } else {
                None
            };
            let (hdr_ptr, hdr_len) = match &headers_w {
                Some(buf) => (buf.as_ptr(), (buf.len().saturating_sub(1)) as u32),
                None => (null(), 0),
            };

            let sent = unsafe { WinHttpSendRequest(request.0, hdr_ptr, hdr_len, null(), 0, 0, 0) };
            if sent == 0 {
                let err = unsafe { GetLastError() };
                return Err(format!("连接更新服务器失败，请检查网络或代理 (错误码 {})", err));
            }

            let received = unsafe { WinHttpReceiveResponse(request.0, null_mut()) };
            if received == 0 {
                let err = unsafe { GetLastError() };
                return Err(format!("等待更新服务器响应失败，请检查网络或代理 (错误码 {})", err));
            }

            let mut status_code: u32 = 0;
            let mut status_size = std::mem::size_of::<u32>() as u32;
            let got_status = unsafe {
                WinHttpQueryHeaders(
                    request.0,
                    WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
                    null(),
                    &mut status_code as *mut u32 as *mut c_void,
                    &mut status_size,
                    null_mut(),
                )
            };
            if got_status == 0 {
                let err = unsafe { GetLastError() };
                return Err(format!("读取 HTTP 状态码失败 (错误码 {})", err));
            }

            if matches!(status_code, 301 | 302 | 303 | 307 | 308) {
                if hop == MAX_REDIRECT_HOPS {
                    return Err("更新地址重定向次数过多".to_string());
                }
                let loc = query_location_header(request.0)?;
                current_url = resolve_redirect_url(&host, &loc)?;
                continue;
            }

            if !(200..=299).contains(&status_code) {
                return Err(format!("服务器返回 HTTP {}", status_code));
            }

            let mut buf = vec![0u8; 32 * 1024];
            loop {
                let mut available: u32 = 0;
                if unsafe { WinHttpQueryDataAvailable(request.0, &mut available) } == 0 {
                    let err = unsafe { GetLastError() };
                    return Err(format!("读取网络数据流失败 (错误码 {})", err));
                }
                if available == 0 {
                    break;
                }
                let mut remaining = available as usize;
                while remaining > 0 {
                    let to_read = remaining.min(buf.len()) as u32;
                    let mut bytes_read: u32 = 0;
                    if unsafe {
                        WinHttpReadData(
                            request.0,
                            buf.as_mut_ptr() as *mut c_void,
                            to_read,
                            &mut bytes_read,
                        )
                    } == 0
                    {
                        let err = unsafe { GetLastError() };
                        return Err(format!("读取响应内容失败 (错误码 {})", err));
                    }
                    if bytes_read == 0 {
                        break;
                    }
                    on_chunk(&buf[..bytes_read as usize])?;
                    remaining = remaining.saturating_sub(bytes_read as usize);
                }
            }
            return Ok(());
        }

        Err("更新请求重定向超限".to_string())
    }
}

#[cfg(not(windows))]
fn parse_location_from_headers(raw_headers: &str) -> Option<String> {
    for line in raw_headers.lines() {
        if let Some((name, value)) = line.split_once(':') {
            if name.trim().eq_ignore_ascii_case("location") {
                let v = value.trim();
                if !v.is_empty() {
                    return Some(v.to_string());
                }
            }
        }
    }
    None
}

#[cfg(not(windows))]
fn unique_temp_token() -> String {
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    format!("{}-{}", std::process::id(), nanos)
}

#[cfg(not(windows))]
fn curl_fetch_to_file(
    initial_url: &str,
    purpose: UrlPurpose,
    accept: Option<&str>,
    connect_secs: &str,
    max_secs: &str,
    dest_file: &Path,
    max_bytes: u64,
) -> Result<(), String> {
    use std::process::Command;

    let curl_bin = if cfg!(target_os = "macos") {
        "/usr/bin/curl"
    } else {
        "curl"
    };

    let header_file = std::env::temp_dir().join(format!(
        "moyubox-curl-hdr-{}.txt",
        unique_temp_token()
    ));

    let mut current_url = initial_url.to_string();
    let result = (|| -> Result<(), String> {
        for hop in 0..=MAX_REDIRECT_HOPS {
            let (host, _, _) = validate_https_url(&current_url, purpose)?;
            let _ = std::fs::remove_file(&header_file);
            let _ = std::fs::remove_file(dest_file);

            let mut cmd = Command::new(curl_bin);
            cmd.args([
                "-sS",
                "--proto",
                "=https",
                "--tlsv1.2",
                "--connect-timeout",
                connect_secs,
                "--max-time",
                max_secs,
                "--max-filesize",
                &max_bytes.to_string(),
                "-H",
                &format!("User-Agent: MoyuBox/{}", CURRENT_VERSION),
                "-H",
                "Cache-Control: no-cache",
                "-D",
                header_file
                    .to_str()
                    .ok_or_else(|| "临时头文件路径无效".to_string())?,
                "-o",
                dest_file
                    .to_str()
                    .ok_or_else(|| "临时输出文件路径无效".to_string())?,
                "-w",
                "%{http_code}",
            ]);
            if hop == 0 {
                if let Some(acc) = accept {
                    cmd.args(["-H", acc]);
                }
            }
            cmd.arg("--").arg(&current_url);

            let output = cmd
                .output()
                .map_err(|e| format!("无法调用 curl 连接更新服务器: {}", e))?;
            if !output.status.success() {
                let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
                return Err(if stderr.is_empty() {
                    "连接更新服务器失败，请检查网络或代理".to_string()
                } else {
                    format!("更新网络请求失败: {}", stderr)
                });
            }

            let status_code = String::from_utf8_lossy(&output.stdout)
                .trim()
                .parse::<u16>()
                .unwrap_or(0);

            if matches!(status_code, 301 | 302 | 303 | 307 | 308) {
                if hop == MAX_REDIRECT_HOPS {
                    return Err("更新地址重定向次数过多".to_string());
                }
                let raw_hdr = std::fs::read_to_string(&header_file).unwrap_or_default();
                let loc = parse_location_from_headers(&raw_hdr)
                    .ok_or_else(|| "重定向响应缺少 Location 头".to_string())?;
                current_url = resolve_redirect_url(&host, &loc)?;
                continue;
            }

            if !(200..=299).contains(&status_code) {
                return Err(format!("服务器返回 HTTP {}", status_code));
            }

            let meta = std::fs::metadata(dest_file)
                .map_err(|e| format!("读取下载响应失败: {}", e))?;
            if meta.len() > max_bytes {
                return Err("更新服务器响应体积超过安全上限".to_string());
            }
            return Ok(());
        }
        Err("更新请求重定向超限".to_string())
    })();

    let _ = std::fs::remove_file(&header_file);
    if result.is_err() {
        let _ = std::fs::remove_file(dest_file);
    }
    result
}

#[cfg(windows)]
fn fetch_json_from_url(
    url: &str,
    purpose: UrlPurpose,
    accept: Option<&str>,
    timeout_ms: i32,
) -> Result<String, String> {
    let ua = format!("MoyuBox/{}", CURRENT_VERSION);
    let extra_hdr = accept.map(|a| format!("{}\r\n", a.trim()));
    let mut body = Vec::with_capacity(8192);
    winhttp_client::get_stream(url, purpose, &ua, extra_hdr.as_deref(), timeout_ms, |chunk| {
        if body.len() + chunk.len() > MAX_JSON_RESPONSE_BYTES {
            return Err("更新接口响应过大".to_string());
        }
        body.extend_from_slice(chunk);
        Ok(())
    })?;

    let text = String::from_utf8_lossy(&body).trim().to_string();
    if text.is_empty() {
        return Err("更新接口返回空响应".to_string());
    }
    Ok(text)
}

#[cfg(not(windows))]
fn fetch_json_from_url(
    url: &str,
    purpose: UrlPurpose,
    accept: Option<&str>,
    _timeout_ms: i32,
) -> Result<String, String> {
    let body_file = std::env::temp_dir().join(format!(
        "moyubox-update-json-{}.json",
        unique_temp_token()
    ));
    let res = curl_fetch_to_file(
        url,
        purpose,
        accept,
        "10",
        "20",
        &body_file,
        MAX_JSON_RESPONSE_BYTES as u64,
    );
    if let Err(e) = res {
        return Err(e);
    }
    let read_res = std::fs::read_to_string(&body_file)
        .map_err(|e| format!("读取更新接口响应失败: {}", e));
    let _ = std::fs::remove_file(&body_file);
    let text = read_res?;
    let trimmed = text.trim().to_string();
    if trimmed.is_empty() {
        return Err("更新接口返回空响应".to_string());
    }
    Ok(trimmed)
}

fn fetch_self_hosted_update(pubkey_hex: &str) -> Result<Option<UpdateInfo>, String> {
    let raw_json = match fetch_json_from_url(
        MANIFEST_URL,
        UrlPurpose::Manifest,
        Some("Accept: application/json"),
        12_000,
    ) {
        Ok(text) => text,
        // Network / HTTP failure on self-hosted manifest falls back to GitHub Releases.
        Err(_) => return Ok(None),
    };

    let manifest: SignedManifest = serde_json::from_str(&raw_json)
        .map_err(|e| format!("解析签名更新清单失败: {}", e))?;

    // Fail closed if the fetched manifest has an invalid or tampered Ed25519 signature.
    verify_signed_manifest(&manifest, pubkey_hex)?;

    let latest_clean = manifest
        .version
        .trim()
        .trim_start_matches(['v', 'V'])
        .to_string();
    let has_update = is_newer_version(&latest_clean, CURRENT_VERSION);
    let install_kind = detect_install_kind();
    let asset = select_manifest_asset(&manifest.assets, install_kind);

    let (asset_name, download_url, asset_sha256, asset_size) = if let Some(a) = asset {
        validate_https_url(&a.url, UrlPurpose::AssetDownload)?;
        let sha = extract_sha256(&Some(a.sha256.clone()))
            .ok_or_else(|| "更新清单缺少有效的 SHA-256 校验值".to_string())?;
        (
            Some(a.name.clone()),
            Some(a.url.clone()),
            Some(sha),
            Some(a.size),
        )
    } else {
        (None, None, None, None)
    };

    Ok(Some(UpdateInfo {
        current_version: CURRENT_VERSION.to_string(),
        latest_version: latest_clean,
        has_update,
        release_url: SELF_HOSTED_DOWNLOADS_PAGE.to_string(),
        asset_name,
        download_url,
        asset_sha256,
        asset_size,
        install_kind: install_kind.to_string(),
        notes_summary: summarize_notes(Some(manifest.notes.as_str())),
        notes_full: truncate_notes_full(Some(manifest.notes.as_str())),
        pub_date: if manifest.pub_date.trim().is_empty() {
            None
        } else {
            Some(manifest.pub_date.trim().to_string())
        },
        source: "self-hosted".to_string(),
        manifest_verified: true,
    }))
}

fn fetch_github_update() -> Result<UpdateInfo, String> {
    let raw_json = fetch_json_from_url(
        REPO_API_LATEST,
        UrlPurpose::GitHubApi,
        Some("Accept: application/vnd.github+json"),
        20_000,
    )?;
    let rel: GhRelease =
        serde_json::from_str(&raw_json).map_err(|e| format!("解析最新版本信息失败: {}", e))?;

    if rel.draft || rel.prerelease {
        return Err("最新版本为草稿或预发布版本，已忽略".to_string());
    }

    let latest_clean = rel
        .tag_name
        .trim()
        .trim_start_matches(['v', 'V'])
        .to_string();
    if parse_strict_semver(&latest_clean).is_none() {
        return Err("发布版本号非正式版格式，已忽略".to_string());
    }

    let has_update = is_newer_version(&latest_clean, CURRENT_VERSION);
    let install_kind = detect_install_kind();
    let asset = select_asset(&rel.assets, install_kind);

    let safe_release_url = rel
        .html_url
        .as_deref()
        .filter(|u| validate_https_url(u, UrlPurpose::BrowserReleasePage).is_ok())
        .unwrap_or(REPO_RELEASES_PAGE)
        .to_string();

    let safe_download_url = asset
        .map(|a| a.browser_download_url.as_str())
        .filter(|u| validate_https_url(u, UrlPurpose::AssetDownload).is_ok())
        .map(|u| u.to_string());

    Ok(UpdateInfo {
        current_version: CURRENT_VERSION.to_string(),
        latest_version: latest_clean,
        has_update,
        release_url: safe_release_url,
        asset_name: asset.map(|a| a.name.clone()),
        download_url: safe_download_url,
        asset_sha256: asset.and_then(|a| extract_sha256(&a.digest)),
        asset_size: asset.and_then(|a| a.size),
        install_kind: install_kind.to_string(),
        notes_summary: summarize_notes(rel.body.as_deref()),
        notes_full: truncate_notes_full(rel.body.as_deref()),
        pub_date: rel.published_at,
        source: "github".to_string(),
        manifest_verified: false,
    })
}

pub fn check_latest_update() -> Result<UpdateInfo, String> {
    let info = if let Some(pubkey_hex) = configured_manifest_public_key() {
        match fetch_self_hosted_update(pubkey_hex)? {
            Some(verified) => verified,
            None => fetch_github_update()?,
        }
    } else {
        fetch_github_update()?
    };

    store_cached_update_info(&info);
    Ok(info)
}

fn emit_progress(
    app: &AppHandle,
    stage: &str,
    message: impl Into<String>,
    info: Option<UpdateInfo>,
) {
    let _ = app.emit(
        "kuro-update-status",
        UpdateProgressEvent {
            stage: stage.to_string(),
            message: message.into(),
            info,
        },
    );
}

pub fn open_url_in_browser(url: &str) -> Result<(), String> {
    validate_https_url(url, UrlPurpose::BrowserReleasePage)?;

    #[cfg(windows)]
    {
        use std::ptr::{null, null_mut};
        use windows_sys::Win32::UI::Shell::ShellExecuteW;
        use windows_sys::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

        let op: Vec<u16> = "open\0".encode_utf16().collect();
        let target: Vec<u16> = url.encode_utf16().chain(std::iter::once(0)).collect();
        unsafe {
            ShellExecuteW(
                null_mut(),
                op.as_ptr(),
                target.as_ptr(),
                null(),
                null(),
                SW_SHOWNORMAL,
            );
        }
    }
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("/usr/bin/open")
            .arg("--")
            .arg(url)
            .spawn();
    }
    #[cfg(target_os = "linux")]
    {
        let _ = std::process::Command::new("xdg-open").arg(url).spawn();
    }
    Ok(())
}

#[cfg(windows)]
fn download_and_verify_windows(
    url: &str,
    dest: &PathBuf,
    expected_sha256: &str,
    expected_size: Option<u64>,
) -> Result<(), String> {
    use std::io::Write;

    let expected_clean = extract_sha256(&Some(expected_sha256.to_string()))
        .ok_or_else(|| "更新包缺少有效的 SHA-256 校验值，已拒绝自动安装".to_string())?;
    let max_bytes = max_download_size_bytes(expected_size);

    let part_path = dest.with_extension("part");
    let _ = std::fs::remove_file(&part_path);
    let mut file = std::fs::File::create(&part_path)
        .map_err(|e| format!("无法创建下载临时文件: {}", e))?;

    let ua = format!("MoyuBox/{}", CURRENT_VERSION);
    let mut hasher = Sha256::new();
    let mut total_bytes: u64 = 0;

    let download_res = winhttp_client::get_stream(
        url,
        UrlPurpose::AssetDownload,
        &ua,
        None,
        180_000,
        |chunk| {
            total_bytes = total_bytes.saturating_add(chunk.len() as u64);
            if total_bytes > max_bytes {
                return Err("下载文件体积超过安全上限，已中止".to_string());
            }
            file.write_all(chunk)
                .map_err(|e| format!("写入安装包失败: {}", e))?;
            hasher.update(chunk);
            Ok(())
        },
    );

    drop(file);
    if let Err(err) = download_res {
        let _ = std::fs::remove_file(&part_path);
        return Err(err);
    }

    if total_bytes < MIN_BINARY_DOWNLOAD_BYTES {
        let _ = std::fs::remove_file(&part_path);
        return Err("下载文件不完整".to_string());
    }

    let actual = hasher.finish_hex();
    if actual != expected_clean {
        let _ = std::fs::remove_file(&part_path);
        return Err("安装包 SHA-256 校验未通过，已自动删除".to_string());
    }

    let _ = std::fs::remove_file(dest);
    std::fs::rename(&part_path, dest).map_err(|e| {
        let _ = std::fs::remove_file(&part_path);
        format!("保存安装包失败: {}", e)
    })?;
    Ok(())
}

/// Launches a Windows installer or newly-replaced binary detached from our kill-on-close
/// Job Object (`CREATE_BREAKAWAY_FROM_JOB`) so it survives when the current MoyuBox exits.
#[cfg(windows)]
fn spawn_detached_windows<S: AsRef<std::ffi::OsStr>>(
    program: &Path,
    args: &[S],
) -> std::io::Result<std::process::Child> {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    const CREATE_BREAKAWAY_FROM_JOB: u32 = 0x0100_0000;

    if crate::win_has_kill_on_close_job() {
        let mut detached = Command::new(program);
        detached
            .args(args)
            .creation_flags(CREATE_BREAKAWAY_FROM_JOB);
        match detached.spawn() {
            Ok(child) => return Ok(child),
            Err(e) if e.kind() == std::io::ErrorKind::PermissionDenied => {}
            Err(e) => return Err(e),
        }
    }
    let mut normal = Command::new(program);
    normal.args(args);
    normal.spawn()
}

#[cfg(windows)]
fn install_windows_update(app: &AppHandle, info: &UpdateInfo) -> Result<(), String> {
    if info.install_kind == "windows-win7"
        || info.install_kind == "windows-win7-x86"
        || info
            .asset_name
            .as_deref()
            .map(|n| n.to_ascii_lowercase().ends_with(".zip"))
            .unwrap_or(false)
    {
        let target_url = info.download_url.as_deref().unwrap_or(&info.release_url);
        open_url_in_browser(target_url)?;
        let package_label = if info.install_kind == "windows-win7"
            || info.install_kind == "windows-win7-x86"
        {
            "Win7 兼容整合包"
        } else {
            "Windows 便携版 ZIP"
        };
        emit_progress(
            app,
            "up_to_date",
            format!(
                "已在浏览器打开 v{} {}下载页，请解压后替换旧版文件",
                info.latest_version, package_label
            ),
            Some(info.clone()),
        );
        return Ok(());
    }

    let url = info
        .download_url
        .as_deref()
        .ok_or_else(|| "未找到匹配的 Windows 更新包".to_string())?;
    validate_https_url(url, UrlPurpose::AssetDownload)?;

    let expected_sha = info.asset_sha256.as_deref().ok_or_else(|| {
        "当前版本缺少 SHA-256 校验信息，为保障安全请前往发布页手动下载".to_string()
    })?;

    let asset_name = info
        .asset_name
        .as_deref()
        .unwrap_or("MoyuBox-update.exe");

    emit_progress(
        app,
        "downloading",
        format!("正在下载 v{}...", info.latest_version),
        Some(info.clone()),
    );

    let temp_dir = std::env::temp_dir().join(format!("moyubox-updates-{}", std::process::id()));
    std::fs::create_dir_all(&temp_dir).map_err(|e| format!("无法创建临时目录: {}", e))?;
    let safe_name = asset_name.replace(['\\', '/', ':', '*', '?', '"', '<', '>', '|'], "_");
    let target_file = temp_dir.join(safe_name);

    download_and_verify_windows(url, &target_file, expected_sha, info.asset_size)?;

    emit_progress(
        app,
        "installing",
        format!("校验通过，正在安装 v{} 并重启...", info.latest_version),
        Some(info.clone()),
    );

    let is_setup_installer = asset_name.to_ascii_lowercase().ends_with("-setup.exe");

    if is_setup_installer {
        spawn_detached_windows(&target_file, &["/P", "/R", "/UPDATE"])
            .map_err(|e| format!("启动安装程序失败: {}", e))?;
    } else {
        let current_exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let pid = std::process::id();
        let old_exe = current_exe.with_extension("exe.old");
        let _ = std::fs::remove_file(&old_exe);

        std::fs::rename(&current_exe, &old_exe)
            .map_err(|e| format!("备份旧版本程序失败: {}", e))?;

        if let Err(e) = std::fs::copy(&target_file, &current_exe) {
            let _ = std::fs::rename(&old_exe, &current_exe);
            return Err(format!("替换新版本程序失败: {}", e));
        }
        let _ = std::fs::remove_file(&target_file);

        let pid_str = pid.to_string();
        let old_exe_str = old_exe.to_string_lossy().into_owned();
        if let Err(e) = spawn_detached_windows(
            &current_exe,
            &[
                "--wait-pid",
                pid_str.as_str(),
                "--cleanup-old-exe",
                old_exe_str.as_str(),
            ],
        ) {
            let _ = std::fs::remove_file(&current_exe);
            let _ = std::fs::rename(&old_exe, &current_exe);
            return Err(format!("启动新版本程序失败: {}", e));
        }
    }

    crate::input_hook::set_hooks_paused(true);
    crate::shutdown_pet_windows();

    let app_clone = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(80));
        app_clone.exit(0);
    });

    Ok(())
}

#[cfg(any(target_os = "macos", test))]
fn validate_tar_entries(listing: &str) -> Result<(), String> {
    let mut saw_app_entry = false;
    for raw_line in listing.lines() {
        let entry = raw_line.trim();
        if entry.is_empty() {
            continue;
        }
        if entry.starts_with('/') || entry.starts_with('\\') || entry.contains('\0') {
            return Err("更新压缩包包含非法绝对路径，已中止解压".to_string());
        }
        for comp in entry.split(['/', '\\']) {
            if comp == ".." {
                return Err("更新压缩包包含路径穿越条目，已中止解压".to_string());
            }
        }
        let top = entry.trim_start_matches("./").split('/').next().unwrap_or("");
        if top.ends_with(".app") {
            saw_app_entry = true;
        } else if !top.is_empty() && top != "." {
            return Err("更新压缩包包含非应用目录的意外文件，已中止解压".to_string());
        }
    }
    if !saw_app_entry {
        return Err("更新压缩包内未找到有效的 .app 目录".to_string());
    }
    Ok(())
}

#[cfg(target_os = "macos")]
fn find_current_macos_app_bundle() -> Option<PathBuf> {
    let exe = std::env::current_exe().ok()?;
    for ancestor in exe.ancestors() {
        if ancestor.extension().and_then(|s| s.to_str()) == Some("app") {
            return Some(ancestor.to_path_buf());
        }
    }
    None
}

#[cfg(target_os = "macos")]
fn extract_stable_codesign_requirement(app_bundle: &Path) -> Option<String> {
    use std::process::Command;

    if !app_bundle.is_dir() {
        return None;
    }
    let out = Command::new("/usr/bin/codesign")
        .args(["-d", "-r-", app_bundle.to_str()?])
        .output()
        .ok()?;
    let combined = format!(
        "{}\n{}",
        String::from_utf8_lossy(&out.stdout),
        String::from_utf8_lossy(&out.stderr)
    );
    for line in combined.lines() {
        if let Some(idx) = line.find("designated => ") {
            let req = line[idx + "designated => ".len()..].trim();
            if !req.is_empty()
                && !req.contains("cdhash")
                && (req.contains("certificate leaf") || req.contains("anchor apple"))
            {
                return Some(req.to_string());
            }
        }
    }
    None
}

#[cfg(any(target_os = "macos", test))]
fn format_inline_codesign_requirement(req: &str) -> String {
    let trimmed = req.trim();
    if trimmed.starts_with('=') {
        trimmed.to_string()
    } else {
        format!("={}", trimmed)
    }
}

#[cfg(any(target_os = "macos", test))]
fn format_macos_download_progress(
    version: &str,
    downloaded: u64,
    expected_size: Option<u64>,
) -> String {
    match expected_size {
        Some(total) if total > 0 && downloaded > 0 => {
            let clamped = downloaded.min(total);
            let pct = ((clamped as u128) * 100 / (total as u128)) as u64;
            let dl_mb = clamped as f64 / (1024.0 * 1024.0);
            let tot_mb = total as f64 / (1024.0 * 1024.0);
            format!(
                "正在下载 macOS v{}... {}% ({:.1}/{:.1} MB)",
                version, pct, dl_mb, tot_mb
            )
        }
        _ if downloaded > 0 => {
            let dl_mb = downloaded as f64 / (1024.0 * 1024.0);
            format!("正在下载 macOS v{}... {:.1} MB", version, dl_mb)
        }
        _ => format!("正在下载 macOS v{}...", version),
    }
}

#[cfg(target_os = "macos")]
fn verify_macos_bundle_signature(new_app: &Path, current_app: &Path) -> Result<(), String> {
    use std::process::Command;

    let new_app_str = new_app
        .to_str()
        .ok_or_else(|| "新版本应用路径无效".to_string())?;

    let verify = Command::new("/usr/bin/codesign")
        .args(["--verify", "--deep", "--strict", "--all-architectures", new_app_str])
        .output()
        .map_err(|e| format!("无法执行代码签名校验: {}", e))?;
    if !verify.status.success() {
        return Err("新版本应用代码签名校验未通过，已中止安装".to_string());
    }

    if let Some(req) = extract_stable_codesign_requirement(current_app) {
        let inline_req = format_inline_codesign_requirement(&req);
        let req_check = Command::new("/usr/bin/codesign")
            .args([
                "--verify",
                "--strict",
                "--all-architectures",
                "-R",
                &inline_req,
                new_app_str,
            ])
            .output()
            .map_err(|e| format!("无法校验代码签名身份一致性: {}", e))?;
        if !req_check.status.success() {
            return Err("新版本应用签名身份与当前版本不一致，已中止安装".to_string());
        }
    }
    Ok(())
}

#[cfg(target_os = "macos")]
fn install_macos_update(app: &AppHandle, info: &UpdateInfo) -> Result<(), String> {
    use std::os::unix::fs::PermissionsExt;
    use std::process::Command;

    let url = info
        .download_url
        .as_deref()
        .ok_or_else(|| "未找到匹配的 macOS 更新包".to_string())?;
    validate_https_url(url, UrlPurpose::AssetDownload)?;

    let asset_name = info
        .asset_name
        .as_deref()
        .unwrap_or("MoyuBox-macos-universal.app.tar.gz");

    if !asset_name.to_ascii_lowercase().ends_with(".tar.gz") {
        open_url_in_browser(url)?;
        return Ok(());
    }

    let expected_sha = info
        .asset_sha256
        .as_deref()
        .and_then(|s| extract_sha256(&Some(s.to_string())))
        .ok_or_else(|| {
            "当前版本缺少 SHA-256 校验信息，为保障安全请前往发布页手动下载".to_string()
        })?;

    let app_bundle = find_current_macos_app_bundle()
        .unwrap_or_else(|| PathBuf::from("/Applications/MoyuBox.app"));

    if app_bundle.to_string_lossy().contains("/AppTranslocation/") {
        return Err(
            "当前正在临时隔离目录运行，请先将 MoyuBox.app 拖入「应用程序」后再升级".to_string(),
        );
    }
    if let Some(parent) = app_bundle.parent() {
        let probe_path = parent.join(format!(".moyubox-update-probe-{}", unique_temp_token()));
        match std::fs::OpenOptions::new()
            .create_new(true)
            .write(true)
            .open(&probe_path)
        {
            Ok(file) => {
                drop(file);
                let _ = std::fs::remove_file(&probe_path);
            }
            Err(_) => {
                return Err(
                    "无法写入当前应用所在目录，请确认已将 MoyuBox.app 移至「应用程序」或前往下载页手动覆盖安装"
                        .to_string(),
                );
            }
        }
    }

    emit_progress(
        app,
        "downloading",
        format!("正在下载 macOS v{}...", info.latest_version),
        Some(info.clone()),
    );

    let temp_dir = std::env::temp_dir().join(format!("moyubox-update-{}", unique_temp_token()));
    std::fs::create_dir_all(&temp_dir).map_err(|e| e.to_string())?;
    let _ = std::fs::set_permissions(&temp_dir, std::fs::Permissions::from_mode(0o700));
    let archive_path = temp_dir.join("MoyuBox-update.app.tar.gz");

    let download_done = std::sync::Arc::new(AtomicBool::new(false));
    let done_flag = download_done.clone();
    let app_prog = app.clone();
    let info_prog = info.clone();
    let ver_prog = info.latest_version.clone();
    let expected_size = info.asset_size;
    let watch_path = archive_path.clone();

    let monitor_handle = std::thread::spawn(move || {
        let mut last_bytes: u64 = 0;
        let mut ticks_since_emit: u32 = 0;
        while !done_flag.load(Ordering::SeqCst) {
            std::thread::sleep(std::time::Duration::from_millis(100));
            if done_flag.load(Ordering::SeqCst) {
                break;
            }
            ticks_since_emit = ticks_since_emit.saturating_add(1);
            if ticks_since_emit < 4 {
                continue;
            }
            ticks_since_emit = 0;
            let downloaded = std::fs::metadata(&watch_path).map(|m| m.len()).unwrap_or(0);
            if downloaded > last_bytes {
                last_bytes = downloaded;
                let msg = format_macos_download_progress(&ver_prog, downloaded, expected_size);
                emit_progress(&app_prog, "downloading", msg, Some(info_prog.clone()));
            }
        }
    });

    let max_bytes = max_download_size_bytes(info.asset_size);
    let fetch_res = curl_fetch_to_file(
        url,
        UrlPurpose::AssetDownload,
        None,
        "15",
        "240",
        &archive_path,
        max_bytes,
    );
    download_done.store(true, Ordering::SeqCst);
    let _ = monitor_handle.join();

    if let Err(err) = fetch_res {
        let _ = std::fs::remove_dir_all(&temp_dir);
        return Err(err);
    }

    emit_progress(
        app,
        "verifying",
        "正在校验安装包完整性与签名...",
        Some(info.clone()),
    );

    let (actual_sha, actual_size) = match sha256_file(&archive_path) {
        Ok(res) => res,
        Err(e) => {
            let _ = std::fs::remove_dir_all(&temp_dir);
            return Err(e);
        }
    };
    if actual_size < MIN_BINARY_DOWNLOAD_BYTES {
        let _ = std::fs::remove_dir_all(&temp_dir);
        return Err("下载文件不完整".to_string());
    }
    if actual_sha != expected_sha {
        let _ = std::fs::remove_dir_all(&temp_dir);
        return Err("安装包 SHA-256 校验未通过，已自动删除".to_string());
    }

    // Inspect archive paths BEFORE extraction to prevent path traversal
    let archive_str = archive_path
        .to_str()
        .ok_or_else(|| "临时压缩包路径无效".to_string())?;
    let list_out = Command::new("/usr/bin/tar")
        .args(["-tzf", archive_str])
        .output()
        .map_err(|e| {
            let _ = std::fs::remove_dir_all(&temp_dir);
            format!("读取压缩包目录失败: {}", e)
        })?;
    if !list_out.status.success() {
        let _ = std::fs::remove_dir_all(&temp_dir);
        return Err("更新压缩包格式损坏".to_string());
    }
    if let Err(e) = validate_tar_entries(&String::from_utf8_lossy(&list_out.stdout)) {
        let _ = std::fs::remove_dir_all(&temp_dir);
        return Err(e);
    }

    let extract_dir = temp_dir.join("extracted");
    std::fs::create_dir_all(&extract_dir).map_err(|e| e.to_string())?;
    let untar = Command::new("/usr/bin/tar")
        .args([
            "-xzf",
            archive_str,
            "-C",
            extract_dir.to_str().unwrap_or(""),
        ])
        .output()
        .map_err(|e| {
            let _ = std::fs::remove_dir_all(&temp_dir);
            format!("解压失败: {}", e)
        })?;
    if !untar.status.success() {
        let _ = std::fs::remove_dir_all(&temp_dir);
        return Err("解压更新包失败".to_string());
    }

    let new_app = std::fs::read_dir(&extract_dir)
        .ok()
        .and_then(|mut it| {
            it.find_map(|entry| {
                let entry = entry.ok()?;
                let meta = entry.metadata().ok()?;
                if meta.file_type().is_symlink() || !meta.is_dir() {
                    return None;
                }
                let p = entry.path();
                if p.extension().and_then(|s| s.to_str()) == Some("app") {
                    Some(p)
                } else {
                    None
                }
            })
        })
        .ok_or_else(|| {
            let _ = std::fs::remove_dir_all(&temp_dir);
            "更新包内未找到有效的 .app 程序".to_string()
        })?;

    // Verify macOS code signature BEFORE clearing quarantine or swapping the app bundle
    if let Err(e) = verify_macos_bundle_signature(&new_app, &app_bundle) {
        let _ = std::fs::remove_dir_all(&temp_dir);
        return Err(e);
    }

    let _ = Command::new("/usr/bin/xattr")
        .args(["-dr", "com.apple.quarantine", new_app.to_str().unwrap_or("")])
        .status();

    emit_progress(
        app,
        "installing",
        format!("校验通过，正在安装 v{} 并重启...", info.latest_version),
        Some(info.clone()),
    );

    let pid = std::process::id().to_string();
    let swap_script = r#"
pid="$1"
dst="$2"
src="$3"
tmp="$4"
url="$5"
for i in $(seq 1 40); do
  kill -0 "$pid" 2>/dev/null || break
  sleep 0.2
done
sleep 0.25
rm -rf "${dst}.bak" 2>/dev/null || true
if [ -d "$dst" ]; then
  if ! mv "$dst" "${dst}.bak"; then
    rm -rf "$tmp"
    /usr/bin/open -- "$url"
    exit 1
  fi
fi
if [ ! -e "$dst" ] && mv "$src" "$dst"; then
  rm -rf "${dst}.bak" "$tmp"
  /usr/bin/xattr -dr com.apple.quarantine "$dst" 2>/dev/null || true
  REQ=$(/usr/bin/codesign -d -r- "$dst" 2>&1 || true)
  if printf '%s' "$REQ" | /usr/bin/grep -q 'cdhash' && ! printf '%s' "$REQ" | /usr/bin/grep -q 'anchor apple'; then
    /usr/bin/tccutil reset Accessibility com.moyubox.desktop >/dev/null 2>&1 || true
    /usr/bin/tccutil reset ListenEvent com.moyubox.desktop >/dev/null 2>&1 || true
    sleep 0.2
  fi
  /usr/bin/open -n "$dst" --args --wait-pid "$pid"
else
  if [ -d "${dst}.bak" ] && [ ! -e "$dst" ]; then mv "${dst}.bak" "$dst"; fi
  rm -rf "$tmp"
  /usr/bin/open -- "$url"
  exit 1
fi
"#;

    Command::new("/bin/sh")
        .args(["-c", swap_script, "_"])
        .arg(&pid)
        .arg(&app_bundle)
        .arg(&new_app)
        .arg(&temp_dir)
        .arg(&info.release_url)
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .spawn()
        .map_err(|e| {
            let _ = std::fs::remove_dir_all(&temp_dir);
            format!("启动更新脚本失败: {}", e)
        })?;

    crate::input_hook::set_hooks_paused(true);
    crate::shutdown_pet_windows();

    let app_clone = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(80));
        app_clone.exit(0);
    });

    Ok(())
}

/// Installs an update strictly from the Rust-side verified cache rather than trusting
/// URLs, hashes, or filenames sent across the WebView IPC bridge.
pub fn perform_update_install(app: &AppHandle, requested: UpdateInfo) -> Result<(), String> {
    let _guard = InstallLockGuard::try_acquire()
        .ok_or_else(|| "更新正在进行中，请稍候...".to_string())?;

    let authoritative = match get_cached_update_info() {
        Some(cached)
            if requested.latest_version.is_empty()
                || cached.latest_version == requested.latest_version =>
        {
            cached
        }
        _ => match check_latest_update() {
            Ok(info) => info,
            Err(err) => {
                emit_progress(app, "error", err.clone(), None);
                return Err(err);
            }
        },
    };

    if !authoritative.has_update {
        emit_progress(
            app,
            "up_to_date",
            format!("已是最新版本 v{}", authoritative.current_version),
            Some(authoritative),
        );
        return Ok(());
    }

    save_pending_whats_new(&authoritative);

    let res: Result<(), String> = (|| {
        #[cfg(windows)]
        {
            return install_windows_update(app, &authoritative);
        }

        #[cfg(target_os = "macos")]
        {
            return install_macos_update(app, &authoritative);
        }

        #[cfg(all(not(windows), not(target_os = "macos")))]
        {
            let target_url = authoritative
                .download_url
                .as_deref()
                .unwrap_or(&authoritative.release_url);
            open_url_in_browser(target_url)?;
            emit_progress(
                app,
                "up_to_date",
                format!("已在浏览器打开 v{} 安装包下载页", authoritative.latest_version),
                Some(authoritative.clone()),
            );
            Ok(())
        }
    })();

    if let Err(ref err) = res {
        emit_progress(app, "error", err.clone(), Some(authoritative));
    }
    res
}

fn next_background_check_interval_secs(rng: &mut u64) -> u64 {
    *rng = rng
        .wrapping_mul(6364136223846793005)
        .wrapping_add(1442695040888963407);
    let min_secs = BG_UPDATE_BASE_INTERVAL_SECS.saturating_sub(BG_UPDATE_JITTER_SECS);
    let span = BG_UPDATE_JITTER_SECS.saturating_mul(2).saturating_add(1);
    min_secs + ((*rng >> 16) % span)
}

fn should_notify_background_update(last_notified_ver: &mut Option<String>, latest_ver: &str) -> bool {
    if last_notified_ver.as_deref() == Some(latest_ver) {
        return false;
    }
    *last_notified_ver = Some(latest_ver.to_string());
    true
}

/// Sleeps for `target_secs` in short slices while checking wall-clock elapsed time and
/// `AUTO_CHECK_ENABLED` so waking a laptop after overnight sleep or toggling the setting
/// responds promptly without polling the network when disabled.
fn sleep_interval_with_wake_detect(target_secs: u64) {
    let start_wall = std::time::SystemTime::now();
    let mut slept_secs: u64 = 0;
    while slept_secs < target_secs {
        if !AUTO_CHECK_ENABLED.load(Ordering::SeqCst) {
            return;
        }
        let step = (target_secs - slept_secs)
            .min(BG_UPDATE_SLEEP_STEP_SECS)
            .max(1);
        std::thread::sleep(std::time::Duration::from_secs(step));
        slept_secs = slept_secs.saturating_add(step);
        if let Ok(wall_elapsed) = std::time::SystemTime::now().duration_since(start_wall) {
            if wall_elapsed.as_secs() >= target_secs {
                break;
            }
        }
    }
}

/// Enables or disables automatic background update checks at runtime without requiring a restart.
/// When `false` (default), zero background network requests are ever made.
pub fn set_auto_check_enabled(app: &AppHandle, enabled: bool) {
    AUTO_CHECK_ENABLED.store(enabled, Ordering::SeqCst);
    if !enabled {
        return;
    }
    if BG_CHECKER_STARTED
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_ok()
    {
        start_background_update_checker(app.clone());
    }
}

fn start_background_update_checker(app: AppHandle) {
    std::thread::spawn(move || {
        // Gentle initial delay after launch so startup stays instant & quiet
        for _ in 0..BG_UPDATE_INITIAL_DELAY_SECS {
            if !AUTO_CHECK_ENABLED.load(Ordering::SeqCst) {
                break;
            }
            std::thread::sleep(std::time::Duration::from_secs(1));
        }

        let mut rng = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos() as u64)
            .unwrap_or(0x9E37_79B9_7F4A_7C15)
            ^ ((std::process::id() as u64).wrapping_mul(0x517C_C1B7_2722_0A95));
        let mut last_notified_ver: Option<String> = None;

        loop {
            while !AUTO_CHECK_ENABLED.load(Ordering::SeqCst) {
                std::thread::sleep(std::time::Duration::from_secs(BG_UPDATE_DISABLED_POLL_SECS));
            }

            if let Ok(info) = check_latest_update() {
                if info.has_update
                    && should_notify_background_update(&mut last_notified_ver, &info.latest_version)
                {
                    emit_progress(
                        &app,
                        "available",
                        format!("发现新版本 v{}", info.latest_version),
                        Some(info),
                    );
                }
            }

            let wait_secs = next_background_check_interval_secs(&mut rng);
            sleep_interval_with_wake_detect(wait_secs);
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn strict_semver_comparison_rejects_prereleases() {
        assert!(is_newer_version("4.4.0", "4.3.0"));
        assert!(is_newer_version("v4.10.0", "4.4.0"));
        assert!(is_newer_version("5.0.0", "4.9.9"));
        assert!(!is_newer_version("4.4.0", "4.4.0"));
        assert!(!is_newer_version("v4.3.9", "4.4.0"));
        // Pre-releases and malformed versions must be rejected
        assert!(!is_newer_version("5.0.0-rc.1", "4.9.9"));
        assert!(!is_newer_version("5.0.0-beta.2", "4.9.9"));
        assert!(!is_newer_version("../5.0.0", "4.9.9"));
        assert_eq!(parse_strict_semver("1.2"), None);
    }

    #[test]
    fn sha256_extraction_validates_hex() {
        let valid = Some(
            "sha256:05c1be2c444f5303770f6d59e216bc0ed7b69321fc44368e4ec231405570f950".to_string(),
        );
        assert_eq!(
            extract_sha256(&valid).as_deref(),
            Some("05c1be2c444f5303770f6d59e216bc0ed7b69321fc44368e4ec231405570f950")
        );
        assert_eq!(extract_sha256(&Some("sha256:short".to_string())), None);
    }

    #[test]
    fn cross_language_ed25519_manifest_verification_matches_node_signer() {
        // Vector generated by `node scripts/test-update-manifest.mjs --print-vector`
        let pubkey_hex = "79b5562e8fe654f94078b112e8a98ba7901f853ae695bed7e0e3910bad049664";
        let raw_json = r#"{
            "schema": 1,
            "version": "1.2.2",
            "pub_date": "2026-04-20T08:00:00Z",
            "channel": "stable",
            "notes": "Security update",
            "assets": {
                "windows-nsis": {
                    "name": "MoyuBox-1.2.2-x64-setup.exe",
                    "url": "https://moyu.wangchangyu.cn/downloads/MoyuBox-1.2.2-x64-setup.exe",
                    "size": 12345678,
                    "sha256": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
                },
                "macos-universal": {
                    "name": "MoyuBox-v1.2.2-macos-universal.app.tar.gz",
                    "url": "https://moyu.wangchangyu.cn/downloads/MoyuBox-v1.2.2-macos-universal.app.tar.gz",
                    "size": 23456789,
                    "sha256": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
                }
            },
            "manifest_sig": "4997e04f655f34fc7de5205db8c56f9b06dec7d1081d2428cb565c39d13b1129858f09a06f529f134357034d07096805bf88b3f5344f9666a0bcaa827f3e8b0e"
        }"#;

        let manifest: SignedManifest = serde_json::from_str(raw_json).expect("parse manifest");
        assert!(verify_signed_manifest(&manifest, pubkey_hex).is_ok());

        // Tampering with version, URL, or SHA-256 must fail closed
        let mut tampered_ver = manifest.clone();
        tampered_ver.version = "1.2.3".to_string();
        assert!(verify_signed_manifest(&tampered_ver, pubkey_hex).is_err());

        let mut tampered_url = manifest.clone();
        tampered_url.assets.get_mut("windows-nsis").unwrap().url =
            "https://evil.example/MoyuBox.exe".to_string();
        assert!(verify_signed_manifest(&tampered_url, pubkey_hex).is_err());

        let mut tampered_sha = manifest.clone();
        tampered_sha.assets.get_mut("windows-nsis").unwrap().sha256 = "0".repeat(64);
        assert!(verify_signed_manifest(&tampered_sha, pubkey_hex).is_err());
    }

    #[test]
    fn https_url_allowlist_blocks_downgrade_userinfo_and_foreign_hosts() {
        assert!(validate_https_url(MANIFEST_URL, UrlPurpose::Manifest).is_ok());
        assert!(validate_https_url(REPO_API_LATEST, UrlPurpose::GitHubApi).is_ok());
        assert!(validate_https_url(
            "https://moyu.wangchangyu.cn/downloads/MoyuBox-1.2.2-x64-setup.exe",
            UrlPurpose::AssetDownload
        )
        .is_ok());
        assert!(validate_https_url(
            "https://objects.githubusercontent.com/github-production-release-asset-2e65be/abc?X-Amz-Signature=secret",
            UrlPurpose::AssetDownload
        )
        .is_ok());

        // HTTP downgrade
        assert!(validate_https_url(
            "http://moyu.wangchangyu.cn/updates/latest.json",
            UrlPurpose::Manifest
        )
        .is_err());
        // Userinfo host confusion
        assert!(validate_https_url(
            "https://moyu.wangchangyu.cn@evil.example/downloads/a.exe",
            UrlPurpose::AssetDownload
        )
        .is_err());
        // Foreign host
        assert!(validate_https_url(
            "https://evil.example/downloads/MoyuBox.exe",
            UrlPurpose::AssetDownload
        )
        .is_err());
        // Arbitrary scheme for browser open
        assert!(validate_https_url("file:///C:/Windows/System32/calc.exe", UrlPurpose::BrowserReleasePage).is_err());
        assert!(validate_https_url("javascript:alert(1)", UrlPurpose::BrowserReleasePage).is_err());
        // Non-443 port
        assert!(validate_https_url(
            "https://moyu.wangchangyu.cn:8443/updates/latest.json",
            UrlPurpose::Manifest
        )
        .is_err());
    }

    #[test]
    fn redirect_resolution_blocks_http_downgrade_and_protocol_relative() {
        assert_eq!(
            resolve_redirect_url("github.com", "/www654cc-pixel/kurocat-moyu/releases/download/v1.2.2/a.exe")
                .unwrap(),
            "https://github.com/www654cc-pixel/kurocat-moyu/releases/download/v1.2.2/a.exe"
        );
        assert!(resolve_redirect_url("moyu.wangchangyu.cn", "http://moyu.wangchangyu.cn/a.exe").is_err());
        assert!(resolve_redirect_url("moyu.wangchangyu.cn", "//evil.example/a.exe").is_err());
    }

    #[test]
    fn tar_entry_validator_blocks_traversal_and_absolute_paths() {
        assert!(validate_tar_entries("MoyuBox.app/\nMoyuBox.app/Contents/MacOS/MoyuBox\n").is_ok());
        assert!(validate_tar_entries("./MoyuBox.app/Contents/Info.plist\n").is_ok());
        assert!(validate_tar_entries("../evil.sh\nMoyuBox.app/\n").is_err());
        assert!(validate_tar_entries("/etc/passwd\nMoyuBox.app/\n").is_err());
        assert!(validate_tar_entries("MoyuBox.app/Contents/../../outside\n").is_err());
        assert!(validate_tar_entries("random_dir/file.txt\n").is_err());
    }

    #[test]
    fn download_size_cap_respects_expected_and_hard_limit() {
        assert_eq!(max_download_size_bytes(None), HARD_MAX_DOWNLOAD_BYTES);
        assert_eq!(max_download_size_bytes(Some(10_000_000)), 11_000_000 + 1024 * 1024);
        assert_eq!(max_download_size_bytes(Some(999_000_000)), HARD_MAX_DOWNLOAD_BYTES);
    }

    #[test]
    fn github_release_json_parses_assets_and_digest() {
        let sample = r#"{
            "tag_name": "v9.9.9",
            "html_url": "https://github.com/www654cc-pixel/kurocat-moyu/releases/tag/v9.9.9",
            "body": "Performance & UX update",
            "draft": false,
            "prerelease": false,
            "assets": [
                {
                    "name": "MoyuBox-9.9.9-x64-setup.exe",
                    "browser_download_url": "https://github.com/www654cc-pixel/kurocat-moyu/releases/download/v9.9.9/MoyuBox-9.9.9-x64-setup.exe",
                    "size": 2250000,
                    "digest": "sha256:05c1be2c444f5303770f6d59e216bc0ed7b69321fc44368e4ec231405570f950"
                },
                {
                    "name": "MoyuBox-9.9.9-macos-universal.app.tar.gz",
                    "browser_download_url": "https://github.com/www654cc-pixel/kurocat-moyu/releases/download/v9.9.9/MoyuBox-9.9.9-macos-universal.app.tar.gz",
                    "size": 3100000,
                    "digest": "sha256:05c1be2c444f5303770f6d59e216bc0ed7b69321fc44368e4ec231405570f950"
                }
            ]
        }"#;
        let rel: GhRelease = serde_json::from_str(sample).expect("parse github release json");
        assert!(is_newer_version(&rel.tag_name, CURRENT_VERSION));
        let win_asset = select_asset(&rel.assets, "windows-nsis").expect("select win nsis");
        assert!(win_asset
            .browser_download_url
            .starts_with("https://github.com/www654cc-pixel/kurocat-moyu/"));
        assert_eq!(
            extract_sha256(&win_asset.digest).as_deref(),
            Some("05c1be2c444f5303770f6d59e216bc0ed7b69321fc44368e4ec231405570f950")
        );
        let mac_asset = select_asset(&rel.assets, "macos-app").expect("select mac tar.gz");
        assert!(mac_asset.name.ends_with(".app.tar.gz"));
    }

    #[test]
    fn portable_update_prefers_raw_exe_then_zip_and_never_nsis() {
        let assets = vec![
            GhAsset {
                name: "MoyuBox-1.0.0-x64-setup.exe".to_string(),
                browser_download_url: "https://example.invalid/setup.exe".to_string(),
                size: Some(3_700_000),
                digest: None,
            },
            GhAsset {
                name: "MoyuBox-1.0.0-x64-portable.zip".to_string(),
                browser_download_url: "https://example.invalid/portable.zip".to_string(),
                size: Some(3_000_000),
                digest: None,
            },
            GhAsset {
                name: "MoyuBox-1.0.0-windows-x64.exe".to_string(),
                browser_download_url: "https://example.invalid/MoyuBox.exe".to_string(),
                size: Some(6_300_000),
                digest: None,
            },
        ];
        assert_eq!(
            select_asset(&assets, "windows-portable").map(|a| a.name.as_str()),
            Some("MoyuBox-1.0.0-windows-x64.exe")
        );
        assert_eq!(
            select_asset(&assets[..2], "windows-portable").map(|a| a.name.as_str()),
            Some("MoyuBox-1.0.0-x64-portable.zip")
        );
        assert!(select_asset(&assets[..1], "windows-portable").is_none());
    }

    #[test]
    fn pure_rust_sha256_matches_nist_vectors() {
        let h_empty = Sha256::new();
        assert_eq!(
            h_empty.finish_hex(),
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );
        let mut h_abc = Sha256::new();
        h_abc.update(b"abc");
        assert_eq!(
            h_abc.finish_hex(),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
        let mut h_long = Sha256::new();
        h_long.update(b"abcdbcdecdefdefgefghfghighijhijk");
        h_long.update(b"ijkljklmklmnlmnomnopnopq");
        assert_eq!(
            h_long.finish_hex(),
            "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1"
        );
    }

    #[test]
    fn background_check_interval_stays_within_jitter_bounds() {
        let mut seed: u64 = 0x1234_5678_9ABC_DEF0;
        let min_secs = BG_UPDATE_BASE_INTERVAL_SECS - BG_UPDATE_JITTER_SECS;
        let max_secs = BG_UPDATE_BASE_INTERVAL_SECS + BG_UPDATE_JITTER_SECS;
        let mut seen_distinct = std::collections::HashSet::new();
        for _ in 0..64 {
            let secs = next_background_check_interval_secs(&mut seed);
            assert!(
                (min_secs..=max_secs).contains(&secs),
                "interval {}s out of [{}s, {}s]",
                secs,
                min_secs,
                max_secs
            );
            seen_distinct.insert(secs);
        }
        assert!(seen_distinct.len() > 16, "jitter should spread across range");
    }

    #[test]
    fn background_update_notification_dedupes_same_version() {
        let mut last = None;
        assert!(should_notify_background_update(&mut last, "5.2.0"));
        assert!(!should_notify_background_update(&mut last, "5.2.0"));
        assert!(should_notify_background_update(&mut last, "5.2.1"));
        assert!(!should_notify_background_update(&mut last, "5.2.1"));
    }

    #[test]
    fn sanitize_url_strips_query_tokens() {
        assert_eq!(
            sanitize_url_for_log("https://objects.githubusercontent.com/pkg.exe?X-Amz-Signature=topsecret"),
            "https://objects.githubusercontent.com/pkg.exe"
        );
    }

    #[test]
    fn inline_codesign_requirement_prefixes_equals_once() {
        let raw = r#"identifier "com.moyubox.desktop" and certificate leaf = H"410b4efb20f100a8d0a9f0e66d20b852ce2e8431""#;
        let prefixed = format_inline_codesign_requirement(raw);
        assert!(prefixed.starts_with('='));
        assert_eq!(prefixed, format!("={}", raw));
        assert_eq!(
            format_inline_codesign_requirement(&format!("  {}  ", prefixed)),
            prefixed
        );
    }

    #[test]
    fn macos_download_progress_formats_percentage_and_fallback() {
        assert_eq!(
            format_macos_download_progress("1.2.10", 0, Some(10_485_760)),
            "正在下载 macOS v1.2.10..."
        );
        assert_eq!(
            format_macos_download_progress("1.2.10", 5_242_880, Some(10_485_760)),
            "正在下载 macOS v1.2.10... 50% (5.0/10.0 MB)"
        );
        assert_eq!(
            format_macos_download_progress("1.2.10", 12_582_912, Some(10_485_760)),
            "正在下载 macOS v1.2.10... 100% (10.0/10.0 MB)"
        );
        assert_eq!(
            format_macos_download_progress("1.2.10", 2_097_152, None),
            "正在下载 macOS v1.2.10... 2.0 MB"
        );
    }
}
