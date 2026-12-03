# MoyuBox 自动更新实施方案（Phase 1–3）

> 交接文档 · 2026-12-03
> 当前开发机即将关机，由 MBP 机器继续。本文档是唯一事实来源；代码现状以仓库为准。

## 0. 目标

做一个「有更新时点击 → 下载 → 校验 → 无损更新 → 自动重启」的更新体验：

- 设置里提供「自动检查更新」开关，**默认关闭**，保留“纯离线”卖点。
- 手动「检查更新」始终可用，只有用户主动点击才联网。
- 发现新版本时给非侵入提示；用户点「立即更新」才下载安装，**绝不静默安装**。
- Windows 安装版/便携版、macOS Universal 都要覆盖。
- 不丢用户数据；macOS 尽量保留辅助功能/输入监控权限。
- 更新源优先 `moyu.wangchangyu.cn`，GitHub Releases 兜底。
- 更新包必须做 SHA-256 校验；自有清单再加 Ed25519 签名。

## 1. 现状（已核实）

### 已有完整更新器

`src-tauri/src/updater.rs` 已经实现了：

- `check_latest_update()`：读 GitHub `releases/latest`，按安装类型选择资产。
- `select_asset()`：
  - Windows 安装版：`*-x64-setup.exe`
  - Windows 便携版：`*-windows-x64.exe`，回退 `*-x64-portable.zip`
  - macOS：`*-macos-universal.app.tar.gz`，回退 `.dmg`
- Windows 安装版：下载 `setup.exe`，SHA-256 校验，运行 NSIS `/P /R /UPDATE` 被动安装并自动重启。
- Windows 便携版：原子替换 exe，旧 exe 通过 `--cleanup-old-exe` 清理；`--wait-pid` 等待旧进程退出。相关解析在 `src-tauri/src/lib.rs`（`parse_win_startup_handoff_args` 等）。
- macOS：下载 `.app.tar.gz`，SHA-256 校验，解压后替换 `.app`，失败恢复 `.bak`，清除 quarantine，自动重启。
- macOS 权限处理：如果新 `.app` 的 designated requirement 含 `cdhash` 且不含 `anchor apple`（即 ad-hoc 签名），会执行 `tccutil reset Accessibility/ListenEvent`，让用户重新授权。
- 后台检查器 `start_background_update_checker()`：启动 8 秒后检查，之后每 30 分钟 ±3 分钟；目前**没有任何地方调用**。
- 进度事件：`kuro-update-status`，前端 `src/main.ts` 已有 toast / 下载 / 安装 / 错误处理。

### 当前被关闭的地方

- `src-tauri/src/lib.rs:4356-4367`：
  - `get_cached_update_info()` 固定返回 `None`
  - `check_for_update()` 固定返回 `Err("Offline edition: updates disabled")`
  - `install_update()` 同样固定报错
- `src-tauri/src/updater.rs:1238` 的 `start_background_update_checker()` 未被调用。
- `pet.html:447` 的右键菜单「检查更新」按钮带 `hidden` 类。
- `src/menuMain.ts:550` 的 `renderFooterUpdateState()` 是空函数，只更新版本 pill。
- 设置窗口目前没有「自动检查更新」开关。

### 发布与签名现状

- `.github/workflows/release.yml` 的 Windows / macOS Release 步骤都是 `draft: true`。GitHub API 的 `releases/latest` **看不到 draft**，所以自动更新要么手动发布 Release，要么走自有清单。
- v1.2.1 的 macOS App 是 **ad-hoc 签名**：
  - `codesign -dv` 显示 `Signature=adhoc`
  - designated requirement 是 `cdhash H"..."`，不是证书。
  - 因此每次更新都会触发上面的 `tccutil reset`，用户需要重新授予辅助功能/输入监控。
