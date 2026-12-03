# 更新签名与发布配置（Phase 3）

本文档补齐自动更新所需的密钥、签名与 CI/VPS 配置。代码已实现；下面这些属于**需要用户提供 secret / 执行一次性的账号或证书操作**。

## 1. 安全模型

- 手动检查更新始终可用；只有用户点击「立即更新」才下载安装。
- 「自动检查更新」默认关闭，开启后才会定期联网。
- 自有清单 `https://moyu.wangchangyu.cn/updates/latest.json` 必须带 Ed25519 签名；验签失败直接拒绝。
- 所有资产继续做 SHA-256 校验；大小上限 200 MiB，清单声明大小允许 10% 余量。
- 只允许 HTTPS，主机白名单：`moyu.wangchangyu.cn`、`github.com/www654cc-pixel/kurocat-moyu/releases/`、GitHub 资产重定向域名。
- 未配置更新公钥时，App 不使用自有清单，自动回退 GitHub Release API（仍校验 SHA-256）。

## 2. Ed25519 清单签名

### 2.1 生成密钥（离线执行一次）

```bash
openssl genpkey -algorithm ed25519 -out moyubox-update-signing.pem
openssl pkey -in moyubox-update-signing.pem -pubout -out moyubox-update-signing.pub.pem

# 取公钥原始 32 字节的 hex，填入构建环境 MOYU_UPDATE_PUBKEY
openssl pkey -pubin -in moyubox-update-signing.pub.pem -outform DER | tail -c 32 | xxd -p -c 32
```

- 私钥 `moyubox-update-signing.pem` 只放 GitHub Secret `UPDATE_SIGNING_KEY`（PEM 原文）。
- 公钥 hex 写入 CI 构建环境变量 `MOYU_UPDATE_PUBKEY`（例如 workflow 顶层 `env`，或本地构建时导出）。
- 不要把私钥提交进仓库，也不要在本地长期保留副本。

### 2.2 清单 canonical JSON

签名对象固定为（键按字典序、无空白）：

```json
{"assets":{"<key>":{"sha256":"...","size":123,"url":"https://..."}},"channel":"stable","pub_date":"...","schema":1,"version":"1.2.2"}
```

`scripts/sign-update-manifest.mjs` 与 `src-tauri/src/updater.rs::canonical_manifest_payload` 必须保持一致；改其中一边要同步另一边。

### 2.3 本地生成一份清单（不发布）

```bash
UPDATE_SIGNING_KEY="$(cat moyubox-update-signing.pem)" \
  node scripts/sign-update-manifest.mjs 1.2.2 /tmp/latest.json /path/to/artifacts
```

## 3. macOS 稳定签名（权限不丢）

当前 v1.2.1 是 ad-hoc 签名，更新后辅助功能/输入监控会重置。需要一次性生成自签名证书：

```bash
scripts/macos-codesign.sh create-cert ./moyubox-cert
```

然后配置 GitHub Secrets：

- `MACOS_SIGNING_CERT_P12_BASE64`：`moyubox-cert/*.p12` 的 base64
- `MACOS_SIGNING_CERT_PASSWORD`：导出 p12 时设置的密码

验证（在 macOS 上）：

```bash
codesign -dv --verbose=4 MoyuBox.app     # 不应出现 Signature=adhoc
codesign -d -r- MoyuBox.app              # requirement 应为 identifier + certificate leaf，而不是 cdhash
```

注意：自签名证书不消除 Gatekeeper 首次打开提示，只保证**更新后 TCC 权限延续**。长期方案仍是 Apple Developer ID + 公证（99 美元/年）。

## 4. Windows Authenticode（可选）

短期可以接受 SmartScreen 提示。若要签名，配置：

- `WINDOWS_SIGNING_PFX_BASE64`
- `WINDOWS_SIGNING_PFX_PASSWORD`

workflow 会在两个 secret 都存在时用 `signtool` 对 `*-x64-setup.exe` 和 `*-windows-x64.exe` 做 SHA-256 时间戳签名；缺失则跳过并保留未签名产物。

长期可申请 [SignPath Foundation](https://signpath.org/) 的免费开源代码签名，接入方式按其文档在 workflow 中增加提交步骤。

## 5. CI 发布到自有域名（可选）

`publish-update-manifest` job 在打 `v*` tag 时：

1. 收集 Windows/macOS 构建产物；
2. 计算 SHA-256 与大小；
3. 生成并签名 `latest.json`；
4. 若配置了 VPS secrets，则把安装包同步到 `downloads/`，清单原子替换到 `updates/latest.json`。

需要的 secrets：

- `VPS_HOST`
- `VPS_USER`（默认 root）
- `VPS_SSH_KEY`（PEM 私钥）
- `VPS_TARGET_DIR`（可选，默认 `/var/www/moyu.wangchangyu.cn`）

未配置时 job 只上传 `moyubox-update-manifest` artifact，并打印 warning，不会失败。

GitHub Release 仍保持 `draft: true`。如果希望 GitHub fallback 也能看到新版本，需要在人工确认后手动发布 Release；不要在未验证前自动发布。

## 6. 构建时注入公钥

App 通过编译期环境变量读取公钥：

```bash
export MOYU_UPDATE_PUBKEY="<32 字节 hex>"
npm run tauri -- build ...
```

CI 中把该变量放到构建 job 的 `env`。未设置时自有清单路径自动禁用（安全回退），不会接受未签名清单。

## 7. 验证清单

- [ ] 手动检查更新：能读到版本、显示更新说明。
- [ ] 「立即更新」：下载 → SHA-256 通过 → 安装 → 自动重启。
- [ ] 清单签名错误：拒绝安装并提示签名校验失败。
- [ ] 主机白名单外的 URL：拒绝下载。
- [ ] 超过 200 MiB 或超过声明大小 10%：中止。
- [ ] macOS 稳定证书：v1.2.1 → 新版本后辅助功能/输入监控仍在。
- [ ] Windows NSIS：`/P /R /UPDATE` 被动安装并重启；便携版原子替换、旧 exe 清理。
- [ ] 关闭自动检查时，运行期不发起更新请求。