- v1.2.1 的 Windows 安装包没有 Authenticode 签名（release workflow 只有 macOS 签名步骤）。
- GitHub Release 资产带 `digest: sha256:...`，现有更新器会用它做校验。
- `scripts/macos-codesign.sh` 已支持稳定签名：
  - `MACOS_SIGNING_CERT_P12_BASE64` + `MACOS_SIGNING_CERT_PASSWORD`（CI secrets）
  - 或 `MACOS_SIGNING_IDENTITY`
  - 未配置时回退 ad-hoc。

### 数据路径（更新不会碰）

- Windows：`%APPDATA%\moyubox`（`settings.json`、`moyu/` 等）
- macOS：`~/Library/Application Support/moyubox`
- Linux：`~/.config/moyubox`

## 2. 设计决策（默认值）

如果用户没有另行指定，按下面执行：

| 项目 | 默认值 |
|---|---|
| 自动检查更新 | **默认关闭** |
| 手动检查 | 始终可用 |
| 检查频率（开启后） | 启动后 8 秒首次；之后每 24 小时（可改 6 小时） |
| 安装方式 | 只在用户点击「立即更新」后执行，绝不静默安装 |
| 更新源 | `https://moyu.wangchangyu.cn/updates/latest.json` 优先；失败回退 GitHub API |
| 资产下载 | 自有域名 `/downloads/` 优先；GitHub Release 兜底 |
| 渠道 | 仅 stable，不处理 pre-release |
| macOS 签名 | 稳定自签名证书（保留 TCC 权限）；Apple Developer ID 可选 |
| Windows 签名 | 尽量接 SignPath Foundation；没有签名时记录 SmartScreen 风险 |
| 清单签名 | Ed25519（自有清单必须带签名）；SHA-256 继续保留 |
| 跳过版本 | 保留现有 `dismissedVersion` 逻辑 |
| 更新说明 | 显示版本号、发布时间、摘要、包大小 |

### 更新清单格式

建议 `https://moyu.wangchangyu.cn/updates/latest.json`：

```json
{
  "schema": 1,
  "version": "1.2.2",
  "pub_date": "2026-12-10T10:00:00Z",
  "channel": "stable",
  "notes": "修复 ...",
  "assets": {
    "windows-nsis": {
      "url": "https://moyu.wangchangyu.cn/downloads/MoyuBox-1.2.2-x64-setup.exe",
      "size": 5913026,
      "sha256": "...",
      "sig": "..."
    },
    "windows-portable": {
      "url": "https://moyu.wangchangyu.cn/downloads/MoyuBox-1.2.2-windows-x64.exe",
      "size": 8564736,
      "sha256": "...",
      "sig": "..."
    },
    "macos-universal": {
      "url": "https://moyu.wangchangyu.cn/downloads/MoyuBox-v1.2.2-macos-universal.app.tar.gz",
      "size": 13370889,
      "sha256": "...",
      "sig": "..."
    }
  }
}
```

签名规则建议：

- 对「`schema` + `version` + `pub_date` + `channel` + 排序后的 `assets`（每个资产的 `url`/`size`/`sha256`）」做 canonical JSON；
- CI 用 Ed25519 私钥签 canonical JSON，写入每个资产的 `sig`（或单独 `manifest_sig`）；
- App 内置公钥，下载前先验签；签名不通过直接拒绝安装。

## 3. Phase 1 — 打通现有更新器（手动检查 + 安装）

目标：不做新开关，先把“手动检查 → 下载 → 安装 → 重启”跑通，更新源先用 GitHub。

### 3.1 后端

修改 `src-tauri/src/lib.rs`：

```rust
#[tauri::command]
fn get_cached_update_info() -> Option<updater::UpdateInfo> {
    updater::get_cached_update_info()
}

#[tauri::command]
async fn check_for_update() -> Result<updater::UpdateInfo, String> {
    tauri::async_runtime::spawn_blocking(updater::check_latest_update)
        .await
        .map_err(|e| format!("更新检查任务失败: {e}"))?
}

#[tauri::command]
async fn install_update(app: AppHandle, info: updater::UpdateInfo) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || updater::perform_update_install(&app, info))
        .await
        .map_err(|e| format!("更新安装任务失败: {e}"))?
}
```

注意：

- `check_latest_update` / `perform_update_install` 是阻塞函数（WinHTTP/curl），必须用 `spawn_blocking`，不要直接阻塞 async runtime。
- `perform_update_install` 内部会启动安装器并让当前进程退出；不要把后续逻辑放在它返回之后。
- 现有 `open_release_page` 保持。

### 3.2 前端入口

- `pet.html:447`：去掉 `btn-check-update` 的 `hidden` 类，让右键菜单显示「检查更新」。
- `src/main.ts`：现有 `triggerManualUpdateCheck` / `triggerInstallUpdate` / toast 逻辑已完整；确认 `get_cached_update_info` 在启动时被调用，若后台已发现更新，直接显示 toast。
- `src/menuMain.ts`：
  - `renderFooterUpdateState` 目前是空函数。恢复它：设置菜单底部显示可点击的「检查更新 / 升级 vX」。
  - `btnCheckUpdateEl` 在 `menu.html` 里不存在（它在 `pet.html`），要么在 `menu.html` 加一个按钮，要么让版本 pill 可点击。
- 确认 9 个 `locales/*.json` 已有 `menu.check_update`、`menu.update_ready`、`menu.offline_edition`、`toast.*` 等 key；缺的补上。

### 3.3 验证

- `cargo test --manifest-path src-tauri/Cargo.toml`
- `npm run build`
- 前端单测：`node scripts/test-*.mjs`
- 手动：用当前 v1.2.1 对一个测试 release（可先打 `v1.2.2-rc` 或临时改 `CURRENT_VERSION`）验证检查、下载、安装、重启。

## 4. Phase 2 — 开关 + 自有清单 + CI 自动化

### 4.1 设置项

在 `src-tauri/src/config.rs` 的 `AppSettings` 增加：

```rust
#[serde(default)]
pub auto_check_update: bool,
```

默认 `false`。同步更新 `Default for AppSettings`。

设置 UI（`menu.html` + `menuMain.ts`）在「偏好与系统」加一个 toggle：

- 文案：`自动检查更新` / `Check for updates automatically`
- 说明：`默认关闭；开启后定期连接 moyu.wangchangyu.cn 检查版本，不上传使用数据。`
- 9 个 locale 都要加 key。

启动逻辑：

- `auto_check_update == true` 时调用 `updater::start_background_update_checker(app.handle().clone())`。
- 关闭时不启动；如果用户运行中切换，最简单是提示“重启后生效”，或用 `AtomicBool` 让循环跳过检查。优先做 `AtomicBool`，避免强制重启。

### 4.2 更新源

在 `updater.rs` 增加自有清单解析：

- `MANIFEST_URL = "https://moyu.wangchangyu.cn/updates/latest.json"`
- `check_latest_update()` 先请求自有清单；失败（网络/404/解析）再走现有 GitHub API。
- 自有清单的 `version` 与 `CURRENT_VERSION` 比较；`has_update` 逻辑复用 `is_newer_version`。
- 按 `detect_install_kind()` 选择：
  - `windows-nsis` → `windows-nsis`
  - `windows-portable` → `windows-portable`
  - `macos-app` → `macos-universal`
- `UpdateInfo` 继续复用；`notes_summary` 用清单 `notes`。
- 保留 GitHub fallback 的 `GhRelease` 解析；两条路径最终都产出 `UpdateInfo`。

### 4.3 安全限制

- 只允许 HTTPS。
- 主机白名单：
  - `moyu.wangchangyu.cn`
  - `github.com`（路径必须以 `/www654cc-pixel/kurocat-moyu/releases/` 开头）
  - `objects.githubusercontent.com`（GitHub 资产会 302 到这里）
- 下载大小上限：`expected_size * 1.1 + 1MB`，再设一个 200MB 硬上限。
- 自有清单必须验 Ed25519 签名；GitHub fallback 至少校验 SHA-256。
- 资产文件名做安全过滤（现有 Windows 路径已做）。
- 不允许 HTTP 降级；不允许 `-k` / 忽略证书。

### 4.4 发布自动化

当前 release workflow 是 `draft: true`，需要二选一：

1. **自有清单方案（推荐）**：CI 构建完成后，把安装包 + `latest.json` 上传到 VPS；GitHub Release 可以继续保持 draft，只作为备份/人工发布。
2. **GitHub 方案**：把 `draft: false`，或增加一个“Publish release”步骤；否则 `releases/latest` 永远看不到新版本。

建议新增 `publish-update-manifest` job：

- 等 Windows / macOS 两个 job 完成；
- 下载 artifacts；
- 计算 SHA-256；
- 生成 `latest.json`；
- 用 Ed25519 私钥签名；
- `scp`/`rsync` 到 `hkvps:/var/www/moyu.wangchangyu.cn/updates/latest.json.tmp`，再 `mv` 成 `latest.json`；
- 安装包同步到 `/var/www/moyu.wangchangyu.cn/downloads/`（保留旧版本文件，便于回滚）；
- 需要的 secrets：`VPS_HOST`、`VPS_USER`、`VPS_SSH_KEY`、`UPDATE_SIGNING_KEY`；缺失时跳过并 warning，不要 fail。

### 4.5 隐私文案

开启更新检查后，之前写的“应用运行时不发起外部网络请求”不再准确。统一改为：

> 默认不联网。手动检查更新，或在设置中开启“自动检查更新”后，应用会连接 `moyu.wangchangyu.cn`（失败时回退 GitHub）获取版本信息，不上传任何使用数据；可随时关闭。

需要同步：

- `README.md` 的「隐私说明」
- 官网 `/privacy.html`
- 官网首页/下载区的“纯离线”表述（改成“默认离线，更新检查可选”）
- 更新日志加一条

## 5. Phase 3 — 签名与加固

### 5.1 macOS 稳定签名（决定“权限无损”）

当前 v1.2.1 是 ad-hoc，更新后 TCC 权限必丢。必须配置稳定证书：

```bash
# 在 macOS 上生成自签名证书（只做一次）
scripts/macos-codesign.sh create-cert ./moyubox-cert
```

然后把生成的 `.p12` base64 和密码写入 GitHub Secrets：

- `MACOS_SIGNING_CERT_P12_BASE64`
- `MACOS_SIGNING_CERT_PASSWORD`

验证：

```bash
codesign -dv --verbose=4 MoyuBox.app   # 不应出现 Signature=adhoc
codesign -d -r- MoyuBox.app            # 不应是 cdhash；应是 identifier + certificate
```

测试：v1.2.1 → v1.2.2 更新后，辅助功能/输入监控权限应保留；如果仍被重置，检查 designated requirement 是否稳定。

> 注意：自签名证书不解决 Gatekeeper 首次打开提示，但能解决“更新后权限丢失”。Apple Developer ID + 公证是更好的长期方案，成本 99 美元/年。

### 5.2 Ed25519 签名校验

- 生成密钥对（离线保存私钥）：

```bash
# 可用 minisign 或 ed25519-dalek 的小工具；私钥只放 CI secret
```

- 公钥内置到 App（`updater.rs` 常量或单独文件）。
- CI 对 manifest canonical JSON 签名；App 下载前验签。
- 保留 SHA-256 作为第二道校验。
- 验签失败：删除临时文件，提示“更新包签名校验失败”，不要安装。

### 5.3 Windows 签名

- 短期：接受 SmartScreen，更新说明里写清楚。
- 长期：申请 [SignPath Foundation](https://signpath.org/) 免费开源代码签名；上游 `qianyiai/KuroCat` 已有先例。
- 在 workflow 里加条件式签名步骤：有 `SIGNPATH_*` secrets 就签，没有就跳过并 warning。

### 5.4 其他加固

- macOS 替换前用固定 designated requirement 校验新 `.app`：

```bash
codesign --verify --strict --all-architectures -R '=identifier "com.moyubox.desktop" and certificate leaf = H"..."' MoyuBox.app
```

- Windows 如果签了名，安装前校验 Authenticode。
- 回滚：保留现有 `.bak` / `.old`；可加一个启动看门狗（新版本启动失败自动恢复旧版），但不要因此阻塞 Phase 1/2。
- 日志不要打印完整 URL 查询参数或任何 token。

## 6. 构建与测试命令

```bash
npm install
npm run build
npx tsc --noEmit
cargo test --manifest-path src-tauri/Cargo.toml
node scripts/test-agent-companion-label.mjs
node scripts/test-cat2d-math.mjs
node scripts/test-cat3d-math.mjs
node scripts/test-handover-compat.mjs
node scripts/test-moyu-props.mjs

# macOS Universal
rustup target add aarch64-apple-darwin x86_64-apple-darwin
npm run tauri -- build --target universal-apple-darwin --bundles app

# Windows NSIS / portable 按现有 workflow
npm run tauri -- build --bundles nsis
```

## 7. 测试矩阵

- macOS Apple Silicon + Intel（Universal）：
  - v1.2.1 → v1.2.2 更新
  - 设置/猫皮肤/摸鱼历史保留
  - 稳定证书下 TCC 权限保留；ad-hoc 下提示重新授权
  - 失败回滚（断网、SHA 错、解压失败）
- Windows 10/11：
  - NSIS 安装版被动更新 + 自动重启
  - 便携版原子替换 + 旧 exe 清理
  - 数据保留、单实例、开机自启
  - SmartScreen/杀毒软件表现
- 异常：
  - 断网、超时、404、500、下载中断、磁盘满、权限不足
  - 清单签名错误、资产 SHA 错误、HTTP 降级、跳转到非白名单域名、超大文件
- 版本：
  - 同版本、旧版本、预发布、格式错误

## 8. 约束（不要违反）

- 自动检查默认关闭；手动检查只有用户点击才联网。
- 不静默安装；必须用户点「立即更新」。
- 不破坏用户数据路径。
- 不要把“纯离线”文案改成不准确的表述；按 4.5 更新。
- 新增依赖要兼容 MIT/Apache/BSD；更新 `THIRD_PARTY_NOTICES.md`。
- 未得到用户确认，不要擅自发布正式 Release 或部署生产；代码和测试完成先汇报。
- 保持 `cargo test`、`npm run build`、前端单测通过。

## 9. 交接检查清单

- [ ] `git pull`，确认最新 commit 包含本文件
- [ ] 创建分支 `feat/auto-update`
- [ ] Phase 1：后端命令 + 前端入口 + 手动更新跑通
- [ ] Phase 2：`auto_check_update` 开关 + 自有清单 + GitHub fallback + CI/VPS + 隐私文案
- [ ] Phase 3：macOS 稳定证书 + Ed25519 + Windows 签名方案 + 加固
- [ ] 完整测试并记录结果
- [ ] 向用户汇报；用户确认后再发版/部署

## 10. 已知外部依赖（需要用户操作）

- GitHub Secrets：`MACOS_SIGNING_CERT_P12_BASE64`、`MACOS_SIGNING_CERT_PASSWORD`
- VPS 部署：`hkvps` SSH 别名 / `VPS_HOST`、`VPS_USER`、`VPS_SSH_KEY`
- Ed25519 私钥：`UPDATE_SIGNING_KEY`（CI secret）
- Windows SignPath：需要用户申请并配置 `SIGNPATH_*`
- Apple Developer ID（可选）：需要用户购买并配置证书
